/**
 * Giờ dạng 24 giờ "HH:mm" cho ô nhập giờ tự làm (input type="time" của trình duyệt
 * hiển thị theo locale hệ điều hành, có thể ra "07:00 AM").
 */

const STRICT = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime24(value: string): boolean {
  return STRICT.test(value);
}

/** Chuẩn hóa chuỗi người dùng gõ: "7" → 07:00, "730" → 07:30, "7:5" → 07:05, "19h30" → 19:30. Sai → null. */
export function normalizeTime(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  let h: number;
  let m: number;
  const sep = /^(\d{1,2})\s*[:.h]\s*(\d{1,2})?$/.exec(s);
  if (sep) {
    h = Number(sep[1]);
    m = sep[2] === undefined ? 0 : Number(sep[2]);
  } else if (/^\d{1,4}$/.test(s)) {
    if (s.length <= 2) { h = Number(s); m = 0; }
    else if (s.length === 3) { h = Number(s[0]); m = Number(s.slice(1)); }
    else { h = Number(s.slice(0, 2)); m = Number(s.slice(2)); }
  } else return null;
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Cộng/trừ phút, quay vòng trong 24 giờ. */
export function stepTime(value: string, minutes: number): string {
  const base = normalizeTime(value) ?? "00:00";
  const total = ((Number(base.slice(0, 2)) * 60 + Number(base.slice(3)) + minutes) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** "YYYY-MM-DDTHH:mm" → hai phần; chuỗi rỗng → { date: "", time: "" }. */
export function splitDateTime(value: string): { date: string; time: string } {
  return { date: value.slice(0, 10), time: value.slice(11, 16) };
}

/** Ghép ngày + giờ; thiếu ngày → "" (không có mốc). Thiếu giờ → dùng giờ mặc định. */
export function joinDateTime(date: string, time: string, fallbackTime: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  return `${date}T${isTime24(time) ? time : fallbackTime}`;
}

/** Số phút → "2 ngày 3 giờ 15 phút" (bỏ phần bằng 0). */
export function formatSpan(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const parts: string[] = [];
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), r = m % 60;
  if (d) parts.push(`${d} ngày`);
  if (h) parts.push(`${h} giờ`);
  if (r || parts.length === 0) parts.push(`${r} phút`);
  return parts.join(" ");
}
