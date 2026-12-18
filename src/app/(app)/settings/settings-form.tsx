"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, FileJson, KeyRound, LogOut, MonitorSmartphone, Moon, RotateCcw, ShieldCheck, Sun, TriangleAlert, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { ROLE_INFO, toRole } from "@/lib/auth/permissions";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";
import { ACTIVE_TRACKS } from "@/lib/tracks";

interface S { theme: string; dailyGoalMinutes: number; dailyGoalCards: number; weeklyGoalLessons: number; weeklyGoalDays: number; pomodoroMinutes: number; breakMinutes: number; readingFontSize: string; passScore: number; activeTrack: string }
interface Account { email: string; role: string; createdAt: string; sessions: number; mfa: boolean; emailVerified: boolean }

export function SettingsForm({ user, settings, account }: { user: { name: string; goal: string }; settings: S; account: Account }) {
  const [form, setForm] = useState({ ...settings, name: user.name, goal: user.goal });
  const [saving, setSaving] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [pw, setPw] = useState({ current: "", next: "" });
  const [deletePw, setDeletePw] = useState("");
  const { toast } = useToast();
  const router = useRouter();

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await api("/api/settings", "PATCH", form);
      document.documentElement.classList.toggle("dark", form.theme === "dark");
      document.documentElement.classList.remove("text-size-sm", "text-size-md", "text-size-lg");
      document.documentElement.classList.add(`text-size-${form.readingFontSize}`);
      toast({ title: "Đã lưu cài đặt", tone: "success" });
      router.refresh();
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    try {
      await api("/api/auth/password", "POST", pw);
      setPw({ current: "", next: "" });
      toast({ title: "Đã đổi mật khẩu", body: "Các thiết bị khác đã được đăng xuất.", tone: "success" });
    } catch (e) {
      toast({ title: "Chưa đổi được mật khẩu", body: (e as Error).message, tone: "error" });
    }
  };

  const logout = async () => {
    await api("/api/auth/logout", "POST").catch(() => undefined);
    window.location.assign("/login");
  };

  const logoutOthers = async () => {
    await api("/api/auth/sessions", "DELETE");
    toast({ title: "Đã đăng xuất các thiết bị khác", tone: "success" });
    router.refresh();
  };

  const deleteAccount = async () => {
    if (!confirm("Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu học? Không thể hoàn tác.")) return;
    try {
      await api("/api/auth/account", "DELETE", { password: deletePw });
      window.location.assign("/register");
    } catch (e) {
      toast({ title: "Chưa xóa được", body: (e as Error).message, tone: "error" });
    }
  };

  const reset = async () => {
    try {
      await api("/api/reset", "POST", { confirm: confirmText });
      toast({ title: "Đã làm mới dữ liệu học", tone: "success" });
      window.location.assign("/onboarding");
    } catch (e) {
      toast({ title: "Chưa thực hiện", body: (e as Error).message, tone: "error" });
    }
  };

  const num = (k: keyof S, min: number, max: number) => (
    <Input id={k} type="number" min={min} max={max} value={form[k] as number} onChange={(e) => set(k, Number(e.target.value) as never)} />
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader><div><CardTitle>Hồ sơ</CardTitle><CardDescription>Nova dùng tên để chào bạn, mục tiêu để nhắc bạn vì sao bắt đầu.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div><Label htmlFor="name">Tên hiển thị</Label><Input id="name" value={form.name} maxLength={40} onChange={(e) => set("name", e.target.value)} /></div>
          <div><Label htmlFor="goal">Mục tiêu học</Label><Input id="goal" value={form.goal} maxLength={200} onChange={(e) => set("goal", e.target.value)} placeholder="VD: Xin thực tập Frontend" /></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><div><CardTitle>Mục tiêu & nhịp học</CardTitle><CardDescription>Đặt mục tiêu vừa sức — dễ đạt mỗi ngày quan trọng hơn mục tiêu lớn.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><Label htmlFor="dailyGoalMinutes">Phút học mỗi ngày</Label>{num("dailyGoalMinutes", 5, 240)}</div>
          <div><Label htmlFor="dailyGoalCards">Flashcards mỗi ngày</Label>{num("dailyGoalCards", 0, 200)}</div>
          <div><Label htmlFor="weeklyGoalLessons">Bài học mỗi tuần</Label>{num("weeklyGoalLessons", 1, 50)}</div>
          <div><Label htmlFor="weeklyGoalDays">Số ngày học mỗi tuần</Label>{num("weeklyGoalDays", 1, 7)}</div>
          <div><Label htmlFor="passScore">Điểm qua bài (%)</Label>{num("passScore", 50, 100)}</div>
          <div>
            <Label htmlFor="activeTrack">Lộ trình đang học</Label>
            <Select id="activeTrack" value={form.activeTrack} onChange={(e) => set("activeTrack", e.target.value)}>
              {ACTIVE_TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><div><CardTitle>Giao diện & tập trung</CardTitle><CardDescription>Light mode được tối ưu theo bảng màu chính.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label>Chế độ màu</Label>
            <div className="flex gap-2">
              {[{ v: "light", l: "Sáng", I: Sun }, { v: "dark", l: "Tối", I: Moon }].map(({ v, l, I }) => (
                <button key={v} onClick={() => set("theme", v)} className={cn("flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-semibold", form.theme === v ? "border-stroke bg-brand text-brand-ink" : "border-line text-paragraph")}>
                  <I className="h-4 w-4" /> {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="font">Cỡ chữ bài học</Label>
            <Select id="font" value={form.readingFontSize} onChange={(e) => set("readingFontSize", e.target.value)}>
              <option value="sm">Nhỏ</option><option value="md">Vừa</option><option value="lg">Lớn</option>
            </Select>
          </div>
          <div><Label htmlFor="pomodoroMinutes">Pomodoro (phút)</Label>{num("pomodoroMinutes", 5, 90)}</div>
          <div><Label htmlFor="breakMinutes">Nghỉ (phút)</Label>{num("breakMinutes", 1, 30)}</div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="lg" onClick={save} disabled={saving}>{saving ? "Đang lưu…" : "Lưu cài đặt"}</Button>
      </div>

      <Card>
        <CardHeader><div><CardTitle>Tài khoản</CardTitle><CardDescription>Dữ liệu học được lưu trên máy chủ theo tài khoản này — đăng nhập ở đâu cũng học tiếp được.</CardDescription></div><UserRound className="h-5 w-5 text-headline" /></CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary p-3 text-sm">
            <div>
              <p className="font-semibold text-headline">{account.email}</p>
              <p className="text-xs text-muted">
                {ROLE_INFO[toRole(account.role)].label} · Tham gia {new Date(account.createdAt).toLocaleDateString("vi-VN")} · {account.sessions} thiết bị đang đăng nhập
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {account.sessions > 1 && <Button variant="outline" size="sm" onClick={logoutOthers}><MonitorSmartphone /> Đăng xuất thiết bị khác</Button>}
              <Button variant="dark" size="sm" onClick={logout}><LogOut /> Đăng xuất</Button>
            </div>
          </div>
          <Link href="/settings/security" className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm transition-colors hover:bg-brand-soft" data-testid="security-link">
            <ShieldCheck className={cn("h-5 w-5 shrink-0", account.mfa ? "text-success" : "text-warning")} />
            <span className="flex-1">
              <span className="block font-semibold text-headline">Bảo mật đăng nhập</span>
              <span className="block text-xs text-muted">
                Xác thực hai lớp: {account.mfa ? "đang bật" : "chưa bật"} · Email: {account.emailVerified ? "đã xác nhận" : "chưa xác nhận"} · Đăng nhập bằng Google
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted" />
          </Link>
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-headline"><KeyRound className="h-4 w-4" /> Đổi mật khẩu</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div><Label htmlFor="pw-current">Mật khẩu hiện tại</Label><Input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
              <div><Label htmlFor="pw-next">Mật khẩu mới</Label><Input id="pw-next" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
              <Button variant="secondary" disabled={!pw.current || pw.next.length < 8} onClick={changePassword}>Đổi mật khẩu</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <a href="/api/export" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-headline hover:bg-secondary"><FileJson className="h-4 w-4" /> Tải toàn bộ dữ liệu của tôi (JSON)</a>
            <p className="text-xs text-muted">Bản xuất gồm tiến độ, điểm, ghi chú, flashcards và lịch sử học.</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-danger/40">
        <CardHeader><div><CardTitle className="flex items-center gap-2"><TriangleAlert className="h-4 w-4 text-danger" /> Bắt đầu lại từ đầu</CardTitle><CardDescription>Xóa toàn bộ tiến độ, ghi chú, lịch sử của tài khoản này. Tài khoản, nội dung bài học, khóa đã ghi danh cùng XP, Nova Stars và Khiên đã nhận được giữ lại (học lại không cộng thưởng lần hai). Nên tải bản xuất JSON trước.</CardDescription></div></CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div className="flex-1">
            <Label htmlFor="confirm">Gõ <b>BAT DAU LAI</b> để xác nhận</Label>
            <Input id="confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="BAT DAU LAI" />
          </div>
          <Button variant="danger" disabled={confirmText !== "BAT DAU LAI"} onClick={reset}><RotateCcw /> Xóa dữ liệu học</Button>
        </CardContent>
        <CardContent className="flex flex-wrap items-end gap-2 border-t border-line pt-4">
          <div className="flex-1">
            <Label htmlFor="delete-pw">Xóa vĩnh viễn tài khoản — nhập mật khẩu để xác nhận</Label>
            <Input id="delete-pw" type="password" autoComplete="current-password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} />
          </div>
          <Button variant="danger" disabled={!deletePw} onClick={deleteAccount}><TriangleAlert /> Xóa tài khoản</Button>
        </CardContent>
      </Card>
    </div>
  );
}
