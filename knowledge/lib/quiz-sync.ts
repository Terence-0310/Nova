/**
 * Phương án B (docs/knowledge/14-quiz-publishing-proposal.md): đưa câu hỏi tri thức đã PUBLISHED vào QuizQuestion
 * với source = "KNOWLEDGE". Câu loại này KHÔNG tính vào điểm/trạng thái bài học.
 *
 * - PUBLISHED  → upsert QuizQuestion (key "kb:<question_id>"), retiredAt = null.
 * - hết PUBLISHED (gỡ, nội dung đổi làm quyết định duyệt hết hiệu lực, retired) → retiredAt = now. KHÔNG xóa:
 *   AttemptAnswer / MistakeRecord trỏ tới câu bằng onDelete: Cascade, xóa là mất dữ liệu người học.
 * Idempotent: gọi nhiều lần cho cùng kết quả.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

/** Kiểu câu của bộ chấm NOVA (src/lib/grading.ts). */
export type NovaQuestionType = "MCQ" | "TRUE_FALSE" | "FILL_BLANK" | "PREDICT_OUTPUT" | "CODE_READING" | "SCENARIO";

const TYPE_MAP: Record<string, NovaQuestionType> = {
  MULTIPLE_CHOICE: "MCQ",
  TRUE_FALSE: "TRUE_FALSE",
  FILL_BLANK: "FILL_BLANK",
  PREDICT_OUTPUT: "PREDICT_OUTPUT",
  CODE_READING: "CODE_READING",
  DEBUGGING: "CODE_READING",
  SCENARIO: "SCENARIO",
};

/** Phần dữ liệu của một Assessment (knowledge/lib/schema.ts) cần cho quiz. */
export interface AssessmentData {
  question_id: string;
  question_type: string;
  prompt_vi: string;
  code: string | null;
  options: string[];
  correct_answer: number | number[] | string[];
  explanation_vi: string;
}

export type MappedQuestion =
  | { ok: true; type: NovaQuestionType; prompt: string; code: string | null; options: string; answer: string; explanation: string }
  | { ok: false; reason: string };

/** Ánh xạ thuần một câu tri thức sang dạng QuizQuestion — mã hóa giống encodeQuestion của prisma/seed.ts. */
export function mapAssessment(a: AssessmentData): MappedQuestion {
  const type = TYPE_MAP[a.question_type];
  if (!type) return { ok: false, reason: `kiểu ${a.question_type} chưa được bộ chấm hỗ trợ` };
  if (type === "FILL_BLANK") {
    if (!Array.isArray(a.correct_answer) || !a.correct_answer.every((x) => typeof x === "string") || a.correct_answer.length === 0)
      return { ok: false, reason: "FILL_BLANK cần danh sách đáp án chuỗi" };
    return { ok: true, type, prompt: a.prompt_vi, code: a.code, options: "[]", answer: JSON.stringify(a.correct_answer), explanation: a.explanation_vi };
  }
  const options = type === "TRUE_FALSE" ? ["Đúng", "Sai"] : a.options;
  if (typeof a.correct_answer !== "number" || a.correct_answer < 0 || a.correct_answer >= options.length)
    return { ok: false, reason: "đáp án phải là một chỉ số lựa chọn hợp lệ" };
  if (type === "TRUE_FALSE" && (a.options.length !== 2 || a.options[0] !== "Đúng" || a.options[1] !== "Sai"))
    return { ok: false, reason: "TRUE_FALSE phải có lựa chọn [Đúng, Sai]" };
  return { ok: true, type, prompt: a.prompt_vi, code: a.code, options: JSON.stringify(options), answer: String(a.correct_answer), explanation: a.explanation_vi };
}

/** Bài học đích: bài đầu tiên gắn với KU đầu tiên (theo thứ tự ku_ids) có liên kết bài học. */
export function pickLessonSlug(kuIds: string[], linksByKu: Map<string, string[]>): string | null {
  for (const k of kuIds) {
    const slugs = linksByKu.get(k);
    if (slugs?.length) return [...slugs].sort()[0];
  }
  return null;
}

