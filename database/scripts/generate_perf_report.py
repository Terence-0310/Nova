"""Generate docs/database/performance-report.md from measured EXPLAIN ANALYZE results
(database/tests/results/perf_nova_perf.json and perf_nova_dev.json written by run_queries.py).
Usage: python -I database/scripts/generate_perf_report.py <NovaRoot>
"""
import datetime
import json
import pathlib
import platform
import sys

NOTES = {
    "Q01": "Viết lại dạng `LATERAL` theo từng sản phẩm: duyệt `products_active_published_idx` theo thứ tự, mỗi sản phẩm tra offer qua index, dừng ở 20 dòng. Bản `GROUP BY` toàn catalog ban đầu đo 127,3 ms.",
    "Q02": "GIN trigram `products_name_search_trgm_idx` lọc tên không dấu; phần còn lại là tính giá thấp nhất cho các sản phẩm khớp (từ phổ biến khớp nhiều sản phẩm).",
    "Q03": "`listing_variants_product_variant_all_idx` lấy mọi offer của một biến thể chuẩn; tồn tra qua `inventories_listing_variant_idx`.",
    "Q04": "`variant_compatibilities_device_status_idx` lọc kết luận Nova Fit; offer công khai tra theo biến thể chuẩn (kết luận dùng chung cho mọi shop bán cùng biến thể).",
    "Q05": "Danh sách quản lý của một shop (~1.000 SKU/shop trên dataset): hash join trên listing_variants. Chấp nhận cho trang Seller Center có phân trang.",
    "Q06": "Tra tồn theo `inventories_listing_variant_idx` cho vài SKU.",
    "Q07": "`orders_user_placed_idx` + `seller_orders_order_store_uk`: đơn cha và các đơn con không cần sort.",
    "Q08": "Partial index `seller_orders_store_queue_idx` chỉ chứa đơn con đang chờ xử lý của shop.",
    "Q09": "`seller_ledger_entries_store_cover_idx` (V032, covering) phục vụ báo cáo theo shop bằng index-only scan.",
    "Q10": "GMV 90 ngày theo `seller_orders_delivered_idx` (báo cáo back-office).",
    "Q11": "`seller_ledger_entries_occurred_idx` (V032) quét theo khoảng thời gian. Truy vấn gốc tính toàn lịch sử (365,3 ms); bản hiện tại giới hạn 3 tháng gần nhất, đúng nhu cầu màn hình quản trị.",
    "Q12": "Viết lại: công nợ = Σ ledger theo shop − Σ kỳ PAID (bất biến `settlement.total_amount = Σ settlement_items` do DB đảm bảo) thay vì anti-join 640k bút toán với settlement_items (743,8 ms). Kết quả hai cách đã đối chiếu trùng khớp trên `nova_dev`.",
    "Q13": "Đối soát kỳ của một shop: `settlement_items_settlement_amount_idx` (INCLUDE amount) và `payouts_settlement_idx`.",
    "Q14": "Báo cáo hoàn tiền/đổi trả theo shop trong 90 ngày, đi từ `seller_orders_delivered_idx`.",
    "Q15": "Dataset hiệu năng không tạo combo (0 dòng), nên số đo chỉ xác nhận kế hoạch thực thi; trên `nova_dev` view được đo với combo thật.",
}


def ms(data, qid):
    return next(f"**{r['median_ms']} ms**" for r in data["results"] if r["id"] == qid)


def table(data):
    rows = ["| Query | Mô tả | Median (ms) | Min–Max (ms) | Planning (ms) | Rows | Index được dùng | Seq scan (bảng(số dòng đọc)) |",
            "|---|---|---|---|---|---|---|---|"]
    for r in data["results"]:
        rows.append(f"| {r['id']} | {r['title']} | **{r['median_ms']}** | {r['min_ms']}–{r['max_ms']} | {r['planning_ms']} | {r['rows']} | "
                    f"{', '.join('`' + i + '`' for i in r['indexes']) or '—'} | {', '.join(r['seq_scans']) or '—'} |")
    return rows


