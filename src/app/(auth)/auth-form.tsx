"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { safeNextPath } from "@/lib/auth/permissions";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { LogoBadge } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { GOOGLE_ERRORS, GoogleButton } from "@/components/auth/google-button";

export function AuthForm({ mode, signupOpen = true, google = false }: { mode: "login" | "register"; signupOpen?: boolean; google?: boolean }) {
  const params = useSearchParams();
  const safeNext = safeNextPath(params.get("next"));
  const errorParam = params.get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState(errorParam ? (GOOGLE_ERRORS[errorParam] ?? "") : "");
  const [busy, setBusy] = useState(false);
  const isLogin = mode === "login";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<{ next: string; mfa?: boolean }>(`/api/auth/${mode}`, "POST", isLogin ? { email, password } : { email, password, name });
      // Đã bật xác thực hai lớp → sang bước nhập mã (giữ lại ?next)
      if (r.mfa) return window.location.assign(`/login/2fa${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`);
      // Chỉ chuyển tới đường dẫn nội bộ (chống open redirect, kể cả dạng "/\evil.com")
      window.location.assign(r.next === "/onboarding" ? r.next : safeNext ?? r.next);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-8 flex items-center gap-2 lg:hidden">
        <LogoBadge />
        <span className="font-display text-lg font-bold text-headline">Nova Academy</span>
      </div>
      <h2 className="font-display text-3xl font-bold text-headline">{isLogin ? "Chào mừng quay lại" : "Tạo tài khoản"}</h2>
      <p className="mt-2 text-paragraph">{isLogin ? "Đăng nhập để học tiếp đúng chỗ bạn dừng." : "Miễn phí. Tiến độ học được lưu vào tài khoản của riêng bạn."}</p>

      {!isLogin && !signupOpen ? (
        <p className="mt-8 rounded-xl bg-secondary p-4 text-sm text-headline">Hiện chưa mở đăng ký tài khoản mới. Hãy liên hệ quản trị viên.</p>
      ) : (
        <>
        {google && (
          <div className="mt-8">
            <GoogleButton href={`/api/auth/google${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`} label={isLogin ? "Đăng nhập với Google" : "Đăng ký với Google"} />
            <div className="mt-6 flex items-center gap-3 text-xs text-muted" aria-hidden>
              <span className="h-px flex-1 bg-line" /> hoặc dùng email <span className="h-px flex-1 bg-line" />
            </div>
          </div>
        )}
        <form onSubmit={submit} className={google ? "mt-6 space-y-4" : "mt-8 space-y-4"} noValidate>
          {!isLogin && (
            <div>
              <Label htmlFor="name">Tên hiển thị</Label>
              <Input id="name" autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Minh" maxLength={40} />
            </div>
          )}
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@vidu.com" autoFocus />
          </div>
          <div>
            <Label htmlFor="password">Mật khẩu</Label>
            <div className="relative">
              <Input
                id="password"
                type={show ? "text" : "password"}
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
              />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:text-headline" aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {!isLogin && <p className="mt-1.5 text-xs text-muted">Ít nhất 8 ký tự, có cả chữ và số.</p>}
            {isLogin && (
              <p className="mt-1.5 text-right text-xs">
                <Link href="/forgot-password" className="text-muted underline underline-offset-4 hover:text-headline">Quên mật khẩu?</Link>
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Đang xử lý…" : isLogin ? "Đăng nhập" : "Tạo tài khoản"} <ArrowRight />
          </Button>
          {!isLogin && <p className="text-center text-xs text-muted">Sau khi tạo tài khoản, Nova gửi thư xác nhận tới email của bạn.</p>}
        </form>
        </>
      )}

      <p className="mt-6 text-center text-sm text-paragraph">
        {isLogin ? (
          <>
            Chưa có tài khoản?{" "}
            <Link href="/register" className="font-semibold text-headline underline underline-offset-4">
              Đăng ký
            </Link>
          </>
        ) : (
          <>
            Đã có tài khoản?{" "}
            <Link href="/login" className="font-semibold text-headline underline underline-offset-4">
              Đăng nhập
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
