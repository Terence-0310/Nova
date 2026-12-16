import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { SIDEBAR_COOKIE } from "@/lib/nav";
import { AppShell } from "@/components/layout/app-shell";
import { getUser } from "@/features/user";
import { getStreak } from "@/features/activity";
import { prisma } from "@/lib/db";
import { DONE_STATUSES, percent } from "@/lib/progress-logic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user.onboarded) redirect("/onboarding");

  // Trạng thái thu gọn sidebar đọc ở server → không nhảy layout khi tải trang
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  const now = new Date();
  const [streak, dueCards, unread, mistakes, total, done] = await Promise.all([
    getStreak(user.id),
    prisma.flashcardState.count({ where: { userId: user.id, dueAt: { lte: now } } }),
    prisma.notification.count({ where: { userId: user.id, read: false } }),
    prisma.mistakeRecord.count({ where: { userId: user.id, resolved: false } }),
    prisma.lesson.count(),
    prisma.lessonProgress.count({ where: { userId: user.id, status: { in: DONE_STATUSES } } }),
  ]);

  return (
    <AppShell
      data={{
        name: user.name,
        email: user.email,
        isAdmin: user.role === "ADMIN",
        streak: streak.current,
        studiedToday: streak.studiedToday,
        dueCards,
        unread,
        mistakes,
        overallPercent: percent(done, total),
        theme: user.settings.theme,
        browserNotifications: user.settings.browserNotifications,
        sidebarCollapsed,
      }}
    >
      {children}
    </AppShell>
  );
}