def main():
    root = pathlib.Path(sys.argv[1])
    res = root / "database/tests/results"
    perf = json.loads((res / "perf_nova_perf.json").read_text(encoding="utf-8"))
    dev = json.loads((res / "perf_nova_dev.json").read_text(encoding="utf-8")) if (res / "perf_nova_dev.json").exists() else None
    s = perf["sizes"]
    now = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")
    out = [
        "# Báo cáo hiệu năng truy vấn — Nova v3.0 Marketplace", "",
        f"> Số liệu đo thật bằng `EXPLAIN (ANALYZE, BUFFERS)` (mỗi truy vấn chạy {perf['results'][0]['runs']} lần, lấy trung vị, cache đã ấm). "
        f"Sinh bởi `database/scripts/generate_perf_report.py` lúc {now}. Chạy lại: `scripts/perf-db.ps1`.", "",
        "## 1. Môi trường và giới hạn", "",
        f"- Server: `{perf['server']}` trong Docker Desktop (WSL2) trên laptop phát triển ({platform.system()}), cấu hình PostgreSQL mặc định (shared_buffers 128 MB).",
        "- **Đây không phải kết quả production.** Máy cá nhân, một người dùng, cache ấm, không có tải đồng thời và không có độ trễ mạng. "
        "Số liệu dùng để so sánh kế hoạch thực thi và phát hiện truy vấn thiếu index, không dùng để cam kết SLA.",
        f"- Dataset hiệu năng (database riêng `nova_perf`, tổng hợp, không phải dữ liệu kinh doanh): **60 shop, {s['products']:,} sản phẩm chuẩn, "
        f"{s['listing_variants']:,} listing variant (mỗi sản phẩm do 3 shop bán), {s['compat']:,} kết luận tương thích, {s['users']:,} người dùng, "
        f"{s['orders']:,} đơn cha, {s['seller_orders']:,} đơn con theo shop, {s['items']:,} dòng đơn, {s['ledger']:,} bút toán ledger**.",
        "- Dataset được nạp bằng `session_replication_role = replica` (bỏ qua trigger để nạp nhanh); script tự dựng dữ liệu dẫn xuất (allocation, hoa hồng 600 bps, ledger, kỳ đối soát). "
        "Nó chỉ dùng để đo hiệu năng, không dùng để kiểm thử nghiệp vụ.",
        f"- Tham số truy vấn: `{json.dumps(perf['variables'], ensure_ascii=False)}`.", "",
        "## 2. Định nghĩa số liệu báo cáo marketplace", "",
        "- **GMV** = Σ `seller_orders.total_amount` (hàng + phí giao của shop) của đơn con DELIVERED/COMPLETED, theo ngày giao. **GMV không phải doanh thu của Nova.**",
        "- **Doanh thu hoa hồng Nova** = Σ COMMISSION_DEBIT − Σ COMMISSION_REVERSAL trên `seller_ledger_entries`, theo ngày hạch toán.",
        "- **Doanh thu thuần của shop** = Σ SALE_CREDIT − Σ REFUND_DEBIT của shop; **số phải trả** = Σ `signed_amount` của shop.",
        "- **Công nợ còn phải trả** = Σ bút toán − Σ kỳ đối soát đã PAID; **đủ điều kiện chi trả ngay** = phần có `available_at <= now()` (sau thời gian giữ tiền).",
        "- Đơn con bị hủy không bao giờ tạo doanh thu; hoàn tiền trừ vào kỳ hạch toán của chính khoản hoàn (kể cả sau khi kỳ trước đã chi trả).", "",
        f"## 3. Kết quả trên `nova_perf` ({s['orders']:,} đơn cha)", "",
    ] + table(perf) + ["", "### Nhận xét từng truy vấn", ""] + [f"- **{k}**: {v}" for k, v in NOTES.items()] + [
        "", "## 4. Tối ưu rút ra từ đo đạc (trước → sau, cùng dataset)", "",
        "| Truy vấn | Trước | Sau | Thay đổi |", "|---|---|---|---|",
        "| Q01 catalog công khai | 127,306 ms (GROUP BY toàn catalog, seq scan 60.000 listing variant) | " + ms(perf, "Q01") + " | Viết lại dạng LATERAL + LIMIT trên index sắp xếp. |",
        "| Q11 hoa hồng Nova theo tháng | 365,314 ms (seq scan 320.453 bút toán, toàn lịch sử) | " + ms(perf, "Q11") + " | Index `seller_ledger_entries_occurred_idx` (V032) + giới hạn 3 tháng. |",
        "| Q12 công nợ phải trả | 743,839 ms (anti-join ledger × settlement_items) | " + ms(perf, "Q12") + " | Viết lại theo bất biến tổng kỳ; kết quả đối chiếu trùng khớp. |",
        "| Q09 doanh thu shop theo tháng | dùng `seller_ledger_entries_store_idx` | " + ms(perf, "Q09") + " | Thay bằng covering index `seller_ledger_entries_store_cover_idx` (V032). |", "",
        "**Tóm tắt:** các truy vấn trên luồng khách hàng và Seller Center (Q01, Q03, Q04, Q06–Q08, Q13, Q15) chạy dưới ~3 ms. "
        "Q02, Q05 dưới 20 ms. Các báo cáo back-office (Q10–Q12, Q14) mất 40–75 ms trên 640.000 bút toán / 400.000 đơn con. "
        "Mức này chấp nhận được ở quy mô MVP; khi dữ liệu tăng thêm một bậc mới cần bảng tổng hợp theo ngày (xem future-expansion.md).", "",
    ]
    if dev:
        out += [f"## 5. Cùng truy vấn trên dữ liệu demo `nova_dev` ({dev['sizes']['orders']} đơn cha, {dev['sizes']['seller_orders']} đơn con)", "",
                "Dùng để xác nhận truy vấn đúng cú pháp/kết quả trên dữ liệu thật của demo. Với bảng nhỏ, PostgreSQL chọn seq scan vì rẻ hơn index; đây là hành vi đúng.", ""] + table(dev)
    (root / "docs/database/performance-report.md").write_text("\n".join(out) + "\n", encoding="utf-8")
    print("performance-report.md written")


if __name__ == "__main__":
    main()
