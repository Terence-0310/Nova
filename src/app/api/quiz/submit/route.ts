import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { recordActivity, logActivity } from "@/features/activity";
import { ensureLessonProgress, recomputeLessonStatus } from "@/features/progress";
import { enrollForLesson } from "@/features/enrollment";
import { enrollLessonCards } from "@/features/flashcards";
import { isCorrect, scorePercent } from "@/lib/grading";
import { parseJson } from "@/lib/utils";
import { fail, handle, ok, readJson } from "@/lib/api-server";

interface Body {
  quizId?: number;
  /** KNOWLEDGE_PRACTICE: câu hỏi kiểm chứng (tri thức đã xuất bản) — không tính vào điểm/trạng thái bài. */
  /** REVIEW_PRACTICE: luyện lại câu của các bài đã làm kiểm tra (trang Ôn tập) — ghi Sổ lỗi sai, không đổi điểm bài. */
  mode?: "LESSON" | "MISTAKE_REVIEW" | "KNOWLEDGE_PRACTICE" | "REVIEW_PRACTICE";
  answers: { questionId: number; given: string }[];
  durationSec?: number;
}

function correctDisplay(q: { type: string; answer: string; options: string }) {
  if (q.type === "FILL_BLANK") return parseJson<string[]>(q.answer, [q.answer])[0];
  return parseJson<string[]>(q.options, [])[Number(q.answer)] ?? q.answer;
}

