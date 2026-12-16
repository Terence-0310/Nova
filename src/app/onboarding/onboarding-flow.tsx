"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Icon } from "@/components/ui/icon";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { ACTIVE_TRACKS, TRACKS, type ActiveTrack } from "@/lib/tracks";

interface M { slug: string; title: string; icon: string; track: string; description: string; minutes: number; lessons: number }

const GOALS = [
  { v: "Xin thực tập / việc làm IT", icon: "Briefcase" },
  { v: "Qua môn ở trường", icon: "GraduationCap" },
  { v: "Lấy lại nền tảng lập trình", icon: "Sprout" },
  { v: "Tự làm được một website", icon: "Globe" },
];
const LEVELS = [
  { v: "ZERO", t: "Gần như bắt đầu từ số 0", d: "Mình quên gần hết, hoặc chưa từng học bài bản." },
  { v: "BEGINNER", t: "Biết sơ sơ nhưng hổng nhiều", d: "Từng học, đọc code được chút ít nhưng không chắc." },
  { v: "REFRESH", t: "Cần ôn lại cho chắc", d: "Từng làm được, giờ muốn hệ thống lại kiến thức." },
];
const MINUTES = [
  { v: 10, t: "10 phút", d: "Nhẹ nhàng, dễ duy trì" },
  { v: 15, t: "15 phút", d: "Khuyên dùng khi mới bắt đầu" },
  { v: 25, t: "25 phút", d: "Một Pomodoro" },
  { v: 45, t: "45 phút", d: "Khi bạn có nhiều thời gian" },
];
const TIMES = ["07:00", "12:30", "19:00", "20:00", "21:00", "22:00"];

