/**
 * Các bước của một bài học — nguồn duy nhất cho trang bài học, Tổng quan và phòng Tập trung.
 *
 * Chỉ số (0–8) là khóa lưu trong DB (LessonProgress.currentSection/maxSection): không đổi thứ tự hay số lượng.
 * Bước 0 ("intro") không còn là màn riêng — mục tiêu bài hiện ngay trong bước 1 — nên người học thấy tối đa 8 bước.
 */
export const LESSON_SECTIONS = [
  { key: "intro", label: "Mục tiêu", hint: "Bài này giúp bạn điều gì" },
  { key: "why", label: "Để làm gì", hint: "Học cái này để làm gì" },
  { key: "what", label: "Là gì", hint: "Bản chất là gì" },
  { key: "how", label: "Cách làm", hint: "Hoạt động thế nào" },
  { key: "visual", label: "Hình dung", hint: "Nhìn bằng hình" },
  { key: "real", label: "Ví dụ thật", hint: "Gặp ở đâu ngoài đời" },
  { key: "summary", label: "Tóm tắt", hint: "Chốt lại và tự kiểm tra" },
  { key: "flashcards", label: "Thẻ nhớ", hint: "Tự gợi nhớ" },
  { key: "quiz", label: "Kiểm tra", hint: "Chấm điểm thật" },
] as const;

/** Số chỉ số bước lưu trong DB (gồm bước 0). */
export const SECTION_COUNT = LESSON_SECTIONS.length;
/** Số bước người học thấy (bước 0 gộp vào bước 1). Bài đồ án có thể ít hơn vì thiếu vài phần nội dung. */
export const VISIBLE_STEP_COUNT = SECTION_COUNT - 1;

/** Tên bước người học đang ở (bước 0 cũ hiển thị như bước 1, vì bài mở thẳng vào nội dung). */
export function stepLabel(section: number): string {
  return LESSON_SECTIONS[Math.min(SECTION_COUNT - 1, Math.max(1, section))].label;
}

/** % bài đã đi qua, cùng cách tính với thanh bước trong trang bài học (các bước đứng trước bước xa nhất đã mở). */
export function stepProgress(maxSection: number): number {
  return Math.round((Math.max(0, Math.min(VISIBLE_STEP_COUNT, maxSection - 1)) / VISIBLE_STEP_COUNT) * 100);
}
