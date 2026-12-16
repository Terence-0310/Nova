/**
 * Sinh các báo cáo có số liệu trong docs/knowledge/ TỪ DỮ LIỆU THẬT (không gõ tay con số):
 *   02-source-registry.md, source-license-report.md, 08-data-quality-report.md, 09-dataset-manifest.md, 10-test-report.md
 *
 *   npx tsx knowledge/scripts/build-reports.ts
 */
import fs from "node:fs";
import path from "node:path";
import { P, KB_ROOT, loadAll, readJson } from "../lib/io";

const DOCS = path.resolve(KB_ROOT, "..", "docs", "knowledge");
const d = loadAll();
const manifest = readJson<Record<string, unknown> & { dataset_version: string; checksum: string; updated_at: string; files: { path: string; sha256: string; bytes: number }[] }>(P.manifest);
const quality = fs.existsSync(P.qualityReport) ? readJson<{ generated_at: string; totals: { errors: number; warnings: number }; units: { ku_id: string; target: string; tests_total: number; tests_passed: number; untested_claims: string[] }[]; issues: { severity: string; file: string; id: string; field: string; message: string }[] }>(P.qualityReport) : null;
const evRep = fs.existsSync(P.evidenceReport) ? readJson<{ generated_at: string; evidence_total: number; evidence_matched: number }>(P.evidenceReport) : null;
const HEAD = (title: string) => `# ${title}\n\n> Tệp này được sinh tự động bởi \`npm run kb:reports\` từ dữ liệu trong \`knowledge/\` (dataset ${manifest.dataset_version}, checksum \`${manifest.checksum.slice(0, 16)}…\`). Không sửa tay — sửa dữ liệu rồi chạy lại.\n\n`;
const tri = (v: boolean | null) => (v === true ? "có" : v === false ? "không" : "chưa rõ");
const esc = (s: string | null) => (s ?? "—").replace(/\|/g, "\\|");
const write = (file: string, body: string) => { fs.mkdirSync(DOCS, { recursive: true }); fs.writeFileSync(path.join(DOCS, file), body); console.log(`✓ docs/knowledge/${file}`); };

// 02 — Source Registry
{
  const rows = d.sources.map((s) => `| \`${s.source_id}\` | [${esc(s.title)}](${s.canonical_url}) | ${esc(s.publisher)} | ${s.source_type} | ${s.source_authority} | ${s.version ?? "—"} | ${s.access_status} | ${s.license.category} | ${s.retrieved_at?.slice(0, 10) ?? "—"} |`);
  const byStatus = d.sources.reduce<Record<string, number>>((m, s) => ((m[s.access_status] = (m[s.access_status] ?? 0) + 1), m), {});
  write("02-source-registry.md", HEAD("02 — Source Registry") +
    `Tệp dữ liệu: \`knowledge/catalog/sources.jsonl\` (một nguồn một dòng; schema \`SourceRecord\` trong \`knowledge/lib/schema.ts\`). Nhật ký tải: \`knowledge/catalog/fetch-log.jsonl\`.\n\n` +
    `## Tổng quan\n\n- Tổng nguồn: **${d.sources.length}**\n` + Object.entries(byStatus).map(([k, v]) => `- ${k}: ${v}`).join("\n") +
    `\n\nÝ nghĩa trạng thái: DISCOVERED (mới tìm thấy) · METADATA_VERIFIED (đã kiểm metadata, chưa đọc nội dung) · ACCESSIBLE (pipeline đã tải được) · CONTENT_INSPECTED (người/agent đã đọc nội dung) · EVIDENCE_EXTRACTED (đã trích bằng chứng và máy xác nhận trích đoạn có trong snapshot).\n\n` +
    `## Danh sách\n\n| ID | Tài liệu | Nhà xuất bản | Loại | Thẩm quyền | Phiên bản | Truy cập | Giấy phép | Tải lúc |\n|---|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n\n` +
    `## Ghi chú xác minh\n\n` + d.sources.filter((s) => s.verification_notes).map((s) => `- \`${s.source_id}\`: ${s.verification_notes}`).join("\n") + "\n");
}

