# NOVA Knowledge Repository

Nền móng dữ liệu tri thức của NOVA: có nguồn, có bằng chứng, có kiểm thử, có giấy phép, có kiểm duyệt. Tài liệu đầy đủ ở `docs/knowledge/`.

```
knowledge/
  lib/            schema.ts (kiểu + validator, nguồn chân lý), io.ts, graph.ts
  config/         taxonomy.json, pipeline.json (giới hạn tốc độ, host được phép)
  catalog/        sources.jsonl (Source Registry + giấy phép), fetch-log.jsonl (audit tải)
  staging/        knowledge-units.jsonl, claims.jsonl
  evidence/       evidence.jsonl (trích đoạn ≤ 300 ký tự + snapshot_hash)
  graph/          relationships.jsonl
  assessments/    assessments.jsonl
  exercises/      exercises.jsonl
  tests/          test-cases.jsonl, negative-controls/
  reports/        technical-results.jsonl, quality-report.json, evidence-verification.json
  manifests/      dataset-manifest.json
  scripts/        fetch-sources, test-technical, verify-evidence, quality-gate, build-manifest, build-reports, import-db
  raw-authorized/ (KHÔNG commit) snapshot tài liệu được phép lưu
  checkpoints/    (KHÔNG commit) checkpoint pipeline
```

## Quy tắc bắt buộc

1. Không dùng trí nhớ của AI làm bằng chứng. Mọi claim phải có trích đoạn nguyên văn từ tài liệu **đã tải thật**, và `kb:verify` phải khớp.
2. Không bịa URL, ISBN, DOI, tác giả, giấy phép. Không xác định được thì để `null` / `UNKNOWN_LICENSE`.
3. Không tự ghi `HUMAN_REVIEWED`, `HUMAN_EXPERT`, `APPROVED`, `PUBLISHED`; validator và import sẽ từ chối.
4. Văn bản, ví dụ và câu hỏi do NOVA tự viết; gate chặn chuỗi 10 từ trùng nguyên văn với nguồn.
5. Mỗi claim một phạm vi (`scope`): không gộp chuẩn SQL với hành vi riêng của từng engine.
6. Câu dự đoán output phải có test case thật với cùng kỳ vọng, và đáp án được đánh dấu phải là lựa chọn duy nhất biểu diễn đúng output đó (gate kiểm bằng `knowledge/lib/answer-key.ts`).
7. Không commit `raw-authorized/`, PDF lớn, dữ liệu bí mật hay dữ liệu cá nhân.

## Lệnh

`npm run kb:fetch` · `kb:test` · `kb:verify` · `kb:gate` · `kb:manifest` · `kb:reports` · `kb:import` · `kb:check` · `kb:all`
