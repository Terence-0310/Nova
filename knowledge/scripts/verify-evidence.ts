/**
 * Xác minh bằng chứng (§12) — phần máy kiểm tra được.
 *
 *   npx tsx knowledge/scripts/verify-evidence.ts
 *
 * Với mỗi evidence:
 *   1. Nguồn tồn tại trong registry và đã được tải thật (có content_hash + snapshot local).
 *   2. anchor_url thuộc đúng tài liệu của nguồn.
 *   3. Trích đoạn (excerpt) xuất hiện NGUYÊN VĂN (sau chuẩn hóa khoảng trắng) trong snapshot → ghi snapshot_hash.
 *      Không tìm thấy → verification_result = NOT_FOUND (lỗi chặn xuất bản).
 * Việc trích đoạn có thực sự HỖ TRỢ claim hay không là đánh giá của người/agent đọc (reviewer_type), máy không thay thế được.
 *
 * Suy ra mức xác minh của claim (tất định, chạy lại cho cùng kết quả):
 *   PRIMARY_SOURCE_SUPPORTED   ≥1 evidence SUPPORTS, khớp snapshot, từ nguồn A_PRIMARY
 *   MULTIPLE_SOURCES_SUPPORTED ≥2 evidence SUPPORTS từ các NHÀ XUẤT BẢN khác nhau (nhiều trang của cùng một bộ tài liệu không tính là độc lập)
 *   TECHNICALLY_TESTED         mọi test case của claim đều PASS (và có ≥1 test)
 *   UNVERIFIED                 không đạt mức nào ở trên
 *   DISPUTED / OUTDATED / REJECTED do người đặt thủ công — được giữ nguyên.
 *   HUMAN_REVIEWED không bao giờ do script này ghi.
 */
import fs from "node:fs";
import path from "node:path";
import { P, loadAll, writeJsonl, writeJson, normalizeText } from "../lib/io";
import type { EvidenceRecord, KnowledgeClaim, SourceRecord, VerificationLevel } from "../lib/schema";

export function snapshotText(s: SourceRecord): string | null {
  for (const dir of [path.join(P.raw, s.source_id), path.join(P.raw, "_transient", s.source_id)]) {
    const latest = path.join(dir, "latest.json");
    if (!fs.existsSync(latest)) continue;
    const meta = JSON.parse(fs.readFileSync(latest, "utf8")) as { hash: string; text_file: string };
    if (meta.hash !== s.content_hash) continue; // snapshot không khớp registry → không dùng
    return fs.readFileSync(path.join(dir, meta.text_file), "utf8");
  }
  return null;
}

export type EvidenceCheck = { evidence_id: string; ok: boolean; problem: string | null };

export function checkEvidence(e: EvidenceRecord, src: SourceRecord | undefined, text: string | null): EvidenceCheck {
  if (!src) return { evidence_id: e.evidence_id, ok: false, problem: `nguồn ${e.source_id} không có trong registry` };
  if (!src.content_hash) return { evidence_id: e.evidence_id, ok: false, problem: "nguồn chưa từng được tải (không có content_hash)" };
  const docUrl = src.canonical_url.split("#")[0];
  if (!e.anchor_url.startsWith(docUrl)) return { evidence_id: e.evidence_id, ok: false, problem: `anchor_url không thuộc tài liệu ${docUrl}` };
  if (text === null) return { evidence_id: e.evidence_id, ok: false, problem: "không có snapshot local khớp content_hash (chạy kb:fetch)" };
  if (!normalizeText(text).includes(normalizeText(e.excerpt))) return { evidence_id: e.evidence_id, ok: false, problem: "trích đoạn không xuất hiện trong snapshot" };
  return { evidence_id: e.evidence_id, ok: true, problem: null };
}

