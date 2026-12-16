# 06 — Knowledge Graph

Dữ liệu: `knowledge/graph/relationships.jsonl` → bảng `KnowledgeRelation`. Thuật toán: `knowledge/lib/graph.ts` (logic thuần, có unit test).

## Mô hình

- Danh sách kề trong PostgreSQL. Không dùng graph database vì quy mô hiện tại không cần, và PostgreSQL cùng thuật toán trong TypeScript là đủ.
- Node: `KU-…` hoặc `LESSON:<slug>` (bài học NOVA hiện có), cho phép nối kho tri thức mới với lộ trình cũ.
- Loại cạnh: REQUIRES, RECOMMENDS, PART_OF, RELATED_TO, EXTENDS, IMPLEMENTS, CONTRASTS_WITH, USED_IN, ALTERNATIVE_TO, SUPERSEDES, DEPRECATED_BY.
- Quy ước: `A REQUIRES B` nghĩa là phải học B trước A.
- **REQUIRES phải là DAG.** Các loại khác được phép có chu trình (ví dụ RELATED_TO hai chiều).
- Mỗi cạnh REQUIRES cần `rationale_vi` và trạng thái kiểm duyệt. Không biến "xuất hiện cùng nhau trong tài liệu" thành quan hệ tiên quyết.

## Chức năng

| Hàm | Mục đích |
|---|---|
| `checkGraph(rels, nodes)` | Tự tham chiếu, cạnh trùng, node thiếu, REQUIRES thiếu lý do, chu trình |
| `findPrerequisiteCycle(rels)` | DFS ba màu, trả về đường đi của chu trình |
| `prerequisitesOf(target, rels, stopAt)` | Mọi kiến thức nền bắc cầu, dừng tại kiến thức đã vững |
| `learningPath(target, rels, mastered)` | Sắp xếp tô-pô (Kahn), thứ tự ổn định theo ID, bỏ phần đã vững |
| `skillGaps(target, rels, mastered)` | Kiến thức nền còn thiếu |

Trang `/admin/knowledge/<KU>` hiển thị lộ trình tô-pô tới KU đó. `knowledgeGaps()` trong `src/features/knowledge.ts` là điểm nối cho "NOVA Adaptive Recovery Engine" sau này: khi có bảng mức độ thành thạo theo KU (`user_mastery`, chưa tạo), truyền danh sách KU đã vững của người học vào hàm này.

## Lát cắt SQL Transactions

```
LESSON:bang-va-select ◄─REQUIRES─ KU-001 Transaction ◄─REQUIRES─ KU-002 ACID ◄─REQUIRES─ KU-004 Isolation (PostgreSQL)
LESSON:where-orderby-join ◄─RECOMMENDS─ KU-001      ▲
                                    KU-003 Savepoint ─┘ REQUIRES
                                    KU-005 SQLite ── REQUIRES → KU-001 · RECOMMENDS → KU-003 · CONTRASTS_WITH → KU-004
```

Ví dụ đã kiểm trên database thật: lộ trình tới `KU-SQL-TXN-004` là `LESSON:bang-va-select → KU-001 → KU-002 → KU-004`. Nếu đã vững `KU-001` thì khoảng trống còn lại chỉ là `KU-002`.

## Lát cắt SELECT / JOIN / Constraint

```
LESSON:bang-va-select ◄─REQUIRES─ QUERY-001 SELECT & thứ tự xử lý
QUERY-002 WHERE & NULL ── REQUIRES → QUERY-001      QUERY-003 ORDER BY & NULL ── REQUIRES → QUERY-001
JOIN-001 INNER ── REQUIRES → QUERY-001 · RELATED_TO → LESSON:where-orderby-join
JOIN-002 OUTER ── REQUIRES → JOIN-001, QUERY-002     JOIN-003 CROSS ── RELATED_TO → JOIN-001
CONSTRAINT-001 NOT NULL/CHECK ── REQUIRES → QUERY-002
CONSTRAINT-002 UNIQUE/PK ── REQUIRES → CONSTRAINT-001
CONSTRAINT-003 FOREIGN KEY ── REQUIRES → CONSTRAINT-002 · RECOMMENDS → JOIN-001
TXN-002 ACID ── RELATED_TO → CONSTRAINT-001
```

Lộ trình tô-pô (chạy `learningPath` trên dataset): tới `KU-SQL-JOIN-002` là `LESSON:bang-va-select → QUERY-001 → JOIN-001 → QUERY-002 → JOIN-002`; tới `KU-SQL-CONSTRAINT-003` là `LESSON:bang-va-select → QUERY-001 → QUERY-002 → CONSTRAINT-001 → CONSTRAINT-002 → CONSTRAINT-003`.

## Lát cắt DML / Aggregate

```
DML-001 INSERT ── REQUIRES → LESSON:bang-va-select · RECOMMENDS → CONSTRAINT-001
DML-002 UPDATE/DELETE ── REQUIRES → DML-001, QUERY-002 · RELATED_TO → TXN-001
DML-003 RETURNING ── REQUIRES → DML-002
DML-004 UPSERT ── REQUIRES → DML-001, CONSTRAINT-002 · RECOMMENDS → DML-003
AGG-001 Hàm gộp & NULL ── REQUIRES → QUERY-002
AGG-002 GROUP BY ── REQUIRES → AGG-001 · RECOMMENDS → JOIN-001
AGG-003 HAVING ── REQUIRES → AGG-002, QUERY-001
```

Tất cả cạnh đang ở `PENDING_REVIEW`: rationale do AI agent đề xuất, cần chuyên gia sư phạm duyệt.
