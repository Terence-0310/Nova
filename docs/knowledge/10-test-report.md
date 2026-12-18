# 10 — Technical Test Report

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.14, checksum `62d22aedebbabc48…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Chạy bằng `npm run kb:test` trên PostgreSQL sandbox (`nova_kb_sandbox`, schema tạm cho từng test, hai phiên psql thật cho test isolation) và SQLite `:memory:`.

- Test case: 125 · đã chạy: 125 · PASS 125 · FAIL 0 · ENVIRONMENT_UNAVAILABLE 0
- Engine: postgresql 18.6, sqlite 3.53.4
- Đối chứng âm (`knowledge/tests/negative-controls/negative.jsonl`, chạy bằng `npm run kb:test -- --file …`): 5 test cố tình sai — phải FAIL cả 5 để chứng minh bộ chạy phát hiện được kết quả sai, kể cả trường hợp bị khóa chờ (timeout).
- Unit test (vitest): `tests/unit/knowledge.test.ts` — xem `npm test`.

| Test | Engine | Mô tả | Kết quả | Chạy lúc | Chi tiết |
|---|---|---|---|---|---|
| `TC-0001` | postgresql 18.6 | BEGIN…COMMIT: cả hai UPDATE cùng được ghi nhận | PASS | 2026-12-18 09:36:12 | — |
| `TC-0002` | postgresql 18.6 | ROLLBACK thay cho COMMIT hủy mọi thay đổi từ BEGIN | PASS | 2026-12-18 09:36:13 | — |
| `TC-0003` | postgresql 18.6 | Autocommit: không có BEGIN thì mỗi câu lệnh tự commit; ROLLBACK sau đó không hoàn tác được | PASS | 2026-12-18 09:36:13 | — |
| `TC-0004` | postgresql 18.6 | Atomicity: một lệnh lỗi giữa transaction → COMMIT không ghi phần nào | PASS | 2026-12-18 09:36:14 | — |
| `TC-0005` | postgresql 18.6 | Consistency: vi phạm ràng buộc (deferred) chưa giải quyết lúc COMMIT → transaction bị rollback | PASS | 2026-12-18 09:36:15 | — |
| `TC-0006` | postgresql 18.6 | Isolation: phiên khác không thấy dữ liệu chưa commit; thấy sau khi commit | PASS | 2026-12-18 09:36:15 | — |
| `TC-0007` | postgresql 18.6 | Sequence/serial không bị rollback khi transaction hủy | PASS | 2026-12-18 09:36:16 | — |
| `TC-0008` | postgresql 18.6 | SAVEPOINT + ROLLBACK TO: chỉ hủy phần sau savepoint (còn đơn 101 và 103) | PASS | 2026-12-18 09:36:16 | — |
| `TC-0009` | postgresql 18.6 | SAVEPOINT ngoài transaction block bị báo lỗi | PASS | 2026-12-18 09:36:17 | — |
| `TC-0010` | postgresql 18.6 | Sau ROLLBACK TO, savepoint vẫn còn → rollback về nó được nhiều lần | PASS | 2026-12-18 09:36:18 | — |
| `TC-0011` | postgresql 18.6 | Transaction bị lỗi vào trạng thái aborted; ROLLBACK TO savepoint giúp lấy lại quyền điều khiển | PASS | 2026-12-18 09:36:18 | — |
| `TC-0012` | postgresql 18.6 | PostgreSQL giữ savepoint cũ cùng tên (khác chuẩn SQL) | PASS | 2026-12-18 09:36:19 | — |
| `TC-0013` | postgresql 18.6 | READ UNCOMMITTED trong PostgreSQL không cho dirty read (hành xử như READ COMMITTED) | PASS | 2026-12-18 09:36:19 | — |
| `TC-0014` | postgresql 18.6 | Mức isolation mặc định (cấu hình mặc định của cụm) là read committed | PASS | 2026-12-18 09:36:20 | — |
| `TC-0015` | postgresql 18.6 | READ COMMITTED: hai SELECT trong cùng transaction có thể thấy dữ liệu khác nhau | PASS | 2026-12-18 09:36:20 | — |
| `TC-0016` | postgresql 18.6 | REPEATABLE READ: các SELECT trong cùng transaction thấy cùng dữ liệu | PASS | 2026-12-18 09:36:21 | — |
| `TC-0017` | postgresql 18.6 | REPEATABLE READ: cập nhật dòng đã bị transaction khác sửa và commit → serialization failure | PASS | 2026-12-18 09:36:22 | — |
| `TC-0018` | postgresql 18.6 | Không đổi được isolation level sau câu truy vấn đầu tiên | PASS | 2026-12-18 09:36:22 | — |
| `TC-0019` | postgresql 18.6 | REPEATABLE READ của PostgreSQL không cho phantom read | PASS | 2026-12-18 09:36:23 | — |
| `TC-0020` | sqlite 3.53.4 | SQLite: BEGIN bên trong transaction đang mở bị báo lỗi (không lồng nhau) | PASS | 2026-12-18 09:36:24 | — |
| `TC-0021` | sqlite 3.53.4 | SQLite (ON CONFLICT mặc định ABORT): lỗi ràng buộc chỉ hủy câu lệnh hiện tại, transaction vẫn tiếp tục | PASS | 2026-12-18 09:36:24 | — |
| `TC-0022` | sqlite 3.53.4 | SQLite: SAVEPOINT lồng nhau; ROLLBACK TO savepoint trong rồi RELEASE savepoint ngoài | PASS | 2026-12-18 09:36:24 | — |
| `TC-0023` | sqlite 3.53.4 | SQLite: lệnh ghi không có BEGIN tự commit (transaction tự động) | PASS | 2026-12-18 09:36:25 | — |
| `TC-0024` | postgresql 18.6 | EX-SQLTXN-001: lời giải chuyển tiền thành công | PASS | 2026-12-18 09:36:25 | — |
| `TC-0025` | postgresql 18.6 | EX-SQLTXN-001: chuyển quá số dư → CHECK chặn, không tài khoản nào thay đổi | PASS | 2026-12-18 09:36:25 | — |
| `TC-0026` | postgresql 18.6 | EX-SQLTXN-002: nhập lô, bỏ qua bản ghi lỗi bằng savepoint | PASS | 2026-12-18 09:36:26 | — |
| `TC-0027` | postgresql 18.6 | EX-SQLTXN-003: hai phiên — chứng minh không có dirty read | PASS | 2026-12-18 09:36:27 | — |
| `TC-0028` | sqlite 3.53.4 | EX-SQLTXN-004: SQLite — so sánh với PostgreSQL khi lỗi ràng buộc | PASS | 2026-12-18 09:36:27 | — |
| `TC-0029` | postgresql 18.6 | START TRANSACTION, BEGIN WORK và BEGIN TRANSACTION mở transaction giống BEGIN | PASS | 2026-12-18 09:36:28 | — |
| `TC-0030` | postgresql 18.6 | Bí danh cột (AS) không dùng được trong WHERE nhưng dùng được trong ORDER BY | PASS | 2026-12-18 09:36:28 | — |
| `TC-0031` | postgresql 18.6 | So sánh với NULL bằng = cho kết quả NULL; dùng IS NULL để lọc | PASS | 2026-12-18 09:36:29 | — |
| `TC-0032` | sqlite 3.53.4 | SQLite: WHERE price = NULL không trả hàng nào; IS NULL thì có | PASS | 2026-12-18 09:36:30 | — |
| `TC-0033` | postgresql 18.6 | Hàng có giá NULL bị loại bởi cả điều kiện và phủ định của nó (WHERE chỉ giữ TRUE) | PASS | 2026-12-18 09:36:30 | — |
| `TC-0034` | sqlite 3.53.4 | SQLite: WHERE chỉ giữ hàng có điều kiện TRUE (NULL bị loại ở cả hai phía) | PASS | 2026-12-18 09:36:31 | — |
| `TC-0035` | postgresql 18.6 | PostgreSQL: NULL đứng cuối khi ASC, đứng đầu khi DESC; đổi được bằng NULLS FIRST | PASS | 2026-12-18 09:36:31 | — |
| `TC-0036` | sqlite 3.53.4 | SQLite: NULL đứng đầu khi ASC; đổi được bằng NULLS LAST | PASS | 2026-12-18 09:36:32 | — |
| `TC-0040` | postgresql 18.6 | INNER JOIN chỉ giữ các cặp hàng thỏa điều kiện nối | PASS | 2026-12-18 09:36:32 | — |
| `TC-0041` | postgresql 18.6 | LEFT JOIN giữ mọi hàng bảng trái; cột bảng phải là NULL khi không khớp | PASS | 2026-12-18 09:36:32 | — |
| `TC-0042` | postgresql 18.6 | RIGHT JOIN giữ mọi hàng bảng phải; FULL JOIN giữ hàng không khớp của cả hai bên | PASS | 2026-12-18 09:36:33 | — |
| `TC-0043` | postgresql 18.6 | LEFT JOIN: điều kiện đặt trong ON khác điều kiện đặt trong WHERE | PASS | 2026-12-18 09:36:34 | — |
| `TC-0044` | sqlite 3.53.4 | SQLite: LEFT JOIN — điều kiện trong ON khác trong WHERE | PASS | 2026-12-18 09:36:34 | — |
| `TC-0045` | postgresql 18.6 | CROSS JOIN (và FROM a, b) tạo N × M hàng | PASS | 2026-12-18 09:36:34 | — |
| `TC-0046` | sqlite 3.53.4 | SQLite: RIGHT JOIN và FULL JOIN | PASS | 2026-12-18 09:36:35 | — |
| `TC-0047` | postgresql 18.6 | Cột trùng tên ở hai bảng phải ghi rõ bảng, nếu không sẽ lỗi mơ hồ | PASS | 2026-12-18 09:36:35 | — |
| `TC-0050` | postgresql 18.6 | CHECK được thỏa khi biểu thức cho NULL: NULL lọt qua CHECK (price > 0) | PASS | 2026-12-18 09:36:36 | — |
| `TC-0051` | sqlite 3.53.4 | SQLite: CHECK cho NULL không bị coi là vi phạm | PASS | 2026-12-18 09:36:37 | — |
| `TC-0052` | postgresql 18.6 | NOT NULL chặn giá trị NULL | PASS | 2026-12-18 09:36:37 | — |
| `TC-0053` | postgresql 18.6 | UNIQUE mặc định cho phép nhiều NULL; NULLS NOT DISTINCT thì không | PASS | 2026-12-18 09:36:38 | — |
| `TC-0054` | postgresql 18.6 | PRIMARY KEY tự kéo theo NOT NULL | PASS | 2026-12-18 09:36:38 | — |
| `TC-0055` | sqlite 3.53.4 | SQLite: cột PRIMARY KEY kiểu TEXT (không NOT NULL) chấp nhận NULL — khác chuẩn SQL | PASS | 2026-12-18 09:36:39 | — |
| `TC-0056` | sqlite 3.53.4 | SQLite: khóa ngoại không được kiểm tra nếu chưa bật PRAGMA foreign_keys | PASS | 2026-12-18 09:36:39 | — |
| `TC-0057` | postgresql 18.6 | Mặc định (NO ACTION) xóa hàng cha đang được tham chiếu bị lỗi; ON DELETE CASCADE xóa luôn hàng con | PASS | 2026-12-18 09:36:39 | — |
| `TC-0058` | postgresql 18.6 | ON DELETE SET NULL đặt cột khóa ngoại của hàng con về NULL | PASS | 2026-12-18 09:36:40 | — |
| `TC-0059` | postgresql 18.6 | Khóa ngoại phải tham chiếu tới cột là khóa chính hoặc có ràng buộc UNIQUE | PASS | 2026-12-18 09:36:41 | — |
| `TC-0060` | sqlite 3.53.4 | SQLite: UNIQUE coi các NULL là khác nhau (cho phép nhiều NULL) | PASS | 2026-12-18 09:36:41 | — |
| `TC-0061` | postgresql 18.6 | Bài tập EX-SQLQUERY-001: lọc giá dưới 10 hoặc chưa có giá (xử lý NULL đúng) | PASS | 2026-12-18 09:36:42 | — |
| `TC-0062` | postgresql 18.6 | Bài tập EX-SQLJOIN-001: tìm khách chưa có đơn bằng LEFT JOIN … IS NULL | PASS | 2026-12-18 09:36:42 | — |
| `TC-0063` | sqlite 3.53.4 | Bài tập EX-SQLJOIN-001 trên SQLite: khách chưa có đơn | PASS | 2026-12-18 09:36:43 | — |
| `TC-0064` | postgresql 18.6 | Bài tập EX-SQLCONSTR-001: bảng điểm với PRIMARY KEY, NOT NULL, CHECK và FOREIGN KEY | PASS | 2026-12-18 09:36:43 | — |
| `TC-0065` | postgresql 18.6 | Cột không có trong danh sách INSERT nhận giá trị DEFAULT, không có DEFAULT thì NULL | PASS | 2026-12-18 09:36:44 | — |
| `TC-0066` | sqlite 3.53.4 | SQLite: cột bị bỏ khỏi danh sách INSERT nhận DEFAULT hoặc NULL | PASS | 2026-12-18 09:36:44 | — |
| `TC-0067` | sqlite 3.53.4 | SQLite: không ghi danh sách cột thì số giá trị phải bằng số cột | PASS | 2026-12-18 09:36:44 | — |
| `TC-0068` | postgresql 18.6 | PostgreSQL: không ghi danh sách cột, thiếu giá trị thì điền từ trái, phần còn lại lấy DEFAULT | PASS | 2026-12-18 09:36:45 | — |
| `TC-0069` | postgresql 18.6 | INSERT nhiều hàng và INSERT … SELECT (kể cả khi SELECT không trả hàng nào) | PASS | 2026-12-18 09:36:45 | — |
| `TC-0070` | postgresql 18.6 | UPDATE không có WHERE sửa mọi hàng; biểu thức SET dùng được giá trị cũ | PASS | 2026-12-18 09:36:46 | — |
| `TC-0071` | sqlite 3.53.4 | SQLite: UPDATE không có WHERE sửa mọi hàng | PASS | 2026-12-18 09:36:47 | — |
| `TC-0072` | postgresql 18.6 | UPDATE không khớp hàng nào không phải lỗi; hàng có điều kiện NULL không bị sửa | PASS | 2026-12-18 09:36:47 | — |
| `TC-0073` | sqlite 3.53.4 | SQLite: UPDATE không khớp hàng nào ảnh hưởng 0 hàng, không lỗi | PASS | 2026-12-18 09:36:48 | — |
| `TC-0074` | postgresql 18.6 | DELETE chỉ xóa hàng có WHERE là TRUE; DELETE không có WHERE xóa toàn bộ | PASS | 2026-12-18 09:36:48 | — |
| `TC-0075` | sqlite 3.53.4 | SQLite: DELETE theo WHERE và DELETE toàn bảng | PASS | 2026-12-18 09:36:49 | — |
| `TC-0076` | postgresql 18.6 | INSERT … RETURNING trả về id do serial sinh ra | PASS | 2026-12-18 09:36:49 | — |
| `TC-0077` | postgresql 18.6 | UPDATE RETURNING trả giá trị mới; old/new; DELETE RETURNING trả hàng đã xóa | PASS | 2026-12-18 09:36:50 | — |
| `TC-0078` | sqlite 3.53.4 | SQLite: RETURNING với INSERT (rowid tự sinh) và DELETE (giá trị trước khi xóa) | PASS | 2026-12-18 09:36:50 | — |
| `TC-0079` | postgresql 18.6 | Trùng khóa gây lỗi; ON CONFLICT DO NOTHING bỏ qua; DO UPDATE dùng excluded để cộng dồn | PASS | 2026-12-18 09:36:50 | — |
| `TC-0080` | sqlite 3.53.4 | SQLite: UPSERT với DO NOTHING và DO UPDATE … excluded | PASS | 2026-12-18 09:36:51 | — |
| `TC-0081` | postgresql 18.6 | PostgreSQL: DO UPDATE bắt buộc có conflict target; không được cập nhật cùng một hàng hai lần | PASS | 2026-12-18 09:36:52 | — |
| `TC-0082` | sqlite 3.53.4 | SQLite: ON CONFLICT cuối được bỏ conflict target; UPSERT không can thiệp vi phạm CHECK | PASS | 2026-12-18 09:36:52 | — |
| `TC-0083` | postgresql 18.6 | PostgreSQL: ON CONFLICT DO NOTHING không bỏ qua vi phạm CHECK | PASS | 2026-12-18 09:36:53 | — |
| `TC-0084` | postgresql 18.6 | count(*) đếm hàng, count(cột) bỏ NULL; sum/avg chỉ tính giá trị khác NULL | PASS | 2026-12-18 09:36:53 | — |
| `TC-0085` | sqlite 3.53.4 | SQLite: count(*), count(cột), sum, avg với NULL | PASS | 2026-12-18 09:36:54 | — |
| `TC-0086` | postgresql 18.6 | sum của tập rỗng là NULL (count là 0); truy vấn gộp không GROUP BY vẫn trả một hàng | PASS | 2026-12-18 09:36:54 | — |
| `TC-0087` | sqlite 3.53.4 | SQLite: sum rỗng là NULL, total rỗng là 0.0; luôn một hàng kết quả | PASS | 2026-12-18 09:36:54 | — |
| `TC-0088` | sqlite 3.53.4 | SQLite: count(DISTINCT cột) đếm giá trị khác nhau | PASS | 2026-12-18 09:36:55 | — |
| `TC-0089` | postgresql 18.6 | Không dùng hàm gộp trong WHERE; thay bằng subquery | PASS | 2026-12-18 09:36:55 | — |
| `TC-0090` | postgresql 18.6 | GROUP BY gom các hàng cùng giá trị thành một hàng nhóm | PASS | 2026-12-18 09:36:55 | — |
| `TC-0091` | postgresql 18.6 | PostgreSQL: cột không nằm trong GROUP BY chỉ được dùng trong hàm gộp | PASS | 2026-12-18 09:36:56 | — |
| `TC-0092` | postgresql 18.6 | PostgreSQL: GROUP BY khóa chính cho phép chọn cột phụ thuộc hàm | PASS | 2026-12-18 09:36:56 | — |
| `TC-0093` | sqlite 3.53.4 | SQLite: chấp nhận cột trần (bare column) ngoài GROUP BY | PASS | 2026-12-18 09:36:57 | — |
| `TC-0094` | sqlite 3.53.4 | SQLite: các NULL được gom vào cùng một nhóm | PASS | 2026-12-18 09:36:57 | — |
| `TC-0095` | postgresql 18.6 | HAVING lọc nhóm sau khi gộp; WHERE lọc hàng trước khi gộp | PASS | 2026-12-18 09:36:57 | — |
| `TC-0096` | sqlite 3.53.4 | SQLite: HAVING so với WHERE | PASS | 2026-12-18 09:36:58 | — |
| `TC-0097` | postgresql 18.6 | Điều kiện không chứa hàm gộp đặt ở WHERE hay HAVING cho cùng kết quả | PASS | 2026-12-18 09:36:58 | — |
| `TC-0098` | postgresql 18.6 | FILTER chỉ lọc đầu vào của một hàm gộp | PASS | 2026-12-18 09:36:59 | — |
| `TC-0099` | postgresql 18.6 | Bí danh cột không dùng được trong HAVING nhưng dùng được trong ORDER BY | PASS | 2026-12-18 09:36:59 | — |
| `TC-0100` | postgresql 18.6 | Bài tập EX-SQLDML-001: nhập lô hàng bằng UPSERT và xem kết quả bằng RETURNING | PASS | 2026-12-18 09:37:00 | — |
| `TC-0101` | postgresql 18.6 | Bài tập EX-SQLDML-002: xóa hàng hết tồn và lưu vào bảng lưu trữ trong một câu lệnh | PASS | 2026-12-18 09:37:01 | — |
| `TC-0102` | postgresql 18.6 | Bài tập EX-SQLAGG-001: báo cáo doanh số theo vùng | PASS | 2026-12-18 09:37:01 | — |
| `TC-0103` | sqlite 3.53.4 | Bài tập EX-SQLAGG-001 trên SQLite | PASS | 2026-12-18 09:37:02 | — |
| `TC-0104` | postgresql 18.6 | Subquery vô hướng có tương quan (đếm số lần đặt mỗi sản phẩm) và so sánh với avg | PASS | 2026-12-18 09:37:02 | — |
| `TC-0105` | sqlite 3.53.4 | SQLite: subquery vô hướng có tương quan và so sánh với avg | PASS | 2026-12-18 09:37:03 | — |
| `TC-0106` | postgresql 18.6 | PostgreSQL: subquery vô hướng trả nhiều hàng → lỗi | PASS | 2026-12-18 09:37:03 | — |
| `TC-0107` | sqlite 3.53.4 | SQLite: subquery vô hướng trả nhiều hàng → lấy hàng đầu tiên, không lỗi | PASS | 2026-12-18 09:37:03 | — |
| `TC-0108` | postgresql 18.6 | PostgreSQL: subquery vô hướng không trả hàng nào → NULL | PASS | 2026-12-18 09:37:04 | — |
| `TC-0109` | sqlite 3.53.4 | SQLite: subquery vô hướng không trả hàng nào → NULL | PASS | 2026-12-18 09:37:04 | — |
| `TC-0110` | postgresql 18.6 | EXISTS / NOT EXISTS: sản phẩm đã và chưa từng được đặt | PASS | 2026-12-18 09:37:04 | — |
| `TC-0111` | sqlite 3.53.4 | SQLite: EXISTS / NOT EXISTS | PASS | 2026-12-18 09:37:05 | — |
| `TC-0112` | postgresql 18.6 | IN (subquery) trả mỗi hàng ngoài nhiều nhất một lần; JOIN nhân bản theo số hàng khớp | PASS | 2026-12-18 09:37:05 | — |
| `TC-0113` | postgresql 18.6 | NOT IN với subquery có NULL → không hàng nào thỏa; lọc NULL thì đúng | PASS | 2026-12-18 09:37:06 | — |
| `TC-0114` | sqlite 3.53.4 | SQLite: NOT IN với subquery có NULL → không hàng nào thỏa | PASS | 2026-12-18 09:37:06 | — |
| `TC-0115` | postgresql 18.6 | CTE: đặt tên cho truy vấn phụ; tên chỉ tồn tại trong một câu lệnh | PASS | 2026-12-18 09:37:07 | — |
| `TC-0116` | sqlite 3.53.4 | SQLite: CTE chỉ tồn tại trong một câu lệnh | PASS | 2026-12-18 09:37:07 | — |
| `TC-0117` | postgresql 18.6 | PostgreSQL: CTE được tham chiếu hai lần chỉ được tính một lần (random() cho cùng giá trị) | PASS | 2026-12-18 09:37:07 | — |
| `TC-0118` | postgresql 18.6 | WITH RECURSIVE: sinh dãy 1..7 | PASS | 2026-12-18 09:37:08 | — |
| `TC-0119` | sqlite 3.53.4 | SQLite: WITH RECURSIVE sinh dãy 1..7 | PASS | 2026-12-18 09:37:09 | — |
| `TC-0120` | postgresql 18.6 | WITH RECURSIVE: chuỗi bài tiên quyết của bài 'subquery' | PASS | 2026-12-18 09:37:09 | — |
| `TC-0121` | sqlite 3.53.4 | SQLite: WITH RECURSIVE chuỗi bài tiên quyết | PASS | 2026-12-18 09:37:09 | — |
| `TC-0122` | sqlite 3.53.4 | SQLite: phần đệ quy của CTE không được dùng hàm gộp | PASS | 2026-12-18 09:37:09 | — |
| `TC-0123` | postgresql 18.6 | Không có index: kế hoạch là quét tuần tự cả bảng (Seq Scan) | PASS | 2026-12-18 09:37:10 | — |
| `TC-0124` | postgresql 18.6 | Có index: index tự cập nhật khi thêm hàng; khi tắt seqscan, kế hoạch dùng index | PASS | 2026-12-18 09:37:10 | — |
| `TC-0125` | sqlite 3.53.4 | SQLite: EXPLAIN QUERY PLAN chuyển từ SCAN sang SEARCH … USING INDEX sau khi tạo index | PASS | 2026-12-18 09:37:11 | — |
| `TC-0126` | postgresql 18.6 | Unique index chặn giá trị trùng nhưng cho phép nhiều NULL | PASS | 2026-12-18 09:37:11 | — |
| `TC-0127` | sqlite 3.53.4 | SQLite: unique index chặn giá trị trùng nhưng cho phép nhiều NULL | PASS | 2026-12-18 09:37:12 | — |
| `TC-0128` | postgresql 18.6 | PostgreSQL: NULLS NOT DISTINCT coi các NULL là bằng nhau | PASS | 2026-12-18 09:37:12 | — |
| `TC-0129` | postgresql 18.6 | PostgreSQL tự tạo unique index cho PRIMARY KEY và UNIQUE | PASS | 2026-12-18 09:37:12 | — |
| `TC-0130` | postgresql 18.6 | Unique index nhiều cột chỉ chặn khi MỌI cột đều trùng | PASS | 2026-12-18 09:37:13 | — |
