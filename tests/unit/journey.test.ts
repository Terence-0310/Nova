import { describe, expect, it } from "vitest";
import { computeJourneyLayout } from "@/lib/journey-layout";
import { buildJourney, currentNodeIndex, lessonProgress, lessonState, type JourneyChapterInput, type JourneyLessonInput } from "@/lib/journey";
import type { LessonStatus } from "@/lib/progress-logic";

/** Fixture KIỂM THỬ (không phải dữ liệu production, không được seed vào DB). */
function fixtureLessons(n: number, statuses: LessonStatus[] = []): JourneyLessonInput[] {
  return Array.from({ length: n }, (_, i) => ({
    id: 1000 + i,
    slug: `fixture-${i}`,
    title: `Fixture lesson ${i + 1}`,
    status: statuses[i] ?? "NOT_STARTED",
    ready: i === 0 || statuses[i - 1] === "PASSED" || statuses[i - 1] === "MASTERED",
    estMinutes: 10,
    difficulty: "EASY",
    bestScore: null,
    currentSection: 0,
    maxSection: 0,
    objectives: [],
    hasQuiz: true,
    prerequisites: [],
  }));
}

const NUMS = /-?\d+(\.\d+)?/g;

describe("computeJourneyLayout", () => {
  const counts = [1, 3, 5, 10, 30, 100];
  const widths = [320, 360, 390, 600, 768, 900, 1024, 1280, 1440, 1600];

  for (const n of counts)
    for (const w of widths)
      it(`n=${n}, width=${w}: trong khung, không chồng nút/nhãn, đủ đoạn nối`, () => {
        const L = computeJourneyLayout({ count: n, width: w });
        expect(L.points).toHaveLength(n);
        expect(L.segments).toHaveLength(Math.max(0, n - 1));
        const half = L.nodeSize / 2;
        for (const p of L.points) {
          expect(p.x).toBeGreaterThanOrEqual(half);
          expect(p.x).toBeLessThanOrEqual(L.width - half);
          expect(p.y).toBeGreaterThanOrEqual(half);
          expect(p.y).toBeLessThanOrEqual(L.height - half);
          // Nhãn dưới nút nằm trọn trong khung
          expect(p.x - L.labelWidth / 2).toBeGreaterThanOrEqual(0);
          expect(p.x + L.labelWidth / 2).toBeLessThanOrEqual(L.width);
        }
        // Hai nút bất kỳ cách nhau ≥ đường kính; nút cùng hàng cách nhau ≥ bề rộng nhãn
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < Math.min(n, i + 12); j++) {
            const a = L.points[i];
            const b = L.points[j];
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(L.nodeSize);
            if (a.row === b.row) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(L.labelWidth);
            else expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(L.nodeSize + 56);
          }
        // Mọi điểm điều khiển nằm trong khung → đường cong không tràn ngang (nên không gây cuộn ngang)
        for (const d of L.segments) {
          const nums = (d.match(NUMS) ?? []).map(Number);
          expect(nums.every(Number.isFinite)).toBe(true);
          for (let k = 0; k < nums.length; k += 2) {
            expect(nums[k]).toBeGreaterThanOrEqual(0);
            expect(nums[k]).toBeLessThanOrEqual(L.width);
          }
        }
        expect(L.labelWidth).toBeGreaterThanOrEqual(96);
      });

  it("tự chọn zigzag khi hẹp, serpentine khi rộng", () => {
    expect(computeJourneyLayout({ count: 10, width: 360 }).mode).toBe("zigzag");
    const wide = computeJourneyLayout({ count: 10, width: 1200 });
    expect(wide.mode).toBe("serpentine");
    expect(wide.columns).toBeGreaterThanOrEqual(3);
  });

  it("serpentine đổi chiều mỗi hàng", () => {
    const L = computeJourneyLayout({ count: 8, width: 1000, maxColumns: 4 });
    expect(L.points.slice(0, 4).map((p) => p.col)).toEqual([0, 1, 2, 3]);
    expect(L.points.slice(4, 8).map((p) => p.col)).toEqual([3, 2, 1, 0]);
  });

  it("n=0 không lỗi", () => {
    const L = computeJourneyLayout({ count: 0, width: 800 });
    expect(L.points).toEqual([]);
    expect(L.height).toBeGreaterThan(0);
  });
});

