import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { NotificationCenter } from "./notification-center";
import { DeliveryChannels } from "./delivery-channels";
import { mailEnabled } from "@/server/mail";

export const metadata = { title: "Nhắc nhở & thông báo" };

export default async function NotificationsPage() {
  const user = await getUser();
  const [items, reminders, devices] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 60 }),
    prisma.reminder.findMany({ where: { userId: user.id }, orderBy: { time: "asc" } }),
    prisma.pushSubscription.count({ where: { userId: user.id } }),
  ]);
  return (
    <div>
      <PageHeader eyebrow="Reminder & Notification" title="Nhắc nhở" description="Nova chỉ nhắc khi thật sự cần (chưa đạt mục tiêu, có thẻ đến hạn, có bài dở…) và không vượt quá số lần bạn cho phép." />
      <NotificationCenter
        items={items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }))}
        reminders={reminders}
        settings={{ remindersEnabled: user.settings.remindersEnabled, maxRemindersPerDay: user.settings.maxRemindersPerDay, browserNotifications: user.settings.browserNotifications }}
        channels={<DeliveryChannels devices={devices} mail={mailEnabled()} emailReminders={user.settings.emailReminders} />}
      />
    </div>
  );
}
