/**
 * NOVA Knowledge Repository — service phía server (đọc các bảng Knowledge* đã nạp bằng `npm run kb:import`).
 * Mọi số liệu được TÍNH từ dữ liệu thật trong DB; không có giá trị hardcode (§19).
 * Người học chỉ thấy nội dung PUBLISHED (§10: ứng dụng học không truy cập dữ liệu chưa kiểm duyệt).
 */
import { prisma } from "@/lib/db";
import { learningPath, skillGaps } from "../../knowledge/lib/graph";
import { syncKnowledgeQuiz } from "../../knowledge/lib/quiz-sync";
import type { Relationship, RelationType, ReviewStatus } from "../../knowledge/lib/schema";

export const REVIEW_DECISIONS = ["APPROVED", "NEEDS_REVISION", "REJECTED", "PUBLISHED", "UNPUBLISHED"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];
export type ReviewRecordType = "UNIT" | "ASSESSMENT" | "EXERCISE";

const READ = ["CONTENT_INSPECTED", "EVIDENCE_EXTRACTED"];

export async function getKnowledgeStats() {
  const live = { retiredAt: null };
  const [
    sourcesTotal, sourcesMeta, sourcesRead, sourcesRestricted, sourcesCommercial, domains, topics, topicsActive, units, claims, evidence,
    questions, exercises, tests, testsPass, relations, prereqEdges, unitStatus, questionStatus, exerciseStatus, claimLevels, runs, lastRun,
  ] = await Promise.all([
    prisma.knowledgeSource.count({ where: live }),
    prisma.knowledgeSource.count({ where: { ...live, accessStatus: { notIn: ["DISCOVERED", "REJECTED"] } } }),
    prisma.knowledgeSource.count({ where: { ...live, accessStatus: { in: READ } } }),
    prisma.knowledgeSource.count({ where: { ...live, licenseCategory: { in: ["RESTRICTED_CONTENT", "NON_COMMERCIAL_ONLY", "NO_DERIVATIVES", "REFERENCE_ONLY", "UNKNOWN_LICENSE"] } } }),
    prisma.knowledgeSource.count({ where: { ...live, commercialUse: true } }),
    prisma.knowledgeTaxonomyNode.count({ where: { level: "DOMAIN" } }),
    prisma.knowledgeTaxonomyNode.count({ where: { level: "TOPIC" } }),
    prisma.knowledgeTaxonomyNode.count({ where: { level: "TOPIC", status: "ACTIVE" } }),
    prisma.knowledgeUnit.count({ where: live }),
    prisma.knowledgeClaim.count({ where: live }),
    prisma.knowledgeEvidence.count({ where: live }),
    prisma.knowledgeAssessment.count({ where: live }),
    prisma.knowledgeExercise.count({ where: live }),
    prisma.knowledgeTestResult.count(),
    prisma.knowledgeTestResult.count({ where: { result: "PASS" } }),
    prisma.knowledgeRelation.count({ where: live }),
    prisma.knowledgeRelation.count({ where: { ...live, type: "REQUIRES" } }),
    prisma.knowledgeUnit.groupBy({ by: ["reviewStatus"], where: live, _count: true }),
    prisma.knowledgeAssessment.groupBy({ by: ["reviewStatus"], where: live, _count: true }),
    prisma.knowledgeExercise.groupBy({ by: ["reviewStatus"], where: live, _count: true }),
    prisma.$queryRaw<{ level: string; n: bigint }[]>`SELECT unnest(verification) AS level, count(*) AS n FROM "KnowledgeClaim" WHERE "retiredAt" IS NULL GROUP BY 1`,
    prisma.knowledgeIngestionRun.findMany({ orderBy: { id: "desc" }, take: 8 }),
    prisma.knowledgeIngestionRun.findFirst({ where: { status: "SUCCEEDED" }, orderBy: { id: "desc" } }),
  ]);
  const byStatus = (rows: { reviewStatus: string; _count: number }[]) => Object.fromEntries(rows.map((r) => [r.reviewStatus, r._count]));
  const sum = (o: Record<string, number>, keys: string[]) => keys.reduce((s, k) => s + (o[k] ?? 0), 0);
  const us = byStatus(unitStatus), qs = byStatus(questionStatus), xs = byStatus(exerciseStatus);
  const all = [us, qs, xs];
  const testsWithContent = await prisma.knowledgeClaim.count({ where: { ...live, NOT: { testCaseIds: { isEmpty: true } } } });
  return {
    sources: { total: sourcesTotal, metadataVerified: sourcesMeta, read: sourcesRead, restricted: sourcesRestricted, commercial: sourcesCommercial },
    taxonomy: { domains, topics, topicsActive, coveragePct: topics ? Math.round((topicsActive / topics) * 100) : 0 },
    records: { units, claims, evidence, questions, exercises, relations, prereqEdges, claimsWithTests: testsWithContent },
    tests: { total: tests, pass: testsPass, passRate: tests ? Math.round((testsPass / tests) * 100) : null },
    review: {
      units: us, questions: qs, exercises: xs,
      pending: all.reduce((s, o) => s + sum(o, ["PENDING_REVIEW"]), 0),
      needsRevision: all.reduce((s, o) => s + sum(o, ["NEEDS_REVISION"]), 0),
      approved: all.reduce((s, o) => s + sum(o, ["APPROVED", "PUBLISHED"]), 0),
      published: all.reduce((s, o) => s + sum(o, ["PUBLISHED"]), 0),
      draft: all.reduce((s, o) => s + sum(o, ["DRAFT", "SOURCE_CHECKED", "TECHNICALLY_VALIDATED"]), 0),
    },
    claimLevels: Object.fromEntries(claimLevels.map((r) => [r.level, Number(r.n)])),
    runs, lastRun,
  };
}

