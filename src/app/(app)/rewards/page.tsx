import Link from "next/link";
import { Check, Star, Zap } from "lucide-react";
import { getUser } from "@/features/user";
import { getRewardSummary } from "@/features/rewards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { REWARD_VALUES, STREAK_MILESTONES } from "@/lib/rewards";
import { formatRelative } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Phần thưởng" };

/** Bảng "cách nhận" sinh từ chính hằng số quy tắc → không lệch với logic thật. */
const EARN = [
  { how: "Qua một bài học (đạt điểm qua bài)", xp: `${REWARD_VALUES.lessonPassedXp} XP`, stars: "—" },
  { how: "Thành thạo một bài (điểm ≥ 90 và xong checklist)", xp: `${REWARD_VALUES.lessonMasteredXp} XP`, stars: `${REWARD_VALUES.lessonMasteredStars}` },
  { how: "Hoàn thành lab trong Đồ án Nova", xp: "bằng số phút của lab", stars: "—" },
  { how: "Vượt boss một chặng Đồ án Nova", xp: "theo từng boss", stars: `${REWARD_VALUES.bossStars}` },
  { how: "Mở một huy hiệu", xp: "—", stars: `${REWARD_VALUES.achievementStars}` },
  { how: "Xong cả 3 nhiệm vụ trong ngày", xp: "—", stars: `${REWARD_VALUES.questAllStars}` },
  ...STREAK_MILESTONES.map((m) => ({ how: `Chuỗi ${m.days} ngày học liên tiếp`, xp: "—", stars: `${m.stars}` })),
];

export default async function RewardsPage() {
  const user = await getUser();
  const r = await getRewardSummary(user.id);
  const doneQuests = r.quests.filter((q) => q.done).length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Phần thưởng" title="Mỗi bước nhỏ đều được ghi nhận" description="XP ghi nhận hoạt động học. Nova Stars dành cho các cột mốc. Cả hai chỉ đến từ việc học thật — không có thưởng cho đăng nhập." />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5" data-testid="level-card">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted">Cấp độ</p>
            <Zap className="h-5 w-5 text-brand-ink" aria-hidden />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-headline">
            Cấp {r.level.level} <span className="text-base font-medium text-muted">· {r.xp} XP</span>
          </p>
          <Progress value={r.level.percent} className="mt-3" label={`Tiến độ lên cấp ${r.level.level + 1}`} />
          <p className="mt-2 text-xs text-muted">Còn {r.level.toNext} XP để lên cấp {r.level.level + 1}</p>
        </Card>
        <Card className="bg-reward-soft p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-reward-text">Nova Stars</p>
            <Star className="h-5 w-5 fill-reward text-reward-text" aria-hidden />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-headline">{r.stars}</p>
          <p className="mt-2 text-xs text-reward-text">Sao nhận từ cột mốc: thành thạo bài, vượt boss, huy hiệu, chuỗi ngày học.</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Nhiệm vụ hôm nay</CardTitle>
              <CardDescription>
                Đã xong {doneQuests}/{r.quests.length}. Xong cả 3 được thêm {REWARD_VALUES.questAllStars} sao.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {r.quests.map((q) => (
              <Link key={q.id} href={q.href} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5", q.done ? "border-mint bg-mint-soft" : "border-line hover:border-brand")}>
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", q.done ? "border-state-completed bg-state-completed text-white" : "border-line")}>
                  {q.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Đã xong" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm font-medium", q.done ? "text-muted line-through" : "text-headline")}>{q.label}</span>
                  <span className="text-xs text-muted">~{q.minutes} phút</span>
                </span>
                <span className="shrink-0 text-xs font-bold text-reward-text">+{q.xp} XP</span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cách nhận thưởng</CardTitle>
              <CardDescription>Mỗi phần thưởng chỉ được cộng một lần.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="pb-2 font-semibold">Hoạt động</th>
                  <th className="pb-2 font-semibold">XP</th>
                  <th className="pb-2 font-semibold">Sao</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {EARN.map((e) => (
                  <tr key={e.how}>
                    <td className="py-2 pr-3 text-paragraph">{e.how}</td>
                    <td className="py-2 pr-3 text-headline">{e.xp}</td>
                    <td className="py-2 text-headline">{e.stars}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Lịch sử gần đây</CardTitle>
            <CardDescription>Ghi từ sổ cái phần thưởng của tài khoản này.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {r.recent.length === 0 ? (
            <EmptyState icon="Gift" title="Chưa có phần thưởng nào" description="Hoàn thành một phần bài học để nhận XP đầu tiên." className="py-6" />
          ) : (
            <ul className="divide-y divide-line">
              {r.recent.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate text-headline">{e.label}</span>
                  {e.xp > 0 && <span className="shrink-0 font-semibold text-brand-ink">+{e.xp} XP</span>}
                  {e.stars > 0 && <span className="shrink-0 font-semibold text-reward-text">+{e.stars} sao</span>}
                  <span className="w-24 shrink-0 text-right text-xs text-muted">{formatRelative(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
