"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api-client";
import { formatRelative } from "@/lib/dates";
import { Icon } from "@/components/ui/icon";

interface N {
  id: number;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

const TYPE_ICON: Record<string, string> = { REMINDER: "AlarmClock", ACHIEVEMENT: "Award", GOAL: "Target", SYSTEM: "Sparkles" };

export function NotificationBell({ unread, onUnreadChange }: { unread: number; onUnreadChange: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<N[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    api<{ items: N[] }>("/api/notifications?take=8").then((d) => setItems(d.items)).catch(() => setItems([]));
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, unread]);

  const markAll = async () => {
    await api("/api/notifications", "PATCH", { all: true });
    setItems((s) => s?.map((n) => ({ ...n, read: true })) ?? null);
    onUnreadChange(0);
  };

  const markOne = async (n: N) => {
    if (n.read) return;
    await api(`/api/notifications/${n.id}`, "PATCH", { read: true }).catch(() => undefined);
    onUnreadChange(Math.max(0, unread - 1));
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl text-headline hover:bg-secondary"
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden />
        <span className="sr-only">{`Thông báo${unread ? ` (${unread} chưa đọc)` : ""}`}</span>
        {unread > 0 && (
          <span aria-hidden className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-bg bg-accent px-1 text-[10px] font-bold text-accent-ink">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="animate-pop absolute right-0 top-11 z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-display font-semibold text-headline">Thông báo</p>
            <button onClick={markAll} className="flex items-center gap-1 text-xs font-semibold text-muted hover:text-headline">
              <CheckCheck className="h-3.5 w-3.5" /> Đánh dấu đã đọc
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items === null && <p className="p-4 text-sm text-muted">Đang tải…</p>}
            {items?.length === 0 && <p className="p-6 text-center text-sm text-muted">Chưa có thông báo nào. Yên tĩnh để tập trung 🌿</p>}
            {items?.map((n) => (
              <Link
                key={n.id}
                href={n.link ?? "/notifications"}
                onClick={() => {
                  markOne(n);
                  setOpen(false);
                }}
                className={cn("flex gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-secondary/60", !n.read && "bg-accent-soft/60")}
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-headline">
                  <Icon name={TYPE_ICON[n.type] ?? "Bell"} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-headline">{n.title}</p>
                  <p className="line-clamp-2 text-xs text-paragraph">{n.body}</p>
                  <p className="mt-1 text-[11px] text-muted">{formatRelative(new Date(n.createdAt))}</p>
                </div>
              </Link>
            ))}
          </div>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-2.5 text-center text-sm font-semibold text-headline hover:bg-secondary">
            Mở trung tâm nhắc nhở
          </Link>
        </div>
      )}
    </div>
  );
}