export function deriveVerification(
  c: KnowledgeClaim, evidence: EvidenceRecord[], sources: Map<string, SourceRecord>, okIds: Set<string>, passed: Set<string>,
): VerificationLevel[] {
  const manual = c.verification.filter((v) => v === "DISPUTED" || v === "OUTDATED" || v === "REJECTED");
  const sup = evidence.filter((e) => e.claim_id === c.claim_id && e.verification_result === "SUPPORTS" && okIds.has(e.evidence_id));
  const out: VerificationLevel[] = [];
  if (sup.some((e) => sources.get(e.source_id)?.source_authority === "A_PRIMARY")) out.push("PRIMARY_SOURCE_SUPPORTED");
  const publishers = new Set(sup.map((e) => sources.get(e.source_id)?.publisher ?? e.source_id));
  if (publishers.size >= 2) out.push("MULTIPLE_SOURCES_SUPPORTED");
  if (c.test_case_ids.length > 0 && c.test_case_ids.every((t) => passed.has(t))) out.push("TECHNICALLY_TESTED");
  const all = [...out, ...manual];
  return all.length ? all : ["UNVERIFIED"];
}

function main() {
  const d = loadAll();
  const sources = new Map(d.sources.map((s) => [s.source_id, s]));
  const texts = new Map<string, string | null>();
  const checks: EvidenceCheck[] = [];
  const stale: string[] = []; // evidence giữ kết quả kiểm trước vì thiếu snapshot local
  for (const e of d.evidence) {
    const s = sources.get(e.source_id);
    if (s && !texts.has(s.source_id)) texts.set(s.source_id, snapshotText(s));
    const chk = checkEvidence(e, s, s ? texts.get(s.source_id)! : null);
    checks.push(chk);
    if (chk.ok) e.snapshot_hash = s!.content_hash;
    else if (chk.problem === "trích đoạn không xuất hiện trong snapshot") { e.verification_result = "NOT_FOUND"; e.snapshot_hash = null; }
    else if (chk.problem?.startsWith("không có snapshot local")) {
      // Máy chưa tải snapshot (raw-authorized không nằm trong Git). Nếu lần kiểm trước khớp ĐÚNG nội dung nguồn hiện tại
      // (snapshot_hash === content_hash) thì giữ kết quả đó — ghi rõ là chưa tái kiểm, không coi là vừa kiểm lại.
      if (s && e.snapshot_hash && e.snapshot_hash === s.content_hash) { chk.ok = true; chk.problem = null; stale.push(e.evidence_id); }
    }
  }
  const okIds = new Set(checks.filter((c) => c.ok).map((c) => c.evidence_id));
  const passed = new Set(d.techResults.filter((r) => r.result === "PASS").map((r) => r.test_case_id));
  for (const c of d.claims) c.verification = deriveVerification(c, d.evidence, sources, okIds, passed);

  // Trạng thái nguồn: có ≥1 evidence khớp snapshot → EVIDENCE_EXTRACTED (đã đọc và trích thật).
  const now = new Date().toISOString();
  for (const s of d.sources) {
    const used = d.evidence.filter((e) => e.source_id === s.source_id && okIds.has(e.evidence_id));
    const fresh = used.filter((e) => !stale.includes(e.evidence_id));
    if (used.length) s.access_status = "EVIDENCE_EXTRACTED";
    if (fresh.length) s.last_verified_at = now;
  }

  writeJsonl(P.evidence, d.evidence);
  writeJsonl(P.claims, d.claims);
  writeJsonl(P.sources, d.sources);
  const bad = checks.filter((c) => !c.ok);
  const levelCount: Record<string, number> = {};
  for (const c of d.claims) for (const v of c.verification) levelCount[v] = (levelCount[v] ?? 0) + 1;
  writeJson(P.evidenceReport, {
    generated_at: now, evidence_total: checks.length, evidence_matched: okIds.size - stale.length, evidence_kept_without_local_snapshot: stale, evidence_problems: bad,
    claims_total: d.claims.length, claim_verification_levels: levelCount,
    note: "Khớp trích đoạn chứng minh bằng chứng tồn tại trong tài liệu gốc đã tải; mức độ hỗ trợ claim là đánh giá của AI_AGENT, cần chuyên gia duyệt.",
  });
  for (const b of bad) console.log(`✗ ${b.evidence_id}: ${b.problem}`);
  if (stale.length) console.log(`! ${stale.length} evidence chưa tái kiểm (thiếu snapshot local — chạy npm run kb:fetch); giữ kết quả lần kiểm trước vì content_hash không đổi.`);
  console.log(`Evidence khớp snapshot (kiểm lần này): ${okIds.size - stale.length}/${checks.length} · Claims: ${JSON.stringify(levelCount)}`);
  process.exitCode = bad.length ? 1 : 0;
}

if (process.argv[1] && /verify-evidence/.test(process.argv[1])) main();
