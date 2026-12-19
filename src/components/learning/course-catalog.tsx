"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { EnrollButton } from "@/components/learning/enroll-button";
import { cn } from "@/lib/utils";
import { formatMinutes } from "@/lib/dates";
import { CATEGORY_META, courseCategory, type CourseCategory } from "@/lib/course-category";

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
  enrolled: boolean;
}

type Status = "all" | "enrolled" | "progress" | "new" | "done";
type Sort = "order" | "progress" | "short";

const STATUS_OPTS: { id: Status; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "enrolled", label: "Đã ghi danh" },
  { id: "progress", label: "Đang học" },
  { id: "new", label: "Chưa bắt đầu" },
  { id: "done", label: "Đã hoàn thành" },
];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
const progressOf = (m: CatalogModule): Exclude<Status, "all" | "enrolled"> => (m.percent === 100 ? "done" : m.done > 0 || m.inProgress ? "progress" : "new");

export function CourseCatalog({ modules, trackTitles }: { modules: CatalogModule[]; trackTitles: Record<string, string> }) {
  const [q, setQ] = useState("");
  const [track, setTrack] = useState<"ALL" | "FOUNDATION" | "NOVA">("ALL");
  const [category, setCategory] = useState<"ALL" | CourseCategory>("ALL");
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<Sort>("order");
  // Ghi danh đã được server xác nhận trong phiên này (ghi đè giá trị ban đầu từ server)
  const [enrolledNow, setEnrolledNow] = useState<Record<string, boolean>>({});
  const isEnrolled = (m: CatalogModule) => enrolledNow[m.slug] ?? m.enrolled;

  // Chỉ hiện danh mục thực sự có khóa học
  const categories = useMemo(() => {
    const present = new Set(modules.map((m) => courseCategory(m.slug)));
    return (Object.keys(CATEGORY_META) as CourseCategory[]).filter((c) => present.has(c));
  }, [modules]);

  const list = useMemo(() => {
    const nq = norm(q.trim());
    const out = modules.filter(
      (m) =>
        (track === "ALL" || m.track === track) &&
        (category === "ALL" || courseCategory(m.slug) === category) &&
        (status === "all" || (status === "enrolled" ? (enrolledNow[m.slug] ?? m.enrolled) : progressOf(m) === status)) &&
        (!nq || norm(`${m.title} ${m.description}`).includes(nq)),
    );
    // "order": giữ thứ tự lộ trình từ server (sort ổn định cho các tiêu chí khác)
    if (sort === "progress") out.sort((a, b) => b.percent - a.percent);
    else if (sort === "short") out.sort((a, b) => a.minutes - b.minutes);
    return out;
  }, [modules, q, track, category, status, sort, enrolledNow]);

  const filtered = q.trim() !== "" || track !== "ALL" || category !== "ALL" || status !== "all";
  const reset = () => {
    setQ("");
    setTrack("ALL");
    setCategory("ALL");
    setStatus("all");
  };
  const enrolledCount = modules.filter(isEnrolled).length;

  // Theo lộ trình + mọi lộ trình: chia nhóm có tiêu đề, người mới thấy ngay đâu là phần nền tảng, đâu là đồ án.
  // Các cách sắp xếp khác là một danh sách phẳng (nhóm sẽ phá thứ tự người dùng vừa chọn).
  const groups = useMemo(() => {
    if (sort !== "order" || track !== "ALL") return [{ key: "all", title: "", items: list }];
    return (["FOUNDATION", "NOVA"] as const)
      .map((t) => ({ key: t, title: trackTitles[t], items: list.filter((m) => m.track === t) }))
      .filter((g) => g.items.length > 0);
  }, [list, sort, track, trackTitles]);

  const renderCard = (m: CatalogModule, i: number, grouped: boolean) => {
    const cat = CATEGORY_META[courseCategory(m.slug)];
    const enrolled = isEnrolled(m);
    const cta = m.percent === 100 ? "Ôn lại" : m.done || m.inProgress ? "Học tiếp" : "Xem khóa học";
    return (
      <li key={m.slug} className="rise" style={{ "--i": i } as CSSProperties}>
        <article
          data-course={m.slug}
          className={cn(
            "lift flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border bg-surface shadow-[var(--shadow-card)]",
            enrolled ? "border-brand-strong" : "border-line",
          )}
        >
          {/* Phần trên: link tới trang khóa học (không chứa nút để tránh lồng phần tử tương tác) */}
          <Link href={`/modules/${m.slug}`} className="group flex flex-1 flex-col focus-visible:outline-offset-[-2px]">
            <span aria-hidden className={cn("h-1.5", cat.band)} />
            <span className="flex flex-1 flex-col p-5 pb-4">
              <span className="flex items-start justify-between gap-3">
                <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-[var(--dur-normal)] group-hover:scale-105", cat.tile)}>
                  <Icon name={m.icon} className="h-6 w-6" aria-hidden />
                </span>
                <span className="flex flex-wrap justify-end gap-1.5">
                  {m.prioritized && <Badge tone="yellow">Ưu tiên</Badge>}
                  {m.percent === 100 && <Badge tone="mint">Hoàn thành</Badge>}
                  <Badge tone="outline">{m.level}</Badge>
                </span>
              </span>
              <span className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">
                {cat.label}{grouped ? "" : ` · ${trackTitles[m.track]}`} · Module {m.order}
              </span>
              <span className="font-display text-lg font-bold leading-snug text-headline group-hover:underline">{m.title}</span>
              <span className="mt-1 line-clamp-3 flex-1 text-sm text-paragraph">{m.description}</span>
              <span className="mt-4 block">
                <span className="mb-1.5 flex justify-between text-xs">
                  <span className="text-muted">
                    {m.total} bài · {formatMinutes(m.minutes)}
                  </span>
                  <span className="font-bold tabular-nums text-headline">{m.percent}%</span>
                </span>
                <Progress value={m.percent} size="sm" label={`Tiến độ ${m.title}`} />
              </span>
              <span className="mt-3 flex items-center gap-1 text-sm font-semibold text-brand-ink">
                {cta} <ArrowRight className="h-4 w-4 transition-transform duration-[var(--dur-normal)] group-hover:translate-x-1" aria-hidden />
              </span>
            </span>
          </Link>
          {/* Phần dưới: ghi danh (nút thật, gọi API) */}
          <div className="flex min-h-14 items-center border-t border-line bg-surface-2/60 px-5 py-2.5">
            <EnrollButton
              key={`${m.slug}:${enrolled}`}
              slug={m.slug}
              title={m.title}
              enrolled={enrolled}
              size="sm"
              onChange={(v) => setEnrolledNow((s) => ({ ...s, [m.slug]: v }))}
            />
          </div>
        </article>
      </li>
    );
  };


  return (
    <div>
      <div className="mb-5 space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Tìm khóa học</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên hoặc mô tả…"
              className="h-10 w-full rounded-xl border border-line bg-surface-2 pl-10 pr-3 text-sm text-headline placeholder:text-muted focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-muted">
              <span className="sr-only">Lộ trình</span>
              <select value={track} onChange={(e) => setTrack(e.target.value as typeof track)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-headline focus:border-brand-ink focus:outline-none">
                <option value="ALL">Mọi lộ trình</option>
                <option value="FOUNDATION">{trackTitles.FOUNDATION}</option>
                <option value="NOVA">{trackTitles.NOVA}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              <span className="sr-only">Sắp xếp</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-headline focus:border-brand-ink focus:outline-none">
                <option value="order">Theo lộ trình</option>
                <option value="progress">Tiến độ cao trước</option>
                <option value="short">Ngắn trước</option>
              </select>
            </label>
          </div>
        </div>

        {/* Trạng thái và danh mục mỗi nhóm một hàng: không nhóm nào bị co/cắt chữ ở màn hình vừa */}
        <div className="flex flex-col gap-3">
          <div className="no-scrollbar flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1" role="group" aria-label="Lọc theo trạng thái">
            {STATUS_OPTS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={status === o.id}
                onClick={() => setStatus(o.id)}
                className={cn(
                  "press h-8 shrink-0 rounded-lg px-3 text-sm font-semibold transition-colors duration-[var(--dur-fast)]",
                  status === o.id ? "bg-surface text-brand-ink shadow-[var(--shadow-card)]" : "text-muted hover:text-headline",
                )}
              >
                {o.label}
                {o.id === "enrolled" && <span className="ml-1 tabular-nums text-muted">({enrolledCount})</span>}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo danh mục">
            {(["ALL", ...categories] as const).map((c) => {
              const on = category === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c)}
                  className={cn(
                    "press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors duration-[var(--dur-fast)]",
                    on ? "border-brand-ink bg-brand-soft text-brand-ink" : "border-line bg-surface text-paragraph hover:border-brand-strong",
                  )}
                >
                  {c !== "ALL" && <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", CATEGORY_META[c].band)} />}
                  {c === "ALL" ? "Mọi danh mục" : CATEGORY_META[c].label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mb-3 flex items-center gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {list.length} / {modules.length} khóa học
        </p>
        {filtered && (
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
            <X className="h-3.5 w-3.5" aria-hidden /> Xóa bộ lọc
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon="SearchX"
          title={status === "enrolled" && !q && category === "ALL" && track === "ALL" ? "Bạn chưa ghi danh khóa nào" : "Không có khóa học phù hợp"}
          description={status === "enrolled" && !q && category === "ALL" && track === "ALL" ? "Bấm “Ghi danh” trên một khóa, hoặc mở bài đầu tiên — khóa sẽ được ghi danh tự động." : "Thử bỏ bớt bộ lọc hoặc đổi từ khóa."}
        />
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={g.title ? `track-${g.key}` : undefined} data-track-group={g.key}>
              {g.title && (
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 id={`track-${g.key}`} className="font-display text-lg font-bold text-headline">
                    {g.title}
                  </h2>
                  <p className="text-sm tabular-nums text-muted">
                    {g.items.filter((m) => m.percent === 100).length}/{g.items.length} khóa hoàn thành · {g.items.reduce((n, m) => n + m.done, 0)}/
                    {g.items.reduce((n, m) => n + m.total, 0)} bài
                  </p>
                </div>
              )}
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{g.items.map((m, i) => renderCard(m, i, !!g.title))}</ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
