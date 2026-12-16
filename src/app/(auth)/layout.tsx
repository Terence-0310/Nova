import { redirect } from "next/navigation";
import { BookOpenCheck, Brain, Flame, Map, Sparkles } from "lucide-react";
import { getOptionalUser } from "@/features/user";
import { prisma } from "@/lib/db";

const POINTS = [
  { icon: Map, t: "Lộ trình rõ ràng", d: "Từ tư duy lập trình, JavaScript, web, SQL đến lộ trình đồ án Nova: PostgreSQL, Spring Boot, Flutter." },
  { icon: BookOpenCheck, t: "Học từng bước nhỏ", d: "Mỗi bài chia 5–9 bước, có quiz chấm điểm thật và sổ lỗi sai tự động." },
  { icon: Brain, t: "Nhớ lâu bằng SRS", d: "Flashcards tự lên lịch ôn đúng lúc bạn sắp quên." },
  { icon: Flame, t: "Giữ nhịp mỗi ngày", d: "Streak, mục tiêu ngày, nhắc học và phòng tập trung Pomodoro." },
];

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getOptionalUser()) redirect("/");
  const [lessons, modules] = await Promise.all([prisma.lesson.count(), prisma.module.count()]);
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-sidebar-ink lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-accent bg-accent text-accent-ink">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="font-display text-xl font-bold">Nova Academy</span>
        </div>
        <div className="max-w-lg">
          <h1 className="font-display text-4xl font-bold leading-tight text-sidebar-ink">
            Học từ gốc, <span className="text-accent">hiểu đến code.</span>
          </h1>
          <p className="mt-4 text-lg text-sidebar-ink/75">
            {modules} module · {lessons} bài học. Tài khoản riêng cho bạn: tiến độ, ghi chú và lịch ôn được lưu trên máy chủ, học tiếp trên mọi thiết bị.
          </p>
          <ul className="mt-10 space-y-5">
            {POINTS.map(({ icon: I, t, d }) => (
              <li key={t} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent">
                  <I className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-sidebar-ink">{t}</p>
                  <p className="text-sm text-sidebar-ink/65">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-sidebar-ink/50">© {new Date().getFullYear()} Nova Academy</p>
      </section>
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">{children}</div>
      </section>
    </div>
  );
}
