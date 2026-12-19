"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, KeyRound, Shield, ShieldOff, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { ROLE_INFO, decideUserAction, toRole, type Permission, type UserAction } from "@/lib/auth/permissions";
import { EmailText } from "@/components/email-text";
import { formatDate } from "@/lib/dates";

interface Row {
  id: number;
  email: string;
  name: string;
  role: string;
  onboarded: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  lastStudy: string | null;
  lessonsDone: number;
  notes: number;
  attempts: number;
}

const fmt = (iso: string | null) => (iso ? formatDate(iso) : "—");

export function UserTable({ users, meId, myPermissions, adminCount, totalLessons }: { users: Row[]; meId: number; myPermissions: Permission[]; adminCount: number; totalLessons: number }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  // Vai trò của mình suy từ quyền được cấp (server đã quyết định); chính sách giống hệt phía server để nút bị khóa kèm lý do
  const myRole = myPermissions.includes("users.role") ? "ADMIN" : "USER";
  const decide = (u: Row, action: UserAction) => decideUserAction({ actor: { id: meId, role: myRole }, target: { id: u.id, role: u.role }, action, adminCount });
  const router = useRouter();
  const { toast } = useToast();
  const rows = useMemo(() => users.filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(q.toLowerCase())), [users, q]);

  const resetPassword = async (u: Row) => {
    if (!confirm(`Đặt lại mật khẩu cho ${u.email}? Người này sẽ bị đăng xuất khỏi mọi thiết bị.`)) return;
    try {
      setBusy(u.id);
      const r = await api<{ password: string }>(`/api/admin/users/${u.id}/password`, "POST");
      setTemp({ email: u.email, password: r.password });
      await navigator.clipboard?.writeText(r.password).catch(() => undefined);
    } catch (e) {
      toast({ title: "Không đặt lại được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const run = async (id: number, fn: () => Promise<unknown>, msg: string) => {
    setBusy(id);
    try {
      await fn();
      toast({ title: msg, tone: "success" });
      router.refresh();
    } catch (e) {
      toast({ title: "Không thực hiện được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const toggleRole = (u: Row) => {
    const promote = toRole(u.role) !== "ADMIN";
    const ask = promote
      ? `Cấp quyền quản trị cho ${u.email}? Người này sẽ quản lý được người dùng và kho tri thức.`
      : `Thu quyền quản trị của ${u.email}? Người này trở thành học viên, dữ liệu học giữ nguyên.`;
    if (!confirm(ask)) return;
    run(u.id, () => api(`/api/admin/users/${u.id}`, "PATCH", { role: promote ? "ADMIN" : "USER" }), promote ? "Đã cấp quyền quản trị" : "Đã thu quyền quản trị");
  };

  const actionButton = ({ u, action, onClick, label, icon, danger }: { u: Row; action: UserAction; onClick: () => void; label: string; icon: React.ReactNode; danger?: boolean }) => {
    const d = decide(u, action);
    const reason = d.ok ? label : `${label} — ${d.message}`;
    return (
      <button
        key={action}
        type="button"
        onClick={onClick}
        disabled={!d.ok || busy === u.id}
        className={`rounded-lg p-1.5 text-muted disabled:cursor-not-allowed disabled:opacity-35 ${danger ? "enabled:hover:bg-danger-soft enabled:hover:text-danger" : "enabled:hover:bg-secondary enabled:hover:text-headline"}`}
        title={reason}
        aria-label={`${label} ${u.email}${d.ok ? "" : ` (không khả dụng: ${d.message})`}`}
      >
        {icon}
      </button>
    );
  };

  return (
    <Card className="overflow-hidden">
      {temp && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-brand-soft/60 p-4 text-sm">
          <KeyRound className="h-4 w-4 text-headline" aria-hidden />
          <span className="text-paragraph">
            Mật khẩu tạm cho <b><EmailText email={temp.email} /></b> (chỉ hiện một lần, đã thử chép vào clipboard):
          </span>
          <code className="rounded-md border border-line bg-surface px-2 py-1 font-mono text-base font-bold text-headline">{temp.password}</code>
          <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-headline hover:bg-secondary" onClick={() => navigator.clipboard?.writeText(temp.password).then(() => toast({ title: "Đã chép mật khẩu tạm", tone: "success" }), () => undefined)}>
            <Copy className="h-4 w-4" /> Chép
          </button>
          <button type="button" className="ml-auto rounded-lg p-1 text-muted hover:bg-secondary" onClick={() => setTemp(null)} aria-label="Đóng mật khẩu tạm">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex items-center gap-3 border-b border-line p-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo email hoặc tên…" className="max-w-sm" aria-label="Tìm người dùng" />
        <span className="text-sm text-muted">{rows.length} người dùng</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2">Người dùng</th>
              <th className="px-4 py-2">Tiến độ</th>
              <th className="px-4 py-2">Quiz · ghi chú</th>
              <th className="px-4 py-2">Học gần nhất</th>
              <th className="px-4 py-2">Đăng nhập</th>
              <th className="px-4 py-2">Tham gia</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-headline">{u.name}</span>
                    <Badge tone={toRole(u.role) === "ADMIN" ? "navy" : "muted"}>{ROLE_INFO[toRole(u.role)].label}</Badge>
                    {u.id === meId && <Badge tone="muted">Bạn</Badge>}
                    {!u.onboarded && <Badge tone="muted">Chưa thiết lập</Badge>}
                  </div>
                  <p className="text-xs text-muted"><EmailText email={u.email} /></p>
                </td>
                <td className="px-4 py-3 text-headline">
                  {u.lessonsDone}/{totalLessons} bài
                </td>
                <td className="px-4 py-3 text-paragraph">
                  {u.attempts} · {u.notes}
                </td>
                <td className="px-4 py-3 text-paragraph">{u.lastStudy ?? "—"}</td>
                <td className="px-4 py-3 text-paragraph">{fmt(u.lastLoginAt)}</td>
                <td className="px-4 py-3 text-paragraph">{fmt(u.createdAt)}</td>
                <td className="px-4 py-3">
                  {u.id !== meId && (
                    <div className="flex justify-end gap-1">
                      {toRole(u.role) === "ADMIN"
                        ? actionButton({ u, action: "demote", onClick: () => toggleRole(u), label: "Thu quyền quản trị", icon: <ShieldOff className="h-4 w-4" /> })
                        : actionButton({ u, action: "promote", onClick: () => toggleRole(u), label: "Cấp quyền quản trị", icon: <Shield className="h-4 w-4" /> })}
                      {actionButton({ u, action: "reset-password", onClick: () => resetPassword(u), label: "Đặt lại mật khẩu", icon: <KeyRound className="h-4 w-4" /> })}
                      {actionButton({
                        u,
                        action: "delete",
                        danger: true,
                        onClick: () => {
                          if (confirm(`Xóa vĩnh viễn tài khoản ${u.email} và toàn bộ dữ liệu học? Không thể hoàn tác.`)) run(u.id, () => api(`/api/admin/users/${u.id}`, "DELETE"), "Đã xóa tài khoản");
                        },
                        label: "Xóa tài khoản",
                        icon: <Trash2 className="h-4 w-4" />,
                      })}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
