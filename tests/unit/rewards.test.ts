import { describe, expect, it } from "vitest";
import { dailyQuests, earnedRewards, isTeachBack, levelFromXp, xpForLevel, type RewardState } from "@/lib/rewards";

const base: RewardState = {
  today: "2026-12-16",
  lessons: [],
  pathItems: [],
  achievements: [],
  activeDays: [],
  quests: { sectionsToday: 0, cardsToday: 0, reflectedToday: false },
};
const keys = (s: Partial<RewardState>) => earnedRewards({ ...base, ...s }).map((g) => g.sourceKey);

describe("cấp độ từ XP", () => {
  it("ngưỡng 0, 100, 300, 600, 1000", () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 100, 300, 600, 1000]);
  });
  it("biên ngưỡng và phần trăm trong cấp", () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, toNext: 100, percent: 0 });
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100)).toMatchObject({ level: 2, intoLevel: 0, levelSpan: 200 });
    expect(levelFromXp(650)).toMatchObject({ level: 4, intoLevel: 50, toNext: 350, percent: 13 });
    expect(levelFromXp(-5).level).toBe(1);
  });
});

describe("nhiệm vụ hôm nay", () => {
  it("chưa có hoạt động → không nhiệm vụ nào xong, không có thưởng", () => {
    expect(dailyQuests(base.quests).every((q) => !q.done)).toBe(true);
    expect(keys({})).toEqual([]);
  });
  it("xong từng nhiệm vụ theo hoạt động thật; đủ 3 → thêm 1 sao", () => {
    expect(keys({ quests: { sectionsToday: 1, cardsToday: 0, reflectedToday: false } })).toEqual(["quest:2026-12-16:section"]);
    const all = earnedRewards({ ...base, quests: { sectionsToday: 2, cardsToday: 3, reflectedToday: true } });
    expect(all.map((g) => g.sourceKey)).toEqual(["quest:2026-12-16:section", "quest:2026-12-16:card", "quest:2026-12-16:teach", "quest-all:2026-12-16"]);
    expect(all.reduce((s, g) => s + g.xp, 0)).toBe(45);
    expect(all.reduce((s, g) => s + g.stars, 0)).toBe(1);
  });
});

describe("phần thưởng đã đạt", () => {
  it("bài qua: 30 XP; bài thành thạo: thêm 20 XP + 1 sao, khóa theo id bài", () => {
    const g = earnedRewards({ ...base, lessons: [{ id: 7, title: "A", mastered: false }, { id: 9, title: "B", mastered: true }] });
    expect(g.map((x) => [x.sourceKey, x.xp, x.stars])).toEqual([
      ["lesson-pass:7", 30, 0],
      ["lesson-pass:9", 30, 0],
      ["lesson-master:9", 20, 1],
    ]);
  });
  it("lab theo XP của mục, boss thêm 3 sao", () => {
    const g = earnedRewards({ ...base, pathItems: [{ key: "V01-lab1", type: "lab", title: "L", xp: 25 }, { key: "V01-boss", type: "boss", title: "B", xp: 120 }] });
    expect(g.map((x) => [x.sourceKey, x.xp, x.stars])).toEqual([
      ["path:V01-lab1", 25, 0],
      ["path:V01-boss", 120, 3],
    ]);
  });
  it("mỗi huy hiệu 1 sao", () => {
    expect(earnedRewards({ ...base, achievements: [{ code: "first", title: "F" }] })).toEqual([{ sourceKey: "ach:first", kind: "ACHIEVEMENT", xp: 0, stars: 1, label: "Huy hiệu “F”" }]);
  });
  it("mốc streak: khóa theo ngày bắt đầu chuỗi; chuỗi 6 ngày chưa đạt; hai chuỗi 7 ngày → hai lần", () => {
    const run = (start: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8) + i)).toISOString().slice(0, 10));
    expect(keys({ activeDays: run("2026-12-01", 6) })).toEqual([]);
    expect(keys({ activeDays: run("2026-12-01", 7) })).toEqual(["streak:7:2026-12-01"]);
    // Chuỗi 1: 01–07, nghỉ 08, chuỗi 2: 09–15
    expect(keys({ activeDays: [...run("2026-12-01", 7), ...run("2026-12-09", 7)] }).sort()).toEqual(["streak:7:2026-12-01", "streak:7:2026-12-09"]);
    // Ngày ở tương lai (lệch giờ máy) không được tính
    expect(keys({ today: "2026-12-06", activeDays: run("2026-12-01", 7) })).toEqual([]);
  });
  it("khóa nguồn không trùng nhau trong một lần tính (điều kiện để ON CONFLICT chống cộng trùng đúng)", () => {
    const g = earnedRewards({
      ...base,
      lessons: [{ id: 1, title: "A", mastered: true }],
      pathItems: [{ key: "V01-boss", type: "boss", title: "B", xp: 100 }],
      achievements: [{ code: "x", title: "X" }],
      quests: { sectionsToday: 1, cardsToday: 1, reflectedToday: true },
    });
    expect(new Set(g.map((x) => x.sourceKey)).size).toBe(g.length);
  });
});

describe("tự giải thích", () => {
  it("cần ≥ 20 ký tự có nghĩa; khoảng trắng thừa không được tính", () => {
    expect(isTeachBack("ok")).toBe(false);
    expect(isTeachBack("a                                   b")).toBe(false);
    expect(isTeachBack("filter trả về mảng mới, không sửa mảng cũ")).toBe(true);
  });
});
