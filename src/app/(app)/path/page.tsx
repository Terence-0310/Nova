import { getUser } from "@/features/user";
import { getPath } from "@/features/path";
import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { PathView } from "./path-view";

export const metadata = { title: "Lộ trình đồ án Nova" };

export default async function PathPage() {
  const user = await getUser();
  // Lần đầu mở lộ trình → lịch bắt đầu từ hôm nay
  if (!user.settings.pathStart) await prisma.userSettings.update({ where: { userId: user.id }, data: { pathStart: dayKey() } });
  const data = await getPath(user.id);
  return (
    <div>
      <PageHeader
        title="Đồ án Nova"
      />
      <PathView data={data} />
    </div>
  );
}
