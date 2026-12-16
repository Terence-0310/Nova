"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/api-client";

export function ForgotForm({ mail }: { mail: boolean }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/auth/forgot", "POST", { email });
      setSent(r.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="font-display text-3xl font-bold text-headline">Quên mật khẩu</h2>
      {!mail ? (
        <p className="mt-6 rounded-xl bg-secondary p-4 text-sm text-headline">
          Máy chủ này chưa bật gửi email. Hãy nhờ quản trị viên đặt lại mật khẩu tạm cho bạn (trang Quản trị → biểu tượng chìa khóa).
        </p>
      ) : sent ? (
        <p className="mt-6 flex gap-3 rounded-xl bg-secondary p-4 text-sm text-headline" role="status">
          <MailCheck className="h-5 w-5 shrink-0" /> {sent}
        </p>
      ) : (
        <>
          <p className="mt-2 text-paragraph">Nhập email đã đăng ký, Nova sẽ gửi liên kết đặt mật khẩu mới (dùng được trong 60 phút).</p>
          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@vidu.com" autoFocus />
            </div>
            {error && (
              <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy || !email}>
              {busy ? "Đang gửi…" : "Gửi liên kết"} <ArrowRight />
            </Button>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm text-paragraph">
        <Link href="/login" className="font-semibold text-headline underline underline-offset-4">Quay lại đăng nhập</Link>
      </p>
    </div>
  );
}
