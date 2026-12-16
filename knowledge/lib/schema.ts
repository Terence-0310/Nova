/**
 * NOVA Knowledge Repository — schema dùng chung (nguồn chân lý duy nhất).
 *
 * Mọi bản ghi trong knowledge/** (JSONL) và mọi bảng Knowledge* trong Prisma đều theo các kiểu dưới đây.
 * Validator viết tay (không thêm dependency) — tương đương JSON Schema: kiểu, enum, bắt buộc, định dạng ID.
 *
 * Nguyên tắc: trường không xác định được để null (không bịa). Không có boolean "is_verified" —
 * chất lượng được mô tả bằng nhiều chiều độc lập (verification, technical, license, review).
 */

export const SCHEMA_VERSION = "1.0.0";

// ───────────── Enums ─────────────

export const SOURCE_TYPES = [
  "CURRICULUM_FRAMEWORK", "STANDARD", "LANGUAGE_SPEC", "OFFICIAL_DOCS", "UNIVERSITY_COURSE",
  "OPEN_TEXTBOOK", "BOOK", "PEER_REVIEWED_PAPER", "CONFERENCE_PAPER", "PREPRINT", "TECHNICAL_REPORT",
  "COMMUNITY", "LEGAL_NOTICE",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** Mức thẩm quyền theo master prompt §6. */
export const SOURCE_AUTHORITY = ["A_PRIMARY", "B_ACADEMIC", "C_PUBLISHED_BOOK", "D_RESEARCH", "E_COMMUNITY"] as const;
export type SourceAuthority = (typeof SOURCE_AUTHORITY)[number];

/** Trạng thái truy cập nguồn (§7). Chỉ CONTENT_INSPECTED / EVIDENCE_EXTRACTED nghĩa là đã thực sự đọc. */
export const ACCESS_STATUS = [
  "DISCOVERED", "METADATA_VERIFIED", "ACCESSIBLE", "CONTENT_INSPECTED", "EVIDENCE_EXTRACTED",
  "BLOCKED", "LICENSE_RESTRICTED", "DEPRECATED", "REJECTED",
] as const;
export type AccessStatus = (typeof ACCESS_STATUS)[number];

/** Phân loại quyền sử dụng (§8) — độc lập với độ tin cậy chuyên môn. */
export const LICENSE_CATEGORIES = [
  "COMMERCIAL_REUSE_ALLOWED", "ATTRIBUTION_REQUIRED", "SHARE_ALIKE_REQUIRED", "NON_COMMERCIAL_ONLY",
  "NO_DERIVATIVES", "REFERENCE_ONLY", "UNKNOWN_LICENSE", "RESTRICTED_CONTENT",
] as const;
export type LicenseCategory = (typeof LICENSE_CATEGORIES)[number];

/** Ba giá trị: true / false / null (= chưa xác định, KHÔNG được coi là cho phép). */
export type TriState = boolean | null;

export const TAXONOMY_LEVELS = ["DOMAIN", "SUBJECT", "MODULE", "TOPIC", "SUBTOPIC"] as const;
export type TaxonomyLevel = (typeof TAXONOMY_LEVELS)[number];

export const DIFFICULTY = ["FOUNDATION", "CORE", "INTERMEDIATE", "ADVANCED", "PROFESSIONAL"] as const;
export type Difficulty = (typeof DIFFICULTY)[number];

/** Các chiều xác minh của một claim (§12). Nhiều giá trị có thể cùng tồn tại. */
export const VERIFICATION_LEVELS = [
  "UNVERIFIED", "PRIMARY_SOURCE_SUPPORTED", "MULTIPLE_SOURCES_SUPPORTED", "TECHNICALLY_TESTED",
  "HUMAN_REVIEWED", "DISPUTED", "OUTDATED", "REJECTED",
] as const;
export type VerificationLevel = (typeof VERIFICATION_LEVELS)[number];

/** Vòng đời kiểm duyệt của mọi bản ghi xuất bản được (§22). */
export const REVIEW_STATUS = [
  "DRAFT", "SOURCE_CHECKED", "TECHNICALLY_VALIDATED", "PENDING_REVIEW", "APPROVED", "PUBLISHED",
  "NEEDS_REVISION", "REJECTED",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUS)[number];

export const TECH_RESULT = ["PASS", "FAIL", "NOT_TESTED", "NOT_APPLICABLE", "ENVIRONMENT_UNAVAILABLE"] as const;
export type TechResult = (typeof TECH_RESULT)[number];

export const RELATION_TYPES = [
  "REQUIRES", "RECOMMENDS", "PART_OF", "RELATED_TO", "EXTENDS", "IMPLEMENTS", "CONTRASTS_WITH",
  "USED_IN", "ALTERNATIVE_TO", "SUPERSEDES", "DEPRECATED_BY",
] as const;
export type RelationType = (typeof RELATION_TYPES)[number];

export const QUESTION_TYPES = [
  "MULTIPLE_CHOICE", "MULTIPLE_SELECT", "TRUE_FALSE", "FILL_BLANK", "CODE_READING", "PREDICT_OUTPUT",
  "DEBUGGING", "CODE_COMPLETION", "SQL_QUERY", "CONCEPT_EXPLANATION", "PRACTICAL", "SCENARIO",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const REVIEWER_TYPES = ["AI_AGENT", "AUTOMATED_CHECK", "HUMAN_EXPERT"] as const;
export type ReviewerType = (typeof REVIEWER_TYPES)[number];

export const SQL_ENGINES = ["postgresql", "sqlite"] as const;
export type SqlEngine = (typeof SQL_ENGINES)[number];

// ───────────── Records ─────────────

export interface LicenseInfo {
  license_type: string | null;      // ví dụ "PostgreSQL License", "Public Domain"
  license_url: string | null;
  category: LicenseCategory;
  commercial_use_allowed: TriState;
  redistribution_allowed: TriState;
  derivative_use_allowed: TriState;
  attribution_required: TriState;
  /** Được phép lưu snapshot nguyên văn vào kho raw-authorized (local, không commit). */
  raw_storage_allowed: TriState;
  evidence: string | null;          // câu/đoạn trong legal notice làm căn cứ phân loại
}

export interface SourceRecord {
  source_id: string;                // SRC-<PUBLISHER>-<SLUG>
  canonical_url: string;
  publisher: string | null;
  author: string | null;
  title: string;
  source_type: SourceType;
  publication_date: string | null;  // YYYY | YYYY-MM | YYYY-MM-DD
  edition: string | null;
  version: string | null;           // phiên bản công nghệ/tài liệu, ví dụ "PostgreSQL 18"
  language: string;                 // BCP-47: en, vi
  isbn: string | null;
  doi: string | null;
  source_authority: SourceAuthority;
  access_status: AccessStatus;
  retrieved_at: string | null;      // ISO, do pipeline ghi
  last_verified_at: string | null;
  content_hash: string | null;      // sha256 snapshot, do pipeline ghi
  license: LicenseInfo;
  license_source_id: string | null; // nguồn legal notice làm căn cứ giấy phép
  human_review_required: boolean;
  fetch_allowed: boolean;           // pipeline có được tải nội dung không
  related_domains: string[];
  related_topics: string[];
  verification_notes: string | null;
}

export interface TaxonomyNode {
  id: string;                       // D-xx, S-xx-yy, M-…, T-…
  level: TaxonomyLevel;
  parent_id: string | null;
  title_vi: string;
  title_en: string;
  aliases: string[];
  /** Mã Knowledge Area CS2023 tương ứng (nếu có) — đối chiếu, không phải nguồn bằng chứng cho nội dung. */
  cs2023_ka: string[];
  priority_batch: number | null;    // 0–5 theo §20
  status: "ACTIVE" | "PLANNED";
  source_ids: string[];
}

export interface KnowledgeUnit {
  ku_id: string;                    // KU-<SUBJECT>-<TOPIC>-NNN
  topic_id: string;
  title_vi: string;
  term_en: string;
  aliases: string[];
  definition_vi: string;
  core_principles: string[];
  learning_objectives: { lo_id: string; text_vi: string }[];
  applicable_technology: string[];
  applicable_version: string | null;
  related_concepts: string[];       // ku_id hoặc thuật ngữ tự do
  use_cases: string[];
  limitations: string[];
  misconceptions: { wrong: string; right: string }[];
  examples: Example[];
  difficulty: Difficulty;
  est_minutes: number;
  claim_ids: string[];
  license_status: "NOVA_ORIGINAL";  // văn bản giải thích do NOVA tự viết; nguồn chỉ là bằng chứng
  content_version: number;
  review_status: ReviewStatus;
  /** Liên kết bài học hiện có của NOVA (Lesson.slug). */
  lesson_slugs: string[];
}

export interface Example {
  example_id: string;
  title_vi: string;
  engine: SqlEngine | null;
  code: string;
  explanation_vi: string;
  test_case_id: string | null;
}

export interface KnowledgeClaim {
  claim_id: string;                 // CL-<KU suffix>-NN
  ku_id: string;
  statement_vi: string;
  statement_en: string;
  /** Phạm vi áp dụng: "SQL standard", "PostgreSQL 18", "SQLite 3"… — không gộp claim khác ngữ cảnh. */
  scope: string;
  verification: VerificationLevel[];
  evidence_ids: string[];
  test_case_ids: string[];
  importance: "CRITICAL" | "STANDARD";
  notes: string | null;
}

export interface EvidenceRecord {
  evidence_id: string;              // EV-NNNN
  claim_id: string;
  source_id: string;
  document_section: string | null;
  chapter: string | null;
  heading: string | null;
  page_number: number | null;
  anchor_url: string;
  /** Trích đoạn ngắn nguyên văn (≤ 300 ký tự) để máy kiểm tra có tồn tại trong snapshot. Không phải nội dung xuất bản. */
  excerpt: string;
  evidence_summary_vi: string;
  applicable_version: string | null;
  snapshot_hash: string | null;     // content_hash của snapshot lúc trích
  verification_method: string;
  verification_result: "SUPPORTS" | "PARTIALLY_SUPPORTS" | "CONTRADICTS" | "NOT_FOUND";
  verified_at: string;
  reviewer_type: ReviewerType;
}

export interface Relationship {
  rel_id: string;
  from_id: string;                  // ku_id
  to_id: string;                    // ku_id, hoặc "LESSON:<slug>" cho bài học NOVA hiện có
  type: RelationType;
  rationale_vi: string;
  review_status: ReviewStatus;
}

export interface SqlStep {
  session?: "A" | "B";
  sql: string;
  /** Kết quả mong đợi (psql -At / sqlite3 -list, dấu '|' ngăn cột, xuống dòng ngăn hàng). Bỏ qua = không so. */
  expect?: string;
  /** Mong đợi lỗi chứa chuỗi này. */
  expect_error?: string;
}

export interface TestCase {
  test_case_id: string;             // TC-NNNN
  engine: SqlEngine;
  engine_version_min: string | null;
  description_vi: string;
  setup: string;                    // SQL chạy trước (session A)
  steps: SqlStep[];
}

export interface Assessment {
  question_id: string;              // Q-<TOPIC>-NNNN
  ku_ids: string[];
  lo_id: string;
  question_type: QuestionType;
  difficulty: Difficulty;
  prompt_vi: string;
  code: string | null;
  options: string[];                // rỗng với FILL_BLANK / tự luận
  /** Index (MC/TF/PREDICT…), mảng index (MULTIPLE_SELECT), hoặc danh sách đáp án chấp nhận (FILL_BLANK). */
  correct_answer: number | number[] | string[];
  explanation_vi: string;
  common_mistakes: string[];
  expected_output: string | null;
  test_case_ids: string[];
  evidence_ids: string[];
  applicable_version: string | null;
  review_status: ReviewStatus;
}

export interface Exercise {
  exercise_id: string;              // EX-<TOPIC>-NNN
  ku_ids: string[];
  lo_id: string;
  title_vi: string;
  difficulty: Difficulty;
  task_vi: string;
  starter_sql: string | null;
  reference_solution: string;
  test_case_ids: string[];
  hints: string[];
  review_status: ReviewStatus;
}

export interface TechResultRecord {
  test_case_id: string;
  engine: SqlEngine;
  engine_version: string | null;
  result: TechResult;
  detail: string | null;
  ran_at: string;
}

// ───────────── Validator ─────────────

export type Issue = { file: string; id: string; field: string; message: string; severity: "ERROR" | "WARN" };

type Rule = (v: unknown) => string | null;
const isStr: Rule = (v) => (typeof v === "string" && v.trim() !== "" ? null : "phải là chuỗi không rỗng");
const isStrOrNull: Rule = (v) => (v === null || typeof v === "string" ? null : "phải là chuỗi hoặc null");
const isBool: Rule = (v) => (typeof v === "boolean" ? null : "phải là boolean");
const isTri: Rule = (v) => (v === null || typeof v === "boolean" ? null : "phải là true/false/null");
const isNum: Rule = (v) => (typeof v === "number" && Number.isFinite(v) ? null : "phải là số");
const isNumOrNull: Rule = (v) => (v === null || (typeof v === "number" && Number.isFinite(v)) ? null : "phải là số hoặc null");
const isStrArr: Rule = (v) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? null : "phải là mảng chuỗi");
const isArr: Rule = (v) => (Array.isArray(v) ? null : "phải là mảng");
const oneOf = (vals: readonly string[]): Rule => (v) => (typeof v === "string" && vals.includes(v) ? null : `phải thuộc {${vals.join(", ")}}`);
const enumArr = (vals: readonly string[]): Rule => (v) =>
  Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && vals.includes(x)) ? null : `phải là mảng (≥1) thuộc {${vals.join(", ")}}`;
