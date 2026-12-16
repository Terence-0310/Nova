# 03 — Kiến trúc dữ liệu tri thức

## Nguyên tắc

- **Nguồn chân lý là dataset trong Git** (`knowledge/`, JSONL một bản ghi một dòng, dễ diff và review). Database là bản nạp để truy vấn, liên kết bài học và quản trị kiểm duyệt.
- Schema dùng chung nằm ở một nơi: `knowledge/lib/schema.ts` (kiểu + validator, tương đương JSON Schema, không thêm dependency).
- Không một boolean `is_verified` nào. Chất lượng gồm các chiều độc lập: verification (claim), technical result (test), license (nguồn), review status (người duyệt).
- Không xóa: bản ghi biến mất khỏi dataset được đánh dấu `retiredAt`.

## Các tầng (§10)

| Tầng | Nơi lưu | Commit Git? |
|---|---|---|
| 1. Source catalog | `knowledge/catalog/sources.jsonl`, `fetch-log.jsonl` → `KnowledgeSource` | Có |
| 2. Authorized raw | `knowledge/raw-authorized/<SRC>/` (snapshot HTML + văn bản + `latest.json` có hash). Legal notice và nguồn chưa rõ giấy phép nằm ở `_transient/`, xóa được bất cứ lúc nào | **Không** (`.gitignore`) |
| 3. Normalized | `knowledge/staging/knowledge-units.jsonl`, `claims.jsonl`, `knowledge/config/taxonomy.json` | Có |
| 4. Verified | `knowledge/evidence/evidence.jsonl` (có `snapshot_hash`), `knowledge/reports/technical-results.jsonl`, mức xác minh trong claim | Có |
| 5. Educational | `knowledge/assessments/`, `knowledge/exercises/`, ví dụ trong KU | Có |
| 6. Published | Bản ghi có `reviewStatus = PUBLISHED` trong DB. Chỉ được đặt qua `KnowledgeReview` của admin | (DB) |

Ứng dụng học chỉ đọc tầng 6 (`publishedUnitsForLesson()` trong `src/features/knowledge.ts`). Trang quản trị `/admin/knowledge` đọc mọi tầng ở chế độ preview.

## Bảng PostgreSQL (migration `20261216…_knowledge_repository`, chỉ CREATE TABLE)

| Bảng | Vai trò | Khóa / ràng buộc chính |
|---|---|---|
| `KnowledgeSource` | Source registry + giấy phép (`data` = bản ghi đầy đủ) | PK `sourceId`, UNIQUE `canonicalUrl` |
| `KnowledgeTaxonomyNode` | Cây taxonomy (danh sách kề cha–con) | FK `parentId` → chính nó (RESTRICT) |
| `KnowledgeUnit` | Atomic knowledge unit, `contentHash` | FK `topicId` → taxonomy (RESTRICT) |
| `KnowledgeClaim` | Claim, `verification String[]` | FK `kuId` (RESTRICT) |
| `KnowledgeEvidence` | Bằng chứng: trích đoạn, `snapshotHash`, `reviewerType` | FK `claimId`, `sourceId` (RESTRICT) |
| `KnowledgeRelation` | Cạnh của graph | UNIQUE (`fromId`,`type`,`toId`) |
| `KnowledgeAssessment` / `KnowledgeExercise` | Câu hỏi và bài thực hành, `contentHash` | PK theo stable ID |
| `KnowledgeTestResult` | Kết quả test gần nhất + định nghĩa test | PK `testCaseId` |
| `KnowledgeLessonLink` | KU ↔ `Lesson.slug` hiện có | PK (`kuId`,`lessonSlug`) |
| `KnowledgeReview` | **Quyết định của người** (APPROVED/NEEDS_REVISION/REJECTED/PUBLISHED) kèm `contentHash` | FK `reviewerId` → `User` (SET NULL) |
| `KnowledgeIngestionRun` | Nhật ký mỗi lần import (audit, lineage) | — |

Các bảng có sẵn (User, Lesson, LessonProgress…) **không bị sửa**. `KnowledgeReview` chỉ thêm quan hệ ngược trên `User`; quan hệ này không tạo cột mới trong bảng `User`.

## Toàn vẹn khi import (`knowledge/scripts/import-db.ts`)

1. Chạy lại quality gate cùng danh sách `Lesson.slug` thật. Còn lỗi thì **không nạp** và vẫn ghi lần chạy thất bại vào `KnowledgeIngestionRun`.
2. Upsert theo stable ID trong **một transaction**. Lỗi giữa chừng thì không có thay đổi nào.
3. Trạng thái của người được suy ra từ `KnowledgeReview` mới nhất **có `contentHash` khớp nội dung hiện tại**. Nội dung đổi sau khi duyệt thì quyết định hết hiệu lực, bản ghi quay về trạng thái tự động, và việc này được ghi vào log.
4. Dataset không thể tự đặt APPROVED/PUBLISHED. Nếu có, import hạ về PENDING_REVIEW.
5. `--dry-run` chỉ đếm và ghi log, không đổi dữ liệu.

## Sao lưu và khôi phục

Dùng lại `npm run backup` / `npm run restore` của NOVA (pg_dump toàn database, gồm cả các bảng Knowledge*). Phần dataset gốc khôi phục được hoàn toàn từ Git, sau đó chạy `npm run kb:import`.

## Chuẩn bị cho AI/RAG (§26)

Mỗi claim là một "chunk" có ID ổn định, có phạm vi phiên bản (`scope`), trích dẫn ở cấp claim (evidence → source → license), và giấy phép lọc được theo `KnowledgeSource.licenseCategory`/`commercialUse`. Graph duyệt được qua `KnowledgeRelation`. **Chưa** triển khai vector database vì chưa có nhu cầu thực tế. Không gửi dataset hay dữ liệu người dùng cho dịch vụ AI bên ngoài.
