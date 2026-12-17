/**
 * Quy tắc XP & Nova Stars (logic thuần, không truy cập DB).
 *
 * Nguyên tắc:
 * - Phần thưởng được TÍNH RA từ dữ liệu học thật (bài đã qua, nhiệm vụ đã làm…), rồi ghi vào
 *   sổ cái `RewardEvent`. Mỗi phần thưởng có `sourceKey` duy nhất theo người dùng → ghi lại
 *   bao nhiêu lần cũng chỉ cộng một lần (DB có ràng buộc unique, ghi bằng ON CONFLICT DO NOTHING).
 * - Không có phần thưởng cho đăng nhập/refresh. Phần thưởng đã ghi không bị thu hồi khi trạng thái
 *   đổi ngược lại (ví dụ bỏ tick lab) — nhưng tick lại cũng không được cộng lần hai.
 * - XP ghi nhận HOẠT ĐỘNG; không dùng XP làm bằng chứng thành thạo (thành thạo = trạng thái MASTERED).
 */
import { shiftDayKey } from "./dates";

export type RewardKind = "LESSON_PASSED" | "LESSON_MASTERED" | "QUEST" | "QUEST_ALL" | "PATH_LAB" | "PATH_BOSS" | "ACHIEVEMENT" | "STREAK";

export interface RewardGrant {
  sourceKey: string;
  kind: RewardKind;
  xp: number;
  stars: number;
  label: string;
}

export const REWARD_VALUES = {
  lessonPassedXp: 30,
  lessonMasteredXp: 20,
  lessonMasteredStars: 1,
  bossStars: 3,
  achievementStars: 1,
  questAllStars: 1,
} as const;

/** Mốc streak → số sao. Mỗi chuỗi (xác định bằng ngày bắt đầu) chỉ nhận mỗi mốc một lần. */
export const STREAK_MILESTONES: readonly { days: number; stars: number }[] = [
  { days: 7, stars: 2 },
  { days: 30, stars: 5 },
  { days: 100, stars: 10 },
];

// ───────────────────────── Nhiệm vụ hôm nay ─────────────────────────

export type QuestId = "section" | "card" | "teach";

/** XP của từng nhiệm vụ ngày (mỗi ngày nhận một lần). */
export const QUEST_XP: Readonly<Record<QuestId, number>> = { section: 30, card: 5, teach: 10 };

/** Tự giải thích phải có nội dung thật: tối thiểu 20 ký tự không tính khoảng trắng thừa. */
export const TEACH_BACK_MIN_CHARS = 20;
/** Số ký tự có nghĩa: gộp khoảng trắng thừa rồi cắt hai đầu (client dùng chung để đếm). */
export function teachBackLength(content: string) {
  return content.replace(/\s+/g, " ").trim().length;
}
export function isTeachBack(content: string) {
  return teachBackLength(content) >= TEACH_BACK_MIN_CHARS;
}

export interface QuestInput {
  /** Số phần bài học hoàn thành hôm nay (StreakRecord.sectionsDone). */
  sectionsToday: number;
  /** Số thẻ đã ôn hôm nay (StreakRecord.cardsReviewed). */
  cardsToday: number;
  /** Hôm nay có ghi chú REFLECTION đạt `isTeachBack`. */
  reflectedToday: boolean;
}

export interface Quest {
  id: QuestId;
  label: string;
  minutes: number;
  xp: number;
  done: boolean;
  href: string;
}

/** Ba nhiệm vụ cố định mỗi ngày; chỉ "xong" khi có hoạt động thật trong ngày. */
export function dailyQuests(q: QuestInput): Quest[] {
  return [
    { id: "section", label: "Hoàn thành một phần bài học", minutes: 7, xp: QUEST_XP.section, done: q.sectionsToday > 0, href: "/resume" },
    { id: "card", label: "Ôn một flashcard", minutes: 2, xp: QUEST_XP.card, done: q.cardsToday > 0, href: "/review?limit=5" },
    { id: "teach", label: "Tự giải thích kiến thức", minutes: 3, xp: QUEST_XP.teach, done: q.reflectedToday, href: "/#teach-back" },
  ];
}

// ───────────────────────── Cấp độ ─────────────────────────

/** XP cần để đạt cấp L (L ≥ 1): 0, 100, 300, 600, 1000, … = 50·L·(L−1). */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 50 * l * (l - 1);
}