export function OnboardingFlow({ modules, initialName }: { modules: M[]; initialName: string }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState("ZERO");
  const [minutes, setMinutes] = useState(15);
  const [focus, setFocus] = useState<string[]>([]);
  const [time, setTime] = useState("20:00");
  const [track, setTrack] = useState<ActiveTrack>("FOUNDATION");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const TOTAL = 7;

  const toggleFocus = (s: string) => setFocus((f) => (f.includes(s) ? f.filter((x) => x !== s) : f.length >= 3 ? f : [...f, s]));

  // Lộ trình đề xuất: nền tảng bắt buộc + mảng ưu tiên, ước tính số tuần theo phút/ngày
  const novaSlugs = modules.filter((m) => m.track === "NOVA").map((m) => m.slug);
  const foundationBase = level === "REFRESH" ? ["programming-fundamentals"] : ["tu-duy-hoc-lai", "programming-fundamentals"];
  const base = track === "NOVA" ? novaSlugs.slice(0, 2) : track === "ALL" ? [...foundationBase, novaSlugs[0]] : foundationBase;
  const fallback = track === "NOVA" ? novaSlugs.slice(2, 4) : ["javascript-fundamentals", "web-fundamentals"];
  const planSlugs = [...new Set([...base, ...(focus.length ? focus : fallback)])];
  const plan = planSlugs.map((s) => modules.find((m) => m.slug === s)!).filter(Boolean);
  const planMinutes = plan.reduce((s, m) => s + m.minutes * 1.6, 0); // x1.6 cho ôn tập & kiểm tra
  const weeks = Math.max(1, Math.ceil(planMinutes / (minutes * 5)));

  const finish = async () => {
    setSaving(true);
    try {
      await api("/api/onboarding", "POST", { name, goal, level, dailyMinutes: minutes, focusAreas: focus, reminderTime: time, track });
      // điều hướng đầy đủ: layout đọc lại trạng thái onboarding mới từ DB
      window.location.assign("/");
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
      setSaving(false);
    }
  };

  const canNext = [true, name.trim().length > 0, goal.length > 0, true, true, true, true][step];

  const option = (active: boolean) => cn("flex w-full items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all", active ? "border-stroke bg-accent-soft shadow-[3px_3px_0_0_var(--stroke)]" : "border-line hover:border-stroke/50");

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 px-5 pt-6">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-stroke bg-accent text-accent-ink"><Sparkles className="h-5 w-5" /></span>
        <span className="font-display font-bold text-headline">Nova Academy</span>
        {step > 0 && <span className="ml-auto text-sm text-muted">Bước {step}/{TOTAL - 1}</span>}
      </header>
      {step > 0 && <div className="mx-auto mt-4 w-full max-w-2xl px-5"><Progress value={(step / (TOTAL - 1)) * 100} size="sm" /></div>}

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-8">
        <div key={step} className="animate-slide-up flex-1">
          {step === 0 && (
            <div className="pt-6 text-center">
              <div className="relative mx-auto mb-6 h-36 w-36">
                <div className="absolute inset-0 rounded-full bg-tertiary" />
                <div className="absolute left-6 top-4 h-24 w-24 rounded-full border-2 border-stroke bg-accent" />
                <div className="absolute bottom-3 right-2 h-14 w-14 rounded-2xl border-2 border-stroke bg-secondary" />
              </div>
              <h1 className="font-display text-3xl font-bold sm:text-4xl">Học lại từ gốc, nhẹ nhàng thôi.</h1>
              <p className="mx-auto mt-3 max-w-md text-lg text-paragraph">Mỗi ngày chỉ một bước nhỏ. Nova lo phần nhắc nhở, ôn tập và ghi nhớ tiến độ cho bạn.</p>
              <p className="mt-2 text-sm text-muted">Mất khoảng 1 phút để thiết lập.</p>
            </div>
          )}
          {step === 1 && (
            <div>
              <h2 className="font-display text-2xl font-bold">Mình nên gọi bạn là gì?</h2>
              <p className="mt-1 text-paragraph">Chỉ lưu trên máy của bạn.</p>
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && setStep(2)} placeholder="Tên của bạn" maxLength={40} className="mt-6 h-14 text-lg" aria-label="Tên" />
            </div>
          )}
          {step === 2 && (
            <div>
              <h2 className="font-display text-2xl font-bold">Bạn học để làm gì, {name}?</h2>
              <p className="mt-1 text-paragraph">Biết “học xong để làm gì” giúp bạn không bị khựng giữa chừng.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {GOALS.map((g) => (
                  <button key={g.v} onClick={() => setGoal(g.v)} className={option(goal === g.v)}>
                    <Icon name={g.icon} className="mt-0.5 h-5 w-5 text-headline" /> <span className="font-semibold text-headline">{g.v}</span>
                  </button>
                ))}
              </div>
              <Input value={GOALS.some((g) => g.v === goal) ? "" : goal} onChange={(e) => setGoal(e.target.value)} placeholder="Hoặc tự viết mục tiêu của bạn…" className="mt-3" aria-label="Mục tiêu khác" />
            </div>
          )}
          {step === 3 && (
            <div>
              <h2 className="font-display text-2xl font-bold">Bạn đang ở mức nào?</h2>
              <p className="mt-1 text-paragraph">Không có câu trả lời sai. Mất gốc là điểm xuất phát rất bình thường.</p>
              <div className="mt-6 space-y-3">
                {LEVELS.map((l) => (
                  <button key={l.v} onClick={() => setLevel(l.v)} className={option(level === l.v)}>
                    <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", level === l.v ? "border-stroke bg-accent" : "border-line")}>{level === l.v && <Check className="h-3 w-3" />}</span>
                    <span><span className="block font-semibold text-headline">{l.t}</span><span className="text-sm text-paragraph">{l.d}</span></span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {step === 4 && (
            <div>
              <h2 className="font-display text-2xl font-bold">Mỗi ngày bạn học được bao lâu?</h2>
              <p className="mt-1 text-paragraph">Chọn mức bạn chắc chắn làm được kể cả vào ngày mệt. Có thể đổi sau.</p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                {MINUTES.map((m) => (
                  <button key={m.v} onClick={() => setMinutes(m.v)} className={cn(option(minutes === m.v), "flex-col gap-0.5")}>
                    <span className="font-display text-2xl font-bold text-headline">{m.t}</span>
                    <span className="text-sm text-paragraph">{m.d}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {step === 5 && (
            <div>
              <h2 className="font-display text-2xl font-bold">Bạn đi theo lộ trình nào?</h2>
              <p className="mt-1 text-paragraph">Có thể đổi bất cứ lúc nào trong Lộ trình hoặc Cài đặt.</p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {ACTIVE_TRACKS.map((t) => (
                  <button key={t.id} onClick={() => { setTrack(t.id); setFocus([]); }} className={cn(option(track === t.id), "flex-col gap-1 p-3")} aria-pressed={track === t.id}>
                    <span className="font-semibold text-headline">{t.label}</span>
                    <span className="text-xs text-paragraph">{t.id === "ALL" ? "Nền tảng trước, xen kẽ đồ án Nova." : TRACKS[t.id].audience}</span>
                  </button>
                ))}
              </div>
              <h3 className="mt-6 font-display text-lg font-bold">Muốn ưu tiên mảng nào?</h3>
              <p className="mt-1 text-sm text-paragraph">Chọn tối đa 3. Bỏ trống nếu chưa chắc — Nova sẽ đề xuất.</p>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {modules.filter((m) => m.slug !== "tu-duy-hoc-lai" && (track === "ALL" || m.track === track)).map((m) => {
                  const on = focus.includes(m.slug);
                  return (
                    <button key={m.slug} onClick={() => toggleFocus(m.slug)} className={cn(option(on), "items-center p-3")} aria-pressed={on}>
                      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", on ? "bg-accent text-accent-ink" : "bg-secondary text-headline")}><Icon name={m.icon} className="h-5 w-5" /></span>
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-headline">{m.title}</span><span className="text-xs text-muted">{m.lessons} bài · {m.minutes} phút</span></span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {step === 6 && (
            <div>
              <h2 className="font-display text-2xl font-bold">Khi nào Nova nên nhắc bạn học?</h2>
              <p className="mt-1 text-paragraph">Chọn khung giờ bạn thường rảnh. Nova chỉ nhắc khi hôm nay bạn chưa học đủ.</p>
              <div className="mt-6 grid grid-cols-3 gap-2.5">
                {TIMES.map((t) => (
                  <button key={t} onClick={() => setTime(t)} className={cn(option(time === t), "justify-center font-display text-lg font-bold text-headline")}>{t}</button>
                ))}
              </div>
              <div className="mt-8 rounded-2xl border-2 border-stroke bg-secondary p-5">
                <p className="flex items-center gap-2 font-display font-bold text-headline"><Sparkles className="h-4 w-4" /> Lộ trình đề xuất cho {name || "bạn"}</p>
                <ol className="mt-3 space-y-2">
                  {plan.map((m, i) => (
                    <li key={m.slug} className="flex items-center gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink ring-2 ring-stroke">{i + 1}</span>
                      <span className="flex-1 font-medium text-headline">{m.title}</span>
                      <span className="text-muted">{m.lessons} bài</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-sm text-paragraph">
                  Với <b>{minutes} phút/ngày</b>, 5 ngày/tuần, bạn sẽ xong chặng này trong khoảng <b>{weeks} tuần</b> (đã tính thời gian ôn tập).
                  {level === "REFRESH" && " Với phần đã biết, bạn có thể làm thẳng bài kiểm tra trong trang module để qua nhanh."}
                </p>
                <p className="mt-2 text-sm font-semibold text-headline">Hôm nay chỉ cần hoàn thành bài đầu tiên — khoảng 7 phút.</p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between gap-3">
          {step > 0 ? <Button variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft /> Quay lại</Button> : <span />}
          {step < TOTAL - 1 ? (
            <Button size="lg" disabled={!canNext} onClick={() => setStep(step + 1)}>{step === 0 ? "Bắt đầu thiết lập" : "Tiếp tục"} <ArrowRight /></Button>
          ) : (
            <Button size="lg" disabled={saving} onClick={finish}>{saving ? "Đang tạo lộ trình…" : "Vào học ngay"} <ArrowRight /></Button>
          )}
        </div>
      </main>
    </div>
  );
}