describe("trạng thái nút từ tiến độ thật", () => {
  it("map đúng status → state", () => {
    expect(lessonState({ id: 1, status: "PASSED", ready: true }, null)).toBe("COMPLETED");
    // V8: thành thạo là trạng thái riêng, chỉ từ status MASTERED do server ghi (kể cả khi trùng bài "đang học")
    expect(lessonState({ id: 1, status: "MASTERED", ready: true }, 1)).toBe("MASTERED");
    expect(lessonState({ id: 2, status: "NOT_STARTED", ready: true }, 2)).toBe("CURRENT");
    expect(lessonState({ id: 3, status: "NEEDS_REVIEW", ready: true }, 2)).toBe("REVIEW_DUE");
    expect(lessonState({ id: 4, status: "IN_PROGRESS", ready: true }, 2)).toBe("CURRENT");
    expect(lessonState({ id: 5, status: "NOT_STARTED", ready: true }, 2)).toBe("AVAILABLE");
    expect(lessonState({ id: 6, status: "NOT_STARTED", ready: false }, 2)).toBe("LOCKED");
  });

  it("vòng tiến độ: 0 chưa học, 100 hoàn thành, đang học < 100", () => {
    expect(lessonProgress({ status: "NOT_STARTED", maxSection: 0 }, 9)).toBe(0);
    expect(lessonProgress({ status: "PASSED", maxSection: 3 }, 9)).toBe(100);
    expect(lessonProgress({ status: "IN_PROGRESS", maxSection: 8 }, 9)).toBe(99);
    expect(lessonProgress({ status: "IN_PROGRESS", maxSection: 3 }, 9)).toBe(44);
  });

  it("buildJourney: cột mốc cuối mỗi chương, cột mốc cuối module là BOSS cho tới khi xong", () => {
    const chapters: JourneyChapterInput[] = [
      { id: 1, title: "Chương A", lessons: fixtureLessons(3, ["PASSED", "PASSED", "PASSED"]) },
      { id: 2, title: "Chương rỗng", lessons: [] },
      { id: 3, title: "Chương B", lessons: fixtureLessons(2, ["IN_PROGRESS"]).map((l, i) => ({ ...l, id: 2000 + i })) },
    ];
    const { nodes, chapters: sum } = buildJourney(chapters, 2000, 9);
    expect(nodes.map((n) => n.kind)).toEqual(["lesson", "lesson", "lesson", "milestone", "lesson", "lesson", "milestone"]);
    expect(nodes[3].state).toBe("COMPLETED");
    expect(nodes[6].state).toBe("BOSS");
    expect(nodes[6].final).toBe(true);
    expect(sum).toHaveLength(2); // chương rỗng bị bỏ
    expect(sum[1].firstNodeIndex).toBe(4);
    expect(currentNodeIndex(nodes)).toBe(4);
  });

  it("MASTERED chỉ đến từ tiến độ thật; bài thành thạo không bị coi là bài 'đang mở'", () => {
    for (const status of ["NOT_STARTED", "IN_PROGRESS", "PASSED", "NEEDS_REVIEW"] as LessonStatus[])
      expect(lessonState({ id: 1, status, ready: true }, 1)).not.toBe("MASTERED");
    const { nodes } = buildJourney([{ id: 1, title: "A", lessons: fixtureLessons(3, ["MASTERED", "PASSED"]) }], null, 9);
    expect(nodes.slice(0, 3).map((n) => n.state)).toEqual(["MASTERED", "COMPLETED", "AVAILABLE"]);
    expect(nodes[3].state).toBe("BOSS"); // chương chưa xong hết
    expect(currentNodeIndex(nodes)).toBe(2);
  });

  it("fixture 30+ bài vẫn dựng đủ nút", () => {
    const { nodes } = buildJourney([{ id: 9, title: "Lớn", lessons: fixtureLessons(32) }], null, 9);
    expect(nodes).toHaveLength(33);
    expect(nodes.filter((n) => n.state === "AVAILABLE")).toHaveLength(1);
    expect(nodes.filter((n) => n.state === "LOCKED").length).toBe(31); // 31 bài
  });
});
