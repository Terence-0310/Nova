# 10 — Technical Test Report

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.4, checksum `e4cb68ab83edd6ce…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Chạy bằng `npm run kb:test` trên PostgreSQL sandbox (`nova_kb_sandbox`, schema tạm cho từng test, hai phiên psql thật cho test isolation) và SQLite `:memory:`.

- Test case: 59 · đã chạy: 59 · PASS 59 · FAIL 0 · ENVIRONMENT_UNAVAILABLE 0
- Engine: postgresql 18.6, sqlite 3.53.4
- Đối chứng âm (`knowledge/tests/negative-controls/negative.jsonl`, chạy bằng `npm run kb:test -- --file …`): 5 test cố tình sai — phải FAIL cả 5 để chứng minh bộ chạy phát hiện được kết quả sai, kể cả trường hợp bị khóa chờ (timeout).
- Unit test (vitest): `tests/unit/knowledge.test.ts` — xem `npm test`.

| Test | Engine | Mô tả | Kết quả | Chạy lúc | Chi tiết |
|---|---|---|---|---|---|
| `TC-0001` | postgresql 18.6 | BEGIN…COMMIT: cả hai UPDATE cùng được ghi nhận | PASS | 2026-12-16 06:52:11 | — |
| `TC-0002` | postgresql 18.6 | ROLLBACK thay cho COMMIT hủy mọi thay đổi từ BEGIN | PASS | 2026-12-16 06:52:12 | — |
| `TC-0003` | postgresql 18.6 | Autocommit: không có BEGIN thì mỗi câu lệnh tự commit; ROLLBACK sau đó không hoàn tác được | PASS | 2026-12-16 06:52:12 | — |
| `TC-0004` | postgresql 18.6 | Atomicity: một lệnh lỗi giữa transaction → COMMIT không ghi phần nào | PASS | 2026-12-16 06:52:13 | — |
| `TC-0005` | postgresql 18.6 | Consistency: vi phạm ràng buộc (deferred) chưa giải quyết lúc COMMIT → transaction bị rollback | PASS | 2026-12-16 06:52:14 | — |
| `TC-0006` | postgresql 18.6 | Isolation: phiên khác không thấy dữ liệu chưa commit; thấy sau khi commit | PASS | 2026-12-16 06:52:14 | — |
| `TC-0007` | postgresql 18.6 | Sequence/serial không bị rollback khi transaction hủy | PASS | 2026-12-16 06:52:15 | — |
| `TC-0008` | postgresql 18.6 | SAVEPOINT + ROLLBACK TO: chỉ hủy phần sau savepoint (còn đơn 101 và 103) | PASS | 2026-12-16 06:52:16 | — |
| `TC-0009` | postgresql 18.6 | SAVEPOINT ngoài transaction block bị báo lỗi | PASS | 2026-12-16 06:52:16 | — |
| `TC-0010` | postgresql 18.6 | Sau ROLLBACK TO, savepoint vẫn còn → rollback về nó được nhiều lần | PASS | 2026-12-16 06:52:17 | — |
| `TC-0011` | postgresql 18.6 | Transaction bị lỗi vào trạng thái aborted; ROLLBACK TO savepoint giúp lấy lại quyền điều khiển | PASS | 2026-12-16 06:52:18 | — |
| `TC-0012` | postgresql 18.6 | PostgreSQL giữ savepoint cũ cùng tên (khác chuẩn SQL) | PASS | 2026-12-16 06:52:18 | — |
| `TC-0013` | postgresql 18.6 | READ UNCOMMITTED trong PostgreSQL không cho dirty read (hành xử như READ COMMITTED) | PASS | 2026-12-16 06:52:19 | — |
| `TC-0014` | postgresql 18.6 | Mức isolation mặc định (cấu hình mặc định của cụm) là read committed | PASS | 2026-12-16 06:52:20 | — |
| `TC-0015` | postgresql 18.6 | READ COMMITTED: hai SELECT trong cùng transaction có thể thấy dữ liệu khác nhau | PASS | 2026-12-16 06:52:20 | — |
| `TC-0016` | postgresql 18.6 | REPEATABLE READ: các SELECT trong cùng transaction thấy cùng dữ liệu | PASS | 2026-12-16 06:52:21 | — |
| `TC-0017` | postgresql 18.6 | REPEATABLE READ: cập nhật dòng đã bị transaction khác sửa và commit → serialization failure | PASS | 2026-12-16 06:52:22 | — |
| `TC-0018` | postgresql 18.6 | Không đổi được isolation level sau câu truy vấn đầu tiên | PASS | 2026-12-16 06:52:22 | — |
| `TC-0019` | postgresql 18.6 | REPEATABLE READ của PostgreSQL không cho phantom read | PASS | 2026-12-16 06:52:23 | — |
| `TC-0020` | sqlite 3.53.4 | SQLite: BEGIN bên trong transaction đang mở bị báo lỗi (không lồng nhau) | PASS | 2026-12-16 06:52:24 | — |
| `TC-0021` | sqlite 3.53.4 | SQLite (ON CONFLICT mặc định ABORT): lỗi ràng buộc chỉ hủy câu lệnh hiện tại, transaction vẫn tiếp tục | PASS | 2026-12-16 06:52:24 | — |
| `TC-0022` | sqlite 3.53.4 | SQLite: SAVEPOINT lồng nhau; ROLLBACK TO savepoint trong rồi RELEASE savepoint ngoài | PASS | 2026-12-16 06:52:24 | — |
| `TC-0023` | sqlite 3.53.4 | SQLite: lệnh ghi không có BEGIN tự commit (transaction tự động) | PASS | 2026-12-16 06:52:24 | — |
| `TC-0024` | postgresql 18.6 | EX-SQLTXN-001: lời giải chuyển tiền thành công | PASS | 2026-12-16 06:52:25 | — |
| `TC-0025` | postgresql 18.6 | EX-SQLTXN-001: chuyển quá số dư → CHECK chặn, không tài khoản nào thay đổi | PASS | 2026-12-16 06:52:25 | — |
| `TC-0026` | postgresql 18.6 | EX-SQLTXN-002: nhập lô, bỏ qua bản ghi lỗi bằng savepoint | PASS | 2026-12-16 06:52:26 | — |
| `TC-0027` | postgresql 18.6 | EX-SQLTXN-003: hai phiên — chứng minh không có dirty read | PASS | 2026-12-16 06:52:27 | — |
| `TC-0028` | sqlite 3.53.4 | EX-SQLTXN-004: SQLite — so sánh với PostgreSQL khi lỗi ràng buộc | PASS | 2026-12-16 06:52:27 | — |
| `TC-0029` | postgresql 18.6 | START TRANSACTION, BEGIN WORK và BEGIN TRANSACTION mở transaction giống BEGIN | PASS | 2026-12-16 06:52:27 | — |
| `TC-0030` | postgresql 18.6 | Bí danh cột (AS) không dùng được trong WHERE nhưng dùng được trong ORDER BY | PASS | 2026-12-16 06:52:28 | — |
| `TC-0031` | postgresql 18.6 | So sánh với NULL bằng = cho kết quả NULL; dùng IS NULL để lọc | PASS | 2026-12-16 06:52:29 | — |
| `TC-0032` | sqlite 3.53.4 | SQLite: WHERE price = NULL không trả hàng nào; IS NULL thì có | PASS | 2026-12-16 06:52:29 | — |
| `TC-0033` | postgresql 18.6 | Hàng có giá NULL bị loại bởi cả điều kiện và phủ định của nó (WHERE chỉ giữ TRUE) | PASS | 2026-12-16 06:52:29 | — |
| `TC-0034` | sqlite 3.53.4 | SQLite: WHERE chỉ giữ hàng có điều kiện TRUE (NULL bị loại ở cả hai phía) | PASS | 2026-12-16 06:52:30 | — |
| `TC-0035` | postgresql 18.6 | PostgreSQL: NULL đứng cuối khi ASC, đứng đầu khi DESC; đổi được bằng NULLS FIRST | PASS | 2026-12-16 06:52:30 | — |
| `TC-0036` | sqlite 3.53.4 | SQLite: NULL đứng đầu khi ASC; đổi được bằng NULLS LAST | PASS | 2026-12-16 06:52:31 | — |
| `TC-0040` | postgresql 18.6 | INNER JOIN chỉ giữ các cặp hàng thỏa điều kiện nối | PASS | 2026-12-16 06:52:31 | — |
| `TC-0041` | postgresql 18.6 | LEFT JOIN giữ mọi hàng bảng trái; cột bảng phải là NULL khi không khớp | PASS | 2026-12-16 06:52:31 | — |
| `TC-0042` | postgresql 18.6 | RIGHT JOIN giữ mọi hàng bảng phải; FULL JOIN giữ hàng không khớp của cả hai bên | PASS | 2026-12-16 06:52:32 | — |
| `TC-0043` | postgresql 18.6 | LEFT JOIN: điều kiện đặt trong ON khác điều kiện đặt trong WHERE | PASS | 2026-12-16 06:52:32 | — |
| `TC-0044` | sqlite 3.53.4 | SQLite: LEFT JOIN — điều kiện trong ON khác trong WHERE | PASS | 2026-12-16 06:52:33 | — |
| `TC-0045` | postgresql 18.6 | CROSS JOIN (và FROM a, b) tạo N × M hàng | PASS | 2026-12-16 06:52:33 | — |
| `TC-0046` | sqlite 3.53.4 | SQLite: RIGHT JOIN và FULL JOIN | PASS | 2026-12-16 06:52:34 | — |
| `TC-0047` | postgresql 18.6 | Cột trùng tên ở hai bảng phải ghi rõ bảng, nếu không sẽ lỗi mơ hồ | PASS | 2026-12-16 06:52:34 | — |
| `TC-0050` | postgresql 18.6 | CHECK được thỏa khi biểu thức cho NULL: NULL lọt qua CHECK (price > 0) | PASS | 2026-12-16 06:52:34 | — |
| `TC-0051` | sqlite 3.53.4 | SQLite: CHECK cho NULL không bị coi là vi phạm | PASS | 2026-12-16 06:52:35 | — |
| `TC-0052` | postgresql 18.6 | NOT NULL chặn giá trị NULL | PASS | 2026-12-16 06:52:35 | — |
| `TC-0053` | postgresql 18.6 | UNIQUE mặc định cho phép nhiều NULL; NULLS NOT DISTINCT thì không | PASS | 2026-12-16 06:52:36 | — |
| `TC-0054` | postgresql 18.6 | PRIMARY KEY tự kéo theo NOT NULL | PASS | 2026-12-16 06:52:36 | — |
| `TC-0055` | sqlite 3.53.4 | SQLite: cột PRIMARY KEY kiểu TEXT (không NOT NULL) chấp nhận NULL — khác chuẩn SQL | PASS | 2026-12-16 06:52:37 | — |
| `TC-0056` | sqlite 3.53.4 | SQLite: khóa ngoại không được kiểm tra nếu chưa bật PRAGMA foreign_keys | PASS | 2026-12-16 06:52:37 | — |
| `TC-0057` | postgresql 18.6 | Mặc định (NO ACTION) xóa hàng cha đang được tham chiếu bị lỗi; ON DELETE CASCADE xóa luôn hàng con | PASS | 2026-12-16 06:52:38 | — |
| `TC-0058` | postgresql 18.6 | ON DELETE SET NULL đặt cột khóa ngoại của hàng con về NULL | PASS | 2026-12-16 06:52:38 | — |
| `TC-0059` | postgresql 18.6 | Khóa ngoại phải tham chiếu tới cột là khóa chính hoặc có ràng buộc UNIQUE | PASS | 2026-12-16 06:52:39 | — |
| `TC-0060` | sqlite 3.53.4 | SQLite: UNIQUE coi các NULL là khác nhau (cho phép nhiều NULL) | PASS | 2026-12-16 06:52:39 | — |
| `TC-0061` | postgresql 18.6 | Bài tập EX-SQLQUERY-001: lọc giá dưới 10 hoặc chưa có giá (xử lý NULL đúng) | PASS | 2026-12-16 06:52:39 | — |
| `TC-0062` | postgresql 18.6 | Bài tập EX-SQLJOIN-001: tìm khách chưa có đơn bằng LEFT JOIN … IS NULL | PASS | 2026-12-16 06:52:40 | — |
| `TC-0063` | sqlite 3.53.4 | Bài tập EX-SQLJOIN-001 trên SQLite: khách chưa có đơn | PASS | 2026-12-16 06:52:40 | — |
| `TC-0064` | postgresql 18.6 | Bài tập EX-SQLCONSTR-001: bảng điểm với PRIMARY KEY, NOT NULL, CHECK và FOREIGN KEY | PASS | 2026-12-16 06:52:41 | — |
