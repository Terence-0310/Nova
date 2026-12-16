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
        eyebrow="Đồ án Nova"
        title="Lộ trình đồ án Nova"
        description="11 chặng từ nghiệp vụ marketplace tới bảo vệ đồ án. Mỗi chặng có câu hỏi khởi động, bài học, lab trên máy, boss cuối chặng và câu hỏi vấn đáp."
      />
      <PathView data={data} />
    </div>
  );
}
