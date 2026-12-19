/**
 * Smart Planner: gợi ý giờ học cho một ngày từ dữ liệu học tập thật của Nova.
 *
 * Gợi ý chỉ là đề xuất: KHÔNG được lưu, KHÔNG tạo công việc. Người dùng bấm "Thêm vào lịch" thì mới tạo
 * công việc (origin = SMART) qua API thường — với cùng kiểm tra trùng giờ như việc tự tạo.
 *
 * Thứ tự ưu tiên (cao → thấp):
 *   1. Việc chưa xếp giờ có hạn chót trong 2 ngày tới (mọi loại; ưu tiên cao trước) — tránh trễ hạn.
 *   2. Flashcards đến hạn — ôn đúng hạn giữ trí nhớ (SRS).
 *   3. Bài cần ôn lại (NEEDS_REVIEW = kiến thức chưa vững).
 *   4. Lỗi sai chưa sửa.
 *   5. Bài đang học dở, rồi bài tiếp theo trên lộ trình.
 * Việc học (2–5) chỉ xếp tới khi đủ mục tiêu phút/ngày, đã trừ phút đã học hôm nay và việc học đã xếp sẵn.
 */
import { dayWindow, findFreeSlot, intervalOnDay, minuteOfDay, overlaps, parseVN, plannerDay, type Interval, type Kind, type Priority, type StudyType } from "./planner";

export interface SmartInput {
  day: string;
  now: Date;
  /** Khung giờ rảnh người dùng chọn, "HH:mm" (mặc định 07:00–22:30). */
  windowStart: string;
  windowEnd: string;
  dailyGoalMinutes: number;
  studiedMinutesToday: number;
  /** Mọi việc đã có giờ (đã xác nhận) — là khoảng bận. */
  scheduled: { id: number; kind: Kind; studyType: StudyType | null; lessonId: number | null; start: string; end: string; done: boolean }[];
  /** Việc chưa có giờ, chưa xong. */
  unscheduled: { id: number; title: string; kind: Kind; studyType: StudyType | null; lessonId: number | null; priority: Priority; dueAt: string | null; estimateMinutes: number | null }[];
  dueCards: number;
  openMistakes: number;
  lessons: { id: number; slug: string; title: string; minutes: number; status: string }[];
  /** Bài tiếp theo trên lộ trình đang theo (đã tôn trọng điều kiện tiên quyết). */
  nextLessonIds: number[];
}

export interface Suggestion {
  key: string;
  title: string;
  kind: Kind;
  studyType: StudyType | null;
  lessonId: number | null;
  /** Có: đề xuất xếp giờ cho một công việc ĐÃ CÓ (cập nhật giờ), không tạo mới. */
  taskId: number | null;
  start: string;
  end: string;
  minutes: number;
  reason: string;
  priority: Priority;
}

