/**
 * Ôn tập hằng ngày gồm 3 bước, theo thứ tự nên làm:
 *  1. Nhớ lại  – thẻ nhớ đến hạn (spaced repetition, xem lib/srs.ts)
 *  2. Làm bài  – luyện lại câu hỏi của các bài ĐÃ làm kiểm tra (retrieval practice, không đổi điểm bài)
 *  3. Sửa sai  – làm lại các câu trong Sổ lỗi sai cho tới khi đúng
 */
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { startOfDay } from "@/lib/dates";
import type { ClientQuestion } from "@/components/learning/quiz-runner";

export type ReviewTab = "cards" | "practice" | "mistakes";
export const PRACTICE_SIZE = 10;
export const MISTAKE_SIZE = 10;

/** Câu vừa làm trong vòng chừng này thì chưa đưa lại vào lượt luyện (trừ khi không còn câu nào khác). */
const RECENT_MS = 20 * 3_600_000;
const DAY_MS = 86_400_000;

interface Candidate {
  q: ClientQuestion;
  lessonId: number;
  priority: number;
  recent: boolean;
}

async function practiceCandidates(userId: number, now: Date): Promise<Candidate[]> {
  // Chỉ bài đã làm kiểm tra ít nhất một lần: luyện lại cái đã học, không lộ đề bài chưa học.
  const progress = await prisma.lessonProgress.findMany({ where: { userId, attempts: { gt: 0 } }, select: { lessonId: true, status: true } });
  if (!progress.length) return [];
  const statusOf = new Map(progress.map((p) => [p.lessonId, p.status]));
  const lessonIds = progress.map((p) => p.lessonId);

  const [questions, openMistakes, history] = await Promise.all([
    prisma.quizQuestion.findMany({
      where: { source: "LESSON", retiredAt: null, quiz: { lessonId: { in: lessonIds } } },
      select: { id: true, type: true, prompt: true, code: true, options: true, topic: true, quiz: { select: { lessonId: true, lesson: { select: { title: true, slug: true } } } } },
    }),
    prisma.mistakeRecord.findMany({ where: { userId, resolved: false }, select: { questionId: true } }),
    prisma.attemptAnswer.findMany({
      where: { attempt: { userId }, question: { source: "LESSON", quiz: { lessonId: { in: lessonIds } } } },
      select: { questionId: true, isCorrect: true, attempt: { select: { createdAt: true } } },
      orderBy: { attempt: { createdAt: "desc" } },
    }),
  ]);

  // Câu còn trong Sổ lỗi sai thuộc bước 3, không lặp lại ở đây.
  const inMistakes = new Set(openMistakes.map((m) => m.questionId));
  const last = new Map<number, { at: Date; correct: boolean }>();
  for (const h of history) if (!last.has(h.questionId)) last.set(h.questionId, { at: h.attempt.createdAt, correct: h.isCorrect });

  return questions
    .filter((q) => !inMistakes.has(q.id))
    .map((q) => {
      const seen = last.get(q.id);
      const ageDays = seen ? (now.getTime() - seen.at.getTime()) / DAY_MS : 30;
      let priority = Math.min(ageDays, 30) / 10; // càng lâu chưa gặp càng nên ôn
      if (statusOf.get(q.quiz.lessonId) === "NEEDS_REVIEW") priority += 3;
      if (seen && !seen.correct) priority += 2;
      return {
        lessonId: q.quiz.lessonId,
        priority,
        recent: !!seen && now.getTime() - seen.at.getTime() < RECENT_MS,
        q: {
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          code: q.code,
          options: parseJson<string[]>(q.options, []),
          topic: q.topic,
          lessonTitle: q.quiz.lesson.title,
          lessonSlug: q.quiz.lesson.slug,
        },
      };
    });
}

/** Xen kẽ các bài (round-robin) để một lượt không dồn cả 10 câu vào cùng một bài. */
function interleave(list: Candidate[], n: number): ClientQuestion[] {
  const byLesson = new Map<number, Candidate[]>();
  for (const c of [...list].sort((a, b) => b.priority - a.priority)) {
    const g = byLesson.get(c.lessonId) ?? [];
    g.push(c);
    byLesson.set(c.lessonId, g);
  }
  const groups = [...byLesson.values()];
  const out: ClientQuestion[] = [];
  while (out.length < n && groups.some((g) => g.length)) {
    for (const g of groups) {
      const c = g.shift();
      if (c) out.push(c.q);
      if (out.length >= n) break;
    }
  }
  return out;
}

export async function pickPracticeQuestions(userId: number, n = PRACTICE_SIZE, now = new Date()): Promise<ClientQuestion[]> {
  const all = await practiceCandidates(userId, now);
  const fresh = all.filter((c) => !c.recent);
  // Không đủ câu "nghỉ" thì bù bằng câu vừa làm, vẫn hơn là để trống.
  return interleave(fresh.length >= Math.min(n, all.length) ? fresh : all, n);
}

export async function pickMistakeQuestions(userId: number, n = MISTAKE_SIZE): Promise<ClientQuestion[]> {
  const mistakes = await prisma.mistakeRecord.findMany({
    where: { userId, resolved: false, question: { retiredAt: null } },
    orderBy: [{ wrongCount: "desc" }, { lastWrongAt: "desc" }],
    take: n,
    include: { question: true, lesson: { select: { title: true, slug: true } } },
  });
  return mistakes.map((m) => ({
    id: m.question.id,
    type: m.question.type,
    prompt: m.question.prompt,
    code: m.question.code,
    options: parseJson<string[]>(m.question.options, []),
    topic: m.topic,
    lessonTitle: m.lesson.title,
    lessonSlug: m.lesson.slug,
  }));
}

export interface ReviewOverview {
  cards: { total: number; due: number; reviewedToday: number };
  practice: { available: number; roundsToday: number };
  mistakes: { open: number; roundsToday: number };
}

export async function getReviewOverview(userId: number, now = new Date()): Promise<ReviewOverview> {
  const today = { gte: startOfDay(now) };
  const [cardTotal, cardDue, reviewedToday, candidates, mistakesOpen, attemptsToday] = await Promise.all([
    prisma.flashcardState.count({ where: { userId } }),
    prisma.flashcardState.count({ where: { userId, dueAt: { lte: now } } }),
    prisma.flashcardReview.count({ where: { userId, reviewedAt: today } }),
    practiceCandidates(userId, now),
    prisma.mistakeRecord.count({ where: { userId, resolved: false, question: { retiredAt: null } } }),
    prisma.quizAttempt.groupBy({ by: ["kind"], where: { userId, createdAt: today, kind: { in: ["REVIEW_PRACTICE", "MISTAKE_REVIEW"] } }, _count: true }),
  ]);
  const rounds = (k: string) => attemptsToday.find((a) => a.kind === k)?._count ?? 0;
  return {
    cards: { total: cardTotal, due: cardDue, reviewedToday },
    practice: { available: candidates.filter((c) => !c.recent).length, roundsToday: rounds("REVIEW_PRACTICE") },
    mistakes: { open: mistakesOpen, roundsToday: rounds("MISTAKE_REVIEW") },
  };
}

/** Bước nên làm tiếp: bước đầu tiên còn việc, theo thứ tự Nhớ lại → Làm bài → Sửa sai. */
export function defaultTab(o: ReviewOverview): ReviewTab {
  if (o.cards.due > 0) return "cards";
  if (o.practice.available > 0 && o.practice.roundsToday === 0) return "practice";
  if (o.mistakes.open > 0) return "mistakes";
  if (o.practice.available > 0) return "practice";
  return "cards";
}
