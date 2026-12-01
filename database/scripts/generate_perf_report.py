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
    "Q01": "Partial index `products_active_published_idx` trả 20 dòng đầu theo thứ tự, không sort. Giá/ảnh lấy bằng subquery có index.",
    "Q02": "Từ phổ biến ('ban phim'): planner duyệt index danh sách mới nhất rồi lọc vì đủ 20 dòng sớm. Từ hiếm: dùng GIN trigram `products_name_search_trgm_idx` (đo riêng ≈0,3 ms, xem mục 4).",
    "Q03": "Partial index theo danh mục + index FK `product_variants_product_idx`. Index giá riêng đã thử và **bỏ** vì planner không dùng.",
    "Q04": "`variant_compatibilities_device_status_idx (device_model_id, status)` lọc đúng thiết bị và trạng thái.",
    "Q05": "View tính giá combo trên toàn bộ tồn kho (seq scan 20k dòng). Chấp nhận ở quy mô hiện tại (vài trăm combo). Hướng mở rộng: lọc combo trước rồi mới tính tồn.",
    "Q06": "Tra tồn theo `inventory_balances_variant_idx`.",
    "Q07": "`orders_user_placed_idx (user_id, placed_at DESC)`: không cần sort.",
    "Q08": "Partial index `orders_open_queue_idx` chỉ chứa đơn đang chờ xử lý (rất nhỏ so với toàn bảng).",
    "Q09": "Lọc đơn theo `orders_delivered_at_idx`; hash join với order_items. Báo cáo back-office, không nằm trên luồng khách hàng.",
    "Q10": "Báo cáo cả năm: đọc toàn bộ dòng đơn là cách rẻ nhất. Nếu cần < 100 ms: bảng tổng hợp ngày (FUTURE, xem future-expansion.md).",
    "Q11": "Như Q09 + lateral join đơn trả.",
    "Q12": "Tổng hợp toàn thời gian theo sản phẩm, seq scan hợp lý.",
    "Q13": "12 tháng = gần toàn bảng nên seq scan là tối ưu. `orders_placed_at_idx` phục vụ khung thời gian ngắn (hôm nay/7 ngày).",
    "Q14": "Ba lần tổng hợp (giao, trả) trên toàn bảng, chấp nhận cho báo cáo tháng.",
    "Q15": "Đi từ đơn của khách (index) → dòng đơn → bảo hành (unique index).",
    "Q16": "Partial index voucher ACTIVE + đếm lượt dùng của khách.",
}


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
        "# Báo cáo hiệu năng truy vấn — Phase 01", "",
        f"> Số liệu đo thật bằng `EXPLAIN (ANALYZE, BUFFERS)` (mỗi truy vấn chạy {perf['results'][0]['runs']} lần, lấy trung vị, cache đã ấm). "
        f"Sinh bởi `database/scripts/generate_perf_report.py` lúc {now}. Chạy lại: `scripts/perf-db.ps1`.", "",
        "## 1. Môi trường và giới hạn", "",
        f"- Server: `{perf['server']}` trong Docker Desktop (WSL2) trên laptop phát triển ({platform.system()}), cấu hình PostgreSQL mặc định (shared_buffers 128 MB).",
        "- **Đây không phải kết quả production.** Máy cá nhân, một người dùng, cache ấm, không có tải đồng thời và không có độ trễ mạng. "
        "Số liệu dùng để so sánh kế hoạch thực thi và phát hiện truy vấn thiếu index, không dùng để cam kết SLA.",
        f"- Dataset hiệu năng (database riêng `nova_perf`, tổng hợp, không phải dữ liệu kinh doanh): **{s['products']:,} sản phẩm, {s['variants']:,} SKU, "
        f"{s['compat']:,} kết luận tương thích, {s['users']:,} người dùng, {s['orders']:,} đơn, {s['items']:,} dòng đơn** (trải đều 12 tháng).",
        f"- Tham số truy vấn: `{json.dumps(perf['variables'], ensure_ascii=False)}`.", "",
        "## 2. Định nghĩa số liệu báo cáo", "",
        "- **Doanh thu hàng hóa thuần**: Σ `order_items.line_total` (đã trừ voucher) của đơn **đã giao** (`delivered_at` khác NULL), ghi nhận theo **ngày giao** (giờ Việt Nam), "
        "trừ các khoản hoàn tiền thành công gắn với đổi trả (theo ngày hoàn). Phí giao khách trả **không** tính vào doanh thu hàng hóa. Đơn hủy trước khi giao không bao giờ được tính.",
        "- **Giá vốn (COGS)**: Σ `unit_cost × quantity`, với giá vốn snapshot lúc checkout.  **Lãi gộp** = doanh thu − giá vốn.",
        "- **Đơn hoàn thành**: status `COMPLETED` (đã giao và đã thu tiền).  **Tỷ lệ hủy**: đơn CANCELLED / đơn đặt, theo tháng đặt.",
        "- **Tỷ lệ trả hàng**: số đơn vị trong yêu cầu trả `COMPLETED` / số đơn vị đã giao, theo tháng giao (kèm tỷ lệ riêng lý do NOT_COMPATIBLE, KPI Nova Fit).",
        "- **Tiền đã thu (cash)**: Σ `payments.amount` với status SUCCEEDED (mỗi đơn tối đa một dòng, nên không thể cộng trùng).", "",
        f"## 3. Kết quả trên `nova_perf` ({s['orders']:,} đơn)", "",
    ] + table(perf) + ["", "### Nhận xét từng truy vấn", ""] + [f"- **{k}**: {v}" for k, v in NOTES.items()] + [
        "", "**Tóm tắt:** mọi truy vấn phục vụ khách hàng và nhân viên (Q01–Q08, Q15, Q16) chạy dưới ~2 ms nhờ index đúng access pattern. "
        "Các báo cáo cả năm (Q10–Q14) mất 0,1–0,7 s vì phải đọc toàn bộ dòng đơn. Mức này chấp nhận được cho trang quản trị ở quy mô MVP. "
        "Khi dữ liệu tăng 10 lần mới cần bảng tổng hợp (không thêm Redis/partitioning ở Phase 01).", "",
        "## 4. Kiểm chứng riêng: tìm kiếm từ hiếm dùng GIN trigram", "",
        "```", "EXPLAIN ANALYZE SELECT id, name FROM nova.products p",
        " WHERE p.status = 'ACTIVE' AND nova.f_search_key(p.name) LIKE '%' || nova.f_search_key('Tai nghe gấp gọn 4998') || '%'",
        " ORDER BY published_at DESC LIMIT 20;",
        "-> Bitmap Index Scan on products_name_search_trgm_idx ... Execution Time: 0.303 ms   (nova_perf, 5.000 sản phẩm)", "```", "",
        "## 5. Quyết định index rút ra từ đo đạc", "",
        "| Index | Kết luận |", "|---|---|",
        "| `product_variants_active_price_idx (price, product_id)` | **Đã bỏ** khỏi V016: không truy vấn nghiệp vụ nào dùng (lọc giá luôn đi kèm danh mục). |",
        "| `orders_placed_at_idx` | Giữ: dùng cho khung ngắn (`placed_at >= now() - 7 days` → Bitmap Index Scan). Báo cáo 12 tháng dùng seq scan có chủ đích. |",
        "| `products_name_search_trgm_idx` (GIN) | Giữ: tìm kiếm không dấu cho từ hiếm. |",
        "| `orders_open_queue_idx` (partial) | Giữ: hàng đợi nhân viên chỉ chứa vài % số đơn. |", "",
    ]
    if dev:
        out += [f"## 6. Cùng truy vấn trên dữ liệu demo `nova_dev` ({dev['sizes']['orders']} đơn)", "",
                "Dùng để xác nhận truy vấn đúng cú pháp/kết quả trên dữ liệu thật của demo. Với bảng nhỏ, PostgreSQL chọn seq scan vì rẻ hơn index; đây là hành vi đúng.", ""] + table(dev)
    (root / "docs/database/performance-report.md").write_text("\n".join(out) + "\n", encoding="utf-8")
    print("performance-report.md written")


if __name__ == "__main__":
    main()
