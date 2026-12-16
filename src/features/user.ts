import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readSessionUser } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";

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

export async function requireAdmin() {
  const user = await getUser();
  if (user.role !== "ADMIN") redirect("/");
  return user;
}

/** Tạo tài khoản mới kèm cài đặt và lịch nhắc mặc định. */
export async function createAccount(input: { email: string; password: string; name?: string; role?: "USER" | "ADMIN"; onboarded?: boolean }) {
  return prisma.user.create({
    data: {
      email: input.email,
      passwordHash: await hashPassword(input.password),
      name: input.name?.trim().slice(0, 40) || "Bạn",
      role: input.role ?? "USER",
      onboarded: input.onboarded ?? false,
      settings: { create: {} },
      reminders: { create: DEFAULT_REMINDERS },
    },
  });
}