export const kbKey = (questionId: string) => `kb:${questionId}`;

export interface SyncReport { published: number; retired: number; skipped: { questionId: string; reason: string }[] }

/** Khóa advisory riêng cho đồng bộ quiz tri thức (7201–7203 đã dùng ở streak-shield, đăng ký, quản trị người dùng). */
const SYNC_LOCK = 7204;

/**
 * Đồng bộ chạy TUẦN TỰ (pg_advisory_xact_lock trong một transaction). Hai quản trị viên duyệt cùng lúc thì mỗi lần
 * duyệt gọi một lần đồng bộ toàn bộ; nếu chạy song song:
 * - cả hai cùng thấy câu chưa có → cùng tạo → bên sau lỗi trùng khóa kbQuestionId (P2002) → API trả 500;
 * - lần đồng bộ đọc dữ liệu cũ có thể ẩn (retiredAt) đúng câu mà lần kia vừa xuất bản.
 * Có khóa, lần đồng bộ sau chờ lần trước xong rồi mới đọc trạng thái (READ COMMITTED: thấy dữ liệu mới nhất).
 */
export async function syncKnowledgeQuiz(prisma: PrismaClient): Promise<SyncReport> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SYNC_LOCK}::int)`;
      return syncLocked(tx);
    },
    { maxWait: 60_000, timeout: 120_000 },
  );
}

async function syncLocked(prisma: Prisma.TransactionClient): Promise<SyncReport> {
  const [assessments, links, units] = await Promise.all([
    prisma.knowledgeAssessment.findMany({ orderBy: { questionId: "asc" } }),
    prisma.knowledgeLessonLink.findMany(),
    prisma.knowledgeUnit.findMany({ select: { kuId: true, titleVi: true } }),
  ]);
  const linksByKu = new Map<string, string[]>();
  for (const l of links) linksByKu.set(l.kuId, [...(linksByKu.get(l.kuId) ?? []), l.lessonSlug]);
  const kuTitle = new Map(units.map((u) => [u.kuId, u.titleVi]));
  const report: SyncReport = { published: 0, retired: 0, skipped: [] };
  const live = new Set<string>();

  for (const [i, a] of assessments.entries()) {
    if (a.reviewStatus !== "PUBLISHED" || a.retiredAt) continue;
    const data = a.data as unknown as AssessmentData;
    const m = mapAssessment(data);
    if (!m.ok) { report.skipped.push({ questionId: a.questionId, reason: m.reason }); continue; }
    const slug = pickLessonSlug(a.kuIds, linksByKu);
    if (!slug) { report.skipped.push({ questionId: a.questionId, reason: "KU chưa gắn bài học NOVA nào" }); continue; }
    const quiz = await prisma.quiz.findFirst({ where: { lesson: { slug } }, select: { id: true } });
    if (!quiz) { report.skipped.push({ questionId: a.questionId, reason: `bài ${slug} chưa có quiz (chạy db:seed)` }); continue; }
    const row = {
      quizId: quiz.id, type: m.type, prompt: m.prompt, code: m.code, options: m.options, answer: m.answer, explanation: m.explanation,
      order: 1000 + i, topic: kuTitle.get(a.kuIds[0]) ?? "Câu hỏi kiểm chứng", source: "KNOWLEDGE", kbQuestionId: a.questionId, retiredAt: null,
    };
    await prisma.quizQuestion.upsert({ where: { key: kbKey(a.questionId) }, create: { key: kbKey(a.questionId), ...row }, update: row });
    live.add(a.questionId);
    report.published++;
  }

  const r = await prisma.quizQuestion.updateMany({
    where: { source: "KNOWLEDGE", retiredAt: null, kbQuestionId: { notIn: [...live] } },
    data: { retiredAt: new Date() },
  });
  report.retired = r.count;
  return report;
}
