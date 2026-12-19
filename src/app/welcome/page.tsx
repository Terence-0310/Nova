import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { LogoBadge } from "@/components/brand/logo";
import { prisma } from "@/lib/db";
import { getOptionalUser } from "@/features/user";
import { METHOD_STEPS } from "@/lib/method";
import { LISTED_MODULE, TRACKS, type TrackId } from "@/lib/tracks";
import { Icon } from "@/components/ui/icon";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Nova Academy – học lập trình có lộ trình và phương pháp",
  description: "Lộ trình học lập trình từ gốc và lộ trình đồ án Nova: bài học ngắn, quiz có chấm điểm, flashcards ôn ngắt quãng, sổ lỗi sai và lịch học kết hợp quản lý công việc.",
};
export const dynamic = "force-dynamic";

export default async function WelcomePage() {
  const [user, modules] = await Promise.all([
    getOptionalUser(),
    prisma.module.findMany({ where: LISTED_MODULE, orderBy: { order: "asc" }, select: { slug: true, title: true, icon: true, track: true, chapters: { select: { lessons: { select: { estMinutes: true } } } } } }),
  ]);
  const catalog = (Object.keys(TRACKS) as TrackId[]).map((id) => {
    const ms = modules.filter((m) => (m.track === "NOVA" ? "NOVA" : "FOUNDATION") === id);
    const lessons = ms.flatMap((m) => m.chapters.flatMap((c) => c.lessons));
    return { id, ...TRACKS[id], modules: ms, lessons: lessons.length, hours: Math.round(lessons.reduce((s, l) => s + l.estMinutes, 0) / 60) };
  });
  // Khoảng thời lượng bài lấy từ dữ liệu (trung vị 80% bài ở giữa, bỏ vài bài đồ án dài bất thường)
  const mins = modules.flatMap((m) => m.chapters.flatMap((c) => c.lessons.map((l) => l.estMinutes))).sort((a, b) => a - b);
  const span = mins.length ? `${mins[Math.floor(mins.length * 0.1)]}–${mins[Math.min(mins.length - 1, Math.floor(mins.length * 0.9))]}` : "";
  const totalLessons = mins.length;
  const cta = user ? { href: "/", label: "Vào học tiếp" } : { href: "/register", label: "Tạo tài khoản miễn phí" };

  return (
    <div className="min-h-screen bg-bg">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-5">
        <LogoBadge />
        <span className="font-display font-bold text-headline">Nova Academy</span>
        <nav className="ml-auto flex items-center gap-2">
          {user ? (
            <Link href="/" className={buttonVariants({ size: "sm" })}>Vào ứng dụng</Link>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ size: "sm", variant: "ghost" })}>Đăng nhập</Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>Đăng ký</Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="grid items-center gap-10 py-12 md:grid-cols-2">
          <div>
            <p className="mb-3 inline-flex rounded-full bg-brand-soft px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand-ink">Học lập trình · có lộ trình · có phương pháp</p>
            <h1 className="font-display text-4xl font-extrabold leading-tight text-headline sm:text-5xl">Mỗi ngày một bước nhỏ, đến khi tự làm được.</h1>
            <p className="mt-4 max-w-xl text-lg text-paragraph">
              Hai lộ trình rõ ràng, {totalLessons} bài học, phần lớn dài {span} phút, quiz thật, flashcards ôn đúng lúc sắp quên, cùng lịch & công việc gợi ý giờ học vào khoảng rảnh của bạn. Tiến độ lưu trên máy chủ, đăng nhập ở đâu cũng học tiếp được.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={cta.href} className={buttonVariants({ size: "lg" })}>
                {cta.label} <ArrowRight />
              </Link>
              <a href="#lo-trinh" className={buttonVariants({ size: "lg", variant: "outline" })}>Xem lộ trình</a>
            </div>
          </div>
          <div className="rounded-[var(--radius-xl)] bg-brand p-6 sm:p-8">
            <p className="mb-3 font-display font-bold text-headline">Một buổi học ~15 phút</p>
            <ol className="space-y-3">
            {["Ôn 5 flashcards đến hạn", "Học tiếp một phần bài – bắt đầu bằng câu đoán", "Làm quiz cuối bài, câu sai vào Sổ lỗi sai", "Viết 3 câu dạy lại bằng lời của bạn"].map((s, i) => (
              <li key={s} className="flex items-center gap-3 rounded-2xl bg-surface/70 p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-sm font-bold text-brand-ink shadow-[var(--shadow-card)]">{i + 1}</span>
                <span className="min-w-0 font-medium text-headline">{s}</span>
              </li>
            ))}
            </ol>
          </div>
        </section>

        <section id="lo-trinh" className="py-10">
          <h2 className="font-display text-3xl font-bold text-headline">Hai lộ trình</h2>
          <p className="mt-2 text-paragraph">Chọn một để tập trung, có thể đổi hoặc học song song bất cứ lúc nào.</p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {catalog.map((t) => (
              <article key={t.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
                <div className="flex items-center gap-3">
                  <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", t.id === "NOVA" ? "bg-peach-soft text-peach-ink" : "bg-mint-soft text-mint-ink")}>
                    <Icon name={t.icon} className="h-6 w-6" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-bold text-headline">{t.title}</h3>
                    <p className="text-sm text-muted">
                      {t.modules.length} module · {t.lessons} bài · ~{t.hours} giờ nội dung
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-paragraph"><b className="text-headline">Dành cho:</b> {t.audience}</p>
                <p className="mt-1 text-sm text-paragraph"><b className="text-headline">Học xong:</b> {t.outcome}</p>
                <ol className="mt-4 space-y-1.5">
                  {t.modules.map((m, i) => (
                    <li key={m.slug} className="flex items-center gap-2 text-sm text-headline">
                      <span className="w-6 text-right text-xs font-bold text-muted">{i + 1}.</span>
                      <Icon name={m.icon} className="h-4 w-4 shrink-0" /> {m.title}
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </section>

        <section className="py-10">
          <h2 className="font-display text-3xl font-bold text-headline">Phương pháp</h2>
          <p className="mt-2 text-paragraph">Dùng các kỹ thuật học quen thuộc như tự kiểm tra, ôn ngắt quãng và dạy lại — ứng dụng đo giúp bạn có đang áp dụng chúng hay không.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {METHOD_STEPS.map((m, i) => (
              <div key={m.key} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
                <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", ["bg-brand-soft text-brand-ink", "bg-peach-soft text-peach-ink", "bg-ocean-soft text-ocean-ink", "bg-mint-soft text-mint-ink"][i % 4])}>
                  <Icon name={m.icon} className="h-5 w-5" aria-hidden />
                </span>
                <p className="mt-2 font-semibold text-headline">{m.title}</p>
                <p className="mt-1 text-sm text-paragraph">{m.what}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="py-10">
          <div className={cn("rounded-[var(--radius-xl)] bg-brand-soft p-8 text-center")}>
            <h2 className="font-display text-2xl font-bold text-headline">Bắt đầu trong 1 phút</h2>
            <ul className="mx-auto mt-4 grid max-w-2xl gap-2 text-left text-sm text-paragraph sm:grid-cols-3">
              {["Chọn lộ trình & mục tiêu phút/ngày", "Xếp buổi học đầu tiên vào lịch", "Nhập tiến độ cũ từ các trang HTML nếu có"].map((s) => (
                <li key={s} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-state-completed" aria-hidden /> {s}
                </li>
              ))}
            </ul>
            <Link href={cta.href} className={cn(buttonVariants({ size: "lg" }), "mt-6")}>
              {cta.label} <ArrowRight />
            </Link>
          </div>
        </section>
      </main>
      <footer className="border-t border-line py-6 text-center text-sm text-muted">Nova Academy · dữ liệu học được lưu trong cơ sở dữ liệu của máy chủ này</footer>
    </div>
  );
}