const pattern = (re: RegExp): Rule => (v) => (typeof v === "string" && re.test(v) ? null : `không khớp định dạng ${re}`);
const isoOrNull: Rule = (v) => (v === null || (typeof v === "string" && !Number.isNaN(Date.parse(v))) ? null : "phải là thời điểm ISO hoặc null");
const httpsUrl: Rule = (v) => {
  if (typeof v !== "string") return "phải là URL";
  try { const u = new URL(v); return u.protocol === "https:" || u.protocol === "http:" ? null : "phải là http(s) URL"; } catch { return "URL không hợp lệ"; }
};

export const ID = {
  source: /^SRC-[A-Z0-9]+(-[A-Z0-9]+)+$/,
  taxonomy: /^(D|S|M|T|ST)-[A-Z0-9]+(-[A-Z0-9]+)*$/,
  ku: /^KU-[A-Z0-9]+-[A-Z0-9]+-\d{3}$/,
  lo: /^LO-[A-Z0-9]+-[A-Z0-9]+-\d{3}-\d{2}$/,
  claim: /^CL-[A-Z0-9]+-[A-Z0-9]+-\d{3}-\d{2}$/,
  evidence: /^EV-\d{4}$/,
  rel: /^REL-\d{4}$/,
  test: /^TC-\d{4}$/,
  question: /^Q-[A-Z0-9]+-\d{4}$/,
  exercise: /^EX-[A-Z0-9]+-\d{3}$/,
  example: /^EXM-[A-Z0-9]+-\d{3}$/,
};

