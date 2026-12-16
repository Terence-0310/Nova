"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Shield, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";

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

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "—");

export function UserTable({ users, meId, totalLessons }: { users: Row[]; meId: number; totalLessons: number }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const { toast } = useToast();
  const rows = useMemo(() => users.filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(q.toLowerCase())), [users, q]);

  const resetPassword = async (u: Row) => {
    if (!confirm(`Đặt lại mật khẩu cho ${u.email}? Người này sẽ bị đăng xuất khỏi mọi thiết bị.`)) return;
    try {
      const r = await api<{ password: string }>(`/api/admin/users/${u.id}/password`, "POST");
      await navigator.clipboard?.writeText(r.password).catch(() => undefined);
      window.prompt(`Mật khẩu tạm cho ${u.email} (đã chép vào clipboard, chỉ hiện một lần):`, r.password);
    } catch (e) {
      toast({ title: "Không đặt lại được", body: (e as Error).message, tone: "error" });
    }
  };

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast({ title: msg, tone: "success" });
      router.refresh();
    } catch (e) {
      toast({ title: "Không thực hiện được", body: (e as Error).message, tone: "error" });
    }
  };

  return (
    <Card className="overflow-hidden">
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
                    {u.role === "ADMIN" && <Badge tone="navy">Admin</Badge>}
                    {!u.onboarded && <Badge tone="muted">Chưa thiết lập</Badge>}
                  </div>
                  <p className="text-xs text-muted">{u.email}</p>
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
                      <button
                        onClick={() => run(() => api(`/api/admin/users/${u.id}`, "PATCH", { role: u.role === "ADMIN" ? "USER" : "ADMIN" }), u.role === "ADMIN" ? "Đã bỏ quyền quản trị" : "Đã cấp quyền quản trị")}
                        className="rounded-lg p-1.5 text-muted hover:bg-secondary hover:text-headline"
                        title={u.role === "ADMIN" ? "Bỏ quyền quản trị" : "Cấp quyền quản trị"}
                        aria-label={u.role === "ADMIN" ? "Bỏ quyền quản trị" : "Cấp quyền quản trị"}
                      >
                        <Shield className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => resetPassword(u)}
                        className="rounded-lg p-1.5 text-muted hover:bg-secondary hover:text-headline"
                        title="Đặt lại mật khẩu"
                        aria-label={`Đặt lại mật khẩu ${u.email}`}
                      >
                        <KeyRound className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => confirm(`Xóa vĩnh viễn tài khoản ${u.email} và toàn bộ dữ liệu học?`) && run(() => api(`/api/admin/users/${u.id}`, "DELETE"), "Đã xóa tài khoản")}
                        className="rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                        title="Xóa tài khoản"
                        aria-label={`Xóa tài khoản ${u.email}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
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
