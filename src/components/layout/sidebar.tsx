"use client";

import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Flame, Search } from "lucide-react";
import { LogoBadge } from "@/components/brand/logo";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, isTopActive, type NavBadge, type NavItem } from "@/lib/nav";

/**
 * Báo cho khung trang hiện tên (tooltip) hoặc menu nhỏ các trang con (flyout) cạnh một icon của rail.
 * `label = null` → ẩn.
 */
export type ShowTip = (label: string | null, el?: HTMLElement, items?: NavItem[]) => void;

/** Chọn mục đầu tiên trong flyout đang mở (phím → trên icon nhóm). */
export const FLYOUT_SELECTOR = "[data-nav-flyout]";

interface Props {
  items: NavItem[];
  actions: NavItem[];
  /** Cài đặt: ở chân thanh bên, cạnh hồ sơ. */
  settings: NavItem;
  current: string | null;
  badges: Record<NavBadge, number>;
  /** rail: thanh icon cố định trên desktop; drawer: menu đầy đủ trên di động/tablet. */
  variant: "rail" | "drawer";
  onSearch: (q: string) => void;
  onTip?: ShowTip;
  profile: { name: string; level: number; xp: number; streak: number; studiedToday: boolean };
}

/** Thời gian (ms) sau khi đổi route mà capsule còn được animate; sau đó đo lại thì bám ngay. */
const SLIDE_WINDOW = 400;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  animate: boolean;
}

/**
 * Đo vị trí mục `[data-nav-active]` trong `root`.
 * Animate chỉ trong SLIDE_WINDOW sau khi `activeKey` đổi (đổi route). ResizeObserver bắn ngay khi
 * observe và khi layout đổi (mở menu con, đổi cỡ) — những lần đó capsule bám ngay, không trễ.
 */