// source-license-report
{
  const rows = d.sources.map((s) => `| \`${s.source_id}\` | ${esc(s.license.license_type)} | ${s.license.category} | ${tri(s.license.commercial_use_allowed)} | ${tri(s.license.redistribution_allowed)} | ${tri(s.license.derivative_use_allowed)} | ${tri(s.license.attribution_required)} | ${tri(s.license.raw_storage_allowed)} | ${s.license_source_id ? `\`${s.license_source_id}\`` : "—"} |`);
  const cats = d.sources.reduce<Record<string, number>>((m, s) => ((m[s.license.category] = (m[s.license.category] ?? 0) + 1), m), {});
  const legal = d.sources.filter((s) => s.license.evidence).reduce<Map<string, string>>((m, s) => m.set(s.license.license_type ?? "?", s.license.evidence!), new Map());
  write("source-license-report.md", HEAD("Source License Report") +
    `Phân loại theo \`docs/knowledge/licensing-policy.md\`. "chưa rõ" = chưa xác minh được → **không được coi là cho phép**.\n\n## Theo phân loại\n\n` +
    Object.entries(cats).map(([k, v]) => `- ${k}: ${v}`).join("\n") +
    `\n\n## Căn cứ (trích nguyên văn từ legal notice đã tải)\n\n` + [...legal].map(([t, e]) => `- **${t}**: “${e}”`).join("\n") +
    `\n\n## Theo nguồn\n\n| ID | Giấy phép | Phân loại | Thương mại | Phân phối lại | Tác phẩm phái sinh | Phải ghi nguồn | Lưu snapshot | Căn cứ |\n|---|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n`);
}

// 08 — Data Quality Report
{
  const lv: Record<string, number> = {};
  for (const c of d.claims) for (const v of c.verification) lv[v] = (lv[v] ?? 0) + 1;
  const st = (rows: { review_status: string }[]) => Object.entries(rows.reduce<Record<string, number>>((m, r) => ((m[r.review_status] = (m[r.review_status] ?? 0) + 1), m), {})).map(([k, v]) => `${k} ${v}`).join(", ");
  write("08-data-quality-report.md", HEAD("08 — Data Quality Report") +
    `Quality gate chạy lúc: ${quality?.generated_at ?? "chưa chạy"} · Lỗi: **${quality?.totals.errors ?? "?"}** · Cảnh báo: **${quality?.totals.warnings ?? "?"}**\n\n` +
    `## Bằng chứng\n\n- Evidence record: ${d.evidence.length}; khớp nguyên văn với snapshot tài liệu gốc: ${evRep?.evidence_matched ?? "?"} / ${evRep?.evidence_total ?? "?"} (kiểm lúc ${evRep?.generated_at ?? "?"}).\n` +
    `- Người đánh giá mức hỗ trợ: ${[...new Set(d.evidence.map((e) => e.reviewer_type))].join(", ")} — **chưa có chuyên gia (HUMAN_EXPERT)**.\n\n` +
    `## Mức xác minh của claim (${d.claims.length} claim)\n\n` + Object.entries(lv).map(([k, v]) => `- ${k}: ${v}`).join("\n") +
    `\n- Claim chưa có test kỹ thuật: ${d.claims.filter((c) => c.test_case_ids.length === 0).map((c) => `\`${c.claim_id}\``).join(", ") || "không"}\n` +
    `- MULTIPLE_SOURCES_SUPPORTED = ${lv.MULTIPLE_SOURCES_SUPPORTED ?? 0}: các trang của cùng một bộ tài liệu (cùng nhà xuất bản) không được tính là nguồn độc lập.\n\n` +
    `## Trạng thái kiểm duyệt\n\n- Knowledge unit: ${st(d.units)}\n- Câu hỏi: ${st(d.assessments)}\n- Bài thực hành: ${st(d.exercises)}\n- Quan hệ graph: ${st(d.relationships)}\n\n` +
    `## Gate theo đơn vị kiến thức\n\n| KU | Trạng thái tự động | Test PASS | Claim chưa test |\n|---|---|---|---|\n` +
    (quality?.units ?? []).map((u) => `| \`${u.ku_id}\` | ${u.target} | ${u.tests_passed}/${u.tests_total} | ${u.untested_claims.length} |`).join("\n") +
    `\n\n## Vấn đề còn mở\n\n` + ((quality?.issues ?? []).map((i) => `- [${i.severity}] ${i.file} \`${i.id}\`.${i.field}: ${i.message}`).join("\n") || "Không có lỗi hay cảnh báo.") + "\n");
}

