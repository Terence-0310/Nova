import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getUser } from "@/features/user";
import { getMethodReport } from "@/features/method";
import { getRoadmap } from "@/features/progress";
import { METHOD_STEPS, type HabitLevel } from "@/lib/method";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ProgressRing } from "@/components/ui/progress";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Phương pháp học" };

const LEVEL: Record<HabitLevel, { label: string; tone: "teal" | "yellow" | "warn"; dot: string }> = {
  good: { label: "Tốt", tone: "teal", dot: "bg-success" },
  ok: { label: "Tạm ổn", tone: "yellow", dot: "bg-reward" },
  low: { label: "Cần chú ý", tone: "warn", dot: "bg-danger" },
};

const SESSION = [
  { min: "2–3'", title: "Ôn thẻ đến hạn", body: "Mở Ôn flashcards, làm 5 thẻ. Đây là phần khởi động, không cần nghĩ nhiều.", href: "/review?limit=5" },
  { min: "7–13'", title: "Học tiếp một phần bài", body: "Bấm “Tiếp tục” – bắt đầu bằng câu đoán, đọc ví dụ, tự gõ lại code.", href: "/resume" },
  { min: "3–5'", title: "Làm quiz cuối bài", body: "Chưa đạt điểm qua bài thì đọc lời giải, câu sai tự vào Sổ lỗi sai.", href: "/roadmap" },
  { min: "2'", title: "Dạy lại & phản tư", body: "Viết 3–5 câu giải thích lại bằng lời của bạn, hoặc phản tư nhanh trên Tổng quan.", href: "/" },
];

const WEEK = [
  { title: "Các ngày học", body: "Làm vòng 4 bước ở trên theo kế hoạch 7 ngày trên trang Tổng quan." },
  { title: "Một buổi trong tuần", body: "Làm lại toàn bộ Sổ lỗi sai và các bài đang “Cần ôn”." },
  { title: "Cuối tuần", body: "Xem Tiến độ & thành tích, chỉnh mục tiêu cho vừa sức. Với đồ án Nova: thử hạ boss của chặng." },
];

export default async function MethodPage() {
  const user = await getUser();
  const [report, roadmap] = await Promise.all([getMethodReport(user.id), getRoadmap(user.id)]);
  const weakest = report.habits.filter((h) => h.level === "low");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        eyebrow="Phương pháp"
        title="Học thế nào cho chắc, không chỉ học cho xong"
        description="Mọi tính năng của Nova Academy đều phục vụ một vòng lặp học tập dựa trên khoa học nhận thức: đoán trước, học từng bước nhỏ, tự kiểm tra, dạy lại và ôn ngắt quãng."
      />

      <Card data-testid="habit-report">
        <CardHeader>
          <div>
            <CardTitle>Bạn đang áp dụng phương pháp tới đâu?</CardTitle>
            <CardDescription>Tính từ dữ liệu học thật của bạn trong 7–28 ngày gần nhất.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-[auto_1fr] md:items-center">
          <div className="flex flex-col items-center justify-center gap-2">
            <ProgressRing value={report.score} size={120} stroke={12}>
              <span className="font-display text-2xl font-bold text-headline">{report.score}</span>
            </ProgressRing>
            <p className="text-sm text-muted">Điểm thói quen</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {report.habits.map((h) => (
              <li key={h.key} className="rounded-xl border border-line p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-headline">
                    <span className={cn("h-2.5 w-2.5 rounded-full", LEVEL[h.level].dot)} aria-hidden /> {h.label}
                  </span>
                  <Badge tone={LEVEL[h.level].tone}>{LEVEL[h.level].label}</Badge>
                </div>
                <p className="mt-1 text-sm text-paragraph">{h.value}</p>
                {h.level !== "good" && <p className="mt-1 text-xs text-muted">💡 {h.tip}</p>}
              </li>
            ))}
          </ul>
        </CardContent>
        {weakest.length > 0 && (
          <CardContent>
            <p className="rounded-xl bg-brand-soft/60 p-3 text-sm text-headline">
              Tuần này chỉ cần cải thiện <b>một</b> thói quen: <b>{weakest[0].label.toLowerCase()}</b>. {weakest[0].tip}
            </p>
          </CardContent>
        )}
      </Card>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold text-headline">Một buổi học chuẩn (~15–20 phút)</h2>
        <ol className="grid gap-3 md:grid-cols-4">
          {SESSION.map((s, i) => (
            <li key={s.title}>
              <Link href={s.href} className="flex h-full flex-col rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:border-stroke">
                <span className="flex items-center justify-between">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-sm font-bold text-brand-ink ring-2 ring-stroke">{i + 1}</span>
                  <span className="text-xs font-semibold text-muted">{s.min}</span>
                </span>
                <span className="mt-3 font-semibold text-headline">{s.title}</span>
                <span className="mt-1 text-sm text-paragraph">{s.body}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold text-headline">8 nguyên tắc & nơi chúng xuất hiện trong ứng dụng</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {METHOD_STEPS.map((m) => (
            <Card key={m.key} id={m.key} className="scroll-mt-24 p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-secondary text-headline">
                  <Icon name={m.icon} className="h-5 w-5" />
                </span>
                <div className="space-y-1 text-sm">
                  <p className="font-display text-base font-bold text-headline">{m.title}</p>
                  <p className="text-paragraph">{m.what}</p>
                  <p className="text-muted">
                    <b className="text-headline">Vì sao:</b> {m.why}
                  </p>
                  <p className="text-muted">
                    <b className="text-headline">Trong Nova:</b> {m.where}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Nhịp học mỗi tuần</CardTitle>
              <CardDescription>Đặt số ngày học/tuần trong Cài đặt – kế hoạch 7 ngày tự xếp theo đó.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {WEEK.map((w) => (
                <li key={w.title} className="rounded-xl border border-line p-3">
                  <p className="font-semibold text-headline">{w.title}</p>
                  <p className="text-paragraph">{w.body}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Hai lộ trình</CardTitle>
              <CardDescription>Chọn một để tập trung; đổi bất cứ lúc nào.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {roadmap.tracks.map((t) => (
              <div key={t.id} className={cn("rounded-xl border p-3", t.active ? "border-stroke bg-brand-soft/40" : "border-line")}>
                <p className="flex items-center justify-between font-semibold text-headline">
                  {t.title} {t.active && <Badge tone="navy">Đang học</Badge>}
                </p>
                <p className="text-paragraph">{t.audience}</p>
                <p className="mt-1 text-muted">
                  {t.modules} module · {t.done}/{t.total} bài · {t.percent}%
                </p>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href="/roadmap" className={buttonVariants({ size: "sm" })}>
                Xem lộ trình <ArrowRight />
              </Link>
              <Link href="/path" className={buttonVariants({ size: "sm", variant: "outline" })}>
                Lab & boss đồ án Nova
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