export async function listUnits() {
  const units = await prisma.knowledgeUnit.findMany({
    where: { retiredAt: null }, orderBy: { kuId: "asc" },
    select: { kuId: true, titleVi: true, termEn: true, difficulty: true, reviewStatus: true, topic: { select: { titleVi: true } }, claims: { where: { retiredAt: null }, select: { verification: true, testCaseIds: true } } },
  });
  const results = new Map((await prisma.knowledgeTestResult.findMany({ select: { testCaseId: true, result: true } })).map((r) => [r.testCaseId, r.result]));
  return units.map((u) => {
    const testIds = [...new Set(u.claims.flatMap((c) => c.testCaseIds))];
    return {
      ...u, claimCount: u.claims.length,
      primarySupported: u.claims.filter((c) => c.verification.includes("PRIMARY_SOURCE_SUPPORTED")).length,
      testsTotal: testIds.length, testsPass: testIds.filter((t) => results.get(t) === "PASS").length,
    };
  });
}

async function relationships(): Promise<Relationship[]> {
  const rows = await prisma.knowledgeRelation.findMany({ where: { retiredAt: null } });
  return rows.map((r) => ({ rel_id: r.relId, from_id: r.fromId, to_id: r.toId, type: r.type as RelationType, rationale_vi: r.rationaleVi, review_status: r.reviewStatus as ReviewStatus }));
}

export async function getUnitDetail(kuId: string) {
  const unit = await prisma.knowledgeUnit.findUnique({
    where: { kuId },
    include: {
      topic: { include: { parent: { include: { parent: { include: { parent: true } } } } } },
      claims: { where: { retiredAt: null }, orderBy: { claimId: "asc" }, include: { evidence: { where: { retiredAt: null }, include: { source: true } } } },
      lessonLinks: true,
    },
  });
  if (!unit) return null;
  const testIds = [...new Set(unit.claims.flatMap((c) => c.testCaseIds))];
  const [tests, questions, exercises, reviews, rels] = await Promise.all([
    prisma.knowledgeTestResult.findMany({ where: { testCaseId: { in: testIds } }, orderBy: { testCaseId: "asc" } }),
    prisma.knowledgeAssessment.findMany({ where: { retiredAt: null, kuIds: { has: kuId } }, orderBy: { questionId: "asc" } }),
    prisma.knowledgeExercise.findMany({ where: { retiredAt: null, kuIds: { has: kuId } }, orderBy: { exerciseId: "asc" } }),
    prisma.knowledgeReview.findMany({ where: { recordType: "UNIT", recordId: kuId }, orderBy: { createdAt: "desc" }, include: { reviewer: { select: { name: true, email: true } } } }),
    relationships(),
  ]);
  const titles = new Map((await prisma.knowledgeUnit.findMany({ select: { kuId: true, titleVi: true } })).map((u) => [u.kuId, u.titleVi]));
  const lessonSlugs = rels.flatMap((r) => [r.from_id, r.to_id]).filter((n) => n.startsWith("LESSON:")).map((n) => n.slice(7));
  const lessons = new Map((await prisma.lesson.findMany({ where: { slug: { in: lessonSlugs } }, select: { slug: true, title: true } })).map((l) => [`LESSON:${l.slug}`, l.title]));
  const label = (id: string) => titles.get(id) ?? lessons.get(id) ?? id;
  let path: string[] = [];
  let pathError: string | null = null;
  try { path = learningPath(kuId, rels); } catch (e) { pathError = (e as Error).message; }
  return {
    unit, tests, questions, exercises, reviews,
    path: path.map((id) => ({ id, label: label(id) })), pathError,
    outgoing: rels.filter((r) => r.from_id === kuId).map((r) => ({ ...r, label: label(r.to_id) })),
    incoming: rels.filter((r) => r.to_id === kuId).map((r) => ({ ...r, label: label(r.from_id) })),
  };
}

