"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, PanelLeftClose, Pin, Search, WandSparkles } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { isTopActive, type NavBadge, type NavItem } from "@/lib/nav";

export type ShowTip = (label: string | null, el?: HTMLElement) => void;

interface Props {
  items: NavItem[];
  actions: NavItem[];
  current: string | null;
  badges: Record<NavBadge, number>;
  /** desktop: khung nổi có thanh dọc; drawer: menu đầy đủ trên di động/tablet. */
  variant: "desktop" | "drawer";
  collapsed: boolean;
  /** Desktop: thanh đang được ghim mở (false = thu gọn, có thể đang mở tạm khi rê chuột). */
  pinned?: boolean;
  onToggleCollapsed?: () => void;
  onSearch: (q: string) => void;
  onTip?: ShowTip;
  profile: { name: string; level: number; xp: number };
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
 * - Animate chỉ trong SLIDE_WINDOW sau khi `activeKey` đổi (đổi route). ResizeObserver bắn ngay khi
 *   observe và khi layout đổi (mở menu con, thu gọn sidebar) — những lần đó capsule bám ngay, không trễ.
 * - `connected`: capsule kéo tới mép phải của root (nối vào thanh dọc).
 */
function useIndicator(rootRef: React.RefObject<HTMLDivElement | null>, activeKey: string | null, mode: string, connected: boolean) {
  const [box, setBox] = useState<Box | null>(null);
  const slideUntil = useRef(0);
  const lastKey = useRef<string | null>(null);
  const lastMode = useRef(mode);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (lastMode.current !== mode) {
      // Đổi chế độ (thu gọn/mở rộng): đặt lại tại chỗ, không trượt
      lastMode.current = mode;
      lastKey.current = null;
    }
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
      const x = r.left - c.left;
      setBox({ x, y: r.top - c.top, w: connected ? c.width - x : r.width, h: r.height, animate: performance.now() < slideUntil.current });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [rootRef, activeKey, mode, connected]);

  return box;
}

