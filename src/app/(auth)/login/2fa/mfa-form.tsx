"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { safeNextPath } from "@/lib/auth/permissions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { EmailText } from "@/components/email-text";

export function MfaForm({ email }: { email: string }) {
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<{ next: string; usedRecovery: boolean }>("/api/auth/mfa", "POST", { code });
      const safeNext = safeNextPath(params.get("next"));
      // Vừa dùng mã khôi phục → đưa tới trang Bảo mật để tạo mã mới / kiểm tra thiết bị
      window.location.assign(r.usedRecovery ? "/settings/security?recovery=used" : r.next === "/onboarding" ? r.next : safeNext ?? r.next);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink"><ShieldCheck className="h-6 w-6" /></span>
      <h2 className="mt-5 font-display text-3xl font-bold text-headline">Xác thực hai lớp</h2>
      <p className="mt-2 text-paragraph">
        {recovery ? "Nhập một mã khôi phục bạn đã lưu (mỗi mã dùng được một lần)." : "Mở ứng dụng xác thực trên điện thoại và nhập mã 6 số của Nova Academy."}
      </p>
      <p className="mt-1 text-sm text-muted"><EmailText email={email} /></p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <div>
          <Label htmlFor="mfa-code">{recovery ? "Mã khôi phục" : "Mã 6 số"}</Label>
          <Input
            id="mfa-code"
            key={recovery ? "rc" : "totp"}
            value={code}
            onChange={(e) => setCode(recovery ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode={recovery ? "text" : "numeric"}
            autoComplete="one-time-code"
            placeholder={recovery ? "xxxxx-xxxxx" : "123456"}
            className="font-mono text-lg tracking-[0.3em]"
            autoFocus
            required
          />
        </div>
        {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={busy || (!recovery && code.length !== 6) || (recovery && code.trim().length < 10)}>
          {busy ? "Đang kiểm tra…" : "Xác nhận"} <ArrowRight />
        </Button>
      </form>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" className="inline-flex items-center gap-1.5 text-muted underline underline-offset-4 hover:text-headline" onClick={() => { setRecovery((r) => !r); setCode(""); setError(""); }}>
          <KeyRound className="h-4 w-4" /> {recovery ? "Dùng mã 6 số" : "Mất điện thoại? Dùng mã khôi phục"}
        </button>
        <Link href="/login" className="text-muted underline underline-offset-4 hover:text-headline">Đăng nhập lại</Link>
      </div>
    </div>
  );
}
