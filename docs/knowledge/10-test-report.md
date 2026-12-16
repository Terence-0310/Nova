# 10 — Technical Test Report

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.2, checksum `1fc73947e5cf92e5…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Chạy bằng `npm run kb:test` trên PostgreSQL sandbox (`nova_kb_sandbox`, schema tạm cho từng test, hai phiên psql thật cho test isolation) và SQLite `:memory:`.

- Test case: 29 · đã chạy: 29 · PASS 29 · FAIL 0 · ENVIRONMENT_UNAVAILABLE 0
- Engine: postgresql 18.6, sqlite 3.53.4
- Đối chứng âm (`knowledge/tests/negative-controls/negative.jsonl`, chạy bằng `npm run kb:test -- --file …`): 5 test cố tình sai — phải FAIL cả 5 để chứng minh bộ chạy phát hiện được kết quả sai, kể cả trường hợp bị khóa chờ (timeout).
- Unit test (vitest): `tests/unit/knowledge.test.ts` — xem `npm test`.

| Test | Engine | Mô tả | Kết quả | Chạy lúc | Chi tiết |
|---|---|---|---|---|---|
| `TC-0001` | postgresql 18.6 | BEGIN…COMMIT: cả hai UPDATE cùng được ghi nhận | PASS | 2026-12-16 06:40:00 | — |
| `TC-0002` | postgresql 18.6 | ROLLBACK thay cho COMMIT hủy mọi thay đổi từ BEGIN | PASS | 2026-12-16 06:40:01 | — |
| `TC-0003` | postgresql 18.6 | Autocommit: không có BEGIN thì mỗi câu lệnh tự commit; ROLLBACK sau đó không hoàn tác được | PASS | 2026-12-16 06:40:02 | — |
| `TC-0004` | postgresql 18.6 | Atomicity: một lệnh lỗi giữa transaction → COMMIT không ghi phần nào | PASS | 2026-12-16 06:40:02 | — |
| `TC-0005` | postgresql 18.6 | Consistency: vi phạm ràng buộc (deferred) chưa giải quyết lúc COMMIT → transaction bị rollback | PASS | 2026-12-16 06:40:03 | — |
| `TC-0006` | postgresql 18.6 | Isolation: phiên khác không thấy dữ liệu chưa commit; thấy sau khi commit | PASS | 2026-12-16 06:40:03 | — |
| `TC-0007` | postgresql 18.6 | Sequence/serial không bị rollback khi transaction hủy | PASS | 2026-12-16 06:40:04 | — |
| `TC-0008` | postgresql 18.6 | SAVEPOINT + ROLLBACK TO: chỉ hủy phần sau savepoint (còn đơn 101 và 103) | PASS | 2026-12-16 06:40:05 | — |
| `TC-0009` | postgresql 18.6 | SAVEPOINT ngoài transaction block bị báo lỗi | PASS | 2026-12-16 06:40:05 | — |
| `TC-0010` | postgresql 18.6 | Sau ROLLBACK TO, savepoint vẫn còn → rollback về nó được nhiều lần | PASS | 2026-12-16 06:40:06 | — |
| `TC-0011` | postgresql 18.6 | Transaction bị lỗi vào trạng thái aborted; ROLLBACK TO savepoint giúp lấy lại quyền điều khiển | PASS | 2026-12-16 06:40:06 | — |
| `TC-0012` | postgresql 18.6 | PostgreSQL giữ savepoint cũ cùng tên (khác chuẩn SQL) | PASS | 2026-12-16 06:40:07 | — |
| `TC-0013` | postgresql 18.6 | READ UNCOMMITTED trong PostgreSQL không cho dirty read (hành xử như READ COMMITTED) | PASS | 2026-12-16 06:40:08 | — |
| `TC-0014` | postgresql 18.6 | Mức isolation mặc định (cấu hình mặc định của cụm) là read committed | PASS | 2026-12-16 06:40:08 | — |
| `TC-0015` | postgresql 18.6 | READ COMMITTED: hai SELECT trong cùng transaction có thể thấy dữ liệu khác nhau | PASS | 2026-12-16 06:40:09 | — |
| `TC-0016` | postgresql 18.6 | REPEATABLE READ: các SELECT trong cùng transaction thấy cùng dữ liệu | PASS | 2026-12-16 06:40:10 | — |
| `TC-0017` | postgresql 18.6 | REPEATABLE READ: cập nhật dòng đã bị transaction khác sửa và commit → serialization failure | PASS | 2026-12-16 06:40:10 | — |
| `TC-0018` | postgresql 18.6 | Không đổi được isolation level sau câu truy vấn đầu tiên | PASS | 2026-12-16 06:40:11 | — |
| `TC-0019` | postgresql 18.6 | REPEATABLE READ của PostgreSQL không cho phantom read | PASS | 2026-12-16 06:40:12 | — |
| `TC-0020` | sqlite 3.53.4 | SQLite: BEGIN bên trong transaction đang mở bị báo lỗi (không lồng nhau) | PASS | 2026-12-16 06:40:12 | — |
| `TC-0021` | sqlite 3.53.4 | SQLite (ON CONFLICT mặc định ABORT): lỗi ràng buộc chỉ hủy câu lệnh hiện tại, transaction vẫn tiếp tục | PASS | 2026-12-16 06:40:13 | — |
| `TC-0022` | sqlite 3.53.4 | SQLite: SAVEPOINT lồng nhau; ROLLBACK TO savepoint trong rồi RELEASE savepoint ngoài | PASS | 2026-12-16 06:40:13 | — |
| `TC-0023` | sqlite 3.53.4 | SQLite: lệnh ghi không có BEGIN tự commit (transaction tự động) | PASS | 2026-12-16 06:40:13 | — |
| `TC-0024` | postgresql 18.6 | EX-SQLTXN-001: lời giải chuyển tiền thành công | PASS | 2026-12-16 06:40:13 | — |
| `TC-0025` | postgresql 18.6 | EX-SQLTXN-001: chuyển quá số dư → CHECK chặn, không tài khoản nào thay đổi | PASS | 2026-12-16 06:40:14 | — |
| `TC-0026` | postgresql 18.6 | EX-SQLTXN-002: nhập lô, bỏ qua bản ghi lỗi bằng savepoint | PASS | 2026-12-16 06:40:15 | — |
| `TC-0027` | postgresql 18.6 | EX-SQLTXN-003: hai phiên — chứng minh không có dirty read | PASS | 2026-12-16 06:40:15 | — |
| `TC-0028` | sqlite 3.53.4 | EX-SQLTXN-004: SQLite — so sánh với PostgreSQL khi lỗi ràng buộc | PASS | 2026-12-16 06:40:16 | — |
| `TC-0029` | postgresql 18.6 | START TRANSACTION, BEGIN WORK và BEGIN TRANSACTION mở transaction giống BEGIN | PASS | 2026-12-16 06:40:16 | — |
