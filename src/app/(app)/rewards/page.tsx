import Link from "next/link";
import type { CSSProperties } from "react";
import { Check, Flame, Shield, ShieldCheck, Star, Zap } from "lucide-react";
import { getUser } from "@/features/user";
import { getRewardSummary } from "@/features/rewards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { REWARD_VALUES, STREAK_MILESTONES } from "@/lib/rewards";
import { SHIELD_MAX_OWNED, SHIELD_PRICE_STARS } from "@/lib/streak-shield";
import { formatRelative } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { BuyShieldButton } from "./buy-shield-button";

export const metadata = { title: "Trung tâm phần thưởng" };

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

const dm = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
const order = (i: number) => ({ "--i": i }) as CSSProperties;

export default async function RewardsPage() {
  const user = await getUser();
  const r = await getRewardSummary(user.id);
  const doneQuests = r.quests.filter((q) => q.done).length;
  const { shields, streak } = r;

  // Trạng thái khiên, nói đúng điều sẽ xảy ra
  const shieldStatus = shields.pending.length
    ? `Bạn đã lỡ ngày ${shields.pending.map(dm).join(", ")}. Học hôm nay để ${shields.pending.length} khiên giữ chuỗi ${streak.current} ngày.`
    : shields.owned > 0
      ? `Đang có ${shields.owned} khiên. Nếu lỡ một ngày, khiên tự giữ chuỗi khi bạn quay lại học.`
      : "Chưa có khiên. Lỡ một ngày học thì chuỗi sẽ bắt đầu lại.";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Trung tâm phần thưởng"
        title="Mỗi bước nhỏ đều được ghi nhận"
        description="XP ghi nhận hoạt động học. Nova Stars dành cho các cột mốc và có thể đổi lấy Khiên chuỗi. Tất cả chỉ đến từ việc học thật — không có thưởng cho đăng nhập."
      />

      {/* Số dư */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="rise p-5" data-testid="level-card" style={order(0)}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted">Cấp độ</p>
            <Zap className="h-5 w-5 text-brand-ink" aria-hidden />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-headline">
            Cấp {r.level.level} <span className="text-base font-medium text-muted">· {r.xp} XP</span>
          </p>
          <Progress value={r.level.percent} className="mt-3" barClassName="animate-bar-fill" label={`Tiến độ lên cấp ${r.level.level + 1}`} />
          <p className="mt-2 text-xs text-muted">Còn {r.level.toNext} XP để lên cấp {r.level.level + 1}</p>
        </Card>
        <Card className="rise bg-reward-soft p-5" data-testid="stars-card" style={order(1)}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-reward-text">Nova Stars</p>
            <Star className="h-5 w-5 fill-reward text-reward-text" aria-hidden />
          </div>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums text-headline">{r.stars}</p>
          <p className="mt-2 text-xs text-reward-text">
            Đã nhận {r.starsEarned} · đã dùng {r.starsSpent}
          </p>
        </Card>
        <Card className={cn("rise p-5", shields.pending.length > 0 && "border-reward")} data-testid="shield-card" style={order(2)}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted">Chuỗi ngày học</p>
            <Flame className={cn("h-5 w-5", streak.current ? "text-peach-ink" : "text-muted")} aria-hidden />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-headline">
            {streak.current} <span className="text-base font-medium text-muted">ngày</span>
          </p>
          <div className="mt-2 flex items-center gap-1.5" aria-label={`${shields.owned}/${shields.max} khiên`}>
            {Array.from({ length: shields.max }, (_, i) => {
              const has = i < shields.owned;
              return has ? (
                <ShieldCheck key={i} className="h-5 w-5 animate-pop text-brand-ink" aria-hidden />
              ) : (
                <Shield key={i} className="h-5 w-5 text-line" aria-hidden />
              );
            })}
            <span className="ml-1 text-xs font-semibold tabular-nums text-muted">
              {shields.owned}/{shields.max} khiên
            </span>
          </div>
          <p className="mt-2 text-xs text-paragraph">{shieldStatus}</p>
        </Card>
      </div>

      {/* Đổi Nova Stars */}
      <section aria-labelledby="shop-h" className="rise" style={order(3)}>
        <h2 id="shop-h" className="mb-3 font-display text-lg font-bold text-headline">
          Đổi Nova Stars
        </h2>
        <Card className="overflow-hidden" data-testid="shield-offer">
          <div className="grid gap-5 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-brand-ink shadow-[var(--shadow-card)]">
              <ShieldCheck className="h-8 w-8" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-lg font-bold text-headline">Khiên chuỗi</p>
                <span className="inline-flex items-center gap-1 rounded-full bg-reward-soft px-2.5 py-0.5 text-xs font-bold text-reward-text">
                  <Star className="h-3.5 w-3.5 fill-reward" aria-hidden /> {SHIELD_PRICE_STARS}
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-sm text-paragraph">
                <li>Mỗi khiên giữ chuỗi qua <b className="text-headline">1 ngày</b> bạn lỡ học. Ngày đó không được tính là ngày học.</li>
                <li>Khiên chỉ được dùng khi bạn <b className="text-headline">quay lại học</b>, và chỉ khi đủ khiên cho mọi ngày đã lỡ. Không đủ thì chuỗi bắt đầu lại và bạn vẫn giữ khiên.</li>
                <li>Giữ tối đa {SHIELD_MAX_OWNED} khiên cùng lúc.</li>
              </ul>
              <div className="mt-4">
                <BuyShieldButton stars={r.stars} owned={shields.owned} />
              </div>
            </div>
          </div>
          {shields.used.length > 0 && (
            <div className="border-t border-line bg-surface-2/60 px-5 py-3 text-xs text-paragraph sm:px-6">
              Khiên đã giữ chuỗi cho ngày: {shields.used.slice(-6).map(dm).join(", ")}
              {shields.used.length > 6 ? ` và ${shields.used.length - 6} ngày trước đó` : ""}
            </div>
          )}
        </Card>
      </section>

      <div className="rise grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" style={order(4)}>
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
              <Link key={q.id} href={q.href} className={cn("press flex items-center gap-3 rounded-xl border px-3 py-2.5", q.done ? "border-mint bg-mint-soft" : "border-line hover:border-brand")}>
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

      <Card className="rise" style={order(5)}>
        <CardHeader>
          <div>
            <CardTitle>Lịch sử gần đây</CardTitle>
            <CardDescription>Nhận và dùng, ghi từ sổ cái phần thưởng của tài khoản này.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {r.recent.length === 0 ? (
            <EmptyState icon="Gift" title="Chưa có phần thưởng nào" description="Hoàn thành một phần bài học để nhận XP đầu tiên." className="py-6" />
          ) : (
            <ul className="divide-y divide-line" data-testid="reward-history">
              {r.recent.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                  {/* Di động: tên phần thưởng xuống dòng thay vì bị cắt; thời gian nằm dưới tên */}
                  <span className="min-w-0 flex-1 text-headline sm:truncate">
                    {e.label}
                    <span className="block text-xs text-muted sm:hidden">{formatRelative(e.createdAt)}</span>
                  </span>
                  {e.xp > 0 && <span className="shrink-0 font-semibold text-brand-ink">+{e.xp} XP</span>}
                  {e.stars !== 0 && (
                    <span className={cn("shrink-0 font-semibold tabular-nums", e.stars > 0 ? "text-reward-text" : "text-paragraph")}>
                      {e.stars > 0 ? `+${e.stars}` : `−${-e.stars}`} sao
                    </span>
                  )}
                  <span className="hidden w-24 shrink-0 text-right text-xs text-muted sm:block">{formatRelative(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
