import { describe, expect, it } from "vitest";
import { decideReminders, isDue, validDays, type ReminderContext, type ReminderRow } from "@/lib/reminder-logic";

const now = new Date("2026-12-03T20:30:00+07:00"); // Thứ Năm 20:30 giờ Việt Nam (không phụ thuộc múi giờ máy)
const today = "2026-12-03";
const ctx: ReminderContext = {
  now, today, remindersEnabled: true, firedToday: 0, maxPerDay: 3,
  minutesToday: 0, goalMinutes: 20, dueCards: 4, inProgressLessonTitle: "Hàm", streak: 5, studiedToday: false,
};
const r = (id: number, type: string, time: string, extra: Partial<ReminderRow> = {}): ReminderRow => ({ id, type, time, days: "0,1,2,3,4,5,6", enabled: true, lastFiredDate: null, ...extra });

describe("isDue", () => {
  it("đúng giờ, đúng ngày, chưa bắn hôm nay", () => {
    expect(isDue(r(1, "STUDY_TIME", "20:00"), now, today)).toBe(true);
    expect(isDue(r(1, "STUDY_TIME", "21:00"), now, today)).toBe(false);
    expect(isDue(r(1, "STUDY_TIME", "20:00", { lastFiredDate: today }), now, today)).toBe(false);
    expect(isDue(r(1, "STUDY_TIME", "20:00", { days: "1,2" }), now, today)).toBe(false); // T5 = 4
    expect(isDue(r(1, "STUDY_TIME", "20:00", { enabled: false }), now, today)).toBe(false);
  });
});

describe("decideReminders", () => {
  it("chỉ bắn khi điều kiện thỏa, không bắn nhắc học nếu đã đủ mục tiêu", () => {
    const d = decideReminders([r(1, "STUDY_TIME", "20:00"), r(2, "FLASHCARD_DUE", "18:00")], { ...ctx, minutesToday: 25 });
    expect(d).toEqual([
      { reminderId: 1, fire: false, consume: true },
      { reminderId: 2, fire: true, consume: true },
    ]);
  });
  it("tôn trọng giới hạn số lần nhắc mỗi ngày", () => {
    const d = decideReminders([r(1, "STUDY_TIME", "17:45"), r(2, "FLASHCARD_DUE", "18:00"), r(3, "STREAK_KEEPER", "19:00")], { ...ctx, firedToday: 2 });
    expect(d.filter((x) => x.fire)).toHaveLength(1);
    expect(d.find((x) => x.reminderId === 2)).toBeUndefined(); // hết hạn mức → giữ lại, không consume
  });
  it("tắt toàn bộ nhắc nhở → không làm gì", () => {
    expect(decideReminders([r(1, "STUDY_TIME", "08:00")], { ...ctx, remindersEnabled: false })).toEqual([]);
  });
  it("quá giờ nhắc hơn 3 tiếng → bỏ lượt hôm nay thay vì gửi muộn", () => {
    expect(decideReminders([r(1, "FLASHCARD_DUE", "12:00")], ctx)).toEqual([{ reminderId: 1, fire: false, consume: true }]);
    expect(decideReminders([r(1, "FLASHCARD_DUE", "17:30")], ctx)[0].fire).toBe(true);
  });
  it("giữ streak chỉ khi hôm nay chưa học", () => {
    expect(decideReminders([r(1, "STREAK_KEEPER", "20:00")], { ...ctx, studiedToday: true })[0].fire).toBe(false);
  });
});

describe("validDays", () => {
  it("nhận danh sách ngày 0–6 không trùng hoặc chuỗi rỗng", () => {
    for (const ok of ["", "0", "1,2,3", "0,1,2,3,4,5,6", "6,0"]) expect(validDays(ok)).toBe(true);
    for (const bad of ["7", "1,1", "a", "1,,2", "1, 2", "0,1,2,3,4,5,6,0", null, 3, ["1"]]) expect(validDays(bad)).toBe(false);
  });
});
