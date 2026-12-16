"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { Flame, Focus, LogOut, Moon, Search, Settings, Sun, X, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { ADMIN_NAV, MOBILE_NAV, NAV_ITEMS } from "./nav-items";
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

  const toggleTheme = async () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    await api("/api/settings", "PATCH", { theme: next ? "dark" : "light" }).catch(() => undefined);
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const badges: Record<string, number> = { due: data.dueCards, unread, mistakes: data.mistakes };

  return (
    <FocusCtx.Provider value={{ focus, setFocus }}>
      <div className={cn("min-h-screen", focus && "focus-mode")}>
        {/* Sidebar */}
        <aside data-chrome className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar text-sidebar-ink lg:flex">
          <Link href="/" className="flex items-center gap-2.5 px-6 pt-6 pb-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-accent bg-accent text-accent-ink">
              <Sparkles className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-sidebar-ink">Nova Academy</span>
          </Link>

          <div className="mx-4 mb-4 rounded-2xl bg-white/5 p-3.5">
            <div className="flex items-center justify-between text-xs text-sidebar-ink/70">
              <span>Tiến độ tổng</span>
              <span className="font-bold text-accent">{data.overallPercent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-accent" style={{ width: `${data.overallPercent}%` }} />
            </div>
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Điều hướng chính">
            {[...NAV_ITEMS, ...(data.isAdmin ? [ADMIN_NAV] : [])].map((item) => {
              const active = isActive(item.href);
              const count = "badge" in item ? badges[item.badge] : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    active ? "bg-accent text-accent-ink" : "text-sidebar-ink/80 hover:bg-white/8 hover:text-sidebar-ink",
                  )}
                >
                  <Icon name={item.icon} className="h-[18px] w-[18px]" />
                  <span className="flex-1">{item.label}</span>
                  {count > 0 && (
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", active ? "bg-accent-ink text-accent" : "bg-white/15 text-sidebar-ink")}>{count}</span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="p-4">
            <Link href="/focus" className="flex items-center gap-3 rounded-2xl border border-white/15 p-3 text-sm hover:bg-white/5">
              <Focus className="h-5 w-5 text-accent" />
              <div>
                <p className="font-semibold text-sidebar-ink">Phòng tập trung</p>
                <p className="text-xs text-sidebar-ink/60">Pomodoro + bài hiện tại</p>
              </div>
            </Link>
          </div>
        </aside>

        {/* Main column */}
        <div className={cn("flex min-h-screen flex-col", !focus && "lg:pl-64")}>
          <header data-chrome className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
            <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
              <Link href="/" className="flex items-center gap-2 lg:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-stroke bg-accent text-accent-ink">
                  <Sparkles className="h-4 w-4" />
                </span>
              </Link>
              <form
                role="search"
                className="relative flex-1 max-w-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
                }}
              >
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm bài học, ghi chú, flashcard…"
                  aria-label="Tìm kiếm"
                  className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-headline placeholder:text-muted focus:border-stroke focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </form>
              <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                <Link
                  href="/analytics"
                  title={data.studiedToday ? "Hôm nay đã học – streak an toàn" : "Học 1 bước nhỏ hôm nay để giữ streak"}
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-sm font-bold",
                    data.studiedToday ? "border-stroke bg-accent text-accent-ink" : "border-line bg-surface text-headline",
                  )}
                >
                  <Flame className={cn("h-4 w-4", !data.studiedToday && "text-muted")} />
                  <span>{data.streak}</span>
                  <span className="hidden font-medium sm:inline">ngày</span>
                </Link>
                <button onClick={() => setFocus(true)} className="hidden h-9 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-headline hover:bg-secondary sm:flex" title="Bật chế độ tập trung">
                  <Focus className="h-4 w-4" /> <span className="hidden md:inline">Tập trung</span>
                </button>
                <button onClick={toggleTheme} className="flex h-9 w-9 items-center justify-center rounded-xl text-headline hover:bg-secondary" aria-label="Đổi giao diện sáng/tối">
                  {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <NotificationBell unread={unread} onUnreadChange={setUnread} />
                <div className="relative ml-1">
                  <button
                    onClick={() => setMenu((m) => !m)}
                    aria-expanded={menu}
                    aria-haspopup="menu"
                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-stroke bg-tertiary font-display text-sm font-bold text-[#272343]"
                    title="Tài khoản"
                  >
                    {data.name.slice(0, 1).toUpperCase()}
                  </button>
                  {menu && (
                    <>
                      <button className="fixed inset-0 z-40 cursor-default" aria-hidden tabIndex={-1} onClick={() => setMenu(false)} />
                      <div role="menu" className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                        <div className="px-3 py-2">
                          <p className="truncate font-semibold text-headline">{data.name}</p>
                          <p className="truncate text-xs text-muted">{data.email}</p>
                        </div>
                        <Link role="menuitem" href="/settings" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-secondary">
                          <Settings className="h-4 w-4" /> Hồ sơ & cài đặt
                        </Link>
                        <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-headline hover:bg-secondary">
                          <LogOut className="h-4 w-4" /> Đăng xuất
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </header>

          {focus && (
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-accent-soft px-4 py-2 text-sm text-headline">
              <span className="flex items-center gap-2 font-medium">
                <Focus className="h-4 w-4" /> Chế độ tập trung — chỉ còn nội dung bạn đang học.
              </span>
              <button onClick={() => setFocus(false)} className="flex items-center gap-1 rounded-lg px-2 py-1 font-semibold hover:bg-accent">
                <X className="h-4 w-4" /> Thoát
              </button>
            </div>
          )}

          <main className={cn("mx-auto w-full flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-12", focus ? "max-w-3xl" : "max-w-7xl")}>{children}</main>
        </div>

        {/* Mobile bottom nav */}
        <nav data-chrome className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden" aria-label="Điều hướng di động">
          <div className="grid grid-cols-5">
            {MOBILE_NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link key={item.href} href={item.href} className={cn("flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium", active ? "text-headline" : "text-muted")}>
                  <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", active && "bg-accent text-accent-ink")}>
                    <Icon name={item.icon} className="h-[18px] w-[18px]" />
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>

        <ReminderEngine browserNotifications={data.browserNotifications} onNew={(n) => setUnread((u) => u + n)} />
      </div>
    </FocusCtx.Provider>
  );
}
