/**
 * Ghi biên bản kiểm chứng của AI agent: danh sách KU / câu hỏi / bài tập kèm hash nội dung tại thời điểm kiểm chứng.
 *
 *   npx tsx knowledge/scripts/record-ai-verification.ts --report docs/knowledge/15-ai-verification-report.md
 *
 * Đây KHÔNG phải quyết định duyệt. Nó chỉ cho nút "Duyệt hàng loạt" ở /admin/knowledge biết mục nào đã được
 * kiểm chứng và với nội dung nào: admin bấm nút thì mới ghi APPROVED/PUBLISHED, và chỉ cho bản ghi có hash
 * nội dung hiện tại trùng hash trong biên bản (sửa nội dung sau khi kiểm chứng ⇒ không được duyệt hàng loạt).
 * Chỉ chạy sau khi đã thật sự rà soát và `npm run kb:all` sạch lỗi.
 */
import fs from "node:fs";
import path from "node:path";
import { loadAll, readJson, writeJson, P, KB_ROOT } from "../lib/io";
import { contentHashOf } from "../lib/content-hash";

export const AI_VERIFICATION_FILE = path.join(KB_ROOT, "reports", "ai-verification.json");

function main() {
  const i = process.argv.indexOf("--report");
  const report = i > 0 ? process.argv[i + 1] : null;
  if (!report || !fs.existsSync(path.resolve(KB_ROOT, "..", report))) {
    console.error("Cần --report <đường dẫn báo cáo kiểm chứng đã viết>, ví dụ docs/knowledge/15-ai-verification-report.md");
    process.exit(1);
  }
  const d = loadAll();
  const manifest = readJson<{ dataset_version: string; checksum: string }>(P.manifest);
  const records = [
    ...d.units.map((u) => ({ type: "UNIT", id: u.ku_id, content_hash: contentHashOf(u) })),
    ...d.assessments.map((q) => ({ type: "ASSESSMENT", id: q.question_id, content_hash: contentHashOf(q) })),
    ...d.exercises.map((x) => ({ type: "EXERCISE", id: x.exercise_id, content_hash: contentHashOf(x) })),
  ];
  writeJson(AI_VERIFICATION_FILE, {
    reviewer_type: "AI_AGENT",
    note: "Kiểm chứng bằng AI agent (đối chiếu trích đoạn, test, đáp án) — không phải duyệt chuyên môn của con người.",
    report: report.replace(/\\/g, "/"),
    verified_at: new Date().toISOString(),
    dataset_version: manifest.dataset_version,
    dataset_checksum: manifest.checksum,
    records,
  });
  console.log(`✔ Biên bản kiểm chứng: ${records.length} bản ghi (dataset ${manifest.dataset_version}) → ${path.relative(process.cwd(), AI_VERIFICATION_FILE)}`);
}

main();
