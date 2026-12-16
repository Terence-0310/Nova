"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ChevronsLeft, ChevronsRight, Flame, Focus, LogOut, Menu, Moon, Search, Settings, Sparkles, Sun, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { ADMIN_GROUP, MOBILE_NAV, NAV_GROUPS, SIDEBAR_COOKIE, activeHref, type NavGroup, type NavItem } from "@/lib/nav";
import { NotificationBell } from "./notification-bell";
import { ReminderEngine } from "./reminder-engine";
import { api } from "@/lib/api-client";

interface ShellData {
  name: string;
  email: string;
  isAdmin: boolean;
  streak: number;
  studiedToday: boolean;
  dueCards: number;
  unread: number;
  mistakes: number;
  overallPercent: number;
  theme: string;
  browserNotifications: boolean;
  sidebarCollapsed?: boolean;
}

const FocusCtx = createContext<{ focus: boolean; setFocus: (v: boolean) => void }>({ focus: false, setFocus: () => {} });
export const useFocusMode = () => useContext(FocusCtx);

function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
        <Sparkles className="h-5 w-5" aria-hidden />
      </span>
      {!compact && <span className="truncate font-display text-[17px] font-extrabold tracking-tight text-headline">Nova Academy</span>}
    </span>
  );
}

export function AppShell({ data, children }: { data: ShellData; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [focus, setFocusState] = useState(false);
  const [unread, setUnread] = useState(data.unread);
  const [dark, setDark] = useState(data.theme === "dark");
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(!!data.sidebarCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const logout = async () => {
    await api("/api/auth/logout", "POST").catch(() => undefined);
    window.location.assign("/login");
  };

  useEffect(() => setUnread(data.unread), [data.unread]);
  // Focus mode là preference phụ của thiết bị → lưu localStorage (dữ liệu học nằm trong DB theo tài khoản)
  useEffect(() => setFocusState(localStorage.getItem("nova:focus") === "1"), []);
  const setFocus = (v: boolean) => {
    setFocusState(v);
    localStorage.setItem("nova:focus", v ? "1" : "0");
  };

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    setTip(null);
    // Cookie (không phải localStorage) để server render đúng độ rộng ngay lần tải đầu
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  const toggleTheme = async () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    await api("/api/settings", "PATCH", { theme: next ? "dark" : "light" }).catch(() => undefined);
  };

  // Drawer di động: đóng khi đổi route, Esc; khóa cuộn nền; đưa focus vào drawer và trả lại nút mở
  const closeDrawer = useCallback(() => setDrawer(false), []);
  useEffect(() => closeDrawer(), [pathname, closeDrawer]);
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    const opener = menuBtnRef.current;
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [drawer]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const groups: NavGroup[] = useMemo(() => [...NAV_GROUPS, ...(data.isAdmin ? [ADMIN_GROUP] : [])], [data.isAdmin]);
  const current = useMemo(() => activeHref(pathname, groups.flatMap((g) => g.items)), [pathname, groups]);
  const mobileCurrent = useMemo(() => activeHref(pathname, MOBILE_NAV), [pathname]);
  const badges: Record<string, number> = { due: data.dueCards, unread, mistakes: data.mistakes };

  const showTip = (label: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    if (!collapsed) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2 });
  };

  const renderItem = (item: NavItem, opts: { compact: boolean }) => {
    const active = current === item.href;
    const count = item.badge ? badges[item.badge] : 0;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          aria-label={opts.compact ? (count > 0 ? `${item.label} (${count})` : item.label) : undefined}
          onMouseEnter={showTip(item.label)}
          onFocus={showTip(item.label)}
          onMouseLeave={() => setTip(null)}
          onBlur={() => setTip(null)}
          className={cn(
            "group relative flex h-11 min-w-0 items-center gap-3 rounded-xl text-sm font-medium transition-colors duration-150",
            opts.compact ? "justify-center px-0" : "px-3",
            active ? "bg-lavender-soft text-lavender-ink" : "text-muted hover:bg-surface-2 hover:text-headline",
          )}
        >
          {active && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-lavender-ink" />}
          <Icon name={item.icon} className="h-5 w-5 shrink-0" strokeWidth={active ? 2.25 : 1.9} aria-hidden />
          {!opts.compact && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
          {count > 0 &&
            (opts.compact ? (
              <span aria-hidden className="absolute right-3 top-2 h-2 w-2 rounded-full bg-pink-ink" />
            ) : (
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", active ? "bg-surface text-lavender-ink" : "bg-pink text-pink-ink")}>{count}</span>
            ))}
        </Link>
      </li>
    );
  };

  const renderNav = (compact: boolean, label: string) => (
    <nav aria-label={label} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 no-scrollbar">
      {groups.map((g) => (
        <div key={g.id} className="mt-4 first:mt-1">
          {compact ? (
            <div aria-hidden className="mx-auto mb-2 h-px w-8 bg-line" />
          ) : (
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{g.label}</p>
          )}
          <ul className="space-y-0.5" aria-label={compact ? g.label : undefined}>
            {g.items.map((it) => renderItem(it, { compact }))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <FocusCtx.Provider value={{ focus, setFocus }}>
      <div className={cn("min-h-screen", focus && "focus-mode")}>
        {/* Sidebar desktop (≥1024px): 256px ↔ 76px */}
        <aside
          data-chrome
          className={cn(
            "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-sidebar transition-[width] duration-200 ease-out lg:flex",
            collapsed ? "w-[76px]" : "w-64",
          )}
        >
          <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center px-2" : "px-5")}>
            <Link href="/" aria-label="Nova Academy – Tổng quan" className="min-w-0 rounded-xl">
              <Logo compact={collapsed} />
            </Link>
          </div>

          {!collapsed && (
            <div className="mx-4 mb-2 rounded-2xl bg-lavender-soft p-3.5">
              <div className="flex items-center justify-between text-xs text-lavender-ink">
                <span className="font-medium">Tiến độ tổng</span>
                <span className="font-bold tabular-nums">{data.overallPercent}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={data.overallPercent} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ tổng">
                <div className="h-full rounded-full bg-lavender-ink" style={{ width: `${data.overallPercent}%` }} />
              </div>
            </div>
          )}

          {renderNav(collapsed, "Điều hướng chính")}

          <div className={cn("shrink-0 border-t border-line p-3", collapsed && "flex justify-center")}>
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
              aria-expanded={!collapsed}
              onMouseEnter={showTip("Mở rộng thanh bên")}
              onMouseLeave={() => setTip(null)}
              className={cn("flex h-10 items-center gap-3 rounded-xl text-sm font-medium text-muted hover:bg-surface-2 hover:text-headline", collapsed ? "w-10 justify-center" : "w-full px-3")}
            >
              {collapsed ? <ChevronsRight className="h-5 w-5" aria-hidden /> : <ChevronsLeft className="h-5 w-5" aria-hidden />}
              {!collapsed && "Thu gọn"}
            </button>
          </div>
        </aside>

        {/* Tooltip cho sidebar thu gọn: position:fixed để không bị overflow của nav cắt */}
        {collapsed && tip && (
          <div role="tooltip" className="pointer-events-none fixed left-[84px] z-50 -translate-y-1/2 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-ink shadow-[var(--shadow-pop)] animate-fade-in max-lg:hidden" style={{ top: tip.top }}>
            {tip.label}
          </div>
        )}

        {/* Drawer di động / tablet (<1024px) */}
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu điều hướng">
            <button type="button" aria-label="Đóng menu" tabIndex={-1} className="absolute inset-0 bg-primary/40 animate-fade-in" onClick={closeDrawer} />
            <div ref={drawerRef} className="absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] flex-col bg-surface shadow-[var(--shadow-float)] animate-drawer-in">
              <div className="flex h-16 shrink-0 items-center justify-between px-4">
                <Link href="/" className="min-w-0 rounded-xl" onClick={closeDrawer}>
                  <Logo />
                </Link>
                <button type="button" onClick={closeDrawer} aria-label="Đóng menu" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-headline">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
              <div className="mx-4 mb-2 flex items-center gap-3 rounded-2xl bg-lavender-soft p-3 text-xs text-lavender-ink">
                <span className="font-medium">Tiến độ tổng</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-lavender-ink" style={{ width: `${data.overallPercent}%` }} />
                </div>
                <span className="font-bold tabular-nums">{data.overallPercent}%</span>
              </div>
              {renderNav(false, "Điều hướng đầy đủ")}
            </div>
          </div>
        )}

        {/* Cột chính */}
        <div className={cn("flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 ease-out", !focus && (collapsed ? "lg:pl-[76px]" : "lg:pl-64"))}>
          <header data-chrome className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur-sm">
            <div className="flex h-16 min-w-0 items-center gap-2 px-3 sm:gap-3 sm:px-6">
              <button
                ref={menuBtnRef}
                type="button"
                onClick={() => setDrawer(true)}
                aria-label="Mở menu điều hướng"
                aria-expanded={drawer}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-headline hover:bg-lavender-soft lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden />
              </button>
              <form
                role="search"
                className="relative min-w-0 flex-1 sm:max-w-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
                }}
              >
                <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" aria-hidden />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm khóa học, bài học, ghi chú…"
                  aria-label="Tìm kiếm"
                  type="search"
                  className="h-10 w-full min-w-0 rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-headline placeholder:text-muted focus:border-lavender-ink focus:outline-none focus:ring-2 focus:ring-lavender"
                />
              </form>
              <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
                <Link
                  href="/analytics"
                  title={data.studiedToday ? "Hôm nay đã học – chuỗi ngày an toàn" : "Học 1 bước nhỏ hôm nay để giữ chuỗi ngày"}
                  className={cn(
                    "flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-bold tabular-nums",
                    data.studiedToday ? "bg-accent text-accent-ink" : "bg-peach-soft text-peach-ink",
                  )}
                >
                  <Flame className="h-[18px] w-[18px]" aria-hidden />
                  <span aria-hidden>{data.streak}</span>
                  <span aria-hidden className="hidden font-medium sm:inline">ngày</span>
                  <span className="sr-only">{`Chuỗi ${data.streak} ngày học${data.studiedToday ? ", hôm nay đã học" : ", hôm nay chưa học"}`}</span>
                </Link>
                <button onClick={() => setFocus(true)} className="hidden h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-headline hover:bg-lavender-soft md:flex" title="Bật chế độ tập trung">
                  <Focus className="h-[18px] w-[18px]" aria-hidden /> <span className="hidden xl:inline">Tập trung</span>
                </button>
                <button onClick={toggleTheme} className="hidden h-10 w-10 items-center justify-center rounded-xl text-headline hover:bg-lavender-soft sm:flex" aria-label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}>
                  {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden /> : <Moon className="h-[18px] w-[18px]" aria-hidden />}
                </button>
                <NotificationBell unread={unread} onUnreadChange={setUnread} />
                <div className="relative">
                  <button
                    onClick={() => setMenu((m) => !m)}
                    aria-expanded={menu}
                    aria-haspopup="menu"
                    aria-label="Tài khoản"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-lavender font-display text-sm font-bold text-lavender-ink ring-2 ring-surface"
                  >
                    {data.name.slice(0, 1).toUpperCase()}
                  </button>
                  {menu && (
                    <>
                      <button className="fixed inset-0 z-40 cursor-default" aria-hidden tabIndex={-1} onClick={() => setMenu(false)} />
                      <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-float)] animate-fade-in">
                        <div className="px-3 py-2">
                          <p className="truncate font-semibold text-headline">{data.name}</p>
                          <p className="truncate text-xs text-muted">{data.email}</p>
                        </div>
                        <div className="my-1 h-px bg-line" />
                        <Link role="menuitem" href="/settings" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-lavender-soft">
                          <Settings className="h-4 w-4" aria-hidden /> Hồ sơ & cài đặt
                        </Link>
                        <button role="menuitem" onClick={toggleTheme} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-lavender-soft sm:hidden">
                          {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />} {dark ? "Giao diện sáng" : "Giao diện tối"}
                        </button>
                        <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-lavender-soft">
                          <LogOut className="h-4 w-4" aria-hidden /> Đăng xuất
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </header>

          {focus && (
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-mint-soft px-4 py-2 text-sm text-mint-ink">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <Focus className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">Chế độ tập trung — chỉ còn nội dung bạn đang học.</span>
              </span>
              <button onClick={() => setFocus(false)} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold hover:bg-mint">
                <X className="h-4 w-4" aria-hidden /> Thoát
              </button>
            </div>
          )}

          <main className={cn("mx-auto w-full min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:px-8", focus ? "max-w-3xl" : "max-w-[1440px]")}>{children}</main>
        </div>

        {/* Thanh dưới di động: 4 đích chính + nút Menu mở drawer đầy đủ */}
        <nav data-chrome className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden" aria-label="Điều hướng di động">
          <ul className="grid grid-cols-5">
            {MOBILE_NAV.map((item) => {
              const active = mobileCurrent === item.href;
              const count = item.badge ? badges[item.badge] : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-lavender-ink" : "text-muted")}
                  >
                    <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-lavender-soft")}>
                      <Icon name={item.icon} className="h-5 w-5" aria-hidden />
                      {count > 0 && <span aria-hidden className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-pink-ink" />}
                    </span>
                    <span className="max-w-full truncate px-1">{item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <button type="button" onClick={() => setDrawer(true)} aria-label="Mở menu đầy đủ" className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted">
                <span className="flex h-7 w-12 items-center justify-center rounded-full">
                  <Menu className="h-5 w-5" aria-hidden />
                </span>
                Menu
              </button>
            </li>
          </ul>
        </nav>

        <ReminderEngine browserNotifications={data.browserNotifications} onNew={(n) => setUnread((u) => u + n)} />
      </div>
    </FocusCtx.Provider>
  );
}
