import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLES, adminNeedsMfa, can, decideSelfDelete, decideUserAction, isRole, permissionsOf, roleForSignup, safeNextPath, toRole, type Permission } from "@/lib/auth/permissions";

const ALL = Object.keys(PERMISSIONS) as Permission[];
const admin = { id: 1, role: "ADMIN" };
const otherAdmin = { id: 2, role: "ADMIN" };
const learner = { id: 3, role: "USER" };

describe("vai trò", () => {
  it("chỉ nhận USER/ADMIN; giá trị lạ → USER (fail closed)", () => {
    expect(ROLES).toEqual(["USER", "ADMIN"]);
    expect(isRole("ADMIN")).toBe(true);
    for (const v of ["admin", "ROOT", "", null, undefined, 1, { role: "ADMIN" }]) {
      expect(isRole(v)).toBe(false);
      expect(toRole(v)).toBe("USER");
    }
  });

  it("học viên không có quyền quản trị nào; quản trị viên có tất cả", () => {
    expect(permissionsOf("USER")).toEqual([]);
    for (const p of ALL) {
      expect(can("USER", p)).toBe(false);
      expect(can("ADMIN", p)).toBe(true);
      expect(can("admin", p)).toBe(false);
      expect(can(undefined, p)).toBe(false);
    }
    expect(permissionsOf("ADMIN").sort()).toEqual([...ALL].sort());
  });

  it("permissionsOf trả bản sao – sửa kết quả không đổi ma trận", () => {
    const p = permissionsOf("ADMIN");
    p.length = 0;
    expect(can("ADMIN", "users.delete")).toBe(true);
  });

  it("chỉ tài khoản đầu tiên của bản cài mới tự đăng ký thành quản trị viên", () => {
    expect(roleForSignup(0)).toBe("ADMIN");
    expect(roleForSignup(1)).toBe("USER");
    expect(roleForSignup(500)).toBe("USER");
  });
});

describe("decideUserAction", () => {
  const d = (actor: { id: number; role: string }, target: { id: number; role: string } | null, action: Parameters<typeof decideUserAction>[0]["action"], adminCount = 2) =>
    decideUserAction({ actor, target, action, adminCount });

  it("học viên không làm được thao tác quản trị nào (403)", () => {
    for (const a of ["promote", "demote", "reset-password", "delete"] as const) {
      expect(d(learner, admin, a)).toMatchObject({ ok: false, status: 403 });
      expect(d(learner, { id: 9, role: "USER" }, a)).toMatchObject({ ok: false, status: 403 });
    }
  });

  it("không tìm thấy người dùng → 404", () => {
    expect(d(admin, null, "delete")).toMatchObject({ ok: false, status: 404 });
  });

  it("không thao tác lên chính mình", () => {
    for (const a of ["promote", "demote", "reset-password", "delete"] as const) expect(d(admin, admin, a)).toMatchObject({ ok: false, status: 400 });
  });

  it("cấp / thu quyền", () => {
    expect(d(admin, learner, "promote")).toEqual({ ok: true });
    expect(d(admin, otherAdmin, "promote")).toMatchObject({ ok: false, status: 409 });
    expect(d(admin, otherAdmin, "demote")).toEqual({ ok: true });
    expect(d(admin, learner, "demote")).toMatchObject({ ok: false, status: 409 });
    // Phòng chạy đua: luôn còn ít nhất một quản trị viên
    expect(d(admin, otherAdmin, "demote", 1)).toMatchObject({ ok: false, status: 409 });
  });

  it("tài khoản quản trị được bảo vệ: phải thu quyền trước khi đặt lại mật khẩu hoặc xóa", () => {
    expect(d(admin, otherAdmin, "reset-password")).toMatchObject({ ok: false, status: 409 });
    expect(d(admin, otherAdmin, "delete")).toMatchObject({ ok: false, status: 409 });
    expect(d(admin, learner, "reset-password")).toEqual({ ok: true });
    expect(d(admin, learner, "delete")).toEqual({ ok: true });
  });
});

describe("decideSelfDelete", () => {
  it("quản trị viên duy nhất không được tự xóa khi còn người dùng khác", () => {
    expect(decideSelfDelete({ role: "ADMIN", adminCount: 1, userCount: 5 })).toMatchObject({ ok: false, status: 409 });
    expect(decideSelfDelete({ role: "ADMIN", adminCount: 1, userCount: 1 })).toEqual({ ok: true });
    expect(decideSelfDelete({ role: "ADMIN", adminCount: 2, userCount: 5 })).toEqual({ ok: true });
    expect(decideSelfDelete({ role: "USER", adminCount: 1, userCount: 5 })).toEqual({ ok: true });
  });
});

describe("safeNextPath (chống open redirect)", () => {
  it("giữ đường dẫn nội bộ", () => {
    expect(safeNextPath("/review")).toBe("/review");
    expect(safeNextPath("/lessons/a?step=2#x")).toBe("/lessons/a?step=2#x");
  });
  it("chặn URL ngoài và biến thể", () => {
    for (const v of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/%0d", "/a\\b", "/\tx", "", null, undefined, "/" + "a".repeat(2001)]) {
      expect(safeNextPath(v)).toBe(v === "/%0d" ? "/%0d" : null);
    }
  });
});

describe("adminNeedsMfa", () => {
  it("quản trị viên chưa bật 2FA thì chưa được dùng quyền quản trị; học viên không bị ảnh hưởng", () => {
    expect(adminNeedsMfa({ role: "ADMIN", totpEnabledAt: null })).toBe(true);
    expect(adminNeedsMfa({ role: "ADMIN", totpEnabledAt: new Date() })).toBe(false);
    expect(adminNeedsMfa({ role: "USER", totpEnabledAt: null })).toBe(false);
    expect(adminNeedsMfa({ role: "ROOT", totpEnabledAt: null })).toBe(false); // vai trò lạ = USER
  });
});
