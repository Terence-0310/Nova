/**
 * Quality Gate (§18, §22) + Deduplication (§17) + Graph check (§13).
 *
 *   npx tsx knowledge/scripts/quality-gate.ts [--no-write]
 *
 * Kiểm tra toàn bộ dataset, ghi knowledge/reports/quality-report.json, và tự nâng review_status
 * theo các trạng thái TỰ ĐỘNG: DRAFT → SOURCE_CHECKED → TECHNICALLY_VALIDATED → PENDING_REVIEW.
 * Không bao giờ ghi APPROVED / PUBLISHED (cần người duyệt), không hạ trạng thái do người đặt
 * (APPROVED, PUBLISHED, NEEDS_REVISION, REJECTED được giữ nguyên).
 */
import { P, loadAll, writeJsonl, writeJson, normalizeText, similarity, canonicalUrl, type Dataset } from "../lib/io";
import {
  validateSource, validateTaxonomy, validateUnit, validateClaim, validateEvidence, validateRelationship, validateTestCase,
  validateAssessment, validateExercise, type Issue, type ReviewStatus, SCHEMA_VERSION,
} from "../lib/schema";
import { checkAnswerKey } from "../lib/answer-key";
import { checkGraph } from "../lib/graph";
import { snapshotText } from "./verify-evidence";

const AUTO: ReviewStatus[] = ["DRAFT", "SOURCE_CHECKED", "TECHNICALLY_VALIDATED", "PENDING_REVIEW"];
const SHINGLE = 10; // số từ liên tiếp trùng nguyên văn bị coi là sao chép

