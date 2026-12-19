/**
 * Ngày giờ của Nova — MỘT múi giờ cố định cho toàn app: Asia/Ho_Chi_Minh (UTC+7, không có giờ mùa hè).
 *
 * Mọi "hôm nay", streak, mục tiêu ngày, hạn ôn thẻ, giờ nhắc, lịch & công việc đều tính theo giờ Việt Nam,
 * KHÔNG phụ thuộc biến TZ của máy chủ hay múi giờ trình duyệt. Vì vậy server, trình duyệt ở nước ngoài và
 * unit test luôn ra cùng một kết quả.
 *
 * Quy ước: "day key" là chuỗi "YYYY-MM-DD" theo giờ Việt Nam; Date luôn là thời điểm tuyệt đối.
 * Không dùng getHours()/getDate()/getDay()/setHours()/toLocaleDateString() không kèm timeZone ở nơi khác:
 * chúng đọc múi giờ của máy chạy code.
 */

export const APP_TZ = "Asia/Ho_Chi_Minh";
export const APP_TZ_LABEL = "Giờ Việt Nam (UTC+7)";
/** Độ lệch so với UTC, phút. Việt Nam không đổi giờ theo mùa nên cố định. */
export const APP_TZ_OFFSET_MIN = 7 * 60;

const MINUTE = 60_000;
const DAY = 86_400_000;
const OFFSET = APP_TZ_OFFSET_MIN * MINUTE;

export function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

/** Các thành phần lịch của một thời điểm theo giờ Việt Nam. weekday: 0 = CN … 6 = T7 (như Date#getDay). */
export function vnParts(d: Date = new Date()) {
  const s = new Date(d.getTime() + OFFSET);
  return { year: s.getUTCFullYear(), month: s.getUTCMonth() + 1, day: s.getUTCDate(), hour: s.getUTCHours(), minute: s.getUTCMinutes(), weekday: s.getUTCDay() };
}

/** YYYY-MM-DD theo giờ Việt Nam. */
export function dayKey(d: Date = new Date()): string {
  return new Date(d.getTime() + OFFSET).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" → thời điểm 00:00 giờ Việt Nam của ngày đó. */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - OFFSET);
}

/** 00:00 giờ Việt Nam của ngày chứa `d`. */
export function startOfDay(d: Date = new Date()): Date {
  return parseDayKey(dayKey(d));
}

/** 23:59:59.999 giờ Việt Nam của ngày chứa `d`. */
export function endOfDay(d: Date = new Date()): Date {
  return new Date(startOfDay(d).getTime() + DAY - 1);
}

/** Cộng n ngày lịch (Việt Nam không có giờ mùa hè nên đúng bằng n × 24 giờ). */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY);
}

export function shiftDayKey(key: string, n: number): string {
  return dayKey(addDays(parseDayKey(key), n));
}

/** Thứ trong tuần của một day key: 0 = CN … 6 = T7 (không phụ thuộc múi giờ). */
export function weekdayOf(key: string): number {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

/** Thứ Hai đầu tuần lúc 00:00 giờ Việt Nam (tuần bắt đầu từ thứ Hai). */
export function startOfWeek(d: Date = new Date()): Date {
  const key = dayKey(d);
  return parseDayKey(shiftDayKey(key, -((weekdayOf(key) + 6) % 7)));
}

/** Danh sách N ngày gần nhất (cũ -> mới), kết thúc ở `end`. */
export function lastNDays(n: number, end: Date = new Date()): string[] {
  const last = dayKey(end);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(shiftDayKey(last, -i));
  return out;
}

/** "HH:mm" theo giờ Việt Nam. */
export function hhmm(d: Date = new Date()): string {
  const p = vnParts(d);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Phút trong ngày (0–1439) theo giờ Việt Nam. */
export function minuteOfDayVN(d: Date = new Date()): number {
  const p = vnParts(d);
  return p.hour * 60 + p.minute;
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
export function weekdayLabel(key: string) {
  return WEEKDAYS[weekdayOf(key)];
}

const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: APP_TZ });

/** "19/12/2026" theo giờ Việt Nam. */
export function formatDate(d: Date | string | number): string {
  return dateFmt.format(new Date(d));
}

/** "19/12/2026 07:17" theo giờ Việt Nam, 24 giờ. */
export function formatDateTime(d: Date | string | number): string {
  const v = new Date(d);
  return `${dateFmt.format(v)} ${hhmm(v)}`;
}

export function formatRelative(date: Date, now: Date = new Date()): string {
  const diff = Math.round((now.getTime() - date.getTime()) / 1000);
  if (diff < 60) return "vừa xong";
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  const days = Math.floor(diff / 86400);
  if (days === 1) return "hôm qua";
  if (days < 30) return `${days} ngày trước`;
  return formatDate(date);
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

/** Lời chào theo giờ Việt Nam. */
export function greeting(d: Date = new Date()) {
  const h = vnParts(d).hour;
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}
