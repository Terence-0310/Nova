import { describe, expect, it } from "vitest";
import { isMature, schedule, type SrsState } from "@/lib/srs";
import { dayKey, hhmm } from "@/lib/dates";

const fresh: SrsState = { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
const now = new Date("2026-12-03T10:00:00+07:00"); // giờ Việt Nam

describe("SRS schedule", () => {
  it("GOOD trên thẻ mới → 1 ngày, rồi 3 ngày, rồi nhân ease", () => {
    const a = schedule(fresh, "GOOD", now);
    expect(a.intervalDays).toBe(1);
    const b = schedule(a, "GOOD", now);
    expect(b.intervalDays).toBe(3);
    const c = schedule(b, "GOOD", now);
    expect(c.intervalDays).toBe(Math.round(3 * 2.5));
    expect(c.repetitions).toBe(3);
  });

  it("AGAIN → học lại sau 10 phút, reset chuỗi, giảm ease, tăng lapses", () => {
    const s = schedule({ ...fresh, intervalDays: 10, repetitions: 4 }, "AGAIN", now);
    expect(s.intervalDays).toBe(0);
    expect(s.repetitions).toBe(0);
    expect(s.lapses).toBe(1);
    expect(s.ease).toBeCloseTo(2.3);
    expect(s.dueAt.getTime() - now.getTime()).toBe(10 * 60 * 1000);
  });

  it("EASY giãn xa hơn GOOD và tăng ease", () => {
    const st = { ...fresh, intervalDays: 3, repetitions: 2 };
    const good = schedule(st, "GOOD", now);
    const easy = schedule(st, "EASY", now);
    expect(easy.intervalDays).toBeGreaterThan(good.intervalDays);
    expect(easy.ease).toBeGreaterThan(st.ease);
  });

  it("HARD tối thiểu 1 ngày và ease không xuống dưới 1.3", () => {
    let s: SrsState = { ...fresh, ease: 1.35 };
    s = schedule(s, "HARD", now);
    expect(s.intervalDays).toBe(1);
    s = schedule(s, "HARD", now);
    expect(s.ease).toBe(1.3);
  });

  it("dueAt rơi vào 4h sáng của ngày đến hạn", () => {
    const s = schedule(fresh, "GOOD", now);
    expect(dayKey(s.dueAt)).toBe("2026-12-04");
    expect(hhmm(s.dueAt)).toBe("04:00");
  });

  it("interval không vượt quá 365 ngày", () => {
    const s = schedule({ ease: 3, intervalDays: 300, repetitions: 9, lapses: 0 }, "EASY", now);
    expect(s.intervalDays).toBe(365);
  });

  it("isMature", () => {
    expect(isMature({ repetitions: 3, intervalDays: 7 })).toBe(true);
    expect(isMature({ repetitions: 2, intervalDays: 30 })).toBe(false);
  });
});
