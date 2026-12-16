import { describe, expect, it } from "vitest";
import { addMonths, monthCells, monthOf } from "@/lib/calendar";

describe("lưới lịch tháng (tuần bắt đầu Thứ Hai)", () => {
  it("12/2026 bắt đầu Thứ Ba → 1 ô trống đầu, đủ tuần", () => {
    const c = monthCells({ year: 2026, month: 11 });
    expect(c[0]).toBeNull();
    expect(c[1]).toBe("2026-12-01");
    expect(c.filter(Boolean)).toHaveLength(31);
    expect(c.length % 7).toBe(0);
  });
  it("tháng bắt đầu Chủ nhật → 6 ô trống đầu (03/2026)", () => {
    const c = monthCells({ year: 2026, month: 2 });
    expect(c.indexOf("2026-03-01")).toBe(6);
  });
  it("tháng 2 năm nhuận có 29 ngày", () => {
    expect(monthCells({ year: 2028, month: 1 }).filter(Boolean)).toHaveLength(29);
    expect(monthCells({ year: 2026, month: 1 }).filter(Boolean)).toHaveLength(28);
  });
  it("chuyển tháng qua năm và lùi tháng", () => {
    expect(addMonths({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
    expect(monthOf("2026-12-16")).toEqual({ year: 2026, month: 11 });
  });
});
