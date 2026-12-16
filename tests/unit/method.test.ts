import { describe, expect, it } from "vitest";
import { evaluateHabits, METHOD_STEPS } from "@/lib/method";

const base = { activeDays28: 20, weeklyGoalDays: 5, minutes28: 300, dailyGoalMinutes: 15, quizzes7: 4, overdueCards: 0, totalCards: 40, mistakesTotal: 10, mistakesResolved: 8, teachNotes14: 5 };

describe("evaluateHabits", () => {
  it("chấm điểm tối đa khi mọi thói quen tốt", () => {
    const r = evaluateHabits(base);
    expect(r.habits.every((h) => h.level === "good")).toBe(true);
    expect(r.score).toBe(100);
  });

  it("người mới chưa có dữ liệu không bị phạt ở thẻ và lỗi sai", () => {
    const r = evaluateHabits({ ...base, activeDays28: 0, minutes28: 0, quizzes7: 0, totalCards: 0, overdueCards: 0, mistakesTotal: 0, mistakesResolved: 0, teachNotes14: 0 });
    const by = Object.fromEntries(r.habits.map((h) => [h.key, h.level]));
    expect(by.steady).toBe("low");
    expect(by.space).toBe("ok");
    expect(by.mistakes).toBe("good");
    expect(r.score).toBeLessThan(50);
  });

  it("học dồn quá nhiều hoặc quá ít mỗi buổi đều bị đánh dấu", () => {
    const tooMuch = evaluateHabits({ ...base, activeDays28: 4, minutes28: 4 * 60 });
    const tooLittle = evaluateHabits({ ...base, activeDays28: 10, minutes28: 30 });
    expect(tooMuch.habits.find((h) => h.key === "small")!.level).toBe("low");
    expect(tooLittle.habits.find((h) => h.key === "small")!.level).toBe("low");
  });

  it("nhiều thẻ quá hạn → cần chú ý ôn đúng hạn", () => {
    expect(evaluateHabits({ ...base, overdueCards: 20 }).habits.find((h) => h.key === "space")!.level).toBe("low");
  });

  it("mọi thói quen đều gắn với một nguyên tắc phương pháp", () => {
    const keys = new Set(METHOD_STEPS.map((m) => m.key));
    for (const h of evaluateHabits(base).habits) expect(keys.has(h.key)).toBe(true);
  });
});
