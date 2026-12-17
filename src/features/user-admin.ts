import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { decideUserAction, type Decision, type UserAction } from "@/lib/auth/permissions";

/** Khóa chung cho mọi thao tác đổi vai trò / xóa: hai quản trị viên thao tác cùng lúc không làm hệ thống mất quản trị viên cuối cùng. */
const LOCK = 7203;

export type AdminActor = { id: number; role: string; email: string };

/**
 * Chạy một thao tác quản trị lên tài khoản `targetId` sau khi chính sách (decideUserAction) cho phép.
 * Kiểm tra và ghi nằm trong cùng transaction có khóa; mỗi thao tác đều có nhật ký (ActivityLog type ADMIN của người thao tác).
 */
export async function runUserAction<T>(
  actor: AdminActor,
  targetId: number,
  action: UserAction,
  apply: (tx: Prisma.TransactionClient, target: { id: number; email: string; role: string }) => Promise<T>,
  audit: (target: { email: string }) => string,
): Promise<{ ok: true; result: T } | Extract<Decision, { ok: false }>> {
  if (!Number.isInteger(targetId) || targetId <= 0) return { ok: false, status: 404, message: "Không tìm thấy người dùng." };
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK}::int)`;
    // Đọc lại vai trò người thao tác trong transaction: vừa bị thu quyền thì không làm tiếp được
    const [me, target, adminCount] = await Promise.all([
      tx.user.findUnique({ where: { id: actor.id }, select: { id: true, role: true } }),
      tx.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, role: true } }),
      tx.user.count({ where: { role: "ADMIN" } }),
    ]);
    const d = decideUserAction({ actor: me ?? { id: actor.id, role: "USER" }, target, action, adminCount });
    if (!d.ok) return d;
    const result = await apply(tx, target!);
    await tx.activityLog.create({ data: { userId: actor.id, type: "ADMIN", message: audit(target!).slice(0, 300) } });
    return { ok: true as const, result };
  });
}
