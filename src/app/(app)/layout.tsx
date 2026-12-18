import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getUser } from "@/features/user";
import { getStreakView } from "@/features/streak-shield";
import { prisma } from "@/lib/db";
import { levelFromXp } from "@/lib/rewards";
import { can } from "@/lib/auth/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user.onboarded) redirect("/onboarding");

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
      }}
    >
      {/*
        Nội dung trang stream thành một khối Suspense riêng: React chỉ hydrate khối này sau khi toàn bộ HTML của nó
        đã tới (script $RC đứng sau phần HTML đó). Không có ranh giới này, khi máy chủ bận và HTML bị cắt thành nhiều
        mảnh, dữ liệu RSC có thể tới trước phần HTML còn lại → React hydrate vào DOM còn thiếu → lỗi #418.
        Chuyển trang phía client vẫn giữ trang cũ tới khi trang mới sẵn sàng (không hiện fallback).
      */}
      <Suspense fallback={null}>{children}</Suspense>
    </AppShell>
  );
}
