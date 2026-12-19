"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Coffee, Pause, Play, RotateCcw, Target } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress, ProgressRing } from "@/components/ui/progress";
import { useClockSeconds, useStudyTimer } from "@/components/learning/use-study-timer";
import { useToast } from "@/components/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface L { slug: string; title: string; module: string; section: number; maxSection: number; estMinutes: number; sectionLabel: string; progress: number }

export function FocusRoom({ lesson, pomodoro, breakMin, todayMinutes, goal }: { lesson: L | null; pomodoro: number; breakMin: number; todayMinutes: number; goal: number }) {
  const [phase, setPhase] = useState<"focus" | "break">("focus");
  const [left, setLeft] = useState(pomodoro * 60);
  const [running, setRunning] = useState(false);
  const [rounds, setRounds] = useState(0);
  const { toast } = useToast();
  const total = (phase === "focus" ? pomodoro : breakMin) * 60;
  const endAt = useRef<number | null>(null);
  const studied = useClockSeconds(useStudyTimer("FOCUS", undefined, running && phase === "focus"));

  useEffect(() => {
    if (!running) return;
    endAt.current = Date.now() + left * 1000;
    const id = setInterval(() => {
      const remain = Math.max(0, Math.round(((endAt.current ?? 0) - Date.now()) / 1000));
      setLeft(remain);
      if (remain === 0) {
        clearInterval(id);
        setRunning(false);
        if (phase === "focus") {
          setRounds((r) => r + 1);
          api("/api/focus", "POST", { minutes: pomodoro }).catch(() => undefined);
          toast({ title: "Xong một phiên tập trung! 🍅", body: `Nghỉ ${breakMin} phút nhé — đứng dậy, uống nước, đừng mở mạng xã hội 😉`, tone: "celebrate" });
          if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Nova Academy", { body: "Hết phiên tập trung — nghỉ ngơi một chút nhé!" });
          setPhase("break");
          setLeft(breakMin * 60);
        } else {
          toast({ title: "Hết giờ nghỉ", body: "Sẵn sàng cho phiên tiếp theo chưa?", tone: "info" });
          setPhase("focus");
          setLeft(pomodoro * 60);
        }
      }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase]);

  useEffect(() => {
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    document.title = running ? `${mm}:${ss} · ${phase === "focus" ? "Tập trung" : "Nghỉ"}` : "Phòng tập trung · Nova Academy";
  }, [left, running, phase]);

  const reset = () => {
    setRunning(false);
    setLeft((phase === "focus" ? pomodoro : breakMin) * 60);
  };
  /** Chuyển tay giữa Tập trung và Nghỉ (vd. bỏ qua giờ nghỉ): dừng đồng hồ, đặt lại thời lượng của pha mới. */
  const switchTo = (p: "focus" | "break") => {
    if (p === phase) return;
    setRunning(false);
    setPhase(p);
    setLeft((p === "focus" ? pomodoro : breakMin) * 60);
  };

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const todayTotal = todayMinutes + Math.floor(studied / 60);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-2xl font-bold text-headline sm:text-3xl">Phòng tập trung</h1>

      <Card className={cn("flex flex-col items-center p-6 transition-colors sm:p-8", phase === "break" && "bg-secondary")}>
        {/* Pha hiện tại — bấm để chuyển (bỏ qua giờ nghỉ hoặc nghỉ sớm) */}
        <div role="tablist" aria-label="Pha" className="inline-flex rounded-xl bg-surface-2 p-1">
          {(["focus", "break"] as const).map((p) => (
            <button key={p} type="button" role="tab" aria-selected={phase === p} onClick={() => switchTo(p)}
              className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors sm:px-4", phase === p ? "bg-surface text-headline shadow-sm" : "text-muted hover:text-headline")}>
              {p === "focus" ? <Target className="h-4 w-4" aria-hidden /> : <Coffee className="h-4 w-4" aria-hidden />}
              {p === "focus" ? "Tập trung" : "Nghỉ"} <span className="font-normal tabular-nums text-muted">{p === "focus" ? pomodoro : breakMin} phút</span>
            </button>
          ))}
        </div>

        <ProgressRing value={((total - left) / total) * 100} size={220} stroke={12} className="mt-6" color={phase === "break" ? "var(--state-completed)" : undefined}>
          <p className="font-display text-6xl font-bold tabular-nums text-headline" aria-live="off" data-testid="focus-timer">{mm}:{ss}</p>
        </ProgressRing>

        <div className="mt-6 flex items-center gap-3">
          <Button size="lg" onClick={() => setRunning((r) => !r)} className="min-w-36">
            {running ? <><Pause /> Tạm dừng</> : <><Play /> {left === total ? "Bắt đầu" : "Tiếp tục"}</>}
          </Button>
          <Button size="lg" variant="outline" onClick={reset} aria-label="Đặt lại" title="Đặt lại"><RotateCcw /></Button>
        </div>

        {/* Hôm nay: một dòng + thanh tiến độ */}
        <div className="mt-6 w-full max-w-xs">
          <div className="flex items-baseline justify-between text-xs text-paragraph tabular-nums">
            <span>Hôm nay · {rounds} phiên</span>
            <span><b className="font-semibold text-headline">{todayTotal}</b>/{goal} phút</span>
          </div>
          <Progress value={(todayTotal / goal) * 100} size="sm" className="mt-1.5" label="Phút học hôm nay so với mục tiêu" />
        </div>
      </Card>

      {lesson ? (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <p className="truncate text-xs text-muted">{lesson.module}</p>
            <p className="truncate font-display text-base font-bold text-headline">{lesson.title}</p>
            <p className="mt-0.5 text-xs text-paragraph">
              Bước <b className="font-semibold text-headline">{lesson.sectionLabel}</b> · {lesson.progress}%
            </p>
          </div>
          <Link href={`/lessons/${lesson.slug}`} className={buttonVariants({ variant: "secondary" })} onClick={() => localStorage.setItem("nova:focus", "1")}>
            Mở bài <ArrowRight />
          </Link>
        </Card>
      ) : (
        <Card className="p-4 text-center text-sm text-paragraph">
          Bạn đã học hết lộ trình. Dùng phiên này để <Link href="/review" className="font-semibold text-brand-ink hover:underline">ôn flashcards</Link>.
        </Card>
      )}
    </div>
  );
}
