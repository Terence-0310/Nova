/**
 * Danh mục khóa học → màu nhận diện (Sky Blue V6).
 * Lập trình = sky, Cơ sở dữ liệu = mint, Web = peach, còn lại = ocean nhạt.
 *
 * Ánh xạ theo slug một cách tường minh (không suy từ thứ tự hay tên) để một khóa
 * luôn mang cùng một màu ở mọi trang. `tests/unit/course-category.test.ts` buộc
 * mọi module trong `prisma/content` phải có mặt ở đây; slug lạ (dữ liệu nhập ngoài
 * nội dung gốc) rơi về "other" thay vì đoán.
 */
export type CourseCategory = "programming" | "database" | "web" | "other";

/** tile = ô icon; band = dải màu; card = nền cả thẻ (Dashboard V8); bar = màu thanh tiến độ trên nền card. */
export const CATEGORY_META: Record<CourseCategory, { label: string; tile: string; band: string; card: string; bar: string }> = {
  programming: { label: "Lập trình", tile: "bg-cat-programming text-cat-programming-ink", band: "bg-cat-programming", card: "bg-brand-soft border-brand", bar: "bg-brand-ink" },
  database: { label: "Cơ sở dữ liệu", tile: "bg-cat-database text-cat-database-ink", band: "bg-cat-database", card: "bg-mint-soft border-mint", bar: "bg-state-completed" },
  web: { label: "Web", tile: "bg-cat-web text-cat-web-ink", band: "bg-cat-web", card: "bg-peach-soft border-peach", bar: "bg-peach-ink" },
  other: { label: "Kỹ năng chung", tile: "bg-cat-other text-cat-other-ink", band: "bg-cat-other", card: "bg-surface-2 border-line", bar: "bg-brand-ink" },
};

export const COURSE_CATEGORY: Readonly<Record<string, CourseCategory>> = {
  // Nền tảng
  "programming-fundamentals": "programming",
  "javascript-fundamentals": "programming",
  "js-thuc-hanh-lich-hoc": "programming",
  "lich-hoc-sql-git-offline": "programming",
  "typescript-basics": "programming",
  "web-fundamentals": "web",
  "html-css-basics": "web",
  "react-nextjs-basics": "web",
  "backend-basics": "web",
  "sql-database-basics": "database",
  "git-tooling-basics": "other",
  "oop-basics": "programming",
  "problem-solving-basics": "programming",
  // Đồ án Nova
  "nova-01-nghiep-vu-kien-truc": "other",
  "nova-02-sql-thiet-ke-du-lieu": "database",
  "nova-03-moi-truong-migration": "database",
  "nova-04-database-chuyen-sau": "database",
  "nova-05-java-spring-boot": "web",
  "nova-06-dart-flutter": "programming",
  "nova-07-tich-hop-trien-khai": "other",
  "nova-database-chuyen-sau": "database",
};

export function courseCategory(slug: string): CourseCategory {
  return COURSE_CATEGORY[slug] ?? "other";
}
