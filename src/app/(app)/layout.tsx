import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { SIDEBAR_COOKIE } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { getUser } from "@/features/user";
import { getStreakView } from "@/features/streak-shield";
import { prisma } from "@/lib/db";
import { levelFromXp } from "@/lib/rewards";
import { can } from "@/lib/auth/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user.onboarded) redirect("/onboarding");

  // Trạng thái thu gọn sidebar đọc ở server → không nhảy layout khi tải trang
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  const now = new Date();
  const [{ streak, shields }, dueCards, unread, mistakes, rewards] = await Promise.all([
    getStreakView(user.id),
    prisma.flashcardState.count({ where: { userId: user.id, dueAt: { lte: now } } }),
    prisma.notification.count({ where: { userId: user.id, read: false } }),
    prisma.mistakeRecord.count({ where: { userId: user.id, resolved: false, question: { retiredAt: null } } }),
    prisma.rewardEvent.aggregate({ where: { userId: user.id }, _sum: { xp: true } }),
  ]);
  const xp = rewards._sum.xp ?? 0;

  return (
    <AppShell
      data={{
        name: user.name,
        email: user.email,
        isAdmin: can(user.role, "admin.access"),
        streak: streak.current,
        studiedToday: streak.studiedToday,
        shields: shields.owned,
        shieldPending: shields.pending.length > 0,
        dueCards,
        unread,
        mistakes,
        xp,
        level: levelFromXp(xp).level,
        theme: user.settings.theme,
        browserNotifications: user.settings.browserNotifications,
        sidebarCollapsed,
      }}
    >
      {children}
    </AppShell>
  );
}
