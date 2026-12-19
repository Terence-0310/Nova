"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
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
  /** Tên bài + chủ đề (tag) của các bài trong khóa: tìm theo bài, không chỉ theo tên khóa. */
  lessons: { title: string; tags: string }[];
}

type Status = "all" | "enrolled" | "progress" | "new" | "done";
type Sort = "order" | "progress" | "short";
type Duration = "ALL" | "short" | "medium" | "long";

const DURATIONS: { id: Exclude<Duration, "ALL">; label: string; test: (min: number) => boolean }[] = [
  { id: "short", label: "Dưới 1 giờ", test: (m) => m < 60 },
  { id: "medium", label: "1–3 giờ", test: (m) => m >= 60 && m <= 180 },
  { id: "long", label: "Trên 3 giờ", test: (m) => m > 180 },
];

/** Trạng thái bộ lọc: lưu ở URL (chia sẻ, tải lại) và sessionStorage (quay lại từ trang khóa/bài vẫn giữ). */
interface Filters { q: string; track: "ALL" | "FOUNDATION" | "NOVA"; category: "ALL" | CourseCategory; status: Status; sort: Sort; level: string; dur: Duration }
const DEFAULT_FILTERS: Filters = { q: "", track: "ALL", category: "ALL", status: "all", sort: "order", level: "ALL", dur: "ALL" };
const STORE_KEY = "nova:catalog-filters";
const FILTER_PARAMS: Record<keyof Filters, string> = { q: "q", track: "lo-trinh", category: "danh-muc", status: "trang-thai", sort: "sap-xep", level: "trinh-do", dur: "thoi-luong" };

