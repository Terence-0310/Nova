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

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const todayTotal = todayMinutes + Math.floor(studied / 60);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">Phòng tập trung</p>
        <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{phase === "focus" ? "Một việc. Một lúc. Không vội." : "Nghỉ ngắn — mắt rời màn hình nhé"}</h1>
      </div>

      <Card className={cn("flex flex-col items-center p-8", phase === "break" && "bg-secondary")}>
        <ProgressRing value={((total - left) / total) * 100} size={240} stroke={14}>
          <div className="text-center">
            <p className="font-display text-6xl font-bold tabular-nums text-headline">{mm}:{ss}</p>
            <p className="mt-1 flex items-center justify-center gap-1 text-sm text-muted">{phase === "focus" ? <><Target className="h-4 w-4" /> Tập trung</> : <><Coffee className="h-4 w-4" /> Nghỉ</>}</p>
          </div>
        </ProgressRing>
        <div className="mt-6 flex gap-3">
          <Button size="lg" onClick={() => setRunning((r) => !r)} className="min-w-36">
            {running ? <><Pause /> Tạm dừng</> : <><Play /> {left === total ? "Bắt đầu" : "Tiếp tục"}</>}
          </Button>
          <Button size="lg" variant="outline" onClick={reset} aria-label="Đặt lại"><RotateCcw /></Button>
        </div>
        <p className="mt-4 text-sm text-muted">
          Hôm nay: {rounds} phiên hoàn thành · {todayTotal}/{goal} phút học
        </p>
        <Progress value={(todayTotal / goal) * 100} size="sm" className="mt-2 max-w-xs" />
      </Card>

      {lesson ? (
        <Card className="border border-line p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Bài bạn đang học</p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <p className="text-sm text-muted">{lesson.module}</p>
              <p className="font-display text-lg font-bold text-headline">{lesson.title}</p>
              <p className="text-sm text-paragraph">
                Đang ở bước <b>{lesson.sectionLabel}</b> · đã xong {lesson.progress}%
              </p>
              <Progress value={lesson.progress} size="sm" className="mt-2 max-w-sm" label="Tiến độ bài đang học" />
            </div>
            <Link href={`/lessons/${lesson.slug}`} className={buttonVariants({})} onClick={() => localStorage.setItem("nova:focus", "1")}>
              Học trong chế độ tập trung <ArrowRight />
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="p-5 text-center text-paragraph">Bạn đã hoàn thành lộ trình hiện có. Hãy dùng phiên này để <Link href="/review" className="underline">ôn flashcards</Link>.</Card>
      )}

      <div className="grid gap-3 text-sm sm:grid-cols-3">
        {["Úp điện thoại xuống hoặc để sang phòng khác", "Chỉ mở đúng 1 tab: bài đang học", "Hết giờ thì nghỉ thật — không lướt mạng xã hội"].map((t, i) => (
          <div key={t} className="rounded-xl bg-secondary p-3 text-paragraph"><b className="text-headline">{i + 1}.</b> {t}</div>
        ))}
      </div>
    </div>
  );
}