function check(file: string, id: string, rec: Record<string, unknown>, rules: Record<string, Rule>, out: Issue[]) {
  for (const [field, rule] of Object.entries(rules)) {
    if (!(field in rec)) { out.push({ file, id, field, message: "thiếu trường bắt buộc", severity: "ERROR" }); continue; }
    const msg = rule(rec[field]);
    if (msg) out.push({ file, id, field, message: msg, severity: "ERROR" });
  }
}

export function validateSource(r: SourceRecord, file = "sources", out: Issue[] = []): Issue[] {
  const rec = r as unknown as Record<string, unknown>;
  check(file, r.source_id, rec, {
    source_id: pattern(ID.source), canonical_url: httpsUrl, publisher: isStrOrNull, author: isStrOrNull, title: isStr,
    source_type: oneOf(SOURCE_TYPES), publication_date: isStrOrNull, edition: isStrOrNull, version: isStrOrNull,
    language: isStr, isbn: isStrOrNull, doi: isStrOrNull, source_authority: oneOf(SOURCE_AUTHORITY),
    access_status: oneOf(ACCESS_STATUS), retrieved_at: isoOrNull, last_verified_at: isoOrNull, content_hash: isStrOrNull,
    license_source_id: isStrOrNull, human_review_required: isBool, fetch_allowed: isBool, related_domains: isStrArr,
    related_topics: isStrArr, verification_notes: isStrOrNull,
  }, out);
  const lic = r.license as unknown as Record<string, unknown> | undefined;
  if (!lic || typeof lic !== "object") out.push({ file, id: r.source_id, field: "license", message: "thiếu license", severity: "ERROR" });
  else check(file, r.source_id, lic, {
    license_type: isStrOrNull, license_url: isStrOrNull, category: oneOf(LICENSE_CATEGORIES), commercial_use_allowed: isTri,
    redistribution_allowed: isTri, derivative_use_allowed: isTri, attribution_required: isTri, raw_storage_allowed: isTri, evidence: isStrOrNull,
  }, out);
  // Nhất quán logic
  if (r.license?.category === "COMMERCIAL_REUSE_ALLOWED" && r.license.commercial_use_allowed !== true)
    out.push({ file, id: r.source_id, field: "license", message: "category COMMERCIAL_REUSE_ALLOWED nhưng commercial_use_allowed ≠ true", severity: "ERROR" });
  if (r.license?.category === "UNKNOWN_LICENSE" && (r.license.commercial_use_allowed === true || r.license.raw_storage_allowed === true))
    out.push({ file, id: r.source_id, field: "license", message: "giấy phép chưa rõ không được đánh dấu cho phép", severity: "ERROR" });
  if (r.fetch_allowed && r.license?.raw_storage_allowed !== true && r.license?.category !== "REFERENCE_ONLY")
    out.push({ file, id: r.source_id, field: "fetch_allowed", message: "chỉ tải nội dung khi giấy phép cho phép lưu/xử lý (hoặc REFERENCE_ONLY để đọc, không lưu)", severity: "WARN" });
  if ((r.access_status === "CONTENT_INSPECTED" || r.access_status === "EVIDENCE_EXTRACTED") && !r.content_hash)
    out.push({ file, id: r.source_id, field: "access_status", message: "đánh dấu đã đọc nhưng không có content_hash của lần tải thật", severity: "ERROR" });
  return out;
}