function readFilters(search: string): Partial<Filters> | null {
  const sp = new URLSearchParams(search);
  const out: Partial<Filters> = {};
  for (const [k, p] of Object.entries(FILTER_PARAMS) as [keyof Filters, string][]) {
    const v = sp.get(p);
    if (v !== null) (out as Record<string, string>)[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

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
  const [f, setF] = useState<Filters>(DEFAULT_FILTERS);
  const { q, track, category, status, sort, level, dur } = f;
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }));
  const setQ = (v: string) => set("q", v);
  const setTrack = (v: Filters["track"]) => set("track", v);
  const setCategory = (v: Filters["category"]) => set("category", v);
  const setStatus = (v: Status) => set("status", v);
  const setSort = (v: Sort) => set("sort", v);

  // Khôi phục bộ lọc sau khi hydrate (URL ưu tiên, sau đó bộ lọc của phiên trước) rồi mới bắt đầu ghi lại
  const restored = useRef(false);
  useEffect(() => {
    let saved: Partial<Filters> | null = readFilters(location.search);
    if (!saved) {
      try {
        saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "null");
      } catch {}
    }
    if (saved) setF({ ...DEFAULT_FILTERS, ...saved });
    restored.current = true;
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    const u = new URL(location.href);
    for (const [k, p] of Object.entries(FILTER_PARAMS) as [keyof Filters, string][]) {
      if (f[k] !== DEFAULT_FILTERS[k] && String(f[k]).trim() !== "") u.searchParams.set(p, String(f[k]));
      else u.searchParams.delete(p);
    }
    history.replaceState(history.state, "", u);
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(f));
    } catch {}
  }, [f]);

  const levels = useMemo(() => [...new Set(modules.map((m) => m.level))], [modules]);
  // Ghi danh đã được server xác nhận trong phiên này (ghi đè giá trị ban đầu từ server)
  const [enrolledNow, setEnrolledNow] = useState<Record<string, boolean>>({});
  const isEnrolled = (m: CatalogModule) => enrolledNow[m.slug] ?? m.enrolled;

  // Chỉ hiện danh mục thực sự có khóa học
  const categories = useMemo(() => {
    const present = new Set(modules.map((m) => courseCategory(m.slug)));
    return (Object.keys(CATEGORY_META) as CourseCategory[]).filter((c) => present.has(c));
  }, [modules]);

  // Từ khóa khớp khi MỌI từ đều có trong tên/mô tả khóa hoặc tên/chủ đề một bài (không dấu, không phân biệt hoa thường)
  const words = useMemo(() => norm(q.trim()).split(/\s+/).filter(Boolean), [q]);
  const matchedLessons = useMemo(() => {
    const out: Record<string, string[]> = {};
    if (!words.length) return out;
    for (const m of modules) {
      const hits = m.lessons.filter((l) => {
        const hay = norm(`${l.title} ${l.tags}`);
        return words.every((w) => hay.includes(w));
      });
      if (hits.length) out[m.slug] = hits.map((l) => l.title);
    }
    return out;
  }, [modules, words]);
  const textMatch = (m: CatalogModule) => !words.length || words.every((w) => norm(`${m.title} ${m.description}`).includes(w)) || !!matchedLessons[m.slug];

  const list = useMemo(() => {
    const durTest = DURATIONS.find((d) => d.id === dur)?.test;
    const out = modules.filter(
      (m) =>
        (track === "ALL" || m.track === track) &&
        (category === "ALL" || courseCategory(m.slug) === category) &&
        (level === "ALL" || m.level === level) &&
        (!durTest || durTest(m.minutes)) &&
        (status === "all" || (status === "enrolled" ? (enrolledNow[m.slug] ?? m.enrolled) : progressOf(m) === status)) &&
        textMatch(m),
    );
    // "order": giữ thứ tự lộ trình từ server (sort ổn định cho các tiêu chí khác)
    if (sort === "progress") out.sort((a, b) => b.percent - a.percent);
    else if (sort === "short") out.sort((a, b) => a.minutes - b.minutes);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules, words, matchedLessons, track, category, level, dur, status, sort, enrolledNow]);

  const filtered = q.trim() !== "" || track !== "ALL" || category !== "ALL" || status !== "all" || level !== "ALL" || dur !== "ALL";
  const reset = () => setF((x) => ({ ...DEFAULT_FILTERS, sort: x.sort }));

  /** Vì sao danh sách trống: nêu đúng từ khóa và các bộ lọc đang dùng. */
  const reasons = [
    q.trim() && `từ khóa “${q.trim()}”`,
    track !== "ALL" && `lộ trình ${trackTitles[track]}`,
    level !== "ALL" && `trình độ ${level}`,
    dur !== "ALL" && `thời lượng ${DURATIONS.find((d) => d.id === dur)?.label.toLowerCase()}`,
    status !== "all" && `trạng thái “${STATUS_OPTS.find((o) => o.id === status)?.label}”`,
    category !== "ALL" && `danh mục ${CATEGORY_META[category].label}`,
  ].filter(Boolean) as string[];
  // Nếu chỉ riêng từ khóa đã khớp được khóa nào đó, nói rõ là bộ lọc đang loại chúng
  const matchesWithoutFilters = q.trim() ? modules.filter(textMatch).length : 0;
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
              {matchedLessons[m.slug] && (
                <span className="mt-2 block text-xs text-paragraph">
                  <b className="text-headline">Có bài:</b> {matchedLessons[m.slug].slice(0, 2).join(" · ")}
                  {matchedLessons[m.slug].length > 2 && ` · +${matchedLessons[m.slug].length - 2}`}
                </span>
              )}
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
              placeholder="Tìm khóa, bài hoặc chủ đề (gõ không dấu cũng được)…"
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
              <span className="sr-only">Trình độ</span>
              <select value={level} onChange={(e) => set("level", e.target.value)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-headline focus:border-brand-ink focus:outline-none">
                <option value="ALL">Mọi trình độ</option>
                {levels.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              <span className="sr-only">Thời lượng</span>
              <select value={dur} onChange={(e) => set("dur", e.target.value as Duration)} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-headline focus:border-brand-ink focus:outline-none">
                <option value="ALL">Mọi thời lượng</option>
                {DURATIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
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
        status === "enrolled" && reasons.length === 1 ? (
          <EmptyState icon="SearchX" title="Bạn chưa ghi danh khóa nào" description="Bấm “Ghi danh” trên một khóa, hoặc mở bài đầu tiên — khóa sẽ được ghi danh tự động." />
        ) : (
          <EmptyState
            icon="SearchX"
            title="Không có khóa học phù hợp"
            description={
              q.trim() && matchesWithoutFilters > 0
                ? `Có ${matchesWithoutFilters} khóa khớp từ khóa “${q.trim()}” nhưng bị bộ lọc loại ra (${reasons.slice(1).join(", ")}).`
                : `Không khóa hay bài nào khớp ${reasons.join(", ")}. Thử từ ngắn hơn, ví dụ “bien”, “sql”, “react”.`
            }
            action={
              <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                <X className="h-3.5 w-3.5" aria-hidden /> Xóa bộ lọc
              </button>
            }
          />
        )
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
