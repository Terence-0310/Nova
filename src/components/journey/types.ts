import type { JourneyChapterInput } from "@/lib/journey";

/** Dữ liệu một module gửi xuống client (đã lọc, serializable). */
export interface JourneyModuleData {
  slug: string;
  title: string;
  icon: string;
  done: number;
  total: number;
  percent: number;
  chapters: JourneyChapterInput[];
}