function shingles(text: string, n = SHINGLE): Set<string> {
  const w = normalizeText(text).replace(/[^\p{L}\p{N}' ]+/gu, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

export function runGate(d: Dataset, opts: { lessonSlugs?: Set<string> } = {}) {
  const issues: Issue[] = [];
  const err = (file: string, id: string, field: string, message: string) => issues.push({ file, id, field, message, severity: "ERROR" });
  const warn = (file: string, id: string, field: string, message: string) => issues.push({ file, id, field, message, severity: "WARN" });

  // 1. Schema
  d.sources.forEach((x) => validateSource(x, "catalog/sources", issues));
  d.taxonomy.forEach((x) => validateTaxonomy(x, "config/taxonomy", issues));
  d.units.forEach((x) => validateUnit(x, "staging/knowledge-units", issues));
  d.claims.forEach((x) => validateClaim(x, "staging/claims", issues));
  d.evidence.forEach((x) => validateEvidence(x, "evidence/evidence", issues));
  d.relationships.forEach((x) => validateRelationship(x, "graph/relationships", issues));
  d.tests.forEach((x) => validateTestCase(x, "tests/test-cases", issues));
  d.assessments.forEach((x) => validateAssessment(x, "assessments/assessments", issues));
  d.exercises.forEach((x) => validateExercise(x, "exercises/exercises", issues));

  // 2. Trùng ID (mọi loại) + trùng nguồn theo canonical URL
  const dupIds = (file: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) { if (seen.has(id)) err(file, id, "id", "ID bị trùng"); seen.add(id); }
  };
  dupIds("catalog/sources", d.sources.map((s) => s.source_id));
  dupIds("config/taxonomy", d.taxonomy.map((n) => n.id));
  dupIds("staging/knowledge-units", d.units.map((u) => u.ku_id));
  dupIds("staging/claims", d.claims.map((c) => c.claim_id));
  dupIds("evidence/evidence", d.evidence.map((e) => e.evidence_id));
  dupIds("graph/relationships", d.relationships.map((r) => r.rel_id));
  dupIds("tests/test-cases", d.tests.map((t) => t.test_case_id));
  dupIds("assessments/assessments", d.assessments.map((q) => q.question_id));
  dupIds("exercises/exercises", d.exercises.map((x) => x.exercise_id));
  dupIds("learning_objectives", d.units.flatMap((u) => u.learning_objectives.map((l) => l.lo_id)));
  dupIds("examples", d.units.flatMap((u) => u.examples.map((e) => e.example_id)));
  const urls = new Map<string, string>();
  for (const s of d.sources) {
    let cu = s.canonical_url;
    try { cu = canonicalUrl(s.canonical_url); } catch { /* đã báo ở schema */ }
    if (cu !== s.canonical_url) warn("catalog/sources", s.source_id, "canonical_url", `chưa chuẩn hóa (→ ${cu})`);
    if (urls.has(cu)) err("catalog/sources", s.source_id, "canonical_url", `trùng nguồn với ${urls.get(cu)}`);
    urls.set(cu, s.source_id);
  }

  // 3. Toàn vẹn tham chiếu
  const src = new Map(d.sources.map((s) => [s.source_id, s]));
  const tax = new Map(d.taxonomy.map((n) => [n.id, n]));
  const units = new Map(d.units.map((u) => [u.ku_id, u]));
  const claims = new Map(d.claims.map((c) => [c.claim_id, c]));
  const evid = new Map(d.evidence.map((e) => [e.evidence_id, e]));
  const tests = new Map(d.tests.map((t) => [t.test_case_id, t]));
  const los = new Set(d.units.flatMap((u) => u.learning_objectives.map((l) => l.lo_id)));
  const result = new Map(d.techResults.map((r) => [r.test_case_id, r]));
  for (const n of d.taxonomy) {
    if (n.parent_id && !tax.has(n.parent_id)) err("config/taxonomy", n.id, "parent_id", `không tồn tại ${n.parent_id}`);
    const order = ["DOMAIN", "SUBJECT", "MODULE", "TOPIC", "SUBTOPIC"];
    const parent = n.parent_id ? tax.get(n.parent_id) : null;
    if (parent && order.indexOf(parent.level) >= order.indexOf(n.level)) err("config/taxonomy", n.id, "level", `cấp ${n.level} không thể nằm dưới ${parent.level}`);
    for (const s of n.source_ids) if (!src.has(s)) err("config/taxonomy", n.id, "source_ids", `nguồn không tồn tại ${s}`);
  }
  for (const s of d.sources) if (s.license_source_id && !src.has(s.license_source_id)) err("catalog/sources", s.source_id, "license_source_id", "không tồn tại");
  for (const u of d.units) {
    if (tax.get(u.topic_id)?.level !== "TOPIC") err("staging/knowledge-units", u.ku_id, "topic_id", `${u.topic_id} không phải TOPIC trong taxonomy`);
    for (const c of u.claim_ids) if (claims.get(c)?.ku_id !== u.ku_id) err("staging/knowledge-units", u.ku_id, "claim_ids", `claim ${c} không tồn tại hoặc thuộc KU khác`);
    for (const e of u.examples) if (e.test_case_id && !tests.has(e.test_case_id)) err("staging/knowledge-units", u.ku_id, "examples", `test ${e.test_case_id} không tồn tại`);
    if (opts.lessonSlugs) for (const l of u.lesson_slugs) if (!opts.lessonSlugs.has(l)) err("staging/knowledge-units", u.ku_id, "lesson_slugs", `bài học NOVA không tồn tại: ${l}`);
  }
  for (const c of d.claims) {
    if (!units.has(c.ku_id)) err("staging/claims", c.claim_id, "ku_id", "KU không tồn tại");
    if (!units.get(c.ku_id)?.claim_ids.includes(c.claim_id)) err("staging/claims", c.claim_id, "ku_id", "KU không liệt kê claim này");
    for (const e of c.evidence_ids) if (evid.get(e)?.claim_id !== c.claim_id) err("staging/claims", c.claim_id, "evidence_ids", `evidence ${e} không tồn tại hoặc thuộc claim khác`);
    for (const t of c.test_case_ids) if (!tests.has(t)) err("staging/claims", c.claim_id, "test_case_ids", `test ${t} không tồn tại`);
    if (c.evidence_ids.length === 0) err("staging/claims", c.claim_id, "evidence_ids", "claim không có bằng chứng");
  }
  for (const e of d.evidence) {
    if (!src.has(e.source_id)) err("evidence/evidence", e.evidence_id, "source_id", "nguồn không tồn tại");
    if (!claims.has(e.claim_id)) err("evidence/evidence", e.evidence_id, "claim_id", "claim không tồn tại");
    if (e.verification_result === "NOT_FOUND") err("evidence/evidence", e.evidence_id, "verification_result", "trích đoạn không có trong tài liệu gốc");
    if (e.verification_result === "CONTRADICTS") warn("evidence/evidence", e.evidence_id, "verification_result", "bằng chứng mâu thuẫn — claim phải ở trạng thái DISPUTED");
    if (!e.snapshot_hash) err("evidence/evidence", e.evidence_id, "snapshot_hash", "chưa được xác minh với snapshot (chạy kb:verify)");
  }
  for (const q of d.assessments) {
    for (const k of q.ku_ids) if (!units.has(k)) err("assessments/assessments", q.question_id, "ku_ids", `KU không tồn tại ${k}`);
    if (!los.has(q.lo_id)) err("assessments/assessments", q.question_id, "lo_id", "learning objective không tồn tại (không được kiểm tra kiến thức ngoài curriculum)");
    for (const e of q.evidence_ids) if (!evid.has(e)) err("assessments/assessments", q.question_id, "evidence_ids", `evidence không tồn tại ${e}`);
    for (const t of q.test_case_ids) if (!tests.has(t)) err("assessments/assessments", q.question_id, "test_case_ids", `test không tồn tại ${t}`);
    // Câu dự đoán output phải khớp đúng kết quả một test đã kiểm chứng
    if (q.expected_output !== null && q.test_case_ids.length) {
      const expects = q.test_case_ids.flatMap((t) => tests.get(t)?.steps.map((s) => s.expect?.trim()) ?? []);
      if (!expects.includes(q.expected_output.trim())) err("assessments/assessments", q.question_id, "expected_output", "không khớp kỳ vọng của test case nào");
    }
    // Bộ đáp án phải chỉ đúng lựa chọn biểu diễn output thật, và chỉ một lựa chọn như vậy
    if (q.expected_output !== null && typeof q.correct_answer === "number" && q.options.length) {
      const k = checkAnswerKey(q.options, q.correct_answer, q.expected_output);
      if (k.status === "WRONG_KEY") err("assessments/assessments", q.question_id, "correct_answer", `output thật khớp lựa chọn ${k.matching.join(", ")}, không khớp đáp án ${q.correct_answer}`);
      if (k.status === "AMBIGUOUS") err("assessments/assessments", q.question_id, "options", `nhiều lựa chọn cùng khớp output thật: ${k.matching.join(", ")}`);
      if (k.status === "UNCHECKABLE") warn("assessments/assessments", q.question_id, "options", "không lựa chọn nào biểu diễn đúng expected_output — kiểm tra lại cách ghi lựa chọn");
    }
    if (q.question_type === "PREDICT_OUTPUT" && q.test_case_ids.length === 0) warn("assessments/assessments", q.question_id, "test_case_ids", "câu dự đoán output chưa có test kiểm chứng");
  }
  for (const x of d.exercises) {
    if (!los.has(x.lo_id)) err("exercises/exercises", x.exercise_id, "lo_id", "learning objective không tồn tại");
    for (const k of x.ku_ids) if (!units.has(k)) err("exercises/exercises", x.exercise_id, "ku_ids", `KU không tồn tại ${k}`);
    for (const t of x.test_case_ids) if (!tests.has(t)) err("exercises/exercises", x.exercise_id, "test_case_ids", `test không tồn tại ${t}`);
  }

  // 4. Đồ thị tri thức
  const nodes = new Set<string>([...units.keys(), ...[...(opts.lessonSlugs ?? new Set<string>())].map((s) => `LESSON:${s}`)]);
  if (!opts.lessonSlugs) for (const r of d.relationships) for (const n of [r.from_id, r.to_id]) if (n.startsWith("LESSON:")) nodes.add(n);
  for (const g of checkGraph(d.relationships, nodes)) err("graph/relationships", g.rel_id ?? "-", "graph", g.message);

  // 5. Trùng lặp ngữ nghĩa (gần trùng)
  const near = (file: string, items: { id: string; text: string }[], threshold: number) => {
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const s = similarity(items[i].text, items[j].text);
      if (s >= threshold) warn(file, items[i].id, "near_duplicate", `gần trùng với ${items[j].id} (Jaccard 3-gram = ${s.toFixed(2)})`);
    }
  };
  near("assessments/assessments", d.assessments.map((q) => ({ id: q.question_id, text: q.prompt_vi + " " + (q.code ?? "") })), 0.8);
  near("staging/claims", d.claims.map((c) => ({ id: c.claim_id, text: c.statement_en })), 0.8);
  near("staging/knowledge-units", d.units.map((u) => ({ id: u.ku_id, text: u.title_vi + " " + u.term_en })), 0.8);

  // 6. Bản quyền: phát hiện câu chữ sao chép nguyên văn từ nguồn được trích dẫn
  const srcShingles = new Map<string, Set<string>>();
  const getSh = (sid: string) => {
    if (!srcShingles.has(sid)) { const s = src.get(sid); const t = s ? snapshotText(s) : null; srcShingles.set(sid, t ? shingles(t) : new Set()); }
    return srcShingles.get(sid)!;
  };
  const copyCheck = (file: string, id: string, field: string, text: string, sourceIds: string[]) => {
    const mine = shingles(text);
    for (const sid of new Set(sourceIds)) {
      const theirs = getSh(sid);
      const hits = [...mine].filter((x) => theirs.has(x));
      if (!hits.length) continue;
      const lic = src.get(sid)?.license;
      const msg = `${hits.length} chuỗi ${SHINGLE} từ trùng nguyên văn với ${sid}, ví dụ: "${hits[0]}"`;
      if (lic?.derivative_use_allowed === true && lic.commercial_use_allowed === true) warn(file, id, field, msg + " — giấy phép cho phép, cần ghi nguồn");
      else err(file, id, field, msg + " — giấy phép KHÔNG cho phép tái sử dụng");
    }
  };
  for (const u of d.units) {
    const sids = d.evidence.filter((e) => u.claim_ids.includes(e.claim_id)).map((e) => e.source_id);
    const prose = [u.definition_vi, ...u.core_principles, ...u.use_cases, ...u.limitations, ...u.misconceptions.flatMap((m) => [m.wrong, m.right]), ...u.examples.map((e) => e.explanation_vi)].join("\n");
    copyCheck("staging/knowledge-units", u.ku_id, "prose", prose, sids);
    copyCheck("staging/knowledge-units", u.ku_id, "examples.code", u.examples.map((e) => e.code).join("\n"), sids);
  }
  for (const q of d.assessments) copyCheck("assessments/assessments", q.question_id, "prompt+code", [q.prompt_vi, q.explanation_vi, ...q.options, q.code ?? ""].join("\n"), q.evidence_ids.map((e) => evid.get(e)?.source_id ?? ""));

  // 7. Gate theo từng KU → trạng thái tự động
  const testPass = (t: string) => result.get(t)?.result === "PASS";
  const unitGate = d.units.map((u) => {
    const cs = u.claim_ids.map((c) => claims.get(c)!).filter(Boolean);
    const ownErrors = issues.filter((i) => i.severity === "ERROR" && (i.id === u.ku_id || u.claim_ids.includes(i.id) || cs.some((c) => c.evidence_ids.includes(i.id))));
    const sourceChecked = cs.length > 0 && cs.every((c) => c.verification.includes("PRIMARY_SOURCE_SUPPORTED")) && !cs.some((c) => c.verification.includes("DISPUTED") || c.verification.includes("REJECTED") || c.verification.includes("OUTDATED"));
    const allTests = [...new Set([...cs.flatMap((c) => c.test_case_ids), ...u.examples.map((e) => e.test_case_id).filter((x): x is string => !!x)])];
    const techOk = allTests.every(testPass);
    const licenseOk = cs.every((c) => c.evidence_ids.every((e) => { const s = src.get(evid.get(e)?.source_id ?? ""); return s && s.license.category !== "UNKNOWN_LICENSE" && s.license.category !== "RESTRICTED_CONTENT"; }));
    let target: ReviewStatus = "DRAFT";
    if (ownErrors.length === 0 && sourceChecked) target = "SOURCE_CHECKED";
    if (target === "SOURCE_CHECKED" && techOk) target = "TECHNICALLY_VALIDATED";
    if (target === "TECHNICALLY_VALIDATED" && licenseOk) target = "PENDING_REVIEW";
    return {
      ku_id: u.ku_id, target, source_checked: sourceChecked, tests_total: allTests.length, tests_passed: allTests.filter(testPass).length, license_ok: licenseOk,
      untested_claims: cs.filter((c) => c.test_case_ids.length === 0).map((c) => c.claim_id), errors: ownErrors.length,
    };
  });
  const recordGate = (id: string, evidenceIds: string[], testIds: string[]) => {
    const own = issues.filter((i) => i.severity === "ERROR" && i.id === id).length;
    const evOk = evidenceIds.every((e) => !!evid.get(e)?.snapshot_hash) && (evidenceIds.length > 0 || testIds.length > 0);
    const techOk = testIds.every(testPass);
    let target: ReviewStatus = "DRAFT";
    if (!own && evOk) target = "SOURCE_CHECKED";
    if (target === "SOURCE_CHECKED" && techOk) target = testIds.length ? "PENDING_REVIEW" : "PENDING_REVIEW";
    return target;
  };
  return { issues, unitGate, recordGate };
}

/** Chỉ nâng trong vùng trạng thái tự động; giữ nguyên quyết định của người. */
export function advance(current: ReviewStatus, target: ReviewStatus): ReviewStatus {
  if (!AUTO.includes(current)) return current;
  return target; // trong vùng tự động: luôn phản ánh đúng kết quả gate hiện tại (có thể hạ nếu gate trượt)
}

function main() {
  const write = !process.argv.includes("--no-write");
  const d = loadAll();
  const { issues, unitGate, recordGate } = runGate(d);
  for (const g of unitGate) { const u = d.units.find((x) => x.ku_id === g.ku_id)!; u.review_status = advance(u.review_status, g.target); }
  for (const q of d.assessments) q.review_status = advance(q.review_status, recordGate(q.question_id, q.evidence_ids, q.test_case_ids));
  for (const x of d.exercises) x.review_status = advance(x.review_status, recordGate(x.exercise_id, [], x.test_case_ids));
  for (const r of d.relationships) if (AUTO.includes(r.review_status)) r.review_status = issues.some((i) => i.severity === "ERROR" && i.id === r.rel_id) ? "DRAFT" : "PENDING_REVIEW";

  const errors = issues.filter((i) => i.severity === "ERROR"), warns = issues.filter((i) => i.severity === "WARN");
  const tr = d.techResults;
  const report = {
    generated_at: new Date().toISOString(), schema_version: SCHEMA_VERSION,
    totals: { errors: errors.length, warnings: warns.length },
    tests: { total: d.tests.length, executed: tr.length, pass: tr.filter((r) => r.result === "PASS").length, fail: tr.filter((r) => r.result === "FAIL").length, env_unavailable: tr.filter((r) => r.result === "ENVIRONMENT_UNAVAILABLE").length, not_run: d.tests.filter((t) => !tr.some((r) => r.test_case_id === t.test_case_id)).map((t) => t.test_case_id) },
    units: unitGate, issues,
  };
  if (write) {
    writeJsonl(P.units, d.units); writeJsonl(P.assessments, d.assessments); writeJsonl(P.exercises, d.exercises); writeJsonl(P.relationships, d.relationships);
    writeJson(P.qualityReport, report);
  }
  for (const i of errors) console.log(`✗ [${i.file}] ${i.id}.${i.field}: ${i.message}`);
  for (const i of warns) console.log(`! [${i.file}] ${i.id}.${i.field}: ${i.message}`);
  for (const g of unitGate) console.log(`  ${g.ku_id}: ${g.target} · tests ${g.tests_passed}/${g.tests_total} · claims chưa test: ${g.untested_claims.length}`);
  console.log(`\nQuality gate: ${errors.length} lỗi, ${warns.length} cảnh báo`);
  process.exitCode = errors.length ? 1 : 0;
}

if (process.argv[1] && /quality-gate/.test(process.argv[1])) main();
