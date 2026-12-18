import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readSessionUser } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import { adminNeedsMfa, can, toRole, type Permission, type Role } from "@/lib/auth/permissions";

export const DEFAULT_REMINDERS = [
  { type: "STUDY_TIME", label: "Giờ học buổi tối", time: "20:00" },
  { type: "FLASHCARD_DUE", label: "Ôn flashcards đến hạn", time: "12:30" },
  { type: "RESUME_LESSON", label: "Quay lại bài đang dở", time: "19:00" },
  { type: "STREAK_KEEPER", label: "Giữ chuỗi ngày học", time: "21:30" },
];

type SessionUser = NonNullable<Awaited<ReturnType<typeof readSessionUser>>>;
export type AppUser = SessionUser & { settings: NonNullable<SessionUser["settings"]> };

async function withSettings(user: SessionUser | null): Promise<AppUser | null> {
  if (!user) return null;
  if (user.settings) return user as AppUser;
  const settings = await prisma.userSettings.create({ data: { userId: user.id } });
  return { ...user, settings };
}

/** Người dùng đang đăng nhập hoặc null (dùng cho trang công khai, layout gốc). Cache theo request. */
export const getOptionalUser = cache(async () => withSettings(await readSessionUser()));

/**
 * Người dùng đang đăng nhập. Chưa đăng nhập:
 *  - trong trang → chuyển tới /login
 *  - trong API (bọc bởi handle()) → trả 401
 */
export const getUser = cache(async (): Promise<AppUser> => {
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return user;
});

/**
 * Chặn theo quyền (xem src/lib/auth/permissions.ts). Không đủ quyền:
 *  - trong trang → /forbidden (trang 403 giải thích rõ, không lặng lẽ đưa về trang chủ)
 *  - trong API (bọc bởi handle()) → 403
 */
export async function requirePermission(permission: Permission) {
  const user = await getUser();
  if (!can(user.role, permission)) redirect("/forbidden");
  // Mọi quyền trong ma trận đều là quyền quản trị → bắt buộc đã bật xác thực hai lớp (mất mật khẩu chưa đủ để chiếm quyền quản trị)
  if (adminNeedsMfa(user)) redirect(MFA_REQUIRED_PATH);
  return user;
}

export const MFA_REQUIRED_PATH = "/settings/security?required=admin";


/** Khu vực Quản trị. */
export const requireAdmin = () => requirePermission("admin.access");

/** Tạo tài khoản mới kèm cài đặt và lịch nhắc mặc định. `db` cho phép gọi trong transaction. */
export async function createAccount(
  input: { email: string; password?: string; passwordHash?: string; name?: string; role?: Role; onboarded?: boolean },
  db: Pick<typeof prisma, "user"> = prisma,
) {
  return db.user.create({
    data: {
      email: input.email,
      passwordHash: input.passwordHash ?? (await hashPassword(input.password ?? "")),
      name: input.name?.trim().slice(0, 40) || "Bạn",
      role: toRole(input.role),
      onboarded: input.onboarded ?? false,
      settings: { create: {} },
      reminders: { create: DEFAULT_REMINDERS },
    },
  });
}
