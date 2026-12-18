/**
 * Nạp dataset tri thức vào PostgreSQL (staging trong DB) — §14, §18.
 *
 *   npx tsx knowledge/scripts/import-db.ts [--dry-run]
 *
 * - Chặn nạp nếu quality gate còn lỗi (dữ liệu chưa đạt không vào DB).
 * - Idempotent: upsert theo stable ID; chạy lại không tạo bản ghi trùng.
 * - Không xóa: bản ghi biến mất khỏi dataset → retiredAt = now (có thể khôi phục bằng cách đưa lại vào dataset).
 * - Giữ quyết định của người: trạng thái APPROVED/PUBLISHED/NEEDS_REVISION/REJECTED được suy ra từ KnowledgeReview
 *   mới nhất CÒN HIỆU LỰC (contentHash khớp nội dung hiện tại). Nội dung đổi sau khi duyệt ⇒ quay về trạng thái tự động.
 * - Toàn bộ trong MỘT transaction: lỗi giữa chừng ⇒ không thay đổi gì. Ghi KnowledgeIngestionRun để audit.
 * - Không đụng bảng dữ liệu học của người dùng.
 */
import { prisma } from "../../src/lib/db";
import { loadAll, readJson, P } from "../lib/io";
import { runGate } from "./quality-gate";
import { syncKnowledgeQuiz } from "../lib/quiz-sync";
import { contentHashOf } from "../lib/content-hash";
import type { ReviewStatus } from "../lib/schema";

const DRY = process.argv.includes("--dry-run");
const HUMAN: ReviewStatus[] = ["APPROVED", "PUBLISHED", "NEEDS_REVISION", "REJECTED"];
const hashOf = contentHashOf;

