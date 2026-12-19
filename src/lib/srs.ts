/**
 * Spaced Repetition – biến thể đơn giản của SM-2.
 *
 *  AGAIN : quên → học lại sau 10 phút, reset chuỗi, ease -0.2, lapses +1
 *  HARD  : nhớ khó khăn → interval x1.2 (tối thiểu 1 ngày), ease -0.15
 *  GOOD  : nhớ được → 1 ngày → 3 ngày → interval x ease
 *  EASY  : nhớ dễ → 3 ngày → 6 ngày… → interval x ease x 1.3, ease +0.15
 *
 *  ease luôn nằm trong [1.3, 3.0]. Interval tối đa 365 ngày.
 */
import { addDays, startOfDay } from "./dates";

export type Rating = "AGAIN" | "HARD" | "GOOD" | "EASY";
export const RATINGS: Rating[] = ["AGAIN", "HARD", "GOOD", "EASY"];

export interface SrsState {
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface SrsResult extends SrsState {
  dueAt: Date;
}

const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const MAX_INTERVAL = 365;
const clampEase = (e: number) => Math.round(Math.min(MAX_EASE, Math.max(MIN_EASE, e)) * 100) / 100;

export function schedule(state: SrsState, rating: Rating, now: Date = new Date()): SrsResult {
  let { ease, intervalDays, repetitions, lapses } = state;

  if (rating === "AGAIN") {
    return {
      ease: clampEase(ease - 0.2),
      intervalDays: 0,
      repetitions: 0,
      lapses: lapses + 1,
      dueAt: new Date(now.getTime() + 10 * 60 * 1000),
    };
  }

  if (rating === "HARD") {
    intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    ease = clampEase(ease - 0.15);
    repetitions += 1;
  } else if (rating === "GOOD") {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 3;
    else intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * ease));
    repetitions += 1;
  } else {
    // EASY
    if (repetitions === 0) intervalDays = 3;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.max(intervalDays + 2, Math.round(intervalDays * ease * 1.3));
    ease = clampEase(ease + 0.15);
    repetitions += 1;
  }

  intervalDays = Math.min(MAX_INTERVAL, intervalDays);
  // Đến hạn từ 4h sáng (giờ Việt Nam) của ngày thứ `intervalDays` kể từ hôm nay
  const due = new Date(addDays(startOfDay(now), intervalDays).getTime() + 4 * 3_600_000);

  return { ease, intervalDays, repetitions, lapses, dueAt: due };
}

/** Dự đoán khoảng thời gian để hiển thị trên nút (vd "10 phút", "3 ngày"). */
export function previewLabel(state: SrsState, rating: Rating): string {
  const r = schedule(state, rating);
  if (r.intervalDays === 0) return "10 phút";
  if (r.intervalDays < 30) return `${r.intervalDays} ngày`;
  return `${Math.round(r.intervalDays / 30)} tháng`;
}

/** Thẻ "đã nhớ chắc" khi đã ôn đúng ≥ 3 lần liên tiếp và interval ≥ 7 ngày. */
export function isMature(state: Pick<SrsState, "repetitions" | "intervalDays">) {
  return state.repetitions >= 3 && state.intervalDays >= 7;
}