const GAP_MIN = 5; // nghỉ giữa hai gợi ý liền nhau
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const PRI_RANK: Record<Priority, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export function suggestDay(input: SmartInput): Suggestion[] {
  const { day, now } = input;
  const win = dayWindow(day);
  let from = parseVN(`${day}T${input.windowStart}`) ?? win.start;
  const to = parseVN(`${day}T${input.windowEnd}`) ?? win.end;
  // Không gợi ý giờ đã qua: bắt đầu từ phút kế tiếp tròn 5 (chỉ làm tròn mốc gợi ý, không đụng dữ liệu người dùng).
  if (plannerDay(now) === day && now > from) {
    const m = minuteOfDay(now);
    from = new Date(Math.max(from.getTime(), win.start.getTime() + Math.ceil((m + 1) / 5) * 5 * 60_000));
  }
  if (plannerDay(now) > day || from >= to) return [];

  const busy: Interval[] = input.scheduled.map((s) => ({ start: s.start, end: s.end }));
  const onDay = input.scheduled.filter((s) => overlaps({ start: s.start, end: s.end }, win));
  // Phút học đã cam kết hôm đó: việc học đã xếp giờ (đã xong thì đã nằm trong phút học thật, tránh đếm hai lần).
  // Chỉ tính phần nằm trong ngày (việc 23:47–00:13 chỉ có 13 phút thuộc ngày đầu).
  const plannedStudy = onDay
    .filter((s) => s.kind === "STUDY" && !s.done)
    .reduce((m, s) => {
      const part = intervalOnDay(s, day);
      return m + (part ? part.endMinute - part.startMinute : 0);
    }, 0);
  let budget = input.dailyGoalMinutes - plannedStudy - (plannerDay(now) === day ? input.studiedMinutesToday : 0);

  const taken = new Set(onDay.map((s) => (s.studyType === "FLASHCARDS" || s.studyType === "MISTAKES" ? s.studyType : s.lessonId ? `L${s.lessonId}` : "")));
  const out: Suggestion[] = [];
  const place = (s: Omit<Suggestion, "start" | "end">, study: boolean): boolean => {
    if (study && budget <= 0) return false;
    const slot = findFreeSlot({ start: from, end: to }, busy, s.minutes);
    if (!slot) return false;
    busy.push({ start: slot.start, end: new Date(slot.end.getTime() + GAP_MIN * 60_000) });
    out.push({ ...s, start: slot.start.toISOString(), end: slot.end.toISOString() });
    if (study) budget -= s.minutes;
    return true;
  };

  // 1. Hạn chót gần
  const soon = dayWindow(day).end.getTime() + 2 * 86_400_000;
  const due = input.unscheduled
    .filter((t) => t.dueAt && new Date(t.dueAt).getTime() <= soon)
    .sort((a, b) => PRI_RANK[a.priority] - PRI_RANK[b.priority] || +new Date(a.dueAt!) - +new Date(b.dueAt!));
  for (const t of due) {
    const overdue = new Date(t.dueAt!) < now;
    const minutes = clamp(t.estimateMinutes ?? 30, 5, 240);
    const placed = place({ key: `task-${t.id}`, title: t.title, kind: t.kind, studyType: t.studyType, lessonId: t.lessonId, taskId: t.id, minutes, reason: overdue ? "Đã quá hạn" : "Sắp tới hạn", priority: t.priority }, false);
    if (placed && t.kind === "STUDY") budget -= minutes;
  }

  // 2. Flashcards đến hạn (~30 giây/thẻ)
  if (input.dueCards > 0 && !taken.has("FLASHCARDS")) {
    place({ key: "cards", title: `Ôn ${input.dueCards} thẻ`, kind: "STUDY", studyType: "FLASHCARDS", lessonId: null, taskId: null, minutes: clamp(Math.ceil(input.dueCards / 2), 5, 30), reason: "Thẻ đến hạn", priority: "HIGH" }, true);
  }

  const byId = new Map(input.lessons.map((l) => [l.id, l]));
  const lessonSuggestion = (l: SmartInput["lessons"][number], reason: string, priority: Priority) =>
    !taken.has(`L${l.id}`) && place({ key: `lesson-${l.id}`, title: l.title, kind: "STUDY", studyType: "LESSON", lessonId: l.id, taskId: null, minutes: clamp(l.minutes || 15, 10, 60), reason, priority }, true);
  const used = new Set<number>(input.unscheduled.filter((t) => t.lessonId && due.some((d) => d.id === t.id)).map((t) => t.lessonId!));

  // 3. Kiến thức chưa vững
  for (const l of input.lessons.filter((l) => l.status === "NEEDS_REVIEW").slice(0, 2)) if (!used.has(l.id) && lessonSuggestion(l, "Chưa vững", "HIGH")) used.add(l.id);

  // 4. Lỗi sai chưa sửa
  if (input.openMistakes > 0 && !taken.has("MISTAKES")) {
    place({ key: "mistakes", title: `Sửa ${input.openMistakes} lỗi sai`, kind: "STUDY", studyType: "MISTAKES", lessonId: null, taskId: null, minutes: clamp(input.openMistakes * 2, 5, 20), reason: "Lỗi sai chưa sửa", priority: "MEDIUM" }, true);
  }

  // 5. Đang học dở → bài tiếp theo
  for (const l of input.lessons.filter((l) => l.status === "IN_PROGRESS")) if (!used.has(l.id) && lessonSuggestion(l, "Đang học dở", "MEDIUM")) used.add(l.id);
  for (const id of input.nextLessonIds) {
    const l = byId.get(id);
    if (l && !used.has(id) && lessonSuggestion(l, "Bài tiếp theo", "MEDIUM")) used.add(id);
    if (budget <= 0) break;
  }

  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Bài mới để gợi ý: chưa bắt đầu VÀ đã đủ điều kiện tiên quyết (khóa mềm của lộ trình), theo thứ tự lộ trình.
 * Bài chưa đủ điều kiện vẫn mở xem trước được, nhưng Smart Planner không tự đẩy người học vào đó.
 */
export function nextLessonCandidates(lessons: { id: number; status: string; ready: boolean }[], limit = 3): number[] {
  return lessons.filter((l) => l.status === "NOT_STARTED" && l.ready).slice(0, limit).map((l) => l.id);
}
