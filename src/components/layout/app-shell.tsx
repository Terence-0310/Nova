"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Flame, Focus, LogOut, Menu, Moon, Search, Settings, ShieldCheck, Sun, X, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { ADMIN_ACTION, MOBILE_NAV, PRIMARY_NAV, RAIL_ACTIONS, SETTINGS_NAV, SIDEBAR_COOKIE, activeHref, isAutoCompactPath, leaves, type NavBadge } from "@/lib/nav";
import { Sidebar, type ShowTip } from "./sidebar";
import { NotificationBell } from "./notification-bell";
import { ReminderEngine } from "./reminder-engine";
import { NavigationProgress } from "./navigation-progress";
import { api } from "@/lib/api-client";

interface ShellData {
  name: string;
  email: string;
  isAdmin: boolean;
  streak: number;
  studiedToday: boolean;
  /** Số Khiên chuỗi đang có; shieldPending: đã lỡ ngày và khiên sẽ giữ chuỗi nếu học hôm nay. */
  shields: number;
  shieldPending: boolean;
  dueCards: number;
  unread: number;
  mistakes: number;
  xp: number;
  level: number;
  theme: string;
  browserNotifications: boolean;
  sidebarCollapsed?: boolean;
}

const FocusCtx = createContext<{ focus: boolean; setFocus: (v: boolean) => void }>({ focus: false, setFocus: () => {} });
export const useFocusMode = () => useContext(FocusCtx);

