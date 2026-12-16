# 02 — Source Registry

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.8, checksum `1d0cbd3fa890ebb3…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Tệp dữ liệu: `knowledge/catalog/sources.jsonl` (một nguồn một dòng; schema `SourceRecord` trong `knowledge/lib/schema.ts`). Nhật ký tải: `knowledge/catalog/fetch-log.jsonl`.

## Tổng quan

- Tổng nguồn: **44**
- CONTENT_INSPECTED: 4
- METADATA_VERIFIED: 1
- EVIDENCE_EXTRACTED: 35
- ACCESSIBLE: 4

Ý nghĩa trạng thái: DISCOVERED (mới tìm thấy) · METADATA_VERIFIED (đã kiểm metadata, chưa đọc nội dung) · ACCESSIBLE (pipeline đã tải được) · CONTENT_INSPECTED (người/agent đã đọc nội dung) · EVIDENCE_EXTRACTED (đã trích bằng chứng và máy xác nhận trích đoạn có trong snapshot).

## Danh sách

| ID | Tài liệu | Nhà xuất bản | Loại | Thẩm quyền | Phiên bản | Truy cập | Giấy phép | Tải lúc |
|---|---|---|---|---|---|---|---|---|
| `SRC-POSTGRESQL-LEGALNOTICE` | [PostgreSQL Documentation — Legal Notice](https://www.postgresql.org/docs/18/legalnotice.html) | PostgreSQL Global Development Group | LEGAL_NOTICE | A_PRIMARY | PostgreSQL 18 | CONTENT_INSPECTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-COPYRIGHT` | [SQLite Copyright](https://www.sqlite.org/copyright.html) | SQLite Consortium / Hwaci | LEGAL_NOTICE | A_PRIMARY | SQLite 3 | CONTENT_INSPECTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-ACM-CS2023-HOME` | [CS2023: ACM/IEEE-CS/AAAI Computer Science Curricula (website)](https://csed.acm.org/) | ACM / IEEE-CS / AAAI | CURRICULUM_FRAMEWORK | A_PRIMARY | — | CONTENT_INSPECTED | UNKNOWN_LICENSE | 2026-12-16 |
| `SRC-ACM-CS2023-KNOWLEDGE-AREAS` | [CS2023 — Curricular Content: Knowledge Areas](https://csed.acm.org/knowledge-areas) | ACM / IEEE-CS / AAAI | CURRICULUM_FRAMEWORK | A_PRIMARY | CS2023 | CONTENT_INSPECTED | UNKNOWN_LICENSE | 2026-12-16 |
| `SRC-ACM-CS2023-REPORT` | [Computer Science Curricula 2023 (CS2023 final report)](https://dl.acm.org/doi/book/10.1145/3664191) | Association for Computing Machinery | CURRICULUM_FRAMEWORK | A_PRIMARY | CS2023 | METADATA_VERIFIED | UNKNOWN_LICENSE | — |
| `SRC-POSTGRESQL-TUTORIAL-TRANSACTIONS` | [PostgreSQL Documentation — Transactions (Tutorial)](https://www.postgresql.org/docs/18/tutorial-transactions.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-BEGIN` | [PostgreSQL Documentation — BEGIN](https://www.postgresql.org/docs/18/sql-begin.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-COMMIT` | [PostgreSQL Documentation — COMMIT](https://www.postgresql.org/docs/18/sql-commit.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-ROLLBACK` | [PostgreSQL Documentation — ROLLBACK](https://www.postgresql.org/docs/18/sql-rollback.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-SAVEPOINT` | [PostgreSQL Documentation — SAVEPOINT](https://www.postgresql.org/docs/18/sql-savepoint.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-TRANSACTION-ISO` | [PostgreSQL Documentation — Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-SET-TRANSACTION` | [PostgreSQL Documentation — SET TRANSACTION](https://www.postgresql.org/docs/18/sql-set-transaction.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-GLOSSARY` | [PostgreSQL Documentation — Glossary](https://www.postgresql.org/docs/18/glossary.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-TRANSACTION` | [SQLite — Transaction (SQL language)](https://www.sqlite.org/lang_transaction.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-ISOLATION` | [SQLite — Isolation In SQLite](https://www.sqlite.org/isolation.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-SAVEPOINT` | [SQLite — SAVEPOINT (SQL language)](https://www.sqlite.org/lang_savepoint.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-CONFLICT` | [SQLite — The ON CONFLICT Clause](https://www.sqlite.org/lang_conflict.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-TUTORIAL-SELECT` | [PostgreSQL Documentation — Querying a Table (Tutorial)](https://www.postgresql.org/docs/18/tutorial-select.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | ACCESSIBLE | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-TUTORIAL-JOIN` | [PostgreSQL Documentation — Joins Between Tables (Tutorial)](https://www.postgresql.org/docs/18/tutorial-join.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-QUERIES-TABLE-EXPRESSIONS` | [PostgreSQL Documentation — Table Expressions](https://www.postgresql.org/docs/18/queries-table-expressions.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-QUERIES-SELECT-LISTS` | [PostgreSQL Documentation — Select Lists](https://www.postgresql.org/docs/18/queries-select-lists.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | ACCESSIBLE | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-QUERIES-ORDER` | [PostgreSQL Documentation — Sorting Rows (ORDER BY)](https://www.postgresql.org/docs/18/queries-order.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-QUERIES-LIMIT` | [PostgreSQL Documentation — LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-FUNCTIONS-COMPARISON` | [PostgreSQL Documentation — Comparison Functions and Operators](https://www.postgresql.org/docs/18/functions-comparison.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-DDL-CONSTRAINTS` | [PostgreSQL Documentation — Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-SELECT` | [PostgreSQL Documentation — SELECT](https://www.postgresql.org/docs/18/sql-select.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-SELECT` | [SQLite — SELECT (SQL language)](https://www.sqlite.org/lang_select.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-CREATETABLE` | [SQLite — CREATE TABLE (SQL language)](https://www.sqlite.org/lang_createtable.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-FOREIGNKEYS` | [SQLite Foreign Key Support](https://www.sqlite.org/foreignkeys.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-DML-INSERT` | [PostgreSQL Documentation — Inserting Data](https://www.postgresql.org/docs/18/dml-insert.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-DML-UPDATE` | [PostgreSQL Documentation — Updating Data](https://www.postgresql.org/docs/18/dml-update.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-DML-DELETE` | [PostgreSQL Documentation — Deleting Data](https://www.postgresql.org/docs/18/dml-delete.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-DML-RETURNING` | [PostgreSQL Documentation — Returning Data from Modified Rows](https://www.postgresql.org/docs/18/dml-returning.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-INSERT` | [PostgreSQL Documentation — INSERT](https://www.postgresql.org/docs/18/sql-insert.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-UPDATE` | [PostgreSQL Documentation — UPDATE](https://www.postgresql.org/docs/18/sql-update.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | ACCESSIBLE | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-SQL-DELETE` | [PostgreSQL Documentation — DELETE](https://www.postgresql.org/docs/18/sql-delete.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | ACCESSIBLE | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-TUTORIAL-AGG` | [PostgreSQL Documentation — Aggregate Functions (tutorial)](https://www.postgresql.org/docs/18/tutorial-agg.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-POSTGRESQL-FUNCTIONS-AGGREGATE` | [PostgreSQL Documentation — Aggregate Functions](https://www.postgresql.org/docs/18/functions-aggregate.html) | PostgreSQL Global Development Group | OFFICIAL_DOCS | A_PRIMARY | PostgreSQL 18 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-INSERT` | [SQLite — INSERT](https://www.sqlite.org/lang_insert.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-UPSERT` | [SQLite — UPSERT](https://www.sqlite.org/lang_upsert.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-RETURNING` | [SQLite — RETURNING](https://www.sqlite.org/lang_returning.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-UPDATE` | [SQLite — UPDATE](https://www.sqlite.org/lang_update.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-DELETE` | [SQLite — DELETE](https://www.sqlite.org/lang_delete.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |
| `SRC-SQLITE-LANG-AGGFUNC` | [SQLite — Built-in Aggregate Functions](https://www.sqlite.org/lang_aggfunc.html) | SQLite Consortium / Hwaci | OFFICIAL_DOCS | A_PRIMARY | SQLite 3 | EVIDENCE_EXTRACTED | COMMERCIAL_REUSE_ALLOWED | 2026-12-16 |

## Ghi chú xác minh

- `SRC-POSTGRESQL-LEGALNOTICE`: Đã đọc bản /docs/current/ (PostgreSQL 19) ngày 2026-12-16; ghim lại bản 18 để khớp môi trường kiểm thử (PostgreSQL 18.6).
- `SRC-ACM-CS2023-HOME`: Trang chủ liệt kê báo cáo cuối được ACM (2024-01-18), IEEE-CS (2024-01-22), AAAI (2024-02-22) thông qua; liên kết DOI 10.1145/3664191. Chưa tìm thấy điều khoản giấy phép trên trang → chỉ dùng tên/mã Knowledge Area để đối chiếu taxonomy. Đã đọc một lần (2026-12-16) để lấy danh sách/mã 17 Knowledge Areas (dữ kiện, không sao chép diễn đạt); giấy phép chưa rõ → không tải tiếp, không lưu toàn văn.
- `SRC-ACM-CS2023-KNOWLEDGE-AREAS`: Liên kết từ trang chủ csed.acm.org. Đã đọc một lần (2026-12-16) để lấy danh sách/mã 17 Knowledge Areas (dữ kiện, không sao chép diễn đạt); giấy phép chưa rõ → không tải tiếp, không lưu toàn văn.
- `SRC-ACM-CS2023-REPORT`: DOI lấy từ liên kết trên trang chủ chính thức csed.acm.org (SRC-ACM-CS2023-HOME). Chưa tải toàn văn; giấy phép chưa xác minh.