function useIndicator(rootRef: React.RefObject<HTMLDivElement | null>, activeKey: string | null) {
  const [box, setBox] = useState<Box | null>(null);
  const slideUntil = useRef(0);
  const lastKey = useRef<string | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (lastKey.current !== null && lastKey.current !== activeKey) slideUntil.current = performance.now() + SLIDE_WINDOW;
    lastKey.current = activeKey;

    const measure = () => {
      const el = root.querySelector<HTMLElement>("[data-nav-active]");
      if (!el) {
        setBox(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const c = root.getBoundingClientRect();
      setBox({ x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height, animate: performance.now() < slideUntil.current });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [rootRef, activeKey]);

  return box;
}

export function Sidebar({ items, actions, settings, current, badges, variant, onSearch, onTip, profile }: Props) {
  const rail = variant === "rail";
  const rootRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");

  const activeTop = items.find((i) => isTopActive(i, current)) ?? null;
  // Key của capsule: mục chính đang active (đổi giữa các mục con cùng nhóm thì capsule không chạy)
  const box = useIndicator(rootRef, activeTop?.label ?? null);

  // Drawer: nhóm chứa trang hiện tại luôn mở; người dùng tự mở/đóng nhóm khác
  const [open, setOpen] = useState<Set<string>>(() => new Set(activeTop?.children ? [activeTop.label] : []));
  useEffect(() => {
    if (activeTop?.children) setOpen((s) => (s.has(activeTop.label) ? s : new Set(s).add(activeTop.label)));
  }, [activeTop]);
  const toggle = (label: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(label)) n.delete(label);
      else n.add(label);
      return n;
    });

  /** Rê chuột / focus vào icon → hiện tên (hoặc menu trang con nếu là nhóm). */
  const tip = (label: string, children?: NavItem[]) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => onTip?.(label, e.currentTarget, children),
    onFocus: (e: React.FocusEvent<HTMLElement>) => onTip?.(label, e.currentTarget, children),
    onMouseLeave: () => onTip?.(null),
    onBlur: () => onTip?.(null),
  });

  const count = (it: NavItem) => (it.badge ? badges[it.badge] : 0);
  /** Lớp chung cho viên mục chính; nền trắng riêng chỉ khi capsule chưa đo xong (SSR, chưa có JS). */
  const pill = (active: boolean) =>
    cn(
      "relative flex h-11 min-w-0 items-center rounded-full text-sm transition-colors duration-[var(--dur-fast)]",
      rail ? "mx-auto w-11 justify-center" : "gap-3 pl-3.5 pr-3",
      active
        ? cn("font-bold text-headline", !box && "bg-surface")
        : rail
          ? "font-semibold text-paragraph hover:bg-surface/70 hover:text-headline"
          : "border border-sidebar-item-border bg-sidebar-item font-semibold text-headline hover:bg-surface/70",
    );

  const renderTop = (it: NavItem) => {
    const active = isTopActive(it, current);
    const n = it.children ? it.children.reduce((s, c) => s + count(c), 0) : count(it);
    const label = n > 0 ? `${it.label} (${n})` : it.label;

    // Rail: mọi mục chính là một link icon. Nhóm dẫn tới mục con đầu tiên; rê vào (hoặc phím →) thấy menu trang con.
    if (rail) {
      return (
        <li key={it.label}>
          <Link
            href={it.href}
            aria-label={label}
            aria-current={current === it.href ? "page" : undefined}
            aria-keyshortcuts={it.children ? "ArrowRight" : undefined}
            data-nav-active={active || undefined}
            className={pill(active)}
            onKeyDown={
              it.children
                ? (e) => {
                    if (e.key !== "ArrowRight") return;
                    e.preventDefault();
                    // Menu có thể đã đóng (Esc) → mở lại rồi đưa focus vào mục đầu sau khi render
                    onTip?.(it.label, e.currentTarget, it.children);
                    requestAnimationFrame(() => document.querySelector<HTMLElement>(`${FLYOUT_SELECTOR} a`)?.focus());
                  }
                : undefined
            }
            {...tip(it.label, it.children)}
          >
            <Icon name={it.icon} className="h-5 w-5 shrink-0" strokeWidth={active ? 2.4 : 2} aria-hidden />
            {n > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-peach-ink" />}
          </Link>
        </li>
      );
    }

    if (!it.children) {
      return (
        <li key={it.label}>
          <Link href={it.href} aria-current={active ? "page" : undefined} data-nav-active={active || undefined} className={pill(active)}>
            <Icon name={it.icon} className="h-5 w-5 shrink-0" strokeWidth={active ? 2.4 : 2} aria-hidden />
            <span className="min-w-0 flex-1 truncate whitespace-nowrap">{it.label}</span>
            {n > 0 && <span className="shrink-0 rounded-full bg-peach px-2 py-0.5 text-[11px] font-bold tabular-nums text-peach-ink">{n}</span>}
          </Link>
        </li>
      );
    }

    const isOpen = open.has(it.label);
    const panelId = `nav-${variant}-${it.href.slice(1) || "root"}`;
    return (
      <li key={it.label}>
        <button type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggle(it.label)} data-nav-active={active || undefined} className={cn(pill(active), "w-full text-left")}>
          <Icon name={it.icon} className="h-5 w-5 shrink-0" strokeWidth={active ? 2.4 : 2} aria-hidden />
          <span className="min-w-0 flex-1 truncate whitespace-nowrap">{it.label}</span>
          {n > 0 && !isOpen && <span className="shrink-0 rounded-full bg-peach px-2 py-0.5 text-[11px] font-bold tabular-nums text-peach-ink">{n}</span>}
          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform duration-[var(--dur-interaction)] ease-[var(--ease-soft)]", isOpen && "rotate-180")} aria-hidden />
        </button>
        {/* Accordion: grid 0fr ↔ 1fr; khi đóng `inert` + visibility:hidden (đổi ở cuối transition) → mục ẩn không nhận focus/click, không bị đọc */}
        <div id={panelId} inert={!isOpen} className={cn("grid transition-[grid-template-rows,visibility] duration-[var(--dur-layout)] ease-[var(--ease-soft)]", isOpen ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]")}>
          <ul className="min-h-0 space-y-1 overflow-hidden pl-4">
            {it.children.map((c) => {
              const on = current === c.href;
              const k = count(c);
              return (
                <li key={c.href} className="first:pt-1.5">
                  <Link href={c.href} aria-current={on ? "page" : undefined} className={cn("flex h-9 min-w-0 items-center gap-2.5 rounded-full px-3 text-[13px]", on ? "bg-surface font-bold text-headline shadow-[var(--shadow-card)]" : "font-medium text-paragraph hover:bg-surface/60 hover:text-headline")}>
                    <Icon name={c.icon} className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 truncate whitespace-nowrap">{c.label}</span>
                    {k > 0 && <span className="shrink-0 rounded-full bg-peach px-1.5 text-[11px] font-bold tabular-nums text-peach-ink">{k}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </li>
    );
  };

  const renderAction = (it: NavItem) => {
    const active = current === it.href;
    const n = count(it);
    const label = n > 0 ? `${it.label} (${n})` : it.label;
    if (!rail) {
      return (
        <li key={it.href}>
          <Link href={it.href} aria-current={active ? "page" : undefined} className={cn("flex h-11 items-center gap-3 rounded-full px-3.5 text-sm", active ? "bg-surface font-bold text-headline" : "font-semibold text-headline hover:bg-surface/70")}>
            <Icon name={it.icon} className="h-5 w-5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            {n > 0 && <span className="shrink-0 rounded-full bg-peach px-2 py-0.5 text-[11px] font-bold tabular-nums text-peach-ink">{n}</span>}
          </Link>
        </li>
      );
    }
    return (
      <li key={it.href}>
        <Link
          href={it.href}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex h-10 w-10 items-center justify-center rounded-[14px] transition-colors duration-[var(--dur-fast)]",
            active ? "bg-primary text-primary-ink" : "text-paragraph hover:bg-surface/70 hover:text-headline",
          )}
          {...tip(it.label)}
        >
          <Icon name={it.icon} className="h-[18px] w-[18px]" aria-hidden />
          {n > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-peach-ink ring-2 ring-surface" />}
        </Link>
      </li>
    );
  };

  const settingsActive = current === settings.href;
  const avatar = (
    <span aria-hidden className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface font-display text-sm font-bold text-headline">
      {profile.name.slice(0, 1).toUpperCase()}
      {/* Rail: chuỗi ngày học gắn dưới avatar (viền cam = hôm nay chưa học) */}
      {rail && profile.streak > 0 && (
        <span className={cn("absolute -bottom-1.5 left-1/2 flex -translate-x-1/2 items-center gap-px rounded-full px-1 text-[10px] font-bold leading-4 tabular-nums", profile.studiedToday ? "bg-peach text-peach-ink" : "border border-peach bg-surface text-peach-ink")}>
          <Flame className="h-2.5 w-2.5" aria-hidden />
          {profile.streak}
        </span>
      )}
    </span>
  );
  const profileLabel = `${profile.name} · Cấp ${profile.level} · ${profile.xp} XP${profile.streak > 0 ? ` · chuỗi ${profile.streak} ngày` : ""}`;

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {/* Thương hiệu: rail chỉ có logo (dẫn về Tổng quan) */}
      <div className={cn("flex shrink-0 items-center gap-2 pt-4", rail ? "justify-center px-0" : "pl-3.5 pr-3")}>
        <Link href="/" aria-label={rail ? "NOVA Academy – Tổng quan" : undefined} className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-full", rail && "justify-center")} {...(rail ? tip("Tổng quan") : {})}>
          <LogoBadge className="rounded-full" />
          {!rail && (
            <span className="min-w-0 whitespace-nowrap">
              <span className="block truncate font-display text-[14px] font-extrabold text-headline">NOVA Academy</span>
              <span className="block truncate text-xs text-paragraph">Không gian học tập</span>
            </span>
          )}
        </Link>
      </div>

      {/* Tìm kiếm */}
      <div className={cn("shrink-0 pt-3", rail ? "px-0" : "pl-3 pr-3")}>
        {rail ? (
          <Link href="/search" aria-label="Tìm kiếm" className="mx-auto flex h-10 w-11 items-center justify-center rounded-full text-paragraph hover:bg-surface/70 hover:text-headline" {...tip("Tìm kiếm")}>
            <Search className="h-4 w-4" aria-hidden />
          </Link>
        ) : (
          <form
            role="search"
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) onSearch(q.trim());
            }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-paragraph" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              type="search"
              placeholder="Tìm kiếm…"
              aria-label="Tìm nhanh"
              className="h-10 w-full min-w-0 rounded-full border border-sidebar-item-border bg-sidebar-item pl-10 pr-3 text-sm text-headline placeholder:text-paragraph focus:bg-surface focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </form>
        )}
      </div>

      {/* Điều hướng chính theo nhóm; capsule dùng chung nằm dưới các mục */}
      <nav aria-label={rail ? "Điều hướng chính" : "Điều hướng đầy đủ"} className="nav-scroll relative mt-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3">
        <div ref={rootRef} className={cn("relative py-1", rail ? "flex min-h-full flex-col px-0" : "pl-3 pr-3")}>
          {box && (
            <span
              aria-hidden
              data-nav-indicator
              className="pointer-events-none absolute left-0 top-0 rounded-full bg-surface shadow-[var(--shadow-card)]"
              style={{
                width: box.w,
                height: box.h,
                transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
                transition: box.animate ? "transform var(--dur-sidebar) var(--ease-soft)" : "none",
              }}
            >
              {/* Rail: vạch màu ở mép trái thanh, đánh dấu mục đang mở */}
              {rail && <span data-nav-accent className="absolute top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-ink" style={{ left: -box.x }} />}
            </span>
          )}
          {NAV_GROUPS.map((g, gi) => {
            const groupItems = items.filter((i) => (i.group ?? "learn") === g.id);
            if (!groupItems.length) return null;
            return (
              <Fragment key={g.id}>
                {rail ? (
                  gi > 0 && <div aria-hidden className="mx-auto my-2.5 h-px w-7 shrink-0 bg-sidebar-item-border" />
                ) : (
                  <p className={cn("px-3.5 pb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-paragraph/75", gi > 0 ? "pt-4" : "pt-0.5")}>{g.label}</p>
                )}
                <ul aria-label={g.label} className="space-y-1.5">
                  {groupItems.map(renderTop)}
                </ul>
              </Fragment>
            );
          })}
          {rail ? (
            // Công cụ dồn xuống đáy: menu học ở trên, tiện ích sát hồ sơ (chỗ trống nằm giữa)
            <div className="mt-auto pt-3">
              <div aria-hidden className="mx-auto mb-2.5 h-px w-7 bg-sidebar-item-border" />
              <ul aria-label="Công cụ" className="flex flex-col items-center gap-1.5">
                {actions.map(renderAction)}
              </ul>
            </div>
          ) : (
            <>
              <p className="mb-1.5 mt-4 px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-paragraph/75">Công cụ</p>
              <ul aria-label="Công cụ" className="space-y-1">
                {actions.map(renderAction)}
              </ul>
            </>
          )}
        </div>
      </nav>

      {/* Chân: hồ sơ + cài đặt */}
      {rail ? (
        <div className="flex shrink-0 flex-col items-center gap-2 border-t border-sidebar-item-border pb-4 pt-3">
          <Link
            href={settings.href}
            aria-label={settings.label}
            aria-current={settingsActive ? "page" : undefined}
            className={cn("flex h-10 w-10 items-center justify-center rounded-[14px] transition-colors duration-[var(--dur-fast)]", settingsActive ? "bg-primary text-primary-ink" : "text-paragraph hover:bg-surface/70 hover:text-headline")}
            {...tip(settings.label)}
          >
            <Icon name={settings.icon} className="h-[18px] w-[18px]" aria-hidden />
          </Link>
          <Link href="/rewards" className="rounded-full" {...tip(`${profile.name} · Cấp ${profile.level} · ${profile.xp} XP`)}>
            {avatar}
            <span className="sr-only">{profileLabel}</span>
          </Link>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-1 border-t border-sidebar-item-border py-3 pl-4 pr-3">
          <Link href="/rewards" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full">
            {avatar}
            <span className="min-w-0 whitespace-nowrap">
              <span className="block truncate text-sm font-bold text-headline">{profile.name}</span>
              <span className="block truncate text-xs text-paragraph">
                Cấp {profile.level} · {profile.xp} XP
              </span>
            </span>
          </Link>
          <Link
            href={settings.href}
            aria-label={settings.label}
            aria-current={settingsActive ? "page" : undefined}
            title={settings.label}
            className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--dur-fast)]", settingsActive ? "bg-surface text-headline shadow-[var(--shadow-card)]" : "text-paragraph hover:bg-surface hover:text-headline")}
          >
            <Icon name={settings.icon} className="h-[18px] w-[18px]" strokeWidth={settingsActive ? 2.4 : 2} aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