export function validateTaxonomy(n: TaxonomyNode, file = "taxonomy", out: Issue[] = []): Issue[] {
  check(file, n.id, n as unknown as Record<string, unknown>, {
    id: pattern(ID.taxonomy), level: oneOf(TAXONOMY_LEVELS), parent_id: isStrOrNull, title_vi: isStr, title_en: isStr,
    aliases: isStrArr, cs2023_ka: isStrArr, priority_batch: isNumOrNull, status: oneOf(["ACTIVE", "PLANNED"]), source_ids: isStrArr,
  }, out);
  if (n.level !== "DOMAIN" && !n.parent_id) out.push({ file, id: n.id, field: "parent_id", message: "node không phải DOMAIN phải có parent", severity: "ERROR" });
  if (n.level === "DOMAIN" && n.parent_id) out.push({ file, id: n.id, field: "parent_id", message: "DOMAIN không có parent", severity: "ERROR" });
  return out;
}

export function validateUnit(u: KnowledgeUnit, file = "units", out: Issue[] = []): Issue[] {
  const rec = u as unknown as Record<string, unknown>;
  check(file, u.ku_id, rec, {
    ku_id: pattern(ID.ku), topic_id: pattern(ID.taxonomy), title_vi: isStr, term_en: isStr, aliases: isStrArr, definition_vi: isStr,
    core_principles: isStrArr, learning_objectives: isArr, applicable_technology: isStrArr, applicable_version: isStrOrNull,
    related_concepts: isStrArr, use_cases: isStrArr, limitations: isStrArr, misconceptions: isArr, examples: isArr,
    difficulty: oneOf(DIFFICULTY), est_minutes: isNum, claim_ids: isStrArr, license_status: oneOf(["NOVA_ORIGINAL"]),
    content_version: isNum, review_status: oneOf(REVIEW_STATUS), lesson_slugs: isStrArr,
  }, out);
  (u.learning_objectives ?? []).forEach((lo, i) => {
    if (!ID.lo.test(lo.lo_id)) out.push({ file, id: u.ku_id, field: `learning_objectives[${i}].lo_id`, message: "sai định dạng LO", severity: "ERROR" });
    if (!lo.text_vi?.trim()) out.push({ file, id: u.ku_id, field: `learning_objectives[${i}].text_vi`, message: "rỗng", severity: "ERROR" });
  });
  (u.examples ?? []).forEach((e, i) => {
    if (!ID.example.test(e.example_id)) out.push({ file, id: u.ku_id, field: `examples[${i}].example_id`, message: "sai định dạng", severity: "ERROR" });
    if (!e.code?.trim() || !e.explanation_vi?.trim()) out.push({ file, id: u.ku_id, field: `examples[${i}]`, message: "thiếu code/giải thích", severity: "ERROR" });
  });
  if ((u.learning_objectives ?? []).length === 0) out.push({ file, id: u.ku_id, field: "learning_objectives", message: "cần ≥ 1 mục tiêu học", severity: "ERROR" });
  if ((u.claim_ids ?? []).length === 0) out.push({ file, id: u.ku_id, field: "claim_ids", message: "đơn vị kiến thức cần ≥ 1 claim có bằng chứng", severity: "ERROR" });
  return out;
}

