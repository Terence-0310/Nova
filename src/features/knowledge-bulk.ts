/**
 * Duyệt hàng loạt theo biên bản kiểm chứng AI (knowledge/reports/ai-verification.json).
 *
 * Quyết định vẫn do admin ghi (bấm nút, có quyền knowledge.review) — biên bản chỉ giới hạn PHẠM VI:
 * một bản ghi chỉ được duyệt/xuất bản hàng loạt khi hash nội dung hiện tại trong DB trùng hash lúc kiểm chứng.
 * Nội dung sửa sau khi kiểm chứng, hoặc bản ghi mới chưa kiểm chứng, phải duyệt từng mục ở trang chi tiết.
 */
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db";
import { syncKnowledgeQuiz } from "../../knowledge/lib/quiz-sync";
import type { ReviewRecordType } from "./knowledge";

export type AiVerification = {
  reviewer_type: string;
  report: string;
  verified_at: string;
  dataset_version: string;
  records: { type: ReviewRecordType; id: string; content_hash: string }[];
};

export function loadAiVerification(): AiVerification | null {
  try {
    // KB_AI_VERIFICATION_FILE: chỉ dùng cho kiểm thử E2E (biên bản giả lập phạm vi nhỏ, không đụng file thật)
    const file = process.env.KB_AI_VERIFICATION_FILE || path.join(process.cwd(), "knowledge", "reports", "ai-verification.json");
    const v = JSON.parse(fs.readFileSync(file, "utf8")) as AiVerification;
    return Array.isArray(v.records) ? v : null;
  } catch {
    return null;
  }
}

type Row = { type: ReviewRecordType; id: string; status: string; hash: string };

async function liveRecords(): Promise<Row[]> {
  const live = { retiredAt: null };
  const [units, questions, exercises] = await Promise.all([
    prisma.knowledgeUnit.findMany({ where: live, select: { kuId: true, reviewStatus: true, contentHash: true } }),
    prisma.knowledgeAssessment.findMany({ where: live, select: { questionId: true, reviewStatus: true, contentHash: true } }),
    prisma.knowledgeExercise.findMany({ where: live, select: { exerciseId: true, reviewStatus: true, contentHash: true } }),
  ]);
  return [
    ...units.map((r) => ({ type: "UNIT" as const, id: r.kuId, status: r.reviewStatus, hash: r.contentHash })),
    ...questions.map((r) => ({ type: "ASSESSMENT" as const, id: r.questionId, status: r.reviewStatus, hash: r.contentHash })),
    ...exercises.map((r) => ({ type: "EXERCISE" as const, id: r.exerciseId, status: r.reviewStatus, hash: r.contentHash })),
  ];
}

export type BulkDecision = "APPROVED" | "PUBLISHED";
const FROM: Record<BulkDecision, string> = { APPROVED: "PENDING_REVIEW", PUBLISHED: "APPROVED" };

/** Phân loại bản ghi để hiển thị trước khi bấm (không ghi gì). */
export async function bulkReviewPreview() {
  const v = loadAiVerification();
  const rows = await liveRecords();
  const verified = new Map((v?.records ?? []).map((r) => [`${r.type}:${r.id}`, r.content_hash]));
  const match = (r: Row) => verified.get(`${r.type}:${r.id}`) === r.hash;
  const count = (pred: (r: Row) => boolean) => {
    const c = { UNIT: 0, ASSESSMENT: 0, EXERCISE: 0, total: 0 };
    for (const r of rows) if (pred(r)) { c[r.type]++; c.total++; }
    return c;
  };
  return {
    verification: v ? { report: v.report, verifiedAt: v.verified_at, datasetVersion: v.dataset_version, reviewerType: v.reviewer_type } : null,
    toApprove: count((r) => r.status === FROM.APPROVED && match(r)),
    toPublish: count((r) => r.status === FROM.PUBLISHED && match(r)),
    // Đang chờ duyệt nhưng nội dung khác lúc kiểm chứng (hoặc chưa từng được kiểm chứng) → phải duyệt từng mục
    changedOrUnverified: count((r) => r.status === "PENDING_REVIEW" && !match(r)),
    published: count((r) => r.status === "PUBLISHED"),
  };
}

/** Ghi quyết định cho mọi bản ghi đủ điều kiện. Mỗi bản ghi một KnowledgeReview gắn hash nội dung, như duyệt từng mục. */
export async function bulkReview(reviewerId: number, decision: BulkDecision, note: string) {
  const v = loadAiVerification();
  if (!v) return { error: "Chưa có biên bản kiểm chứng (knowledge/reports/ai-verification.json)." } as const;
  const verified = new Map(v.records.map((r) => [`${r.type}:${r.id}`, r.content_hash]));
  const targets = (await liveRecords()).filter((r) => r.status === FROM[decision] && verified.get(`${r.type}:${r.id}`) === r.hash);
  if (!targets.length) return { error: decision === "APPROVED" ? "Không còn mục nào đã kiểm chứng đang chờ duyệt." : "Không còn mục nào đã duyệt đang chờ xuất bản." } as const;

  const fullNote = `${note.trim() ? note.trim() + " — " : ""}Duyệt hàng loạt theo biên bản kiểm chứng AI (${v.report}, dataset ${v.dataset_version}).`.slice(0, 2000);
  let done = 0;
  await prisma.$transaction(async (tx) => {
    for (const t of targets) {
      // Điều kiện trạng thái + hash nằm ngay trong câu cập nhật: bản ghi vừa bị người khác đổi thì bỏ qua.
      const where = { reviewStatus: FROM[decision], contentHash: t.hash, retiredAt: null };
      const r =
        t.type === "UNIT" ? await tx.knowledgeUnit.updateMany({ where: { kuId: t.id, ...where }, data: { reviewStatus: decision } })
        : t.type === "ASSESSMENT" ? await tx.knowledgeAssessment.updateMany({ where: { questionId: t.id, ...where }, data: { reviewStatus: decision } })
        : await tx.knowledgeExercise.updateMany({ where: { exerciseId: t.id, ...where }, data: { reviewStatus: decision } });
      if (!r.count) continue;
      await tx.knowledgeReview.create({ data: { recordType: t.type, recordId: t.id, decision, contentHash: t.hash, reviewerId, note: fullNote } });
      done++;
    }
  }, { timeout: 60_000 });
  const quiz = await syncKnowledgeQuiz(prisma);
  return { count: done, quiz } as const;
}
