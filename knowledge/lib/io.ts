/** Đọc/ghi dataset tri thức (JSONL/JSON), hash, chuẩn hóa URL. Không phụ thuộc DB. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const KB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Vị trí các tầng dữ liệu (§10, §19). raw-authorized/ và checkpoints/ không commit (xem .gitignore). */
export const P = {
  taxonomy: path.join(KB_ROOT, "config", "taxonomy.json"),
  pipeline: path.join(KB_ROOT, "config", "pipeline.json"),
  sources: path.join(KB_ROOT, "catalog", "sources.jsonl"),
  fetchLog: path.join(KB_ROOT, "catalog", "fetch-log.jsonl"),
  units: path.join(KB_ROOT, "staging", "knowledge-units.jsonl"),
  claims: path.join(KB_ROOT, "staging", "claims.jsonl"),
  evidence: path.join(KB_ROOT, "evidence", "evidence.jsonl"),
  relationships: path.join(KB_ROOT, "graph", "relationships.jsonl"),
  tests: path.join(KB_ROOT, "tests", "test-cases.jsonl"),
  techResults: path.join(KB_ROOT, "reports", "technical-results.jsonl"),
  assessments: path.join(KB_ROOT, "assessments", "assessments.jsonl"),
  exercises: path.join(KB_ROOT, "exercises", "exercises.jsonl"),
  manifest: path.join(KB_ROOT, "manifests", "dataset-manifest.json"),
  qualityReport: path.join(KB_ROOT, "reports", "quality-report.json"),
  evidenceReport: path.join(KB_ROOT, "reports", "evidence-verification.json"),
  raw: path.join(KB_ROOT, "raw-authorized"),
  checkpoints: path.join(KB_ROOT, "checkpoints"),
};

export function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.trimStart().startsWith("//")).map((l, i) => {
    try { return JSON.parse(l) as T; } catch (e) { throw new Error(`${path.relative(KB_ROOT, file)}:${i + 1} JSON lỗi: ${(e as Error).message}`); }
  });
}

/** Ghi JSONL ổn định (một bản ghi một dòng, giữ thứ tự) để diff Git dễ đọc. Ghi qua file tạm rồi rename (không hỏng file khi bị ngắt). */
export function writeJsonl<T>(file: string, rows: T[]) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""));
  fs.renameSync(tmp, file);
}

export function readJson<T>(file: string): T { return JSON.parse(fs.readFileSync(file, "utf8")) as T; }
export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

export function appendJsonl(file: string, row: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(row) + "\n");
}

export const sha256 = (data: string | Buffer) => crypto.createHash("sha256").update(data).digest("hex");

/** Chuẩn hóa URL để so trùng: bỏ fragment, tham số theo dõi, '/' cuối, hạ chữ thường host. */
export function canonicalUrl(raw: string): string {
  const u = new URL(raw);
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$)/i.test(k)) u.searchParams.delete(k);
  let s = u.toString();
  if (s.endsWith("/") && u.pathname !== "/") s = s.slice(0, -1);
  return s;
}

/** Chuẩn hóa văn bản để so khớp trích đoạn: gộp khoảng trắng, thống nhất dấu nháy/gạch. */
export function normalizeText(s: string): string {
  return s
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?)\]])/g, "$1")   // "COMMIT , and" (do thẻ HTML tách) → "COMMIT, and"
    .replace(/([(\[])\s+/g, "$1")
    .trim()
    .toLowerCase();
}

/** Chuẩn hóa tiêu đề để phát hiện trùng (bỏ dấu tiếng Việt, ký tự đặc biệt). */
export function normalizeTitle(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Độ tương đồng Jaccard trên tập 3-gram ký tự (phát hiện gần trùng, không cần mô hình ngoài). */
export function similarity(a: string, b: string): number {
  const grams = (s: string) => {
    const t = normalizeTitle(s), g = new Set<string>();
    for (let i = 0; i + 3 <= t.length; i++) g.add(t.slice(i, i + 3));
    return g;
  };
  const A = grams(a), B = grams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** HTML → văn bản thuần (đủ cho tài liệu kỹ thuật tĩnh). Giữ ranh giới khối bằng xuống dòng. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|pre|dt|dd|table|section)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function loadAll() {
  return {
    sources: readJsonl<import("./schema").SourceRecord>(P.sources),
    taxonomy: fs.existsSync(P.taxonomy) ? readJson<{ nodes: import("./schema").TaxonomyNode[] }>(P.taxonomy).nodes : [],
    units: readJsonl<import("./schema").KnowledgeUnit>(P.units),
    claims: readJsonl<import("./schema").KnowledgeClaim>(P.claims),
    evidence: readJsonl<import("./schema").EvidenceRecord>(P.evidence),
    relationships: readJsonl<import("./schema").Relationship>(P.relationships),
    tests: readJsonl<import("./schema").TestCase>(P.tests),
    techResults: readJsonl<import("./schema").TechResultRecord>(P.techResults),
    assessments: readJsonl<import("./schema").Assessment>(P.assessments),
    exercises: readJsonl<import("./schema").Exercise>(P.exercises),
  };
}
export type Dataset = ReturnType<typeof loadAll>;
