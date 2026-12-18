import { getUser } from "@/features/user";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Cài đặt" };

export default async function SettingsPage() {
  const user = await getUser();
  const sessions = await prisma.authSession.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } });
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Settings" title="Cài đặt" description="Mọi thay đổi được lưu ngay vào tài khoản của bạn." />
      <SettingsForm
        user={{ name: user.name, goal: user.goal }}
        settings={user.settings}
        account={{ email: user.email, role: user.role, createdAt: user.createdAt.toISOString(), sessions, mfa: !!user.totpEnabledAt, emailVerified: !!user.emailVerifiedAt }}
      />
    </div>
  );
}
