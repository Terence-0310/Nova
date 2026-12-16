/** Logic trạng thái bài học – thuần, dễ test. */

export type LessonStatus = "NOT_STARTED" | "IN_PROGRESS" | "NEEDS_REVIEW" | "PASSED" | "MASTERED";

export const STATUS_META: Record<LessonStatus, { label: string; tone: string }> = {
  NOT_STARTED: { label: "Chưa học", tone: "muted" },
  IN_PROGRESS: { label: "Đang học", tone: "yellow" },
  NEEDS_REVIEW: { label: "Cần ôn", tone: "warn" },
  PASSED: { label: "Đã qua", tone: "teal" },
  MASTERED: { label: "Đã vững", tone: "lavender" },
};

/** Các bài được tính là "hoàn thành" trong progress tổng. */
export const DONE_STATUSES: LessonStatus[] = ["PASSED", "MASTERED"];
export const isDone = (s: string) => DONE_STATUSES.includes(s as LessonStatus);

export interface StatusInput {
  hasVisited: boolean;
  bestScore: number | null;
  lastScore: number | null;
  checklistDone: boolean;
  unresolvedMistakes: number;
  passScore: number;
}

/**
 * Quy tắc:
 *  - Chưa mở bài → NOT_STARTED
 *  - Đã mở, chưa làm quiz → IN_PROGRESS
 *  - Lần làm quiz gần nhất < passScore → NEEDS_REVIEW
 *  - Có ≥ 3 lỗi sai chưa khắc phục → NEEDS_REVIEW
 *  - best ≥ 90 và lần gần nhất ≥ passScore và tick đủ checklist → MASTERED
 *  - lần gần nhất ≥ passScore → PASSED
 */
export function deriveStatus(i: StatusInput): LessonStatus {
  if (!i.hasVisited && i.lastScore == null) return "NOT_STARTED";
  if (i.lastScore == null) return "IN_PROGRESS";
  if (i.lastScore < i.passScore) return "NEEDS_REVIEW";
  if (i.unresolvedMistakes >= 3) return "NEEDS_REVIEW";
  if ((i.bestScore ?? 0) >= 90 && i.checklistDone) return "MASTERED";
  return "PASSED";
}

export function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

/** Bài tiếp theo nên học: bài đang dở → bài cần ôn → bài chưa học đầu tiên đã đủ tiên quyết. */
export interface NextLessonCandidate {
  id: number;
  status: LessonStatus;
  prerequisiteIds: number[];
  lastVisitedAt?: Date | null;
}

export function pickNextLesson<T extends NextLessonCandidate>(lessonsInOrder: T[]): T | null {
  const inProgress = lessonsInOrder
    .filter((l) => l.status === "IN_PROGRESS")
    .sort((a, b) => (b.lastVisitedAt?.getTime() ?? 0) - (a.lastVisitedAt?.getTime() ?? 0));
  if (inProgress[0]) return inProgress[0];

  const doneIds = new Set(lessonsInOrder.filter((l) => isDone(l.status)).map((l) => l.id));
  const ready = lessonsInOrder.find(
    (l) => l.status === "NOT_STARTED" && l.prerequisiteIds.every((p) => doneIds.has(p)),
  );
  if (ready) return ready;
  const review = lessonsInOrder.find((l) => l.status === "NEEDS_REVIEW");
  if (review) return review;
  return lessonsInOrder.find((l) => l.status === "NOT_STARTED") ?? null;
}