export function Sidebar({ items, actions, current, badges, variant, collapsed, pinned = true, onToggleCollapsed, onSearch, onTip, profile }: Props) {
  const compact = variant === "desktop" && collapsed;
  const connected = variant === "desktop" && !collapsed;
  const rootRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [q, setQ] = useState("");
  // Còn mục bên dưới vùng nhìn thấy? (thay thanh cuộn khi capsule nối thanh dọc — thanh cuộn sẽ chèn giữa hai phần)
  const [more, setMore] = useState(false);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const check = () => setMore(nav.scrollTop + nav.clientHeight < nav.scrollHeight - 1);
    check();
    nav.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(nav);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => {
      nav.removeEventListener("scroll", check);
      ro.disconnect();
    };
  }, []);
  const activeTop = items.find((i) => isTopActive(i, current)) ?? null;
  // Key của capsule: mục chính đang active (đổi giữa các mục con cùng nhóm thì capsule không chạy)
  const box = useIndicator(rootRef, activeTop?.label ?? null, `${variant}-${compact}`, connected);

  // Nhóm chứa trang hiện tại luôn mở; người dùng tự mở/đóng nhóm khác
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

  const tip = (label: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => onTip?.(label, e.currentTarget),
    onFocus: (e: React.FocusEvent<HTMLElement>) => onTip?.(label, e.currentTarget),
    onMouseLeave: () => onTip?.(null),
    onBlur: () => onTip?.(null),
  });

  const count = (it: NavItem) => (it.badge ? badges[it.badge] : 0);
  /** Lớp chung cho viên mục chính; nền trắng riêng chỉ khi capsule chưa đo xong (SSR, chưa có JS). */
  const pill = (active: boolean) =>
    cn(
      "relative flex h-11 min-w-0 items-center rounded-full text-sm transition-colors duration-[var(--dur-fast)]",
      compact ? "mx-auto w-11 justify-center" : "gap-3 pl-3.5 pr-3",
      connected && "mr-3",
      active
        ? cn("font-bold text-headline", !box && "bg-surface")
        : compact
          ? "font-semibold text-paragraph hover:bg-surface/70 hover:text-headline"
          : "border border-sidebar-item-border bg-sidebar-item font-semibold text-headline hover:bg-surface/70",
    );

  const renderTop = (it: NavItem) => {
    const active = isTopActive(it, current);
    const n = it.children ? it.children.reduce((s, c) => s + count(c), 0) : count(it);
    const label = n > 0 ? `${it.label} (${n})` : it.label;

    // Thu gọn: mọi mục chính là một link icon (nhóm dẫn tới mục con đầu tiên)
    if (compact) {
      return (
        <li key={it.label}>
          <Link href={it.href} aria-label={label} aria-current={current === it.href ? "page" : undefined} data-nav-active={active || undefined} className={pill(active)} {...tip(it.label)}>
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
        <button type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggle(it.label)} data-nav-active={active || undefined} className={cn(pill(active), "w-[calc(100%-0.75rem)] text-left", !connected && "w-full")}>
          <Icon name={it.icon} className="h-5 w-5 shrink-0" strokeWidth={active ? 2.4 : 2} aria-hidden />
          <span className="min-w-0 flex-1 truncate whitespace-nowrap">{it.label}</span>
          {n > 0 && !isOpen && <span className="shrink-0 rounded-full bg-peach px-2 py-0.5 text-[11px] font-bold tabular-nums text-peach-ink">{n}</span>}
          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform duration-[var(--dur-interaction)] ease-[var(--ease-soft)]", isOpen && "rotate-180")} aria-hidden />
        </button>
        {/* Accordion: grid 0fr ↔ 1fr; khi đóng `inert` + visibility:hidden (đổi ở cuối transition) → mục ẩn không nhận focus/click, không bị đọc */}
        <div id={panelId} inert={!isOpen} className={cn("grid transition-[grid-template-rows,visibility] duration-[var(--dur-layout)] ease-[var(--ease-soft)]", isOpen ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]")}>
          <ul className={cn("min-h-0 space-y-1 overflow-hidden pl-4", connected && "mr-3")}>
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
    if (variant === "drawer") {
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
            active ? "bg-primary text-primary-ink" : compact ? "text-paragraph hover:bg-surface/70 hover:text-headline" : "bg-brand-soft/60 text-headline hover:bg-brand-soft",
          )}
          {...tip(it.label)}
        >
          <Icon name={it.icon} className="h-[18px] w-[18px]" aria-hidden />
          {n > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-peach-ink ring-2 ring-surface" />}
        </Link>
      </li>
    );
  };

  const avatar = (
    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface font-display text-sm font-bold text-headline">
      {profile.name.slice(0, 1).toUpperCase()}
    </span>
  );

  return (
    <div className="flex h-full min-h-0 w-full">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Thương hiệu + nút thu gọn */}
        <div className={cn("flex shrink-0 items-center gap-2 pt-4", compact ? "flex-col px-0" : "pl-3.5 pr-3")}>
          {/* Mở rộng: tên = chữ hiển thị (WCAG 2.5.3 label-in-name); thu gọn: không có chữ → aria-label */}
          <Link href="/" aria-label={compact ? "NOVA Academy – Tổng quan" : undefined} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full" {...(compact ? tip("Tổng quan") : {})}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-headline shadow-[var(--shadow-card)]">
              <WandSparkles className="h-[18px] w-[18px]" aria-hidden />
            </span>
            {!compact && (
              <span className="min-w-0 whitespace-nowrap">
                <span className="block truncate font-display text-[14px] font-extrabold text-headline">NOVA Academy</span>
                <span className="block truncate text-xs text-paragraph">Không gian học tập</span>
              </span>
            )}
          </Link>
          {onToggleCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={pinned ? "Thu gọn thanh bên" : "Ghim mở thanh bên"}
              aria-pressed={pinned}
              title={pinned ? "Thu gọn — rê chuột vào để mở lại" : "Ghim để thanh bên luôn mở"}
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-headline transition-colors hover:bg-surface",
                pinned ? "bg-sidebar-item" : "bg-brand-soft text-brand-ink",
              )}
              {...(compact ? tip("Ghim mở thanh bên") : {})}
            >
              {pinned ? <PanelLeftClose className="h-4 w-4" aria-hidden /> : <Pin className="h-4 w-4" aria-hidden />}
            </button>
          )}
        </div>

        {/* Tìm kiếm */}
        <div className={cn("shrink-0 pt-3", compact ? "px-0" : "pl-3", connected && "pr-3", variant === "drawer" && "pr-3")}>
          {compact ? (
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

        {/* Điều hướng chính; capsule dùng chung nằm dưới các mục */}
        <nav ref={navRef} aria-label={variant === "drawer" ? "Điều hướng đầy đủ" : "Điều hướng chính"} className={cn("relative mt-3 min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3", connected ? "no-scrollbar" : "nav-scroll")}>
          <div ref={rootRef} className={cn("relative py-1", compact ? "px-0" : "pl-3", variant === "drawer" && "pr-3")}>
            {box && (
              <span
                aria-hidden
                data-nav-indicator
                className={cn("pointer-events-none absolute left-0 top-0 bg-surface", connected ? "rounded-l-full" : "rounded-full shadow-[var(--shadow-card)]")}
                style={{
                  width: box.w,
                  height: box.h,
                  transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
                  transition: box.animate ? "transform var(--dur-sidebar) var(--ease-soft)" : "none",
                }}
              >
                {connected && (
                  <>
                    <span className="nav-notch nav-notch-top" />
                    <span className="nav-notch nav-notch-bottom" />
                  </>
                )}
              </span>
            )}
            <ul className="space-y-1.5">{items.map(renderTop)}</ul>
            {compact && (
              <>
                <div aria-hidden className="mx-auto my-3 h-px w-8 bg-sidebar-item-border" />
                <ul className="flex flex-col items-center gap-1.5">{actions.map(renderAction)}</ul>
              </>
            )}
            {variant === "drawer" && (
              <>
                <p className="mb-1.5 mt-4 px-3.5 text-[11px] font-bold uppercase tracking-[0.08em] text-paragraph">Tiện ích</p>
                <ul className="space-y-1">{actions.map(renderAction)}</ul>
              </>
            )}
          </div>
          {connected && more && <div aria-hidden data-nav-more className="pointer-events-none sticky bottom-0 -mt-8 h-8 bg-gradient-to-t from-[var(--sidebar-to)] to-transparent" />}
        </nav>

        {/* Hồ sơ */}
        <Link
          href="/rewards"
          aria-label={compact ? `${profile.name} · Cấp ${profile.level} · ${profile.xp} XP` : undefined}
          className={cn("flex shrink-0 items-center gap-2.5 border-t border-sidebar-item-border py-3", compact ? "justify-center" : "pl-4 pr-3", connected && "mr-3")}
          {...(compact ? tip(`Cấp ${profile.level} · ${profile.xp} XP`) : {})}
        >
          {avatar}
          {!compact && (
            <span className="min-w-0 whitespace-nowrap">
              <span className="block truncate text-sm font-bold text-headline">{profile.name}</span>
              <span className="block truncate text-xs text-paragraph">
                Cấp {profile.level} · {profile.xp} XP
              </span>
            </span>
          )}
        </Link>
      </div>

      {/* Thanh dọc tích hợp: nút hành động thật; capsule đang chọn nối vào mép trái thanh này */}
      {connected && (
        <div className="my-3 mr-3 flex w-12 shrink-0 flex-col items-center rounded-[24px] bg-surface py-1.5" data-nav-rail>
          <ul aria-label="Tiện ích" className="flex flex-col items-center gap-1.5">
            {actions.map(renderAction)}
          </ul>
        </div>
      )}
    </div>
  );
}
