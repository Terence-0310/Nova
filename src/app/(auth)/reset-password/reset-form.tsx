"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/api-client";

export function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError("Hai mật khẩu chưa khớp.");
    setError("");
    setBusy(true);
    try {
      const r = await api<{ next: string }>("/api/auth/reset", "POST", { token, password });
      window.location.assign(r.next);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="font-display text-3xl font-bold text-headline">Đặt mật khẩu mới</h2>
      {!token ? (
        <p className="mt-6 rounded-xl bg-secondary p-4 text-sm text-headline">
          Liên kết thiếu mã. Hãy mở lại đúng liên kết trong email, hoặc <Link href="/forgot-password" className="underline">yêu cầu liên kết mới</Link>.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          <div>
            <Label htmlFor="password">Mật khẩu mới</Label>
            <Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            <p className="mt-1.5 text-xs text-muted">Ít nhất 8 ký tự, có cả chữ và số. Các thiết bị khác sẽ bị đăng xuất.</p>
          </div>
          <div>
            <Label htmlFor="confirm">Nhập lại mật khẩu</Label>
            <Input id="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error && (
            <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy || !password}>
            {busy ? "Đang lưu…" : "Lưu và đăng nhập"} <ArrowRight />
          </Button>
        </form>
      )}
    </div>
  );
}