export const POST = handle(async (req: Request) => {
  const b = await readJson<Body>(req);
  const user = await getUser();
  const mode = b.mode === "MISTAKE_REVIEW" || b.mode === "KNOWLEDGE_PRACTICE" || b.mode === "REVIEW_PRACTICE" ? b.mode : "LESSON";
  if (!Array.isArray(b.answers) || b.answers.length === 0) return fail("Chưa có câu trả lời nào.");
  if (b.answers.length > 200) return fail("Quá nhiều câu trả lời.");
  const answers = b.answers
    .filter((a): a is { questionId: number; given: string } => !!a && typeof a === "object" && Number.isInteger(Number((a as { questionId?: unknown }).questionId)))
    .map((a) => ({ questionId: Number(a.questionId), given: typeof a.given === "string" ? a.given.slice(0, 2000) : String(a.given ?? "").slice(0, 2000) }));
  if (!answers.length) return fail("Câu trả lời không hợp lệ.");
  const quizId = Number(b.quizId);

  let questions;
  if (mode === "LESSON" || mode === "KNOWLEDGE_PRACTICE") {
    if (!Number.isInteger(quizId) || quizId <= 0) return fail("Thiếu quizId");
    // Quiz bài học chỉ gồm câu viết tay; câu kiểm chứng chấm riêng và không đụng điểm bài.
    const source = mode === "LESSON" ? "LESSON" : "KNOWLEDGE";
    questions = await prisma.quizQuestion.findMany({ where: { quizId, source, retiredAt: null }, include: { quiz: true }, orderBy: { order: "asc" } });
    if (!questions.length) return fail(mode === "LESSON" ? "Không tìm thấy bài kiểm tra" : "Bài này chưa có câu hỏi kiểm chứng nào", 404);
  } else if (mode === "REVIEW_PRACTICE") {
    // Chỉ câu quiz bài học của những bài người học ĐÃ làm kiểm tra
    questions = await prisma.quizQuestion.findMany({
      where: { id: { in: answers.map((a) => a.questionId) }, source: "LESSON", retiredAt: null, quiz: { lesson: { progress: { some: { userId: user.id, attempts: { gt: 0 } } } } } },
      include: { quiz: true },
    });
    if (!questions.length) return fail("Không có câu nào thuộc bài bạn đã học để chấm.", 404);
  } else {
    // Chỉ chấm những câu nằm trong sổ lỗi sai của CHÍNH người học
    questions = await prisma.quizQuestion.findMany({
      where: { id: { in: answers.map((a) => a.questionId) }, retiredAt: null, mistakes: { some: { userId: user.id } } },
      include: { quiz: true },
    });
    if (!questions.length) return fail("Không có câu nào trong sổ lỗi sai của bạn để chấm.", 404);
  }
  const givenMap = new Map(answers.map((a) => [a.questionId, a.given]));

  const results = questions.map((q) => {
    const given = givenMap.get(q.id) ?? "";
    return { q, given, correct: isCorrect(q, given) };
  });
  const correctCount = results.filter((r) => r.correct).length;
  const score = scorePercent(correctCount, results.length);

  const attempt = await prisma.quizAttempt.create({
    data: {
      userId: user.id,
      quizId: mode === "MISTAKE_REVIEW" || mode === "REVIEW_PRACTICE" ? null : quizId,
      kind: mode,
      score,
      correctCount,
      total: results.length,
      durationSec: Math.max(0, Math.min(7200, Number(b.durationSec) || 0)),
      answers: { create: results.map((r) => ({ questionId: r.q.id, given: r.given, isCorrect: r.correct })) },
    },
  });

  // Sổ lỗi sai: câu sai → lưu/ tăng đếm; câu đúng cho lỗi cũ → đánh dấu đã khắc phục
  let fixed = 0;
  for (const r of results) {
    const existing = await prisma.mistakeRecord.findUnique({ where: { userId_questionId: { userId: user.id, questionId: r.q.id } } });
    if (!r.correct) {
      await prisma.mistakeRecord.upsert({
        where: { userId_questionId: { userId: user.id, questionId: r.q.id } },
        create: { userId: user.id, questionId: r.q.id, lessonId: r.q.quiz.lessonId, topic: r.q.topic, wrongAnswer: r.given },
        update: { wrongCount: { increment: 1 }, wrongAnswer: r.given, resolved: false, resolvedAt: null, correctStreak: 0, lastWrongAt: new Date() },
      });
    } else if (existing && !existing.resolved) {
      await prisma.mistakeRecord.update({ where: { id: existing.id }, data: { resolved: true, resolvedAt: new Date(), correctStreak: { increment: 1 } } });
      fixed++;
    }
  }

  let lessonResult: { status: string; becameDone: boolean; bestScore: number | null } | null = null;
  const lessonIds = [...new Set(results.map((r) => r.q.quiz.lessonId))];

  if (mode === "LESSON") {
    const lessonId = questions[0].quiz.lessonId;
    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { title: true } });
    const { progress: p, created } = await ensureLessonProgress(user.id, lessonId);
    if (created) await enrollForLesson(user.id, lessonId);
    await prisma.lessonProgress.update({
      where: { id: p.id },
      data: { lastScore: score, bestScore: Math.max(p.bestScore ?? 0, score), attempts: { increment: 1 }, lastVisitedAt: new Date(), maxSection: Math.max(p.maxSection, 8), currentSection: 8 },
    });
    const r = await recomputeLessonStatus(user.id, lessonId);
    lessonResult = { status: r?.progress.status ?? "IN_PROGRESS", becameDone: !!r?.becameDone, bestScore: r?.progress.bestScore ?? score };
    if (r?.becameDone) {
      await enrollLessonCards(user.id, lessonId);
      await recordActivity(user.id, { lessonsCompleted: 1 });
      await logActivity(user.id, "LESSON_PASSED", `Qua bài “${lesson?.title}” với ${score}%`, { lessonId, score });
    } else {
      await logActivity(user.id, "QUIZ", `Làm kiểm tra “${lesson?.title}”: ${score}%`, { lessonId, score });
    }
  } else if (mode === "KNOWLEDGE_PRACTICE") {
    // Không cập nhật lastScore/bestScore/trạng thái bài: câu kiểm chứng không tính vào "Đã vững".
    const lesson = await prisma.lesson.findUnique({ where: { id: questions[0].quiz.lessonId }, select: { title: true } });
    await logActivity(user.id, "QUIZ", `Câu hỏi kiểm chứng “${lesson?.title}”: ${correctCount}/${results.length} câu đúng`, { lessonId: questions[0].quiz.lessonId, score });
  } else if (mode === "REVIEW_PRACTICE") {
    // Không đụng lastScore/bestScore; chỉ cập nhật trạng thái vì lỗi sai mới/đã sửa có thể đổi "Cần ôn".
    for (const id of lessonIds) await recomputeLessonStatus(user.id, id);
    await logActivity(user.id, "QUIZ", `Ôn tập luyện câu hỏi: ${correctCount}/${results.length} câu đúng`, { score });
  } else {
    for (const id of lessonIds) await recomputeLessonStatus(user.id, id);
    await logActivity(user.id, "QUIZ", `Mini test lỗi sai: ${correctCount}/${results.length} câu đúng, khắc phục ${fixed} lỗi`);
  }

  const { unlocked } = await recordActivity(user.id, { quizzesTaken: 1 });

  return ok({
    attemptId: attempt.id,
    score,
    correctCount,
    total: results.length,
    fixed,
    lesson: lessonResult,
    unlocked,
    results: results.map((r) => ({
      questionId: r.q.id,
      correct: r.correct,
      given: r.given,
      correctAnswer: r.q.answer,
      correctDisplay: correctDisplay(r.q),
      explanation: r.q.explanation,
    })),
  });
});