export function validateClaim(c: KnowledgeClaim, file = "claims", out: Issue[] = []): Issue[] {
  check(file, c.claim_id, c as unknown as Record<string, unknown>, {
    claim_id: pattern(ID.claim), ku_id: pattern(ID.ku), statement_vi: isStr, statement_en: isStr, scope: isStr,
    verification: enumArr(VERIFICATION_LEVELS), evidence_ids: isStrArr, test_case_ids: isStrArr,
    importance: oneOf(["CRITICAL", "STANDARD"]), notes: isStrOrNull,
  }, out);
  if (c.verification?.includes("HUMAN_REVIEWED"))
    out.push({ file, id: c.claim_id, field: "verification", message: "HUMAN_REVIEWED chỉ được ghi bởi người kiểm duyệt (qua review record), không ghi tay trong dataset", severity: "ERROR" });
  return out;
}

export function validateEvidence(e: EvidenceRecord, file = "evidence", out: Issue[] = []): Issue[] {
  check(file, e.evidence_id, e as unknown as Record<string, unknown>, {
    evidence_id: pattern(ID.evidence), claim_id: pattern(ID.claim), source_id: pattern(ID.source), document_section: isStrOrNull,
    chapter: isStrOrNull, heading: isStrOrNull, page_number: isNumOrNull, anchor_url: httpsUrl, excerpt: isStr,
    evidence_summary_vi: isStr, applicable_version: isStrOrNull, snapshot_hash: isStrOrNull, verification_method: isStr,
    verification_result: oneOf(["SUPPORTS", "PARTIALLY_SUPPORTS", "CONTRADICTS", "NOT_FOUND"]), verified_at: isoOrNull,
    reviewer_type: oneOf(REVIEWER_TYPES),
  }, out);
  if (typeof e.excerpt === "string" && e.excerpt.length > 300)
    out.push({ file, id: e.evidence_id, field: "excerpt", message: "trích đoạn > 300 ký tự (chỉ trích tối thiểu làm bằng chứng)", severity: "ERROR" });
  if (e.reviewer_type === "HUMAN_EXPERT")
    out.push({ file, id: e.evidence_id, field: "reviewer_type", message: "HUMAN_EXPERT chỉ được ghi qua quy trình kiểm duyệt", severity: "ERROR" });
  return out;
}

