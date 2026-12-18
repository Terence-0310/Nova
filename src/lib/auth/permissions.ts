/**
 * Phân quyền (RBAC) – một nguồn sự thật duy nhất cho "ai được làm gì".
 * Logic thuần, không đụng DB → có unit test (tests/unit/permissions.test.ts).
 *
 * - Vai trò (Role) gán cho tài khoản, lưu ở cột User.role (DB có CHECK chỉ nhận các giá trị trong ROLES).
 * - Quyền (Permission) là hành động cụ thể. Code KHÔNG hỏi "có phải ADMIN không" mà hỏi "có quyền X không":
 *   trang dùng requirePermission(), API dùng requirePermission() trong handle(), giao diện dùng can().
 * - Mọi giá trị vai trò lạ đều bị coi là USER (fail closed).
 *
 * Dữ liệu học cá nhân (tiến độ, ghi chú, flashcard tự tạo…) KHÔNG thuộc ma trận này: nó luôn chỉ thuộc về
 * chủ tài khoản, mọi truy vấn lọc theo userId của phiên – kể cả quản trị viên cũng không đọc/sửa được nội dung đó,
 * chỉ thấy số liệu tổng hợp ở trang Quản trị.
 */

export const ROLES = ["USER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_INFO: Record<Role, { label: string; description: string }> = {
  USER: { label: "Học viên", description: "Học, ôn tập, ghi chú và quản lý dữ liệu học của chính mình." },
  ADMIN: { label: "Quản trị viên", description: "Mọi quyền của học viên, cộng quản lý người dùng và duyệt kho tri thức." },
};

export const PERMISSIONS = {
  "admin.access": "Vào khu vực Quản trị",
  "users.read": "Xem danh sách người dùng và số liệu tổng hợp",
  "users.role": "Cấp hoặc thu quyền quản trị",
  "users.password": "Đặt lại mật khẩu cho học viên",
  "users.delete": "Xóa tài khoản học viên",
  "knowledge.read": "Xem bảng chất lượng kho tri thức",
  "knowledge.review": "Duyệt, yêu cầu sửa hoặc từ chối bản ghi tri thức",
} as const;
export type Permission = keyof typeof PERMISSIONS;

const ALL = Object.keys(PERMISSIONS) as Permission[];

/** Ma trận vai trò → quyền. Thêm vai trò mới: thêm vào ROLES, ROLE_INFO và dòng ở đây (kèm migration CHECK). */
const MATRIX: Record<Role, readonly Permission[]> = {
  USER: [],
  ADMIN: ALL,
};

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

/** Giá trị lạ / thiếu → USER: không bao giờ cấp nhầm quyền. */
export function toRole(v: unknown): Role {
  return isRole(v) ? v : "USER";
}

export function permissionsOf(role: unknown): Permission[] {
  return [...MATRIX[toRole(role)]];
}

/**
 * Quyền quản trị chỉ dùng được khi đã bật xác thực hai lớp: lộ mật khẩu của quản trị viên chưa đủ để chiếm quyền.
 * Mọi quyền trong ma trận đều là quyền quản trị, nên "có ít nhất một quyền" = tài khoản quản trị.
 */
export function adminNeedsMfa(user: { role: unknown; totpEnabledAt: Date | null }): boolean {
  return permissionsOf(user.role).length > 0 && !user.totpEnabledAt;
}

export function can(role: unknown, permission: Permission): boolean {
  return MATRIX[toRole(role)].includes(permission);
}

/** Vai trò cho tài khoản tự đăng ký: chỉ tài khoản ĐẦU TIÊN của một bản cài mới là quản trị viên. */
export function roleForSignup(existingUsers: number): Role {
  return existingUsers === 0 ? "ADMIN" : "USER";
}

// ───────────────────────── Chính sách quản lý người dùng ─────────────────────────

export type UserAction = "promote" | "demote" | "reset-password" | "delete";

const ACTION_PERMISSION: Record<UserAction, Permission> = {
  promote: "users.role",
  demote: "users.role",
  "reset-password": "users.password",
  delete: "users.delete",
};

export type Decision = { ok: true } | { ok: false; status: 400 | 403 | 404 | 409; message: string };

interface Party {
  id: number;
  role: unknown;
}

const SELF_MESSAGE: Record<UserAction, string> = {
  promote: "Bạn đã là quản trị viên.",
  demote: "Không thể tự bỏ quyền quản trị của chính mình. Hãy nhờ một quản trị viên khác.",
  "reset-password": "Đổi mật khẩu của chính bạn trong Cài đặt.",
  delete: "Muốn xóa tài khoản của mình, hãy vào Cài đặt.",
};

/**
 * Quyết định một thao tác quản trị lên tài khoản khác.
 * Quy tắc:
 *  1. Người thao tác phải có quyền tương ứng.
 *  2. Không thao tác lên chính mình (tránh tự khóa; việc của mình làm ở Cài đặt).
 *  3. Tài khoản quản trị được bảo vệ: phải thu quyền trước rồi mới đặt lại mật khẩu hoặc xóa –
 *     mỗi bước đều có xác nhận và nhật ký, không thể chiếm/xóa tài khoản quản trị chỉ bằng một cú bấm.
 *  4. Luôn còn ít nhất một quản trị viên.
 */
export function decideUserAction(input: { actor: Party; target: Party | null; action: UserAction; adminCount: number }): Decision {
  const { actor, target, action, adminCount } = input;
  if (!can(actor.role, ACTION_PERMISSION[action])) return { ok: false, status: 403, message: "Bạn không có quyền làm việc này." };
  if (!target) return { ok: false, status: 404, message: "Không tìm thấy người dùng." };
  if (target.id === actor.id) return { ok: false, status: 400, message: SELF_MESSAGE[action] };
  const targetRole = toRole(target.role);
  switch (action) {
    case "promote":
      return targetRole === "ADMIN" ? { ok: false, status: 409, message: "Người này đã là quản trị viên." } : { ok: true };
    case "demote":
      if (targetRole !== "ADMIN") return { ok: false, status: 409, message: "Người này không phải quản trị viên." };
      if (adminCount <= 1) return { ok: false, status: 409, message: "Hệ thống cần ít nhất một quản trị viên." };
      return { ok: true };
    case "reset-password":
    case "delete":
      if (targetRole === "ADMIN") {
        return { ok: false, status: 409, message: "Đây là tài khoản quản trị. Hãy thu quyền quản trị trước rồi mới thực hiện." };
      }
      return { ok: true };
  }
}

/** Tự xóa tài khoản: quản trị viên cuối cùng không được bỏ hệ thống lại không người quản lý. */
export function decideSelfDelete(input: { role: unknown; adminCount: number; userCount: number }): Decision {
  if (toRole(input.role) === "ADMIN" && input.adminCount <= 1 && input.userCount > 1) {
    return { ok: false, status: 409, message: "Bạn là quản trị viên duy nhất. Hãy cấp quyền quản trị cho người khác trước khi xóa tài khoản." };
  }
  return { ok: true };
}

/**
 * Đích quay lại sau đăng nhập: chỉ nhận đường dẫn nội bộ.
 * Chặn "//evil.com", "/\evil.com" (trình duyệt hiểu như "//"), ký tự điều khiển và URL tuyệt đối.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || next.length > 2000) return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\\]/.test(next)) return null;
  return next;
}
