/**
 * Dataset manifest (§19): mọi con số được ĐẾM từ file thật, checksum = sha256 của từng file dữ liệu.
 *
 *   npx tsx knowledge/scripts/build-manifest.ts
 */
import fs from "node:fs";
import path from "node:path";
import { P, KB_ROOT, loadAll, writeJson, sha256, readJson } from "../lib/io";
import { SCHEMA_VERSION } from "../lib/schema";

const DATA_FILES = [P.taxonomy, P.sources, P.units, P.claims, P.evidence, P.relationships, P.tests, P.techResults, P.assessments, P.exercises];

function main() {
  const d = loadAll();
  const prev = fs.existsSync(P.manifest) ? readJson<{ dataset_version: string; checksum: string; created_at: string }>(P.manifest) : null;
  const files = DATA_FILES.filter((f) => fs.existsSync(f)).map((f) => ({ path: path.relative(KB_ROOT, f).replace(/\\/g, "/"), sha256: sha256(fs.readFileSync(f)), bytes: fs.statSync(f).size }));
  const checksum = sha256(files.map((f) => `${f.path}:${f.sha256}`).join("\n"));

  // Phiên bản tăng (patch) chỉ khi nội dung đổi → chạy lại không tạo phiên bản giả.
  let version = prev?.dataset_version ?? "0.1.0";
  if (prev && prev.checksum !== checksum) { const [a, b, c] = version.split(".").map(Number); version = `${a}.${b}.${c + 1}`; }

  const count = <T,>(rows: T[], key: (r: T) => string) => rows.reduce<Record<string, number>>((m, r) => ((m[key(r)] = (m[key(r)] ?? 0) + 1), m), {});
  const read = (s: string) => s === "CONTENT_INSPECTED" || s === "EVIDENCE_EXTRACTED";
  const status = (rows: { review_status: string }[]) => count(rows, (r) => r.review_status);
  const all = [...d.units, ...d.assessments, ...d.exercises];
  const tr = d.techResults;

  const manifest = {
    dataset_id: "nova-knowledge",
    dataset_version: version,
    schema_version: SCHEMA_VERSION,
    created_at: prev?.created_at ?? new Date().toISOString(),
    updated_at: prev && prev.checksum === checksum ? (readJson<{ updated_at: string }>(P.manifest).updated_at) : new Date().toISOString(),
    scope_note: "Batch 0 — lát cắt SQL Transactions (PostgreSQL 18, SQLite 3). Không có bản ghi nào được chuyên gia phê duyệt; mọi nội dung là PREVIEW.",
    source_count: d.sources.length,
    sources_by_access_status: count(d.sources, (s) => s.access_status),
    sources_read: d.sources.filter((s) => read(s.access_status)).length,
    sources_commercial_reuse: d.sources.filter((s) => s.license.commercial_use_allowed === true).length,
    license_summary: count(d.sources, (s) => s.license.category),
    taxonomy: count(d.taxonomy, (n) => `${n.level}:${n.status}`),
    record_count: {
      knowledge_units: d.units.length, claims: d.claims.length, evidence: d.evidence.length, relationships: d.relationships.length,
      test_cases: d.tests.length, assessments: d.assessments.length, exercises: d.exercises.length,
    },
    verified_count: {
      claims_primary_source_supported: d.claims.filter((c) => c.verification.includes("PRIMARY_SOURCE_SUPPORTED")).length,
      claims_multiple_sources_supported: d.claims.filter((c) => c.verification.includes("MULTIPLE_SOURCES_SUPPORTED")).length,
      claims_technically_tested: d.claims.filter((c) => c.verification.includes("TECHNICALLY_TESTED")).length,
      claims_human_reviewed: d.claims.filter((c) => c.verification.includes("HUMAN_REVIEWED")).length,
      evidence_snapshot_matched: d.evidence.filter((e) => !!e.snapshot_hash).length,
    },
    technical_tests: { executed: tr.length, pass: tr.filter((r) => r.result === "PASS").length, fail: tr.filter((r) => r.result === "FAIL").length, env_unavailable: tr.filter((r) => r.result === "ENVIRONMENT_UNAVAILABLE").length, engines: [...new Set(tr.map((r) => `${r.engine} ${r.engine_version}`))] },
    review_status: { knowledge_units: status(d.units), assessments: status(d.assessments), exercises: status(d.exercises) },
    approved_count: all.filter((r) => r.review_status === "APPROVED" || r.review_status === "PUBLISHED").length,
    published_count: all.filter((r) => r.review_status === "PUBLISHED").length,
    rejected_count: all.filter((r) => r.review_status === "REJECTED").length,
    files,
    checksum,
  };
  writeJson(P.manifest, manifest);
  console.log(`Manifest ${manifest.dataset_version} · checksum ${checksum.slice(0, 12)}… · ${JSON.stringify(manifest.record_count)}`);
}

main();
