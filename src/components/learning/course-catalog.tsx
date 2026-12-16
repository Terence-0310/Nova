"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { formatMinutes } from "@/lib/dates";

export interface CatalogModule {
  slug: string;
  title: string;
  description: string;
  icon: string;
  level: string;
  track: "FOUNDATION" | "NOVA";
  order: number;
  total: number;
  done: number;
  percent: number;
  minutes: number;
  inProgress: boolean;
  prioritized: boolean;
}

/** Bản sắc pastel xoay vòng theo thứ tự module — chỉ để nhận diện, không mang ý nghĩa trạng thái. */
const IDENTITY = [
  { tile: "bg-lavender-soft text-lavender-ink", band: "bg-lavender" },
  { tile: "bg-peach-soft text-peach-ink", band: "bg-peach" },
  { tile: "bg-pink-soft text-pink-ink", band: "bg-pink" },
  { tile: "bg-mint-soft text-mint-ink", band: "bg-mint" },
];

type Status = "all" | "progress" | "new" | "done";
type Sort = "order" | "progress" | "short";

const STATUS_OPTS: { id: Status; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "progress", label: "Đang học" },
  { id: "new", label: "Chưa bắt đầu" },
  { id: "done", label: "Đã hoàn thành" },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function CourseCatalog({ modules, trackTitles }: { modules: CatalogModule[]; trackTitles: Record<string, string> }) {
  const [q, setQ] = useState("");
  const [track, setTrack] = useState<"ALL" | "FOUNDATION" | "NOVA">("ALL");
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<Sort>("order");

  const list = useMemo(() => {
    const nq = norm(q.trim());
    const st = (m: CatalogModule): Status => (m.percent === 100 ? "done" : m.done > 0 || m.inProgress ? "progress" : "new");
    const out = modules.filter((m) => (track === "ALL" || m.track === track) && (status === "all" || st(m) === status) && (!nq || norm(`${m.title} ${m.description}`).includes(nq)));
    // "order": giữ thứ tự lộ trình từ server (sort ổn định cho các tiêu chí khác)
    if (sort === "progress") out.sort((a, b) => b.percent - a.percent);
    else if (sort === "short") out.sort((a, b) => a.minutes - b.minutes);
    return out;
  }, [modules, q, track, status, sort]);

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3 sm:p-4 lg:flex-row lg:items-center">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Tìm khóa học</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên hoặc mô tả…"
            className="h-10 w-full rounded-xl border border-line bg-surface-2 pl-10 pr-3 text-sm text-headline placeholder:text-muted focus:border-lavender-ink focus:outline-none focus:ring-2 focus:ring-lavender"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1" role="group" aria-label="Lọc theo trạng thái">
            {STATUS_OPTS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={status === o.id}
                onClick={() => setStatus(o.id)}
                className={cn("h-8 shrink-0 rounded-lg px-3 text-sm font-semibold", status === o.id ? "bg-surface text-lavender-ink shadow-[var(--shadow-card)]" : "text-muted hover:text-headline")}
              >
                {o.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-muted">
            <span className="sr-only">Lộ trình</span>
            <select value={track} onChange={(e) => setTrack(e.target.value as typeof track)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-headline focus:border-lavender-ink focus:outline-none">
              <option value="ALL">Mọi lộ trình</option>
              <option value="FOUNDATION">{trackTitles.FOUNDATION}</option>
              <option value="NOVA">{trackTitles.NOVA}</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-muted">
            <span className="sr-only">Sắp xếp</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-headline focus:border-lavender-ink focus:outline-none">
              <option value="order">Theo lộ trình</option>
              <option value="progress">Tiến độ cao trước</option>
              <option value="short">Ngắn trước</option>
            </select>
          </label>
        </div>
      </div>

      <p className="mb-3 text-sm text-muted" aria-live="polite">
        {list.length} / {modules.length} khóa học
      </p>

      {list.length === 0 ? (
        <EmptyState icon="SearchX" title="Không có khóa học phù hợp" description="Thử bỏ bớt bộ lọc hoặc đổi từ khóa." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((m) => {
            const id = IDENTITY[(m.order - 1 + IDENTITY.length) % IDENTITY.length];
            const cta = m.percent === 100 ? "Ôn lại" : m.done || m.inProgress ? "Học tiếp" : "Khám phá";
            return (
              <li key={m.slug}>
                <Link
                  href={`/modules/${m.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-lavender hover:shadow-[var(--shadow-pop)]"
                >
                  <span aria-hidden className={cn("h-1.5", id.band)} />
                  <span className="flex flex-1 flex-col p-5">
                    <span className="flex items-start justify-between gap-3">
                      <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl", id.tile)}>
                        <Icon name={m.icon} className="h-6 w-6" aria-hidden />
                      </span>
                      <span className="flex flex-wrap justify-end gap-1.5">
                        {m.prioritized && <Badge tone="yellow">Ưu tiên</Badge>}
                        {m.percent === 100 && <Badge tone="mint">Hoàn thành</Badge>}
                        <Badge tone="outline">{m.level}</Badge>
                      </span>
                    </span>
                    <span className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">
                      {trackTitles[m.track]} · Module {m.order}
                    </span>
                    <span className="font-display text-lg font-bold leading-snug text-headline">{m.title}</span>
                    <span className="mt-1 line-clamp-3 flex-1 text-sm text-paragraph">{m.description}</span>
                    <span className="mt-4 block">
                      <span className="mb-1.5 flex justify-between text-xs">
                        <span className="text-muted">
                          {m.total} bài · {formatMinutes(m.minutes)}
                        </span>
                        <span className="font-bold tabular-nums text-headline">{m.percent}%</span>
                      </span>
                      <Progress value={m.percent} size="sm" />
                    </span>
                    <span className="mt-4 flex items-center gap-1 text-sm font-semibold text-lavender-ink">
                      {cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