/** Kiến thức nền còn thiếu của người học cho một KU — dựa trên KU đã đánh dấu vững (mở rộng sau bằng user_mastery). */
export async function knowledgeGaps(kuId: string, mastered: string[]) {
  return skillGaps(kuId, await relationships(), new Set(mastered));
}

/** KU đã xuất bản gắn với một bài học NOVA — chỉ PUBLISHED mới đến tay người học. */
export async function publishedUnitsForLesson(lessonSlug: string) {
  const units = await prisma.knowledgeUnit.findMany({
    where: { retiredAt: null, reviewStatus: "PUBLISHED", lessonLinks: { some: { lessonSlug } } },
    select: {
      kuId: true, titleVi: true, termEn: true,
      claims: { where: { retiredAt: null }, select: { evidence: { where: { retiredAt: null }, select: { anchorUrl: true, heading: true, source: { select: { title: true, publisher: true } } } } } },
    },
    orderBy: { kuId: "asc" },
  });
  // Gộp trích dẫn theo anchorUrl: một mục tài liệu chỉ hiện một lần cho mỗi KU.
  return units.map((u) => {
    const refs = new Map<string, { url: string; title: string; heading: string | null; publisher: string | null }>();
    for (const c of u.claims)
      for (const e of c.evidence)
        if (!refs.has(e.anchorUrl)) refs.set(e.anchorUrl, { url: e.anchorUrl, title: e.source.title, heading: e.heading, publisher: e.source.publisher });
    return { kuId: u.kuId, title: u.titleVi, termEn: u.termEn, refs: [...refs.values()] };
  });
}

export type LessonReference = Awaited<ReturnType<typeof publishedUnitsForLesson>>[number];

/**
 * Nguồn tham chiếu cho trang chi tiết khóa học: CHỈ lấy từ đơn vị tri thức đã PUBLISHED (admin duyệt).
 * Không có bản PUBLISHED → trả mảng rỗng; giao diện hiển thị trạng thái trống trung thực.
 */
export async function publishedSourcesForLessons(lessonSlugs: string[]) {
  if (!lessonSlugs.length) return [];
  const units = await prisma.knowledgeUnit.findMany({
    where: { retiredAt: null, reviewStatus: "PUBLISHED", lessonLinks: { some: { lessonSlug: { in: lessonSlugs } } } },
    select: { kuId: true, titleVi: true, claims: { where: { retiredAt: null }, select: { evidence: { select: { source: { select: { sourceId: true, title: true, canonicalUrl: true, publisher: true } } } } } } },
    orderBy: { kuId: "asc" },
  });
  const map = new Map<string, { sourceId: string; title: string; url: string; publisher: string | null; units: string[] }>();
  for (const u of units)
    for (const c of u.claims)
      for (const e of c.evidence) {
        const s = e.source;
        const row = map.get(s.sourceId) ?? { sourceId: s.sourceId, title: s.title, url: s.canonicalUrl, publisher: s.publisher, units: [] };
        if (!row.units.includes(u.titleVi)) row.units.push(u.titleVi);
        map.set(s.sourceId, row);
      }
  return [...map.values()];
}

/**
 * Quyết định kiểm duyệt của admin. Ghi KnowledgeReview kèm contentHash hiện tại (đổi nội dung ⇒ quyết định hết hiệu lực khi import).
 * PUBLISHED chỉ khi đang APPROVED; UNPUBLISHED (quarantine) đưa về NEEDS_REVISION.
 */
