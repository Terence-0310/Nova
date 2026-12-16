import { describe, expect, it } from "vitest";
import { ADMIN_GROUP, MOBILE_NAV, NAV_GROUPS, activeHref } from "@/lib/nav";

const all = [...NAV_GROUPS, ADMIN_GROUP].flatMap((g) => g.items);

describe("activeHref (longest-prefix)", () => {
  it.each([
    ["/", "/"],
    ["/modules", "/modules"],
    ["/modules/sql-database-basics", "/modules"],
    ["/lessons/ham-function", "/roadmap"],
    ["/quiz/ham-function", "/roadmap"],
    ["/quiz/mistakes", "/mistakes"],
    ["/admin", "/admin"],
    ["/admin/users", "/admin"],
    ["/admin/knowledge", "/admin/knowledge"],
    ["/admin/knowledge/KU-SQL-0001", "/admin/knowledge"],
    ["/search", "/vault"],
    ["/settings/import", "/settings"],
  ])("%s → %s", (path, href) => {
    expect(activeHref(path, all)).toBe(href);
  });

  it("không khớp tiền tố giả (/modulesX, /reviewer)", () => {
    expect(activeHref("/modulesX", all)).toBeNull();
    expect(activeHref("/reviewer", all)).toBeNull();
  });

  it("'/' chỉ khớp chính nó", () => {
    expect(activeHref("/unknown", all)).toBeNull();
  });
});

describe("cấu trúc điều hướng", () => {
  it("href không trùng và 3 nhóm học viên đúng thứ tự", () => {
    const hrefs = all.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(["Học tập", "Luyện tập", "Cá nhân"]);
  });

  it("thanh dưới di động có 4 đích (+ nút Menu = 5)", () => {
    expect(MOBILE_NAV).toHaveLength(4);
    for (const m of MOBILE_NAV) expect(all.some((i) => i.href === m.href)).toBe(true);
  });

  it("nhóm Quản trị tách riêng, không nằm trong nhóm học viên", () => {
    expect(NAV_GROUPS.flatMap((g) => g.items).some((i) => i.href.startsWith("/admin"))).toBe(false);
  });
});
