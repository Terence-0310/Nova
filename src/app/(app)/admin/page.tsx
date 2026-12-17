import { requirePermission } from "@/features/user";
import { PERMISSIONS, ROLES, ROLE_INFO, can, permissionsOf, type Permission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db";
import { addDays, dayKey } from "@/lib/dates";
import { DONE_STATUSES } from "@/lib/progress-logic";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { UserTable } from "./user-table";

export const metadata = { title: "Quản trị" };

export default async function AdminPage() {
  const me = await requirePermission("users.read");
  const since7 = dayKey(addDays(new Date(), -6));
  const [users, totalLessons, active7, sessions, attempts] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        onboarded: true,
        createdAt: true,
        lastLoginAt: true,
        _count: { select: { progress: { where: { status: { in: DONE_STATUSES } } }, notes: true, attempts: true } },
        streakRecords: { orderBy: { date: "desc" }, take: 1, select: { date: true } },
      },
    }),
    prisma.lesson.count(),
    prisma.streakRecord.groupBy({ by: ["userId"], where: { date: { gte: since7 } } }),
    prisma.authSession.count({ where: { expiresAt: { gt: new Date() } } }),
    prisma.quizAttempt.count(),
  ]);
  const minutes = await prisma.streakRecord.aggregate({ _sum: { minutes: true } });
  const counts = Object.fromEntries(ROLES.map((r) => [r, users.filter((u) => u.role === r).length])) as Record<(typeof ROLES)[number], number>;

  const stats = [
    { l: "Người dùng", v: users.length },
    { l: "Học trong 7 ngày", v: active7.length },
    { l: "Phiên đang đăng nhập", v: sessions },
    { l: "Lượt làm quiz", v: attempts },
    { l: "Tổng giờ học", v: Math.round((minutes._sum.minutes ?? 0) / 60) },
  ];

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Quản trị" description={`${totalLessons} bài học trong hệ thống. Cập nhật nội dung: sửa prisma/content rồi chạy npm run db:seed (không ảnh hưởng tiến độ học).`} actions={<Link href="/admin/knowledge" className="text-sm font-semibold text-headline underline">Kho tri thức →</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.l} className="p-4">
            <p className="text-xs text-muted">{s.l}</p>
            <p className="font-display text-2xl font-bold text-headline">{s.v}</p>
          </Card>
        ))}
      </div>
      <Card className="mb-6 p-4">
        <h2 className="font-display text-lg font-bold text-headline">Phân quyền</h2>
        <p className="mb-3 text-sm text-muted">
          Dữ liệu học (tiến độ, ghi chú, thẻ…) luôn chỉ thuộc về chủ tài khoản — quản trị viên chỉ thấy số liệu tổng hợp bên dưới. Tài khoản quản trị được bảo vệ: phải thu quyền trước khi đặt lại mật khẩu hoặc xóa, và hệ thống luôn giữ ít nhất một quản trị viên.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="py-1 pr-4">Quyền</th>
                {ROLES.map((r) => (
                  <th key={r} className="px-3 py-1 text-center">{ROLE_INFO[r].label}<span className="sr-only"> ({counts[r]} tài khoản)</span><span aria-hidden className="block font-normal normal-case">{counts[r]} tài khoản</span></th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(Object.keys(PERMISSIONS) as Permission[]).map((p) => (
                <tr key={p}>
                  <td className="py-1.5 pr-4 text-paragraph">{PERMISSIONS[p]}</td>
                  {ROLES.map((r) => (
                    <td key={r} className="px-3 py-1.5 text-center">{can(r, p) ? <span aria-label="Có">✓</span> : <span className="text-muted" aria-label="Không">—</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <UserTable
        meId={me.id}
        myPermissions={permissionsOf(me.role)}
        adminCount={counts.ADMIN}
        totalLessons={totalLessons}
        users={users.map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          onboarded: u.onboarded,
          createdAt: u.createdAt.toISOString(),
          lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
          lastStudy: u.streakRecords[0]?.date ?? null,
          lessonsDone: u._count.progress,
          notes: u._count.notes,
          attempts: u._count.attempts,
        }))}
      />
    </div>
  );
}
