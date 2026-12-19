import { describe, expect, it } from "vitest";
import { addDays, dayKey, endOfDay, formatDate, formatDateTime, formatRelative, greeting, hhmm, lastNDays, minuteOfDayVN, parseDayKey, shiftDayKey, startOfDay, startOfWeek, vnParts, weekdayLabel, weekdayOf } from "@/lib/dates";

// Chạy dưới TZ=America/New_York (vitest.config.ts): kết quả phải là giờ Việt Nam, không phải giờ máy.
const vn = (s: string) => new Date(`${s}+07:00`);

describe("một múi giờ cố định: Asia/Ho_Chi_Minh", () => {
  it("máy test đúng là đang ở múi giờ khác Việt Nam", () => {
    expect(new Date("2026-12-19T00:00:00Z").getTimezoneOffset()).not.toBe(-420);
  });
  it("ngày đổi lúc 00:00 giờ Việt Nam (23:45 → 00:20)", () => {
    expect(dayKey(vn("2026-12-31T23:45:00"))).toBe("2026-12-31");
    expect(dayKey(vn("2027-01-01T00:20:00"))).toBe("2027-01-01");
    expect(dayKey(new Date("2026-12-18T17:00:00Z"))).toBe("2026-12-19"); // 00:00 VN
    expect(dayKey(new Date("2026-12-18T16:59:59Z"))).toBe("2026-12-18");
  });
  it("giờ và phút chính xác (07:17, 08:43)", () => {
    expect(hhmm(vn("2026-12-18T07:17:00"))).toBe("07:17");
    expect(minuteOfDayVN(vn("2026-12-18T08:43:00"))).toBe(8 * 60 + 43);
    expect(vnParts(vn("2026-12-18T23:45:00"))).toMatchObject({ year: 2026, month: 12, day: 18, hour: 23, minute: 45, weekday: 5 });
  });
  it("đầu/cuối ngày, đầu tuần (Thứ Hai) theo giờ Việt Nam", () => {
    expect(startOfDay(vn("2026-12-19T00:20:00")).toISOString()).toBe("2026-12-18T17:00:00.000Z");
    expect(endOfDay(vn("2026-12-19T00:20:00")).toISOString()).toBe("2026-12-19T16:59:59.999Z");
    expect(parseDayKey("2026-12-19").toISOString()).toBe("2026-12-18T17:00:00.000Z");
    expect(dayKey(startOfWeek(vn("2026-12-20T23:59:00")))).toBe("2026-12-14"); // CN → Thứ Hai cùng tuần
    expect(dayKey(startOfWeek(vn("2026-12-21T00:01:00")))).toBe("2026-12-21");
  });
  it("cộng ngày, dãy ngày, thứ trong tuần qua năm mới", () => {
    expect(shiftDayKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayKey(addDays(vn("2026-12-31T23:45:00"), 1))).toBe("2027-01-01");
    expect(lastNDays(3, vn("2027-01-01T00:20:00"))).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect([weekdayOf("2026-12-19"), weekdayLabel("2026-12-19"), weekdayLabel("2026-12-20")]).toEqual([6, "T7", "CN"]);
  });
  it("định dạng hiển thị theo giờ Việt Nam, 24 giờ", () => {
    expect(formatDate(vn("2027-01-01T00:20:00"))).toBe("01/01/2027");
    expect(formatDateTime(vn("2026-12-31T23:45:00"))).toBe("31/12/2026 23:45");
    expect(formatRelative(vn("2026-11-01T10:00:00"), vn("2026-12-19T10:00:00"))).toBe("01/11/2026");
    expect(greeting(vn("2026-12-19T07:00:00"))).toBe("Chào buổi sáng");
    expect(greeting(vn("2026-12-19T20:00:00"))).toBe("Chào buổi tối");
  });
});
