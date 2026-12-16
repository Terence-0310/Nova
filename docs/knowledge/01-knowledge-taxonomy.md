# 01 — NOVA Knowledge Taxonomy

Tệp dữ liệu: `knowledge/config/taxonomy.json` · Schema: `TaxonomyNode` trong `knowledge/lib/schema.ts` · DB: bảng `KnowledgeTaxonomyNode`.

## Cấu trúc phân cấp

```
Domain (D-…) → Subject (S-…) → Module (M-…) → Topic (T-…) → Subtopic (ST-…)
   → Atomic Knowledge Unit (KU-…) → Knowledge Claim (CL-…) → Evidence (EV-…)
   → Learning Objective (LO-…) → Example (EXM-…) / Assessment (Q-…) / Exercise (EX-…) / Test case (TC-…)
```

Mỗi node có ID ổn định (không đổi khi đổi tên), tên Việt và Anh, `aliases`, `cs2023_ka` (ánh xạ Knowledge Area), `priority_batch` (0–5) và `status` (`ACTIVE` = đã có dữ liệu, `PLANNED` = mới nằm trong phạm vi).

## Đối chiếu khung chương trình CS2023

Danh sách 17 Knowledge Area lấy từ trang chính thức https://csed.acm.org/knowledge-areas (nguồn `SRC-ACM-CS2023-KNOWLEDGE-AREAS`, đã đọc ngày 2026-12-16): AL, AR, AI, DM, FPL, GIT, HCI, MSF, NC, OS, PDC, SEC, SEP, SDF, SE, SPD, SF. Trang chủ CS2023 ghi báo cáo cuối được ACM, IEEE-CS và AAAI thông qua (tháng 1–2/2024) và liên kết tới DOI 10.1145/3664191.

- 13 domain đầu tương ứng nhóm A–M của master prompt.
- Sau đối chiếu, **bổ sung 2 domain còn thiếu**: `D-HCI` (Human-Computer Interaction) và `D-GFX` (Graphics and Interactive Techniques).
- Bổ sung thêm: `Parallel Computing` (KA PDC) vào `D-SYS`, `Society, Ethics and the Profession` (KA SEP) vào `D-PRO`.
- Trường `cs2023_ka` là **ánh xạ do NOVA đề xuất (AI agent), chưa được chuyên gia duyệt**. Nó chỉ dùng để đối chiếu độ phủ, không phải bằng chứng cho nội dung.
- Các chương trình khác nhau không được mặc định là cùng mục tiêu. Việc đối chiếu với chương trình của các trường Việt Nam nằm trong kế hoạch tiếp theo (xem 13-continuation-plan.md).

## Hiện trạng

Số lượng chính xác nằm ở `09-dataset-manifest.md` (trường `taxonomy`). Lúc viết tài liệu:

- 15 domain, 206 subject (nhóm A–M cộng phần bổ sung), 1 module, 6 topic.
- Cả 6 topic của `M-SQL-FOUNDATION` đã có dữ liệu (ACTIVE): `T-SQL-QUERY` (SELECT/WHERE/ORDER BY, 3 KU), `T-SQL-JOIN` (3 KU), `T-SQL-AGGREGATE` (hàm gộp, GROUP BY, HAVING — 3 KU), `T-SQL-DML` (INSERT, UPDATE/DELETE, RETURNING, UPSERT — 4 KU), `T-SQL-CONSTRAINT` (3 KU), `T-SQL-TXN` (Transactions, 5 KU).
- `T-SQL-AGGREGATE` được thêm khi mở rộng; ID topic cũ giữ nguyên.
- Không tạo topic hay subtopic giả để đạt chỉ tiêu "500+ topics". Topic chỉ được thêm khi có nguồn đã kiểm tra.

## Quy ước ID

| Loại | Mẫu | Ví dụ |
|---|---|---|
| Domain | `D-<CODE>` | `D-DATA` |
| Subject | `S-<DOMAIN>-<SLUG>` | `S-DATA-SQL` |
| Module / Topic | `M-<SLUG>` / `T-<SUBJECT>-<SLUG>` | `M-SQL-FOUNDATION`, `T-SQL-TXN` |
| Knowledge unit | `KU-<SUBJ>-<TOPIC>-NNN` | `KU-SQL-TXN-004` |
| Claim / LO | `CL-…-NNN-NN` / `LO-…-NNN-NN` | `CL-SQL-TXN-004-05` |
| Evidence / Test / Relation | `EV-NNNN` / `TC-NNNN` / `REL-NNNN` | `EV-0012` |
| Question / Exercise / Example | `Q-<TOPIC>-NNNN` / `EX-<TOPIC>-NNN` / `EXM-<TOPIC>-NNN` | `Q-SQLTXN-0019` |

Định dạng ID được kiểm bằng regex trong `knowledge/lib/schema.ts` (`ID`). ID đã phát hành thì không được dùng lại cho nội dung khác.
