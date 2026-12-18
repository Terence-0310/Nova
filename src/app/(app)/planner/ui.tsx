import { localDateTime, type Kind, type Priority, type Status } from "@/lib/planner";

/** Màu theo loại việc — dùng token Nova nên tự đổi theo giao diện sáng/tối. */
export const KIND_TONE: Record<Kind, string> = {
  STUDY: "border-brand-ink/30 bg-brand-soft text-brand-ink",
  WORK: "border-peach-ink/25 bg-peach-soft text-peach-ink",
  PERSONAL: "border-mint-ink/25 bg-mint-soft text-mint-ink",
};
export const KIND_DOT: Record<Kind, string> = { STUDY: "bg-brand-ink", WORK: "bg-peach-ink", PERSONAL: "bg-mint-ink" };
export const PRIORITY_TONE: Record<Priority, "danger" | "warn" | "muted"> = { HIGH: "danger", MEDIUM: "warn", LOW: "muted" };
export const STATUS_TONE: Record<Status, "muted" | "ocean" | "mint"> = { TODO: "muted", DOING: "ocean", DONE: "mint" };

/** "HH:mm" theo giờ Việt Nam. */
export const hm = (iso: string | Date) => localDateTime(iso).slice(11, 16);

const dayFmt = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
const monthFmt = new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
export const dayTitle = (day: string) => dayFmt.format(new Date(`${day}T12:00:00+07:00`));
export const monthTitle = (day: string) => monthFmt.format(new Date(`${day}T12:00:00+07:00`));
export const shortDate = (iso: string) => {
  const t = localDateTime(iso);
  return `${t.slice(8, 10)}/${t.slice(5, 7)} ${t.slice(11, 16)}`;
};