export function validateRelationship(r: Relationship, file = "relationships", out: Issue[] = []): Issue[] {
  check(file, r.rel_id, r as unknown as Record<string, unknown>, {
    rel_id: pattern(ID.rel), from_id: isStr, to_id: isStr, type: oneOf(RELATION_TYPES), rationale_vi: isStr, review_status: oneOf(REVIEW_STATUS),
  }, out);
  return out;
}

export function validateTestCase(t: TestCase, file = "tests", out: Issue[] = []): Issue[] {
  check(file, t.test_case_id, t as unknown as Record<string, unknown>, {
    test_case_id: pattern(ID.test), engine: oneOf(SQL_ENGINES), engine_version_min: isStrOrNull, description_vi: isStr, setup: (v) => (typeof v === "string" ? null : "phải là chuỗi"), steps: isArr,
  }, out);
  (t.steps ?? []).forEach((s, i) => {
    if (!s.sql?.trim()) out.push({ file, id: t.test_case_id, field: `steps[${i}].sql`, message: "rỗng", severity: "ERROR" });
    if (s.session && !["A", "B"].includes(s.session)) out.push({ file, id: t.test_case_id, field: `steps[${i}].session`, message: "A|B", severity: "ERROR" });
    if (s.session === "B" && t.engine !== "postgresql") out.push({ file, id: t.test_case_id, field: `steps[${i}].session`, message: "hai phiên chỉ hỗ trợ postgresql", severity: "ERROR" });
  });
  if (!(t.steps ?? []).some((s) => s.expect !== undefined || s.expect_error !== undefined))
    out.push({ file, id: t.test_case_id, field: "steps", message: "test không có kỳ vọng nào để so", severity: "ERROR" });
  return out;
}