export async function applyReview(reviewerId: number, recordType: ReviewRecordType, recordId: string, decision: ReviewDecision, note: string) {
  const find = {
    UNIT: () => prisma.knowledgeUnit.findUnique({ where: { kuId: recordId }, select: { reviewStatus: true, contentHash: true, retiredAt: true } }),
    ASSESSMENT: () => prisma.knowledgeAssessment.findUnique({ where: { questionId: recordId }, select: { reviewStatus: true, contentHash: true, retiredAt: true } }),
    EXERCISE: () => prisma.knowledgeExercise.findUnique({ where: { exerciseId: recordId }, select: { reviewStatus: true, contentHash: true, retiredAt: true } }),
  }[recordType];
  const rec = await find();
  if (!rec || rec.retiredAt) return { error: "Không tìm thấy bản ghi." } as const;
  const AUTO_MIN: string[] = ["PENDING_REVIEW", "APPROVED", "PUBLISHED", "NEEDS_REVISION", "REJECTED"];
  if (!AUTO_MIN.includes(rec.reviewStatus)) return { error: "Bản ghi chưa qua đủ quality gate tự động (cần PENDING_REVIEW)." } as const;
  if (decision === "PUBLISHED" && rec.reviewStatus !== "APPROVED") return { error: "Chỉ xuất bản được nội dung đã APPROVED." } as const;
  if (decision === "UNPUBLISHED" && rec.reviewStatus !== "PUBLISHED") return { error: "Bản ghi chưa xuất bản." } as const;
  const status = decision === "UNPUBLISHED" ? "NEEDS_REVISION" : decision;
  await prisma.$transaction(async (tx) => {
    await tx.knowledgeReview.create({ data: { recordType, recordId, decision: status, contentHash: rec.contentHash, reviewerId, note: note.slice(0, 2000) } });
    if (recordType === "UNIT") await tx.knowledgeUnit.update({ where: { kuId: recordId }, data: { reviewStatus: status } });
    if (recordType === "ASSESSMENT") await tx.knowledgeAssessment.update({ where: { questionId: recordId }, data: { reviewStatus: status } });
    if (recordType === "EXERCISE") await tx.knowledgeExercise.update({ where: { exerciseId: recordId }, data: { reviewStatus: status } });
  });
  // Xuất bản / gỡ câu hỏi có hiệu lực ngay với người học (phương án B).
  if (recordType === "ASSESSMENT") await syncKnowledgeQuiz(prisma);
  return { status } as const;
}

/**
 * Câu hỏi kiểm chứng của một quiz (phương án B): chỉ câu source = KNOWLEDGE còn hiệu lực (đồng bộ từ câu PUBLISHED).
 * Không gửi đáp án xuống client. Kèm nguồn (anchor tài liệu gốc) lấy từ evidence_ids của câu trong dataset.
 */
export async function knowledgeQuestionsForQuiz(quizId: number) {
  const qs = await prisma.quizQuestion.findMany({ where: { quizId, source: "KNOWLEDGE", retiredAt: null }, orderBy: { order: "asc" } });
  if (!qs.length) return [];
  const assessments = await prisma.knowledgeAssessment.findMany({
    where: { questionId: { in: qs.map((q) => q.kbQuestionId!).filter(Boolean) }, reviewStatus: "PUBLISHED", retiredAt: null },
    select: { questionId: true, data: true },
  });
  const evIds = new Map(assessments.map((a) => [a.questionId, ((a.data as { evidence_ids?: string[] }).evidence_ids ?? [])]));
  const evidence = await prisma.knowledgeEvidence.findMany({
    where: { evidenceId: { in: [...evIds.values()].flat() }, retiredAt: null },
    select: { evidenceId: true, anchorUrl: true, source: { select: { title: true } } },
  });
  const ev = new Map(evidence.map((e) => [e.evidenceId, e]));
  return qs
    .filter((q) => evIds.has(q.kbQuestionId!)) // phòng hờ: câu chưa kịp ẩn mà dataset đã hết PUBLISHED
    .map((q) => {
      const sources = new Map<string, { url: string; title: string }>();
      for (const id of evIds.get(q.kbQuestionId!) ?? []) {
        const e = ev.get(id);
        if (e && !sources.has(e.anchorUrl)) sources.set(e.anchorUrl, { url: e.anchorUrl, title: e.source.title });
      }
      let options: string[] = [];
      try { options = JSON.parse(q.options); } catch { /* giữ rỗng */ }
      return { id: q.id, type: q.type, prompt: q.prompt, code: q.code, options, topic: q.topic, sources: [...sources.values()] };
    });
}
