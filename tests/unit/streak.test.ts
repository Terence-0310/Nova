import { describe, expect, it } from "vitest";
import { computeStreak, weeklyConsistency } from "@/lib/streak";

describe("computeStreak", () => {
  it("đếm chuỗi tính cả hôm nay", () => {
    const r = computeStreak(["2026-12-01", "2026-12-02", "2026-12-03"], "2026-12-03");
    expect(r).toMatchObject({ current: 3, studiedToday: true, atRisk: false });
  });

  it("hôm nay chưa học nhưng hôm qua có → streak còn sống, atRisk", () => {
    const r = computeStreak(["2026-12-01", "2026-12-02"], "2026-12-03");
    expect(r).toMatchObject({ current: 2, studiedToday: false, atRisk: true });
  });

  it("nghỉ quá 1 ngày → streak về 0 nhưng giữ kỷ lục", () => {
    const r = computeStreak(["2026-11-20", "2026-11-21", "2026-11-22", "2026-12-01"], "2026-12-03");
    expect(r.current).toBe(0);
    expect(r.longest).toBe(3);
  });

  it("xử lý qua ranh giới tháng/năm", () => {
    const r = computeStreak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01");
    expect(r.current).toBe(3);
  });

  it("danh sách rỗng", () => {
    expect(computeStreak([], "2026-12-03")).toEqual({ current: 0, longest: 0, studiedToday: false, atRisk: false });
  });

  it("weeklyConsistency đếm ngày học trong 7 ngày gần nhất", () => {
    expect(weeklyConsistency(["2026-12-03", "2026-12-01", "2026-11-27", "2026-11-26"], "2026-12-03")).toBe(3);
  });
});