export function levelFromXp(xp: number) {
  const total = Math.max(0, Math.floor(xp));
  let level = 1;
  while (xpForLevel(level + 1) <= total) level++;
  const floor = xpForLevel(level);
  const ceil = xpForLevel(level + 1);
  return { level, xp: total, intoLevel: total - floor, levelSpan: ceil - floor, toNext: ceil - total, percent: Math.round(((total - floor) / (ceil - floor)) * 100) };
}

// ───────────────────────── Tính phần thưởng đã đạt ─────────────────────────

export interface RewardState {
  today: string;
  /** Bài đã qua (PASSED/MASTERED). */
  lessons: { id: number; title: string; mastered: boolean }[];
  /** Lab/boss của lộ trình Nova đã hoàn thành. */
  pathItems: { key: string; type: "lab" | "boss"; title: string; xp: number }[];
  achievements: { code: string; title: string }[];
  /** Ngày có hoạt động học thật (YYYY-MM-DD). */
  activeDays: string[];
  /** Ngày lỡ học đã được Khiên chuỗi che: nối chuỗi nhưng không cộng ngày. */
  shieldedDays?: string[];
  quests: QuestInput;
}

/**
 * Mọi phần thưởng người dùng đã đạt được tính tới hôm nay.
 * Nhiệm vụ ngày chỉ tính cho HÔM NAY (không truy thưởng ngày cũ).
 * Mốc streak tính cho mọi chuỗi trong lịch sử, khóa theo ngày bắt đầu chuỗi.
 */
export function earnedRewards(s: RewardState): RewardGrant[] {
  const out: RewardGrant[] = [];
  for (const l of s.lessons) {
    out.push({ sourceKey: `lesson-pass:${l.id}`, kind: "LESSON_PASSED", xp: REWARD_VALUES.lessonPassedXp, stars: 0, label: `Qua bài “${l.title}”` });
    if (l.mastered) {
      out.push({ sourceKey: `lesson-master:${l.id}`, kind: "LESSON_MASTERED", xp: REWARD_VALUES.lessonMasteredXp, stars: REWARD_VALUES.lessonMasteredStars, label: `Thành thạo “${l.title}”` });
    }
  }
  for (const p of s.pathItems) {
    out.push(
      p.type === "boss"
        ? { sourceKey: `path:${p.key}`, kind: "PATH_BOSS", xp: p.xp, stars: REWARD_VALUES.bossStars, label: `Vượt boss “${p.title}”` }
        : { sourceKey: `path:${p.key}`, kind: "PATH_LAB", xp: p.xp, stars: 0, label: `Hoàn thành lab “${p.title}”` },
    );
  }
  for (const a of s.achievements) {
    out.push({ sourceKey: `ach:${a.code}`, kind: "ACHIEVEMENT", xp: 0, stars: REWARD_VALUES.achievementStars, label: `Huy hiệu “${a.title}”` });
  }

  // Mốc streak: chia lịch sử thành các chuỗi (ngày học + ngày được khiên che nối liền nhau).
  // Khóa theo NGÀY HỌC ĐẦU TIÊN của chuỗi → khi khiên nối hai đoạn, chuỗi giữ khóa của đoạn trước,
  // mốc đã nhận không bị cộng lại. Chỉ ngày học được đếm vào độ dài.
  const active = new Set(s.activeDays.filter((d) => d <= s.today));
  const shielded = new Set((s.shieldedDays ?? []).filter((d) => d < s.today && !active.has(d)));
  const days = [...active, ...shielded].sort();
  let start: string | null = null;
  let len = 0;
  const close = () => {
    if (start) for (const m of STREAK_MILESTONES) if (len >= m.days) out.push({ sourceKey: `streak:${m.days}:${start}`, kind: "STREAK", xp: 0, stars: m.stars, label: `Chuỗi ${m.days} ngày học` });
  };
  days.forEach((d, i) => {
    if (i > 0 && shiftDayKey(days[i - 1], 1) !== d) {
      close();
      start = null;
      len = 0;
    }
    if (active.has(d)) {
      start ??= d;
      len++;
    }
  });
  close();

  const quests = dailyQuests(s.quests);
  for (const q of quests) {
    if (q.done) out.push({ sourceKey: `quest:${s.today}:${q.id}`, kind: "QUEST", xp: q.xp, stars: 0, label: `Nhiệm vụ: ${q.label}` });
  }
  if (quests.every((q) => q.done)) {
    out.push({ sourceKey: `quest-all:${s.today}`, kind: "QUEST_ALL", xp: 0, stars: REWARD_VALUES.questAllStars, label: "Xong cả 3 nhiệm vụ hôm nay" });
  }
  return out;
}