// 09 — Manifest
{
  const m = manifest as Record<string, unknown>;
  const pick = ["dataset_id", "dataset_version", "schema_version", "created_at", "updated_at", "scope_note", "source_count", "sources_read", "sources_commercial_reuse", "approved_count", "published_count", "rejected_count", "checksum"];
  write("09-dataset-manifest.md", HEAD("09 — Dataset Manifest") + `Nguồn: \`knowledge/manifests/dataset-manifest.json\` (sinh bởi \`npm run kb:manifest\`; phiên bản patch chỉ tăng khi checksum đổi).\n\n` +
    pick.map((k) => `- **${k}**: ${typeof m[k] === "object" ? "`" + JSON.stringify(m[k]) + "`" : m[k]}`).join("\n") +
    `\n\n## Số bản ghi\n\n\`\`\`json\n${JSON.stringify({ record_count: m.record_count, verified_count: m.verified_count, technical_tests: m.technical_tests, review_status: m.review_status, license_summary: m.license_summary, taxonomy: m.taxonomy, sources_by_access_status: m.sources_by_access_status }, null, 2)}\n\`\`\`\n\n` +
    `## Tệp và checksum\n\n| Tệp | sha256 | Byte |\n|---|---|---|\n` + manifest.files.map((f) => `| \`knowledge/${f.path}\` | \`${f.sha256.slice(0, 16)}…\` | ${f.bytes} |`).join("\n") + "\n");
}

// 10 — Test report
{
  const tr = d.techResults;
  const defs = new Map(d.tests.map((t) => [t.test_case_id, t]));
  write("10-test-report.md", HEAD("10 — Technical Test Report") +
    `Chạy bằng \`npm run kb:test\` trên PostgreSQL sandbox (\`nova_kb_sandbox\`, schema tạm cho từng test, hai phiên psql thật cho test isolation) và SQLite \`:memory:\`.\n\n` +
    `- Test case: ${d.tests.length} · đã chạy: ${tr.length} · PASS ${tr.filter((r) => r.result === "PASS").length} · FAIL ${tr.filter((r) => r.result === "FAIL").length} · ENVIRONMENT_UNAVAILABLE ${tr.filter((r) => r.result === "ENVIRONMENT_UNAVAILABLE").length}\n` +
    `- Engine: ${[...new Set(tr.map((r) => `${r.engine} ${r.engine_version}`))].join(", ")}\n` +
    `- Đối chứng âm (\`knowledge/tests/negative-controls/negative.jsonl\`, chạy bằng \`npm run kb:test -- --file …\`): 5 test cố tình sai — phải FAIL cả 5 để chứng minh bộ chạy phát hiện được kết quả sai, kể cả trường hợp bị khóa chờ (timeout).\n` +
    `- Unit test (vitest): \`tests/unit/knowledge.test.ts\` — xem \`npm test\`.\n\n` +
    `| Test | Engine | Mô tả | Kết quả | Chạy lúc | Chi tiết |\n|---|---|---|---|---|---|\n` +
    tr.map((r) => `| \`${r.test_case_id}\` | ${r.engine} ${r.engine_version ?? ""} | ${esc(defs.get(r.test_case_id)?.description_vi ?? "")} | ${r.result} | ${r.ran_at.slice(0, 19).replace("T", " ")} | ${esc(r.detail)} |`).join("\n") + "\n");
}