export function validateAssessment(q: Assessment, file = "assessments", out: Issue[] = []): Issue[] {
  check(file, q.question_id, q as unknown as Record<string, unknown>, {
    question_id: pattern(ID.question), ku_ids: isStrArr, lo_id: pattern(ID.lo), question_type: oneOf(QUESTION_TYPES), difficulty: oneOf(DIFFICULTY),
    prompt_vi: isStr, code: isStrOrNull, options: isStrArr, explanation_vi: isStr, common_mistakes: isStrArr, expected_output: isStrOrNull,
    test_case_ids: isStrArr, evidence_ids: isStrArr, applicable_version: isStrOrNull, review_status: oneOf(REVIEW_STATUS),
  }, out);
  const id = q.question_id, opts = q.options ?? [], a = q.correct_answer;
  const optionTypes: QuestionType[] = ["MULTIPLE_CHOICE", "TRUE_FALSE", "CODE_READING", "PREDICT_OUTPUT", "SCENARIO", "DEBUGGING"];
  if (optionTypes.includes(q.question_type)) {
    if (opts.length < 2) out.push({ file, id, field: "options", message: "cần ≥ 2 lựa chọn", severity: "ERROR" });
    if (typeof a !== "number" || a < 0 || a >= opts.length) out.push({ file, id, field: "correct_answer", message: "phải là index hợp lệ", severity: "ERROR" });
  }
  if (q.question_type === "MULTIPLE_SELECT") {
    if (!Array.isArray(a) || a.length < 1 || !a.every((x) => typeof x === "number" && x >= 0 && x < opts.length))
      out.push({ file, id, field: "correct_answer", message: "MULTIPLE_SELECT cần mảng index hợp lệ", severity: "ERROR" });
    else if (new Set<number>(a as number[]).size !== a.length) out.push({ file, id, field: "correct_answer", message: "index trùng", severity: "ERROR" });
  }
  if (q.question_type === "FILL_BLANK" && (!Array.isArray(a) || a.length === 0 || !a.every((x) => typeof x === "string" && x.trim())))
    out.push({ file, id, field: "correct_answer", message: "FILL_BLANK cần danh sách đáp án chấp nhận", severity: "ERROR" });
  const norm = opts.map((o) => o.trim().toLowerCase().replace(/\s+/g, " "));
  if (new Set(norm).size !== norm.length) out.push({ file, id, field: "options", message: "có lựa chọn trùng nhau", severity: "ERROR" });
  if (q.question_type === "TRUE_FALSE" && opts.length !== 2) out.push({ file, id, field: "options", message: "TRUE_FALSE cần đúng 2 lựa chọn", severity: "ERROR" });
  if ((q.evidence_ids ?? []).length === 0 && (q.test_case_ids ?? []).length === 0)
    out.push({ file, id, field: "evidence_ids", message: "câu hỏi cần ít nhất một bằng chứng hoặc test case", severity: "ERROR" });
  return out;
}

export function validateExercise(x: Exercise, file = "exercises", out: Issue[] = []): Issue[] {
  check(file, x.exercise_id, x as unknown as Record<string, unknown>, {
    exercise_id: pattern(ID.exercise), ku_ids: isStrArr, lo_id: pattern(ID.lo), title_vi: isStr, difficulty: oneOf(DIFFICULTY), task_vi: isStr,
    starter_sql: isStrOrNull, reference_solution: isStr, test_case_ids: isStrArr, hints: isStrArr, review_status: oneOf(REVIEW_STATUS),
  }, out);
  if ((x.test_case_ids ?? []).length === 0) out.push({ file, id: x.exercise_id, field: "test_case_ids", message: "bài thực hành cần test case", severity: "ERROR" });
  return out;
}
