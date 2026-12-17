"use client";

import { useState } from "react";
import { DeliveryChannels } from "./delivery-channels";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellOff, BellRing, CheckCheck, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Switch } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { formatRelative } from "@/lib/dates";
import { REMINDER_TYPE_META, type ReminderType } from "@/lib/reminder-logic";
import { cn } from "@/lib/utils";

interface N { id: number; type: string; title: string; body: string; link: string | null; read: boolean; createdAt: string }
interface R { id: number; type: string; label: string; time: string; days: string; enabled: boolean; lastFiredDate: string | null }

const DAYS = [
  { v: 1, l: "T2" }, { v: 2, l: "T3" }, { v: 3, l: "T4" }, { v: 4, l: "T5" }, { v: 5, l: "T6" }, { v: 6, l: "T7" }, { v: 0, l: "CN" },
];
const TYPE_ICON: Record<string, string> = { REMINDER: "AlarmClock", ACHIEVEMENT: "Award", GOAL: "Target", SYSTEM: "Sparkles" };

export function NotificationCenter({ items, reminders: initR, settings: initS, channels }: { items: N[]; reminders: R[]; settings: { remindersEnabled: boolean; maxRemindersPerDay: number; browserNotifications: boolean }; channels?: { devices: number; mail: boolean; emailReminders: boolean } }) {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [reminders, setReminders] = useState(initR);
  const [settings, setSettings] = useState(initS);
  const [adding, setAdding] = useState<{ type: string; time: string; label: string } | null>(null);
  const { toast } = useToast();
  const router = useRouter();
  const list = filter === "unread" ? items.filter((n) => !n.read) : items;

  const patchSettings = async (data: Partial<typeof settings>) => {
    setSettings((s) => ({ ...s, ...data }));
    await api("/api/settings", "PATCH", data).catch((e) => toast({ title: "Chưa lưu được", body: e.message, tone: "error" }));
    router.refresh();
  };

  const patchReminder = async (id: number, data: Partial<R>) => {
    setReminders((rs) => rs.map((r) => (r.id === id ? { ...r, ...data } : r)));
    try {
      await api(`/api/reminders/${id}`, "PATCH", data);
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    }
  };

  const enableBrowser = async () => {
    if (typeof Notification === "undefined") {
      toast({ title: "Trình duyệt không hỗ trợ thông báo hệ thống", body: "Bạn vẫn nhận nhắc nhở trong app như bình thường.", tone: "info" });
      return;
    }
    const p = await Notification.requestPermission();
    if (p === "granted") {
      await patchSettings({ browserNotifications: true });
      new Notification("Nova Academy", { body: "Thông báo hệ thống đã bật. Nova sẽ nhắc nhẹ nhàng khi app đang mở." });
    } else {
      toast({ title: "Chưa được cấp quyền", body: "Bạn có thể bật lại trong cài đặt trang của trình duyệt.", tone: "info" });
    }
  };

  /** Bọc thao tác: lỗi mạng/máy chủ hiện thành toast thay vì im lặng. */
  const attempt = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      toast({ title: "Chưa thực hiện được", body: (e as Error).message, tone: "error" });
    }
  };

  const checkNow = () =>
    attempt(async () => {
      const r = await api<{ created: N[] }>("/api/reminders/check", "POST");
      toast({ title: r.created.length ? `Tạo ${r.created.length} nhắc nhở mới` : "Không có nhắc nhở nào cần gửi lúc này", body: r.created.length ? undefined : "Nhắc chỉ gửi khi tới giờ và điều kiện thỏa (vd: chưa đạt mục tiêu).", tone: "info" });
      router.refresh();
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
      {/* Notification center */}
      <div className="order-2 lg:order-1">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            <Button size="sm" variant={filter === "all" ? "secondary" : "ghost"} onClick={() => setFilter("all")}>Tất cả ({items.length})</Button>
            <Button size="sm" variant={filter === "unread" ? "secondary" : "ghost"} onClick={() => setFilter("unread")}>Chưa đọc ({items.filter((n) => !n.read).length})</Button>
          </div>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => attempt(async () => { await api("/api/notifications", "PATCH", { all: true }); router.refresh(); })}><CheckCheck /> Đọc hết</Button>
            <Button size="sm" variant="ghost" onClick={() => attempt(async () => { const r = await api<{ deleted: number }>("/api/notifications", "DELETE"); toast({ title: `Đã dọn ${r.deleted} thông báo đã đọc`, tone: "success" }); router.refresh(); })}><Trash2 /> Dọn đã đọc</Button>
          </div>
        </div>
        {list.length === 0 ? (
          <EmptyState icon="BellRing" title="Không có thông báo" description="Khi tới giờ nhắc hoặc bạn mở khóa thành tích, thông báo sẽ xuất hiện ở đây." />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {list.map((n) => (
              <Link
                key={n.id}
                href={n.link ?? "#"}
                onClick={() => !n.read && api(`/api/notifications/${n.id}`, "PATCH", { read: true })}
                className={cn("flex gap-3 p-4 hover:bg-secondary/50", !n.read && "bg-brand-soft/50")}
              >
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", n.read ? "bg-secondary text-headline" : "bg-brand text-brand-ink")}>
                  <Icon name={TYPE_ICON[n.type] ?? "Bell"} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-headline">{n.title}</p>
                    {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-headline" aria-label="Chưa đọc" />}
                  </div>
                  <p className="text-sm text-paragraph">{n.body}</p>
                  <p className="mt-1 text-xs text-muted" suppressHydrationWarning>{formatRelative(new Date(n.createdAt))}</p>
                </div>
              </Link>
            ))}
          </Card>
        )}
      </div>

      {/* Reminder settings */}
      <div className="order-1 space-y-4 lg:order-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cài đặt nhắc học</CardTitle>
              <CardDescription>Chỉ nhắc khi cần, tối đa số lần bạn cho phép mỗi ngày.</CardDescription>
            </div>
            {settings.remindersEnabled ? <BellRing className="h-5 w-5 text-headline" /> : <BellOff className="h-5 w-5 text-muted" />}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-semibold text-headline">Bật nhắc nhở</p><p className="text-xs text-muted">Tắt hết khi bạn cần nghỉ ngơi</p></div>
              <Switch checked={settings.remindersEnabled} onChange={(v) => patchSettings({ remindersEnabled: v })} label="Bật nhắc nhở" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-semibold text-headline">Số lần nhắc tối đa / ngày</p><p className="text-xs text-muted">Ít mà đúng lúc sẽ dễ chịu hơn</p></div>
              <Select value={settings.maxRemindersPerDay} onChange={(e) => patchSettings({ maxRemindersPerDay: Number(e.target.value) })} className="w-20" aria-label="Số lần nhắc tối đa">
                {[0, 1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-semibold text-headline">Thông báo hệ điều hành</p><p className="text-xs text-muted">Popup khi tab đang mở nhưng bạn ở cửa sổ khác (thiết bị chưa bật thông báo đẩy)</p></div>
              {settings.browserNotifications ? (
                <Switch checked onChange={() => patchSettings({ browserNotifications: false })} label="Thông báo hệ điều hành" />
              ) : (
                <Button size="sm" variant="outline" onClick={enableBrowser}>Cho phép</Button>
              )}
            </div>
            <Button variant="secondary" size="sm" className="w-full" onClick={checkNow}><RefreshCw /> Kiểm tra nhắc nhở ngay</Button>
          </CardContent>
        </Card>

        {channels && <DeliveryChannels {...channels} />}

        <Card>
          <CardHeader>
            <div><CardTitle>Lịch nhắc</CardTitle><CardDescription>Mỗi lịch nhắc tối đa 1 lần/ngày.</CardDescription></div>
            <Button size="sm" variant="secondary" onClick={() => setAdding({ type: "STUDY_TIME", time: "20:00", label: "" })}><Plus /> Thêm</Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {adding && (
              <div className="animate-pop space-y-2 rounded-xl border border-line p-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label htmlFor="ra-type">Loại</Label>
                    <Select id="ra-type" value={adding.type} onChange={(e) => setAdding({ ...adding, type: e.target.value })}>
                      {Object.entries(REMINDER_TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </Select>
                  </div>
                  <div><Label htmlFor="ra-time">Giờ</Label><Input id="ra-time" type="time" value={adding.time} onChange={(e) => setAdding({ ...adding, time: e.target.value })} /></div>
                </div>
                <Input value={adding.label} onChange={(e) => setAdding({ ...adding, label: e.target.value })} placeholder="Tên (vd: Học sau giờ làm)" aria-label="Tên lịch nhắc" />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setAdding(null)}>Hủy</Button>
                  <Button size="sm" onClick={async () => {
                    try {
                      const r = await api<{ reminder: R }>("/api/reminders", "POST", { ...adding, label: adding.label || REMINDER_TYPE_META[adding.type as ReminderType].label });
                      setReminders((rs) => [...rs, r.reminder].sort((a, b) => a.time.localeCompare(b.time)));
                      setAdding(null);
                    } catch (e) { toast({ title: "Chưa thêm được", body: (e as Error).message, tone: "error" }); }
                  }}>Lưu</Button>
                </div>
              </div>
            )}
            {reminders.length === 0 && <p className="text-sm text-muted">Chưa có lịch nhắc nào.</p>}
            {reminders.map((r) => {
              const days = r.days.split(",").filter(Boolean).map(Number);
              return (
                <div key={r.id} className={cn("rounded-xl border p-3", r.enabled ? "border-line" : "border-dashed border-line opacity-60")}>
                  <div className="flex items-center gap-3">
                    <input type="time" value={r.time} onChange={(e) => patchReminder(r.id, { time: e.target.value })} className="rounded-lg border border-line bg-surface px-2 py-1 font-display text-lg font-bold text-headline" aria-label="Giờ nhắc" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-headline">{r.label}</p>
                      <p className="text-[11px] text-muted">{REMINDER_TYPE_META[r.type as ReminderType]?.hint}</p>
                    </div>
                    <Switch checked={r.enabled} onChange={(v) => patchReminder(r.id, { enabled: v })} label={`Bật ${r.label}`} />
                  </div>
                  <div className="mt-2 flex items-center gap-1">
                    {DAYS.map((d) => {
                      const on = days.includes(d.v);
                      return (
                        <button
                          key={d.v}
                          onClick={() => patchReminder(r.id, { days: (on ? days.filter((x) => x !== d.v) : [...days, d.v]).join(",") })}
                          className={cn("h-7 w-8 rounded-md text-[11px] font-semibold", on ? "bg-headline text-bg" : "bg-secondary text-muted")}
                          aria-pressed={on}
                        >
                          {d.l}
                        </button>
                      );
                    })}
                    <Badge tone="outline" className="ml-auto">{r.lastFiredDate === new Date().toLocaleDateString("sv-SE") ? "Đã xử lý hôm nay" : "Chờ tới giờ"}</Badge>
                    <button onClick={async () => { await api(`/api/reminders/${r.id}`, "DELETE"); setReminders((rs) => rs.filter((x) => x.id !== r.id)); }} className="ml-1 text-muted hover:text-danger" aria-label="Xóa lịch nhắc"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
