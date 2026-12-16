import { describe, expect, it } from "vitest";
import { deriveStatus, pickNextLesson, percent } from "@/lib/progress-logic";

const base = { hasVisited: true, bestScore: null, lastScore: null, checklistDone: false, unresolvedMistakes: 0, passScore: 70 };

describe("deriveStatus", () => {
  it("chưa mở → NOT_STARTED; mở chưa làm quiz → IN_PROGRESS", () => {
    expect(deriveStatus({ ...base, hasVisited: false })).toBe("NOT_STARTED");
    expect(deriveStatus(base)).toBe("IN_PROGRESS");
  });
  it("điểm gần nhất dưới ngưỡng → NEEDS_REVIEW", () => {
    expect(deriveStatus({ ...base, bestScore: 80, lastScore: 60 })).toBe("NEEDS_REVIEW");
  });
  it("đạt ngưỡng → PASSED; ≥90 + checklist → MASTERED", () => {
    expect(deriveStatus({ ...base, bestScore: 80, lastScore: 80 })).toBe("PASSED");
    expect(deriveStatus({ ...base, bestScore: 100, lastScore: 100 })).toBe("PASSED");
    expect(deriveStatus({ ...base, bestScore: 100, lastScore: 90, checklistDone: true })).toBe("MASTERED");
  });
  it("≥3 lỗi chưa khắc phục → NEEDS_REVIEW", () => {
    expect(deriveStatus({ ...base, bestScore: 80, lastScore: 80, unresolvedMistakes: 3 })).toBe("NEEDS_REVIEW");
  });
});

describe("pickNextLesson", () => {
  it("ưu tiên bài đang học gần nhất", () => {
    const r = pickNextLesson([
      { id: 1, status: "PASSED", prerequisiteIds: [] },
      { id: 2, status: "IN_PROGRESS", prerequisiteIds: [], lastVisitedAt: new Date(1) },
      { id: 3, status: "IN_PROGRESS", prerequisiteIds: [], lastVisitedAt: new Date(5) },
    ]);
    expect(r?.id).toBe(3);
  });
  it("không có bài dở → bài chưa học đầu tiên đủ tiên quyết", () => {
    const r = pickNextLesson([
      { id: 1, status: "PASSED", prerequisiteIds: [] },
      { id: 2, status: "NOT_STARTED", prerequisiteIds: [9] },
      { id: 3, status: "NOT_STARTED", prerequisiteIds: [1] },
    ]);
    expect(r?.id).toBe(3);
  });
  it("hết bài → null", () => {
    expect(pickNextLesson([{ id: 1, status: "MASTERED", prerequisiteIds: [] }])).toBeNull();
  });
  it("percent", () => {
    expect(percent(5, 24)).toBe(21);
    expect(percent(1, 0)).toBe(0);
  });
});
