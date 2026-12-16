"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, CalendarDays, Check, ChevronDown, CircleHelp, Clock, Dices, FlaskConical, PlayCircle, RotateCcw, Swords, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Icon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/learning/status";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { formatMinutes } from "@/lib/dates";
import { useToast } from "@/components/toast";
import { BOSS_PASS } from "@/lib/path-logic";
import type { PathData, PathItem, PathStageView } from "@/features/path";

const GROUP_COLORS: Record<string, string> = {
  base: "bg-brand text-brand-ink",
  db: "bg-secondary text-headline",
  core: "bg-brand text-brand-ink",
  ops: "bg-peach-soft text-peach-ink",
  app: "bg-headline text-bg",
};

export function PathView({ data }: { data: PathData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState<string | null>(() => data.next?.stageCode ?? data.stages[0]?.code ?? null);
  const [oral, setOral] = useState<{ q: string; a: string; stage: string } | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const s = data.stats;

  const patch = async (body: object, msg: string) => {
    await api("/api/path", "PATCH", body);
    toast({ title: msg, tone: "success" });
    router.refresh();
  };

  const drawOral = () => {
    const pool = data.stages.flatMap((st) => st.oral.map(([q, a]) => ({ q, a, stage: `${st.code} · ${st.short}` })));
    if (!pool.length) return;
    setOral(pool[Math.floor(Math.random() * pool.length)]);
    setShowAnswer(false);
  };

  return (
    <div className="space-y-6">
      {/* Tổng quan */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-muted">Danh hiệu đồ án</p>
              <p className="font-display text-3xl font-bold text-headline">
                {s.level.name} <span className="text-base font-medium text-muted">· {s.xp} điểm đồ án</span>
              </p>
            </div>
            <p className="text-sm text-muted">
              {s.done}/{s.total} mục · {s.percent}%{s.level.next ? ` · còn ${s.level.next.min - s.xp} điểm lên ${s.level.next.name}` : " · danh hiệu cao nhất"}
            </p>
          </div>
          <Progress value={s.percent} size="lg" className="mt-3" label="Tiến độ lộ trình đồ án" />
          <p className="mt-2 text-xs text-muted">Điểm đồ án cộng từ các mục đã xong trong lộ trình này: bài và lab tính theo số phút, boss theo điểm riêng. XP và cấp độ chung nằm ở trang Phần thưởng.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Phạm vi:</span>
            {[
              { v: "db", l: "Database (V00–V07)" },
              { v: "all", l: "Toàn bộ + Spring Boot, Flutter" },
            ].map((o) => (
              <button
                key={o.v}
                onClick={() => o.v !== data.settings.scope && patch({ scope: o.v }, "Đã đổi phạm vi lộ trình")}
                className={cn("rounded-full border-2 px-3 py-1 font-semibold", data.settings.scope === o.v ? "border-stroke bg-brand text-brand-ink" : "border-line text-paragraph hover:border-stroke/50")}
              >
                {o.l}
              </button>
            ))}
            <span className="ml-2 text-muted">Hoàn thành trong</span>
            <select
              aria-label="Số ngày hoàn thành"
              value={data.settings.days}
              onChange={(e) => patch({ days: Number(e.target.value) }, "Đã cập nhật lịch")}
              className="h-8 rounded-lg border border-line bg-surface px-2 text-sm text-headline"
            >
              {[7, 14, 21, 30, 45, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} ngày
                </option>
              ))}
            </select>
          </div>
        </Card>

        <Card className="border border-line bg-brand-soft p-5">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <CalendarDays className="h-3.5 w-3.5" /> Ngày {data.plan.today}/{data.settings.days} · ~{formatMinutes(data.plan.budget)}/ngày
          </p>
          {data.todayItems.length ? (
            <ul className="mt-3 space-y-2">
              {data.todayItems.map((it) => (
                <li key={it.key} className="flex items-start gap-2 text-sm">
                  <ItemIcon item={it} />
                  {it.type === "lesson" ? (
                    <Link href={`/lessons/${it.slug}`} className="font-medium text-headline hover:underline">
                      {it.title}
                    </Link>
                  ) : (
                    <button onClick={() => setOpen(it.stageCode)} className="text-left font-medium text-headline hover:underline">
                      {it.title}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 font-display text-lg font-bold text-headline">Bạn đã hoàn thành toàn bộ lộ trình 🎉</p>
          )}
          {data.plan.overdue > 0 && <p className="mt-3 text-xs text-peach-ink">Đang trễ {data.plan.overdue} mục so với lịch — không sao, cứ làm tiếp từng bước.</p>}
          <button onClick={() => patch({ restart: true }, "Lịch bắt đầu lại từ hôm nay")} className="mt-3 flex items-center gap-1 text-xs text-muted hover:text-headline">
            <RotateCcw className="h-3 w-3" /> Xếp lại lịch từ hôm nay
          </button>
        </Card>
      </div>

      {/* Vấn đáp ngẫu nhiên */}
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <div className="flex-1">
          <p className="flex items-center gap-2 font-display font-semibold text-headline">
            <CircleHelp className="h-5 w-5" /> Luyện vấn đáp bảo vệ đồ án
          </p>
          {oral ? (
            <div className="mt-2">
              <p className="text-xs text-muted">{oral.stage}</p>
              <p className="font-medium text-headline">{oral.q}</p>
              {showAnswer ? <p className="mt-2 rounded-xl bg-secondary p-3 text-sm text-paragraph">{oral.a}</p> : <p className="mt-1 text-sm text-muted">Trả lời thành tiếng trong tối đa 1 phút rồi mới xem gợi ý.</p>}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted">Bốc một câu hỏi ngẫu nhiên từ các chặng đang theo.</p>
          )}
        </div>
        <div className="flex gap-2">
          {oral && !showAnswer && (
            <Button variant="outline" onClick={() => setShowAnswer(true)}>
              Xem gợi ý
            </Button>
          )}
          <Button variant="secondary" onClick={drawOral}>
            <Dices /> Bốc câu {oral ? "khác" : "ngẫu nhiên"}
          </Button>
        </div>
      </Card>

      {/* Các chặng */}
      <div className="space-y-3">
        {data.stages.map((st) => (
          <StageCard key={st.code} stage={st} open={open === st.code} onToggle={() => setOpen(open === st.code ? null : st.code)} />
        ))}
        {data.hiddenStages > 0 && <p className="text-center text-sm text-muted">Còn {data.hiddenStages} chặng Spring Boot / Flutter / tích hợp — chọn phạm vi “Toàn bộ” để hiện.</p>}
      </div>
    </div>
  );
}

function ItemIcon({ item }: { item: PathItem }) {
  if (item.done) return <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" strokeWidth={3} />;
  if (item.type === "boss") return <Swords className="mt-0.5 h-4 w-4 shrink-0 text-headline" />;
  if (item.type === "lab") return <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-headline" />;
  return <PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-headline" />;
}

function StageCard({ stage: st, open, onToggle }: { stage: PathStageView; open: boolean; onToggle: () => void }) {
  const pct = Math.round((st.done / st.items.length) * 100);
  const bossDone = st.items.find((i) => i.type === "boss")?.done;
  return (
    <Card className={cn("overflow-hidden", open && "border border-line")}>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-4 p-4 text-left sm:p-5">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", GROUP_COLORS[st.group] ?? GROUP_COLORS.base)}>
          <Icon name={st.icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-muted">{st.code}</span>
            <span className="font-display font-semibold text-headline">{st.title}</span>
            {st.hard && <Badge tone="warn">Khó</Badge>}
            {bossDone && (
              <Badge tone="yellow">
                <Award /> {st.boss.badge}
              </Badge>
            )}
          </div>
          <div className="mt-2 flex items-center gap-3">
            <Progress value={pct} size="sm" className="max-w-xs flex-1" label={`Tiến độ ${st.code}`} />
            <span className="text-xs text-muted">
              {st.done}/{st.items.length} · {formatMinutes(st.minutes)}
            </span>
          </div>
        </div>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-line p-4 sm:p-5">
          <div className="rounded-2xl bg-brand-soft p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Câu hỏi khởi động</p>
            <p className="mt-1 font-medium text-headline">{st.hook}</p>
          </div>
          <ol className="space-y-2">
            {st.items
              .filter((i) => i.type !== "boss")
              .map((it) => (it.type === "lesson" ? <LessonRow key={it.key} item={it} /> : <LabRow key={it.key} item={it} />))}
          </ol>
          <BossPanel stage={st} />
          {st.oral.length > 0 && (
            <div>
              <p className="mb-2 font-display font-semibold text-headline">Vấn đáp của chặng</p>
              <div className="space-y-2">
                {st.oral.map(([q, a]) => (
                  <details key={q} className="rounded-xl border border-line p-3 text-sm">
                    <summary className="cursor-pointer font-medium text-headline">{q}</summary>
                    <p className="mt-2 text-paragraph">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function LessonRow({ item }: { item: PathItem }) {
  return (
    <li className="flex flex-wrap items-start gap-3 rounded-xl border border-line p-3">
      <ItemIcon item={item} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/lessons/${item.slug}`} className="font-semibold text-headline hover:underline">
            {item.title}
          </Link>
          <Badge tone="outline">{item.label}</Badge>
          {item.skim && <Badge tone="mint">Đọc lướt</Badge>}
        </div>
        {item.note && <p className="mt-1 text-sm text-paragraph">{item.note}</p>}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted">
        <Clock className="h-3 w-3" /> {item.minutes}′ · ngày {item.day}
        {item.status && <StatusBadge status={item.status} />}
      </div>
    </li>
  );
}

function LabRow({ item }: { item: PathItem }) {
  const router = useRouter();
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState(item.userNote ?? "");
  const [busy, setBusy] = useState(false);

  const save = async (body: object, msg?: string) => {
    setBusy(true);
    try {
      await api("/api/path", "POST", { key: item.key, ...body });
      if (msg) toast({ title: msg, tone: "success" });
      router.refresh();
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-xl border-2 border-dashed border-line p-3">
      <button onClick={() => setExpanded((v) => !v)} className="flex w-full items-start gap-3 text-left">
        <ItemIcon item={item} />
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-headline">{item.title}</span> <Badge tone="teal">LAB</Badge>
          <p className="mt-1 text-sm text-paragraph">{item.goal}</p>
        </div>
        <span className="text-xs text-muted">
          {item.minutes}′ · ngày {item.day}
        </span>
      </button>
      {expanded && (
        <div className="mt-3 space-y-3 pl-7 text-sm">
          <ol className="list-decimal space-y-1 pl-5 text-paragraph">{item.how?.map((h) => <li key={h}>{h}</li>)}</ol>
          {item.code && <pre tabIndex={0} className="overflow-x-auto rounded-xl bg-code-bg p-3 font-mono text-xs leading-relaxed text-code-ink">{item.code}</pre>}
          {item.check && (
            <details className="rounded-xl bg-secondary p-3">
              <summary className="cursor-pointer font-medium text-headline">Gặp lỗi? Xem gợi ý kiểm tra</summary>
              <p className="mt-2 text-paragraph">{item.check}</p>
            </details>
          )}
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (item.userNote ?? "") && save({ note })} placeholder="Ghi lại kết quả lab, lỗi gặp phải… (tự lưu khi rời ô)" />
          <Button size="sm" variant={item.done ? "outline" : "primary"} disabled={busy} onClick={() => save({ done: !item.done, note }, item.done ? "Đã bỏ đánh dấu" : `Xong lab · +${item.xp} XP`)}>
            <Check /> {item.done ? "Bỏ đánh dấu xong" : "Đánh dấu đã làm xong"}
          </Button>
        </div>
      )}
    </li>
  );
}

function BossPanel({ stage }: { stage: PathStageView }) {
  const item = stage.items.find((i) => i.type === "boss")!;
  const router = useRouter();
  const { toast } = useToast();
  const [crit, setCrit] = useState<boolean[]>(item.crit ?? []);
  const [note, setNote] = useState(item.userNote ?? "");
  const need = Math.ceil(stage.boss.criteria.length * BOSS_PASS);
  const passed = crit.filter(Boolean).length >= need;

  const save = async (body: object, msg?: string) => {
    try {
      await api("/api/path", "POST", { key: item.key, ...body });
      if (msg) toast({ title: msg, tone: "success" });
      router.refresh();
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    }
  };

  const toggle = (i: number) => {
    const next = crit.map((v, j) => (j === i ? !v : v));
    setCrit(next);
    save({ crit: next });
  };

  return (
    <div className={cn("rounded-2xl border-2 p-4", item.done ? "border-stroke bg-brand-soft" : "border-stroke/40")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-display font-semibold text-headline">
          <Trophy className="h-5 w-5" /> Boss: {stage.boss.title}
        </p>
        <span className="text-xs text-muted">
          +{stage.boss.xp} XP · huy hiệu “{stage.boss.badge}”
        </span>
      </div>
      <p className="mt-1 text-sm text-paragraph">{stage.boss.description}</p>
      <div className="mt-3 space-y-1.5">
        {stage.boss.criteria.map((c, i) => (
          <button
            key={c}
            onClick={() => toggle(i)}
            aria-pressed={crit[i]}
            className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm", crit[i] ? "border-stroke bg-surface" : "border-line hover:border-stroke/50")}
          >
            <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2", crit[i] ? "border-stroke bg-brand text-brand-ink" : "border-line")}>
              {crit[i] && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
            <span className={crit[i] ? "text-headline" : "text-paragraph"}>{c}</span>
          </button>
        ))}
      </div>
      <Textarea className="mt-3" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (item.userNote ?? "") && save({ note })} placeholder="Ghi lại kết quả, link bản ghi âm/video, điểm cần sửa…" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={!item.done && !passed} variant={item.done ? "outline" : "primary"} onClick={() => save({ done: !item.done, crit }, item.done ? "Đã bỏ đánh dấu boss" : `Qua boss! Mở khóa “${stage.boss.badge}” 🏆`)}>
          <Trophy /> {item.done ? "Bỏ đánh dấu" : "Xác nhận qua boss"}
        </Button>
        {!item.done && (
          <span className="text-xs text-muted">
            Đạt {crit.filter(Boolean).length}/{stage.boss.criteria.length} tiêu chí · cần {need}
          </span>
        )}
        <Link href="/focus" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
          <Clock /> Bấm giờ trong phòng tập trung
        </Link>
      </div>
    </div>
  );
}
