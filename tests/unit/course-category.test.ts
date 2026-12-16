import { describe, expect, it } from "vitest";
import { MODULES } from "../../prisma/content";
import { CATEGORY_META, COURSE_CATEGORY, courseCategory } from "@/lib/course-category";

describe("danh mục khóa học", () => {
  it("mọi module trong nội dung gốc đều được ánh xạ tường minh", () => {
    const missing = MODULES.map((m) => m.slug).filter((s) => !(s in COURSE_CATEGORY));
    expect(missing).toEqual([]);
  });

  it("không có slug thừa (module đã bị xóa/đổi tên)", () => {
    const known = new Set(MODULES.map((m) => m.slug));
    expect(Object.keys(COURSE_CATEGORY).filter((s) => !known.has(s))).toEqual([]);
  });

  it("đúng nhóm màu chính của V6: lập trình = sky, CSDL = mint, web = peach", () => {
    expect(courseCategory("programming-fundamentals")).toBe("programming");
    expect(courseCategory("sql-database-basics")).toBe("database");
    expect(courseCategory("html-css-basics")).toBe("web");
    expect(CATEGORY_META.programming.tile).toContain("bg-cat-programming");
    expect(CATEGORY_META.database.tile).toContain("bg-cat-database");
    expect(CATEGORY_META.web.tile).toContain("bg-cat-web");
  });

  it("slug lạ rơi về 'other', không đoán", () => {
    expect(courseCategory("khoa-hoc-nhap-ngoai")).toBe("other");
  });
});