export function AppShell({ data, children }: { data: ShellData; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [focus, setFocusState] = useState(false);
  const [unread, setUnread] = useState(data.unread);
  const [dark, setDark] = useState(data.theme === "dark");
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  // Lựa chọn đã lưu (cookie). Trang học bài/làm quiz tự thu gọn để rộng chỗ đọc mà không đổi lựa chọn này;
  // ở đó bấm ghim chỉ mở cho trang hiện tại (openHere), sang trang khác lại theo lựa chọn đã lưu.
  const [savedCollapsed, setSavedCollapsed] = useState(!!data.sidebarCollapsed);
  const autoCompact = isAutoCompactPath(pathname);
  const [openHere, setOpenHere] = useState(false);
  useEffect(() => setOpenHere(false), [pathname]);
  const collapsed = autoCompact ? !openHere : savedCollapsed;
  const [drawer, setDrawer] = useState(false);
  const [tip, setTip] = useState<{ label: string; top: number; left: number } | null>(null);
  // Thu gọn + rê chuột (hoặc Tab bàn phím) vào → "peek": mở rộng dạng nổi đè lên nội dung, không đẩy trang
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Vừa bấm thu gọn mà chuột còn trên thanh → không bung lại cho tới khi chuột rời đi. */
  const holdPeek = useRef(false);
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

  // Hỏi trực tiếp lúc có sự kiện, KHÔNG lưu state: một setState ngay sau hydrate sẽ buộc React render lại
  // phần trang đang stream (Suspense) ở client → nội dung bị nhân đôi trong chốc lát.
  const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const schedulePeek = (open: boolean, delay: number) => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(open), delay);
  };
  useEffect(() => () => void (peekTimer.current && clearTimeout(peekTimer.current)), []);
  useEffect(() => {
    if (!peek) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPeek(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peek]);
  // Ý định rê chuột: lướt qua nhanh chỉ thấy tooltip; dừng ~0,3 giây mới bung (không bung nhầm khi chuột đi ngang)
  const peekHandlers = collapsed
    ? {
        onMouseEnter: () => {
          if (canHover() && !holdPeek.current) schedulePeek(true, 280);
        },
        onMouseLeave: () => {
          holdPeek.current = false;
          schedulePeek(false, 250);
        },
        onFocus: (e: React.FocusEvent<HTMLElement>) => {
          if (e.target.matches(":focus-visible")) schedulePeek(true, 0);
        },
        onBlur: (e: React.FocusEvent<HTMLElement>) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) schedulePeek(false, 0);
        },
      }
    : {};
  const expanded = !collapsed || peek;

  const toggleCollapsed = useCallback(() => {
    // Đang peek mà bấm → ghim mở; đang ghim mà bấm → thu gọn (và không bung lại ngay dưới con trỏ)
    const next = peek ? false : !collapsed;
    if (peekTimer.current) clearTimeout(peekTimer.current);
    setPeek(false);
    holdPeek.current = next;
    setTip(null);
    if (autoCompact) return setOpenHere(!next);
    setSavedCollapsed(next);
    // Cookie (không phải localStorage) để server render đúng độ rộng ngay lần tải đầu
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }, [peek, collapsed, autoCompact]);

  // Ctrl+B / ⌘B: ghim hoặc thu gọn thanh bên (desktop; bỏ qua khi đang gõ trong ô nhập)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "b") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
      if (!window.matchMedia("(min-width: 1024px)").matches || document.querySelector(".focus-mode")) return;
      e.preventDefault();
      toggleCollapsed();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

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

  const actions = useMemo(() => [...RAIL_ACTIONS, ...(data.isAdmin ? [ADMIN_ACTION] : [])], [data.isAdmin]);
  const current = useMemo(() => activeHref(pathname, leaves([...PRIMARY_NAV, ...actions, SETTINGS_NAV])), [pathname, actions]);
  const mobileCurrent = useMemo(() => activeHref(pathname, MOBILE_NAV), [pathname]);
  const badges: Record<NavBadge, number> = { due: data.dueCards, unread, mistakes: data.mistakes };
  const search = (text: string) => router.push(`/search?q=${encodeURIComponent(text)}`);
  // Tooltip cho mục chỉ có icon (sidebar thu gọn, thanh dọc Công cụ): đặt cạnh phải sidebar, position:fixed để không bị overflow cắt.
  // Lướt chuột qua thanh thu gọn → thấy ngay tên mục; dừng lại thì thanh bung ra và tooltip tự ẩn.
  const showTip: ShowTip = (label, el) => {
    if (!label || !el || peek) return setTip(null);
    const r = el.getBoundingClientRect();
    const aside = el.closest("aside")?.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2, left: Math.max(r.right, aside?.right ?? r.right) + 10 });
  };
  useEffect(() => {
    if (peek) setTip(null);
  }, [peek]);
  const profile = { name: data.name, level: data.level, xp: data.xp, streak: data.streak, studiedToday: data.studiedToday };

  return (
    <FocusCtx.Provider value={{ focus, setFocus }}>
      <div className={cn("min-h-screen", focus && "focus-mode")}>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {/* Sidebar desktop (≥1024px): khung nổi 296px ↔ 64px */}
        <aside
          data-chrome
          className={cn(
            "fixed bottom-3 left-3 top-3 z-30 hidden overflow-hidden [contain:layout_paint] rounded-[28px] border border-sidebar-item-border bg-[linear-gradient(180deg,var(--sidebar-from),var(--sidebar-to))] shadow-[var(--shadow-card)] transition-[width,box-shadow] duration-[var(--dur-sidebar)] ease-[var(--ease-soft)] lg:flex",
            expanded ? "w-[296px]" : "w-16",
            peek && "z-40 shadow-[var(--shadow-float)]",
          )}
          data-peek={peek || undefined}
          {...peekHandlers}
        >
          <Sidebar
            items={PRIMARY_NAV}
            actions={actions}
            settings={SETTINGS_NAV}
            current={current}
            badges={badges}
            variant="desktop"
            collapsed={!expanded}
            pinned={!collapsed}
            onToggleCollapsed={toggleCollapsed}
            onSearch={search}
            onTip={showTip}
            profile={profile}
          />
        </aside>

        {tip && (
          <div role="tooltip" className="pointer-events-none fixed z-50 -translate-y-1/2 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-ink shadow-[var(--shadow-pop)] animate-fade-in max-lg:hidden" style={{ top: tip.top, left: tip.left }}>
            {tip.label}
          </div>
        )}

        {/* Drawer di động / tablet (<1024px) */}
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu điều hướng">
            <button type="button" aria-label="Đóng menu" tabIndex={-1} className="absolute inset-0 bg-primary/40 animate-fade-in" onClick={closeDrawer} />
            <div ref={drawerRef} className="absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] flex-col bg-[linear-gradient(180deg,var(--sidebar-from),var(--sidebar-to))] shadow-[var(--shadow-float)] animate-drawer-in">
              <button type="button" onClick={closeDrawer} aria-label="Đóng menu" className="absolute right-3 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-sidebar-item text-headline hover:bg-surface">
                <X className="h-5 w-5" aria-hidden />
              </button>
              <Sidebar items={PRIMARY_NAV} actions={actions} settings={SETTINGS_NAV} current={current} badges={badges} variant="drawer" collapsed={false} onSearch={search} profile={profile} />
            </div>
          </div>
        )}

        {/* Cột chính */}
        <div className={cn("flex min-h-screen min-w-0 flex-col transition-[padding] duration-[var(--dur-sidebar)] ease-[var(--ease-soft)]", !focus && (collapsed ? "lg:pl-[88px]" : "lg:pl-[320px]"))}>
          <header data-chrome className="sticky top-0 z-20 bg-bg/90 backdrop-blur-sm">
            <div className="flex h-16 min-w-0 items-center gap-2 px-3 sm:gap-3 sm:px-6">
              <button
                ref={menuBtnRef}
                type="button"
                onClick={() => setDrawer(true)}
                aria-label="Mở menu điều hướng"
                aria-expanded={drawer}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-headline hover:bg-brand-soft lg:hidden"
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
                  className="h-11 w-full min-w-0 rounded-full border border-line bg-surface pl-10 pr-4 text-sm text-headline placeholder:text-muted focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </form>
              <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
                <Link
                  href="/analytics"
                  title={data.studiedToday ? "Hôm nay đã học – chuỗi ngày an toàn" : data.shieldPending ? "Học hôm nay để Khiên chuỗi giữ chuỗi ngày" : "Học 1 bước nhỏ hôm nay để giữ chuỗi ngày"}
                  className={cn(
                    "flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-bold tabular-nums",
                    data.studiedToday ? "border-line bg-surface text-headline" : "border-peach bg-peach-soft text-peach-ink",
                  )}
                >
                  <Flame className={cn("h-[18px] w-[18px]", data.studiedToday && "text-peach-ink")} aria-hidden />
                  <span aria-hidden>{data.streak}</span>
                  <span aria-hidden className="hidden font-medium sm:inline">ngày</span>
                  {data.shields > 0 && <ShieldCheck data-testid="streak-shield" className="h-4 w-4 text-brand-ink" aria-hidden />}
                  <span className="sr-only">{`Chuỗi ${data.streak} ngày học${data.studiedToday ? ", hôm nay đã học" : ", hôm nay chưa học"}${data.shields > 0 ? `, có ${data.shields} khiên chuỗi` : ""}`}</span>
                </Link>
                <Link href="/rewards" className="hidden h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-bold tabular-nums text-headline hover:border-brand-strong sm:flex">
                  <Zap className="h-[18px] w-[18px] text-brand-ink" aria-hidden />
                  <span aria-hidden>{data.xp} XP</span>
                  <span className="sr-only">{`${data.xp} XP, cấp ${data.level}`}</span>
                </Link>
                <button onClick={toggleTheme} className="hidden h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-headline hover:border-brand-strong sm:flex" aria-label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}>
                  {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden /> : <Moon className="h-[18px] w-[18px]" aria-hidden />}
                </button>
                <NotificationBell unread={unread} onUnreadChange={setUnread} />
                <div className="relative">
                  <button
                    onClick={() => setMenu((m) => !m)}
                    aria-expanded={menu}
                    aria-haspopup="menu"
                    aria-label="Tài khoản"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-mint font-display text-sm font-bold text-mint-ink"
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
                        <Link role="menuitem" href="/settings" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-brand-soft">
                          <Settings className="h-4 w-4" aria-hidden /> Hồ sơ & cài đặt
                        </Link>
                        <button role="menuitem" onClick={toggleTheme} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-brand-soft sm:hidden">
                          {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />} {dark ? "Giao diện sáng" : "Giao diện tối"}
                        </button>
                        <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-brand-soft">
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
                    className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-brand-ink" : "text-muted")}
                  >
                    <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-brand-soft")}>
                      <Icon name={item.icon} className="h-5 w-5" aria-hidden />
                      {count > 0 && <span aria-hidden className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-peach-ink" />}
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
