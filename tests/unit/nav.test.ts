import { describe, expect, it } from "vitest";
import { ADMIN_ACTION, MOBILE_NAV, NAV_GROUPS, PRIMARY_NAV, RAIL_ACTIONS, SETTINGS_NAV, activeHref, isAutoCompactPath, isTopActive, leaves } from "@/lib/nav";

const all = leaves([...PRIMARY_NAV, ...RAIL_ACTIONS, ADMIN_ACTION, SETTINGS_NAV]);

describe("activeHref (longest-prefix)", () => {
  it.each([
    ["/", "/"],
    ["/modules", "/modules"],
    ["/modules/sql-database-basics", "/modules"],
    ["/lessons/ham-function", "/roadmap"],
    ["/quiz/ham-function", "/roadmap"],
    ["/quiz/mistakes", "/mistakes"],
    ["/path", "/path"],
    ["/review", "/review"],
    ["/admin", "/admin"],
    ["/admin/knowledge/KU-SQL-0001", "/admin"],
    ["/search", "/vault"],
    ["/settings/import", "/settings"],
    ["/rewards", "/rewards"],
    ["/focus", "/focus"],
    ["/method", "/method"],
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

describe("cấu trúc điều hướng (Rail thông minh)", () => {
  it("7 mục chính chia 2 nhóm Học / Tiến bộ; Cài đặt ở chân thanh; lá (trang đích) không trùng href", () => {
    expect(PRIMARY_NAV.map((i) => i.label)).toEqual(["Tổng quan", "Khóa học", "Hành trình", "Ôn tập", "Phần thưởng", "Thành tích", "Tập trung"]);
    expect(NAV_GROUPS.map((g) => [g.label, PRIMARY_NAV.filter((i) => i.group === g.id).map((i) => i.label)])).toEqual([
      ["Học", ["Tổng quan", "Khóa học", "Hành trình", "Ôn tập"]],
      ["Tiến bộ", ["Phần thưởng", "Thành tích", "Tập trung"]],
    ]);
    // Mục trong một nhóm liền nhau (thứ tự hiển thị theo nhóm = thứ tự khai báo)
    expect(PRIMARY_NAV.map((i) => i.group)).toEqual(["learn", "learn", "learn", "learn", "progress", "progress", "progress"]);
    expect(PRIMARY_NAV.some((i) => i.href === SETTINGS_NAV.href)).toBe(false);
    const hrefs = all.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("nhóm có con dẫn tới mục con đầu tiên; mục cha active khi một con active", () => {
    for (const g of PRIMARY_NAV.filter((i) => i.children)) expect(g.href).toBe(g.children![0].href);
    const journey = PRIMARY_NAV.find((i) => i.label === "Hành trình")!;
    expect(isTopActive(journey, activeHref("/path", all))).toBe(true);
    expect(isTopActive(journey, activeHref("/lessons/x", all))).toBe(true);
    expect(isTopActive(journey, activeHref("/review", all))).toBe(false);
    expect(isTopActive(PRIMARY_NAV[0], null)).toBe(false);
  });

  it("thanh dưới di động có 4 đích thật (+ nút Menu = 5)", () => {
    expect(MOBILE_NAV.map((m) => m.href)).toEqual(["/", "/modules", "/roadmap", "/review"]);
    for (const m of MOBILE_NAV) expect(all.some((i) => i.href === m.href)).toBe(true);
  });

  it("trang học bài / làm quiz tự thu gọn thanh bên; trang khác giữ lựa chọn của người dùng", () => {
    for (const p of ["/lessons/ham-function", "/quiz/ham-function", "/quiz/mistakes", "/lessons"]) expect(isAutoCompactPath(p), p).toBe(true);
    for (const p of ["/", "/modules", "/roadmap", "/lessonsX", "/review", "/settings"]) expect(isAutoCompactPath(p), p).toBe(false);
  });

  it("quản trị chỉ nằm ở ADMIN_ACTION, không nằm trong menu học viên", () => {
    expect(leaves([...PRIMARY_NAV, ...RAIL_ACTIONS]).some((i) => i.href.startsWith("/admin"))).toBe(false);
  });
});
