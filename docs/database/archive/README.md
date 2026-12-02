# Archive — tài liệu lịch sử (SUPERSEDED)

| Thư mục | Nội dung | Trạng thái |
|---|---|---|
| `v2/` | Tài liệu Phase 01 — Nova **v2.0 single vendor** (Flyway V001–V018, commit `a4783ce`, 02.12.2026): yêu cầu, mô hình, bảo mật, giao dịch, index, migration, backup, môi trường, báo cáo hoàn thành | **SUPERSEDED** bởi v3.0 multi-vendor marketplace |

Các báo cáo v2 được **sinh tự động** (data dictionary, test report, performance report, business rules, ERD) không được sao chép vào đây vì chúng được sinh lại từ schema hiện tại; bản v2 của chúng xem trong lịch sử git tại commit `a4783ce`.

Bộ test và seed v2 tương ứng: `database/tests/legacy-v2/` (không còn chạy trên schema v3, giữ để tra cứu) và `database/seeds/legacy-v2/` (**vẫn dùng**: `seed-db.ps1 -Reset` nạp lịch sử v2 trước khi nâng cấp lên v3, để tái lập đúng đường nâng cấp thật).

`environment-audit.md` (v2) vẫn đúng về công cụ (Docker, PostgreSQL 18.7, Flyway 13.12.2, pgTAP 1.3.4); v3 không thay đổi môi trường.
