import { describe, expect, it } from "vitest";
import { computeStreak } from "@/lib/streak";
import { canBuyShield, planShieldCover, shieldsOwned, SHIELD_MAX_OWNED, SHIELD_PRICE_STARS } from "@/lib/streak-shield";
import { earnedRewards } from "@/lib/rewards";

const T = "2026-12-16";
const noQuest = { sectionsToday: 0, cardsToday: 0, reflectedToday: false };
const streakKeys = (activeDays: string[], shieldedDays: string[] = []) =>
  earnedRewards({ today: T, lessons: [], pathItems: [], achievements: [], activeDays, shieldedDays, quests: noQuest })
    .filter((g) => g.kind === "STREAK")
    .map((g) => g.sourceKey);

describe("computeStreak với ngày được khiên che", () => {
  it("không có khiên: giữ nguyên hành vi cũ", () => {
    expect(computeStreak(["2026-12-14", "2026-12-15", T], T)).toMatchObject({ current: 3, studiedToday: true, atRisk: false });
    expect(computeStreak(["2026-12-14", "2026-12-15"], T)).toMatchObject({ current: 2, atRisk: true });
    expect(computeStreak(["2026-12-13", "2026-12-14"], T).current).toBe(0);
  });

  it("ngày được che nối chuỗi nhưng không được đếm", () => {
    // học 13, 14 · lỡ 15 (được che) · học 16
    const s = computeStreak(["2026-12-13", "2026-12-14", T], T, ["2026-12-15"]);
    expect(s.current).toBe(3);
    expect(s.longest).toBe(3);
  });

  it("hôm nay chưa học, hôm qua được che → chuỗi còn sống, đang có nguy cơ", () => {
    expect(computeStreak(["2026-12-13", "2026-12-14"], T, ["2026-12-15"])).toMatchObject({ current: 2, atRisk: true, studiedToday: false });
  });

  it("chỉ có ngày được che (không có ngày học) không tạo ra chuỗi; ngày che ở hôm nay/tương lai bị bỏ qua", () => {
    expect(computeStreak([], T, ["2026-12-15"]).current).toBe(0);
    expect(computeStreak(["2026-12-15"], T, [T, "2026-12-17"]).current).toBe(1);
  });
});

describe("planShieldCover", () => {
  const base = { today: T, usedDays: [] as string[] };
  it("không lỡ ngày nào → không dùng khiên", () => {
    expect(planShieldCover({ ...base, activeDays: ["2026-12-15"], owned: 2 })).toEqual([]);
  });
  it("lỡ 1 ngày, có 1 khiên → che đúng ngày đó", () => {
    expect(planShieldCover({ ...base, activeDays: ["2026-12-14"], owned: 1 })).toEqual(["2026-12-15"]);
  });
  it("lỡ 2 ngày nhưng chỉ có 1 khiên → không che gì (giữ khiên, chuỗi đứt)", () => {
    expect(planShieldCover({ ...base, activeDays: ["2026-12-13"], owned: 1 })).toEqual([]);
  });
  it("lỡ 2 ngày, có 2 khiên → che cả hai", () => {
    expect(planShieldCover({ ...base, activeDays: ["2026-12-13"], owned: 2 })).toEqual(["2026-12-14", "2026-12-15"]);
  });
  it("không có khiên, hoặc chưa từng học → rỗng", () => {
    expect(planShieldCover({ ...base, activeDays: ["2026-12-14"], owned: 0 })).toEqual([]);
    expect(planShieldCover({ ...base, activeDays: [], owned: 2 })).toEqual([]);
  });
  it("ngày đã che trước đó tính là 'còn sống': chỉ che phần lỡ mới", () => {
    expect(planShieldCover({ today: T, activeDays: ["2026-12-13"], usedDays: ["2026-12-14"], owned: 1 })).toEqual(["2026-12-15"]);
  });
  it("chuỗi chỉ gồm ngày được che (không có ngày học) → không tiêu khiên vô ích", () => {
    expect(planShieldCover({ today: T, activeDays: ["2026-12-01"], usedDays: ["2026-12-14"], owned: 1 })).toEqual([]);
  });
});

describe("mua khiên", () => {
  it("đủ sao và chưa đầy → được mua", () => {
    expect(canBuyShield(SHIELD_PRICE_STARS, 0)).toEqual({ ok: true });
  });
  it("thiếu sao hoặc đã giữ tối đa → từ chối kèm lý do", () => {
    expect(canBuyShield(SHIELD_PRICE_STARS - 1, 0)).toMatchObject({ ok: false, reason: "stars" });
    expect(canBuyShield(100, SHIELD_MAX_OWNED)).toMatchObject({ ok: false, reason: "max" });
  });
  it("số khiên đang có không âm", () => {
    expect(shieldsOwned(3, 1)).toBe(2);
    expect(shieldsOwned(0, 2)).toBe(0);
  });
});

describe("mốc streak có ngày được che", () => {
  const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-12-${String(from + i).padStart(2, "0")}`);

  it("không khiên: 3 + 4 ngày tách rời không đạt mốc 7", () => {
    expect(streakKeys([...days(1, 3), ...days(5, 8)])).toEqual([]);
  });
  it("khiên che ngày 4 → một chuỗi 7 ngày học, khóa theo ngày học đầu tiên", () => {
    expect(streakKeys([...days(1, 3), ...days(5, 8)], ["2026-12-04"])).toEqual(["streak:7:2026-12-01"]);
  });
  it("mốc đã đạt trước khi nối chuỗi giữ nguyên khóa (không nhận lại)", () => {
    const before = streakKeys(days(1, 7));
    const after = streakKeys([...days(1, 7), ...days(9, 10)], ["2026-12-08"]);
    expect(before).toEqual(["streak:7:2026-12-01"]);
    expect(after).toEqual(["streak:7:2026-12-01"]);
  });
});
