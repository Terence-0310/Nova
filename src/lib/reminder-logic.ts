/** Logic quyết định có bắn nhắc nhở hay không – thuần, dễ test. */

export type ReminderType = "STUDY_TIME" | "FLASHCARD_DUE" | "RESUME_LESSON" | "STREAK_KEEPER";

export const REMINDER_TYPE_META: Record<ReminderType, { label: string; hint: string }> = {
  STUDY_TIME: { label: "Nhắc giờ học", hint: "Chỉ nhắc khi hôm nay chưa đạt mục tiêu phút học" },
  FLASHCARD_DUE: { label: "Nhắc ôn flashcards", hint: "Chỉ nhắc khi có thẻ đến hạn" },
  RESUME_LESSON: { label: "Nhắc bài đang dở", hint: "Chỉ nhắc khi có bài đang học dở" },
  STREAK_KEEPER: { label: "Giữ streak", hint: "Chỉ nhắc khi hôm nay chưa học và streak đang có" },
};

export interface ReminderRow {
  id: number;
  type: string;
  time: string; // HH:MM
  days: string; // "0,1,2"
  enabled: boolean;
  lastFiredDate: string | null;
}

export interface ReminderContext {
  now: Date;
  today: string;
  remindersEnabled: boolean;
  firedToday: number;
  maxPerDay: number;
  minutesToday: number;
  goalMinutes: number;
  dueCards: number;
  inProgressLessonTitle: string | null;
  streak: number;
  studiedToday: boolean;
}

/** Nhắc có "đến giờ" chưa (đúng ngày trong tuần, đã qua giờ hẹn, hôm nay chưa bắn). */
export function isDue(r: ReminderRow, now: Date, today: string): boolean {
  if (!r.enabled) return false;
  if (r.lastFiredDate === today) return false;
  const days = r.days.split(",").filter(Boolean).map(Number);
  if (!days.includes(now.getDay())) return false;
  const [h, m] = r.time.split(":").map(Number);
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  return minutesNow >= h * 60 + m;
}

/** Quá giờ nhắc lâu hơn khoảng này thì bỏ lượt hôm nay thay vì gửi muộn (ví dụ máy chủ vừa khởi động lại lúc tối). */
export const STALE_AFTER_MIN = 180;

export function isStale(r: ReminderRow, now: Date): boolean {
  const [h, m] = r.time.split(":").map(Number);
  return now.getHours() * 60 + now.getMinutes() - (h * 60 + m) > STALE_AFTER_MIN;
}

/** Điều kiện nội dung: chỉ nhắc khi thật sự cần → tránh spam, tránh áp lực. */
export function conditionMet(type: string, ctx: ReminderContext): boolean {
  switch (type) {
    case "STUDY_TIME":
      return ctx.minutesToday < ctx.goalMinutes;
    case "FLASHCARD_DUE":
      return ctx.dueCards > 0;
    case "RESUME_LESSON":
      return !!ctx.inProgressLessonTitle;
    case "STREAK_KEEPER":
      return !ctx.studiedToday && ctx.streak > 0;
    default:
      return false;
  }
}

export interface ReminderDecision {
  reminderId: number;
  fire: boolean; // tạo notification
  consume: boolean; // đánh dấu lastFiredDate = today (kể cả khi không cần nhắc)
}

export function decideReminders(rows: ReminderRow[], ctx: ReminderContext): ReminderDecision[] {
  const out: ReminderDecision[] = [];
  let budget = Math.max(0, ctx.maxPerDay - ctx.firedToday);
  for (const r of rows) {
    if (!ctx.remindersEnabled || !isDue(r, ctx.now, ctx.today)) continue;
    const need = conditionMet(r.type, ctx) && !isStale(r, ctx.now);
    if (need && budget > 0) {
      out.push({ reminderId: r.id, fire: true, consume: true });
      budget--;
    } else if (!need) {
      // không cần nhắc hôm nay → bỏ qua lượt này
      out.push({ reminderId: r.id, fire: false, consume: true });
    }
    // need && hết budget → không consume, không bắn
  }
  return out;
}

export function reminderMessage(type: string, ctx: ReminderContext): { title: string; body: string; link: string } {
  switch (type) {
    case "STUDY_TIME": {
      const left = Math.max(0, ctx.goalMinutes - ctx.minutesToday);
      return {
        title: "Đến giờ học rồi ☕",
        body: `Chỉ cần ${Math.min(left, 10)} phút hôm nay là đã tốt rồi. Bắt đầu bằng 1 bước nhỏ nhé.`,
        link: "/",
      };
    }
    case "FLASHCARD_DUE":
      return {
        title: `${ctx.dueCards} flashcard đến hạn ôn`,
        body: `Hôm nay ôn ${Math.min(5, ctx.dueCards)} thẻ thôi cũng được — mất khoảng 2 phút.`,
        link: "/review",
      };
    case "RESUME_LESSON":
      return {
        title: "Tiếp tục bài đang học",
        body: `Bạn đang dở bài “${ctx.inProgressLessonTitle}”. Quay lại đúng chỗ đã dừng nhé.`,
        link: "/resume",
      };
    case "STREAK_KEEPER":
      return {
        title: `Giữ chuỗi ${ctx.streak} ngày 🔥`,
        body: "Hoàn thành 1 bước nhỏ (5 phút hoặc 5 flashcards) để giữ nhịp học.",
        link: "/quick-win",
      };
    default:
      return { title: "Nhắc học", body: "Hãy dành vài phút cho bản thân hôm nay.", link: "/" };
  }
}

/** Danh sách ngày nhắc hợp lệ: "" (tạm không nhắc ngày nào) hoặc các số 0–6 (CN=0) không trùng, ngăn bởi dấu phẩy. */
export function validDays(v: unknown): v is string {
  if (typeof v !== "string") return false;
  if (v === "") return true;
  const parts = v.split(",");
  return parts.length <= 7 && parts.every((p) => /^[0-6]$/.test(p)) && new Set(parts).size === parts.length;
}