async function main() {
  const d = loadAll();
  const manifest = readJson<{ dataset_version: string; checksum: string }>(P.manifest);
  const lessonSlugs = new Set((await prisma.lesson.findMany({ select: { slug: true } })).map((l) => l.slug));
  const { issues } = runGate(d, { lessonSlugs });
  const errors = issues.filter((i) => i.severity === "ERROR");
  if (errors.length) {
    for (const e of errors.slice(0, 20)) console.error(`✗ [${e.file}] ${e.id}.${e.field}: ${e.message}`);
    await prisma.knowledgeIngestionRun.create({ data: { status: "FAILED", datasetVersion: manifest.dataset_version, checksum: manifest.checksum, finishedAt: new Date(), log: `Quality gate: ${errors.length} lỗi — không nạp.` } });
    throw new Error(`Quality gate còn ${errors.length} lỗi — không nạp dữ liệu.`);
  }

  // Quyết định duyệt còn hiệu lực (theo hash nội dung hiện tại)
  const reviews = await prisma.knowledgeReview.findMany({ orderBy: { createdAt: "desc" } });
  const humanStatus = (type: string, id: string, hash: string): ReviewStatus | null => {
    const r = reviews.find((x) => x.recordType === type && x.recordId === id);
    return r && r.contentHash === hash ? (r.decision as ReviewStatus) : null;
  };
  const log: string[] = [];
  const statusFor = (type: string, id: string, hash: string, auto: ReviewStatus) => {
    const h = humanStatus(type, id, hash);
    if (h) return h;
    const stale = reviews.find((x) => x.recordType === type && x.recordId === id);
    if (stale) log.push(`${type} ${id}: quyết định ${stale.decision} (#${stale.id}) hết hiệu lực vì nội dung đã đổi → ${auto}`);
    return HUMAN.includes(auto) ? "PENDING_REVIEW" : auto; // dataset không được tự ghi trạng thái của người
  };

  const counts = { sources: d.sources.length, taxonomy: d.taxonomy.length, units: d.units.length, claims: d.claims.length, evidence: d.evidence.length, relations: d.relationships.length, assessments: d.assessments.length, exercises: d.exercises.length, testResults: d.techResults.length, retired: 0 };
  if (DRY) {
    console.log(`[dry-run] sẽ nạp ${JSON.stringify(counts)} (dataset ${manifest.dataset_version})`);
    await prisma.knowledgeIngestionRun.create({ data: { status: "DRY_RUN", datasetVersion: manifest.dataset_version, checksum: manifest.checksum, counts, finishedAt: new Date() } });
    return;
  }

  const run = await prisma.knowledgeIngestionRun.create({ data: { status: "RUNNING", datasetVersion: manifest.dataset_version, checksum: manifest.checksum } });
  const now = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      for (const s of d.sources) {
        const row = { canonicalUrl: s.canonical_url, title: s.title, publisher: s.publisher, sourceType: s.source_type, authority: s.source_authority, accessStatus: s.access_status,
          licenseCategory: s.license.category, commercialUse: s.license.commercial_use_allowed, attribution: s.license.attribution_required, licenseUrl: s.license.license_url,
          contentHash: s.content_hash, retrievedAt: s.retrieved_at ? new Date(s.retrieved_at) : null, data: s as object, retiredAt: null };
        await tx.knowledgeSource.upsert({ where: { sourceId: s.source_id }, create: { sourceId: s.source_id, ...row }, update: row });
      }
      // Taxonomy: cha trước con (sắp theo cấp)
      const order = ["DOMAIN", "SUBJECT", "MODULE", "TOPIC", "SUBTOPIC"];
      for (const n of [...d.taxonomy].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))) {
        const row = { level: n.level, parentId: n.parent_id, titleVi: n.title_vi, titleEn: n.title_en, status: n.status, cs2023Ka: n.cs2023_ka, priority: n.priority_batch };
        await tx.knowledgeTaxonomyNode.upsert({ where: { id: n.id }, create: { id: n.id, ...row }, update: row });
      }
      for (const u of d.units) {
        const hash = hashOf(u);
        const row = { topicId: u.topic_id, titleVi: u.title_vi, termEn: u.term_en, definitionVi: u.definition_vi, difficulty: u.difficulty, estMinutes: u.est_minutes,
          reviewStatus: statusFor("UNIT", u.ku_id, hash, u.review_status), contentVersion: u.content_version, contentHash: hash, data: u as object, retiredAt: null };
        await tx.knowledgeUnit.upsert({ where: { kuId: u.ku_id }, create: { kuId: u.ku_id, ...row }, update: row });
        await tx.knowledgeLessonLink.deleteMany({ where: { kuId: u.ku_id, lessonSlug: { notIn: u.lesson_slugs } } }); // bảng liên kết thuần, tái tạo được từ dataset
        for (const slug of u.lesson_slugs) await tx.knowledgeLessonLink.upsert({ where: { kuId_lessonSlug: { kuId: u.ku_id, lessonSlug: slug } }, create: { kuId: u.ku_id, lessonSlug: slug }, update: {} });
      }
      for (const c of d.claims) {
        const row = { kuId: c.ku_id, statementVi: c.statement_vi, statementEn: c.statement_en, scope: c.scope, verification: c.verification, importance: c.importance, testCaseIds: c.test_case_ids, retiredAt: null };
        await tx.knowledgeClaim.upsert({ where: { claimId: c.claim_id }, create: { claimId: c.claim_id, ...row }, update: row });
      }
      for (const e of d.evidence) {
        const row = { claimId: e.claim_id, sourceId: e.source_id, anchorUrl: e.anchor_url, heading: e.heading, excerpt: e.excerpt, summaryVi: e.evidence_summary_vi, snapshotHash: e.snapshot_hash,
          result: e.verification_result, reviewerType: e.reviewer_type, verifiedAt: new Date(e.verified_at), retiredAt: null };
        await tx.knowledgeEvidence.upsert({ where: { evidenceId: e.evidence_id }, create: { evidenceId: e.evidence_id, ...row }, update: row });
      }
      for (const r of d.relationships) {
        const row = { fromId: r.from_id, toId: r.to_id, type: r.type, rationaleVi: r.rationale_vi, reviewStatus: r.review_status, retiredAt: null };
        await tx.knowledgeRelation.upsert({ where: { relId: r.rel_id }, create: { relId: r.rel_id, ...row }, update: row });
      }
      for (const q of d.assessments) {
        const hash = hashOf(q);
        const row = { questionType: q.question_type, difficulty: q.difficulty, loId: q.lo_id, kuIds: q.ku_ids, reviewStatus: statusFor("ASSESSMENT", q.question_id, hash, q.review_status), contentHash: hash, data: q as object, retiredAt: null };
        await tx.knowledgeAssessment.upsert({ where: { questionId: q.question_id }, create: { questionId: q.question_id, ...row }, update: row });
      }
      for (const x of d.exercises) {
        const hash = hashOf(x);
        const row = { kuIds: x.ku_ids, reviewStatus: statusFor("EXERCISE", x.exercise_id, hash, x.review_status), contentHash: hash, data: x as object, retiredAt: null };
        await tx.knowledgeExercise.upsert({ where: { exerciseId: x.exercise_id }, create: { exerciseId: x.exercise_id, ...row }, update: row });
      }
      const defs = new Map(d.tests.map((t) => [t.test_case_id, t]));
      for (const r of d.techResults) {
        const row = { engine: r.engine, engineVersion: r.engine_version, result: r.result, detail: r.detail, ranAt: new Date(r.ran_at), definition: (defs.get(r.test_case_id) ?? {}) as object };
        await tx.knowledgeTestResult.upsert({ where: { testCaseId: r.test_case_id }, create: { testCaseId: r.test_case_id, ...row }, update: row });
      }
      // Soft-retire những gì không còn trong dataset
      const retire = async (model: { updateMany: (a: { where: object; data: object }) => Promise<{ count: number }> }, key: string, ids: string[]) => {
        const r = await model.updateMany({ where: { [key]: { notIn: ids }, retiredAt: null }, data: { retiredAt: now } });
        counts.retired += r.count;
      };
      await retire(tx.knowledgeSource, "sourceId", d.sources.map((s) => s.source_id));
      await retire(tx.knowledgeUnit, "kuId", d.units.map((u) => u.ku_id));
      await retire(tx.knowledgeClaim, "claimId", d.claims.map((c) => c.claim_id));
      await retire(tx.knowledgeEvidence, "evidenceId", d.evidence.map((e) => e.evidence_id));
      await retire(tx.knowledgeRelation, "relId", d.relationships.map((r) => r.rel_id));
      await retire(tx.knowledgeAssessment, "questionId", d.assessments.map((q) => q.question_id));
      await retire(tx.knowledgeExercise, "exerciseId", d.exercises.map((x) => x.exercise_id));
    }, { timeout: 120_000 });
    await prisma.knowledgeIngestionRun.update({ where: { id: run.id }, data: { status: "SUCCEEDED", finishedAt: new Date(), counts, log: log.join("\n") } });
    console.log(`✔ Đã nạp dataset ${manifest.dataset_version}: ${JSON.stringify(counts)}`);
    for (const l of log) console.log(`  ${l}`);
    // Phương án B: câu hỏi PUBLISHED → QuizQuestion (source KNOWLEDGE); hết PUBLISHED → ẩn, không xóa.
    const q = await syncKnowledgeQuiz(prisma);
    console.log(`✔ Câu hỏi kiểm chứng trong quiz: ${q.published} đang hiển thị, ${q.retired} vừa ẩn${q.skipped.length ? `, bỏ qua ${q.skipped.length}` : ""}`);
    for (const s of q.skipped) console.log(`  · ${s.questionId}: ${s.reason}`);
  } catch (e) {
    await prisma.knowledgeIngestionRun.update({ where: { id: run.id }, data: { status: "FAILED", finishedAt: new Date(), log: String(e) } });
    throw e;
  }
}

main().catch((e) => { console.error(e.message ?? e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
