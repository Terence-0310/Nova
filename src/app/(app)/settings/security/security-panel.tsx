"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, KeyRound, Mail, ShieldAlert, ShieldCheck, Smartphone, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { GOOGLE_ERRORS, GoogleButton, GoogleMark } from "@/components/auth/google-button";
import { useToast } from "@/components/toast";
import { api } from "@/lib/api-client";

interface Props {
  email: string;
  isAdmin: boolean;
  notice: "admin" | "recovery" | "linked" | null;
  googleError: string | null;
  mfa: { since: string; recoveryLeft: number } | null;
  emailVerified: boolean;
  mail: boolean;
  google: { enabled: boolean; linked: boolean };
}

const Status = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${ok ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>{children}</span>
);

export function SecurityPanel(p: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [setup, setSetup] = useState<{ secret: string; qrSvg: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [manage, setManage] = useState<"disable" | "regen" | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const run = async <T,>(fn: () => Promise<T>, ok?: (r: T) => void) => {
    setBusy(true);
    try {
      ok?.(await fn());
    } catch (e) {
      toast({ title: "Chưa thực hiện được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const start = () => run(() => api<{ secret: string; qrSvg: string }>("/api/auth/mfa/setup", "POST"), (r) => { setSetup(r); setCode(""); });
  const enable = () =>
    run(() => api<{ recoveryCodes: string[] }>("/api/auth/mfa/enable", "POST", { code }), (r) => {
      setCodes(r.recoveryCodes);
      setSetup(null);
      setCode("");
      toast({ title: "Đã bật xác thực hai lớp", body: "Các thiết bị khác đã được đăng xuất.", tone: "success" });
    });
  const submitManage = () =>
    run(
      () => api<{ recoveryCodes?: string[] }>(manage === "disable" ? "/api/auth/mfa/disable" : "/api/auth/mfa/recovery", "POST", { code }),
      (r) => {
        setCode("");
        setManage(null);
        if (r.recoveryCodes) setCodes(r.recoveryCodes);
        else {
          toast({ title: "Đã tắt xác thực hai lớp", tone: "success" });
          router.refresh();
        }
      },
    );
  const resend = () => run(() => api<{ message: string }>("/api/auth/verify-email/resend", "POST"), (r) => toast({ title: "Đã gửi thư xác nhận", body: r.message, tone: "success" }));
  const unlink = () => run(() => api<{ message: string }>("/api/auth/google", "DELETE"), (r) => { toast({ title: "Đã gỡ liên kết Google", body: r.message, tone: "success" }); router.refresh(); });

  const codesText = codes ? `Mã khôi phục Nova Academy (${p.email})\nMỗi mã dùng được một lần khi mất điện thoại.\n\n${codes.join("\n")}\n` : "";
  const copy = async () => {
    await navigator.clipboard.writeText(codesText).catch(() => undefined);
    setCopied(true);
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([codesText], { type: "text/plain" }));
    a.download = "nova-academy-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-6">
      {p.notice === "admin" && !p.mfa && (
        <p role="alert" className="flex gap-2 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-headline">
          <ShieldAlert className="h-5 w-5 shrink-0 text-warning" /> Tài khoản quản trị cần bật xác thực hai lớp trước khi vào khu vực Quản trị. Chỉ mất khoảng 1 phút.
        </p>
      )}
      {p.notice === "recovery" && (
        <p role="alert" className="rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-headline">
          Bạn vừa đăng nhập bằng mã khôi phục (còn {p.mfa?.recoveryLeft ?? 0} mã). Nếu đã mất điện thoại, hãy tắt rồi bật lại xác thực hai lớp với thiết bị mới, hoặc tạo bộ mã khôi phục mới.
        </p>
      )}
      {p.notice === "linked" && <p role="status" className="rounded-xl bg-success-soft p-4 text-sm text-success">Đã liên kết tài khoản Google.</p>}
      {p.googleError && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-sm text-danger">{GOOGLE_ERRORS[p.googleError] ?? "Chưa liên kết được Google."}</p>}

      {/* ── Xác thực hai lớp ── */}
      <Card data-testid="mfa-card">
        <CardHeader>
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">Xác thực hai lớp {p.mfa ? <Status ok>Đang bật</Status> : <Status ok={false}>Chưa bật</Status>}</CardTitle>
            <CardDescription>Đăng nhập cần thêm mã 6 số từ ứng dụng trên điện thoại (Google Authenticator, Microsoft Authenticator…). Lộ mật khẩu cũng không ai vào được tài khoản.{p.isAdmin && " Bắt buộc với quản trị viên."}</CardDescription>
          </div>
          <ShieldCheck className="h-5 w-5 text-headline" />
        </CardHeader>
        <CardContent className="space-y-4">
          {codes ? (
            <div className="space-y-3" data-testid="recovery-codes">
              <p className="text-sm font-semibold text-headline">Lưu 10 mã khôi phục này ở nơi an toàn (trình quản lý mật khẩu, giấy cất kỹ). Chúng chỉ hiện MỘT lần.</p>
              <ul className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-4 font-mono text-sm text-headline sm:grid-cols-2">
                {codes.map((c) => <li key={c}>{c}</li>)}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={copy}>{copied ? <Check /> : <Copy />} {copied ? "Đã sao chép" : "Sao chép"}</Button>
                <Button variant="outline" size="sm" onClick={download}><Download /> Tải file .txt</Button>
                <Button size="sm" onClick={() => { setCodes(null); router.refresh(); }}>Tôi đã lưu mã</Button>
              </div>
            </div>
          ) : p.mfa ? (
            <>
              <p className="text-sm text-paragraph">Bật từ {new Date(p.mfa.since).toLocaleDateString("vi-VN")} · Còn <strong>{p.mfa.recoveryLeft}</strong> mã khôi phục chưa dùng.</p>
              {manage ? (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div>
                    <Label htmlFor="mfa-manage">{manage === "disable" ? "Nhập mã 6 số (hoặc mã khôi phục) để tắt" : "Nhập mã 6 số để tạo mã khôi phục mới"}</Label>
                    <Input id="mfa-manage" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" className="font-mono" autoFocus />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => { setManage(null); setCode(""); }}>Hủy</Button>
                    <Button variant={manage === "disable" ? "danger" : "secondary"} disabled={busy || code.trim().length < 6} onClick={submitManage}>{manage === "disable" ? "Tắt 2FA" : "Tạo mã mới"}</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setManage("regen")}><KeyRound /> Tạo lại mã khôi phục</Button>
                  <Button variant="danger" size="sm" onClick={() => setManage("disable")}>Tắt xác thực hai lớp</Button>
                </div>
              )}
              {p.isAdmin && manage === "disable" && <p className="text-xs text-warning">Tắt rồi thì tài khoản quản trị không vào được khu vực Quản trị cho tới khi bật lại.</p>}
            </>
          ) : setup ? (
            <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
              <img src={`data:image/svg+xml;utf8,${encodeURIComponent(setup.qrSvg)}`} alt="Mã QR để thêm Nova Academy vào ứng dụng xác thực" width={176} height={176} className="rounded-xl border border-line bg-white p-2" data-testid="mfa-qr" />
              <div className="space-y-3 text-sm">
                <ol className="list-decimal space-y-1 pl-5 text-paragraph">
                  <li>Mở ứng dụng xác thực trên điện thoại, chọn <strong>Thêm tài khoản / Quét mã QR</strong>.</li>
                  <li>Quét mã bên cạnh (hoặc nhập khóa bên dưới).</li>
                  <li>Nhập mã 6 số ứng dụng hiện ra để xác nhận.</li>
                </ol>
                <p className="text-xs text-muted">Khóa nhập tay:</p>
                <code className="block break-all rounded-lg bg-secondary px-3 py-2 font-mono text-xs text-headline" data-testid="mfa-secret">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-40">
                    <Label htmlFor="mfa-enable-code">Mã 6 số</Label>
                    <Input id="mfa-enable-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="font-mono tracking-[0.3em]" />
                  </div>
                  <Button disabled={busy || code.length !== 6} onClick={enable}>Xác nhận và bật</Button>
                </div>
              </div>
            </div>
          ) : (
            <Button onClick={start} disabled={busy}><Smartphone /> Bật xác thực hai lớp</Button>
          )}
        </CardContent>
      </Card>

      {/* ── Email ── */}
      <Card data-testid="email-card">
        <CardHeader>
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">Email {p.emailVerified ? <Status ok>Đã xác nhận</Status> : <Status ok={false}>Chưa xác nhận</Status>}</CardTitle>
            <CardDescription>{p.email} — nơi nhận nhắc học và liên kết đặt lại mật khẩu. Nova chỉ gửi nhắc học tới email đã xác nhận.</CardDescription>
          </div>
          <Mail className="h-5 w-5 text-headline" />
        </CardHeader>
        {!p.emailVerified && (
          <CardContent>
            {p.mail ? (
              <Button variant="secondary" onClick={resend} disabled={busy}><Mail /> Gửi lại thư xác nhận</Button>
            ) : (
              <p className="text-sm text-muted">Máy chủ chưa cấu hình gửi email (SMTP). Đăng nhập bằng Google với cùng địa chỉ cũng xác nhận được email.</p>
            )}
          </CardContent>
        )}
      </Card>

      {/* ── Google ── */}
      <Card data-testid="google-card">
        <CardHeader>
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">Đăng nhập bằng Google {p.google.linked ? <Status ok>Đã liên kết</Status> : null}</CardTitle>
            <CardDescription>Đăng nhập nhanh bằng tài khoản Google. Nếu đã bật xác thực hai lớp, vẫn phải nhập mã 6 số.</CardDescription>
          </div>
          <GoogleMark className="h-5 w-5" />
        </CardHeader>
        <CardContent>
          {!p.google.enabled ? (
            <p className="text-sm text-muted">Máy chủ chưa bật đăng nhập bằng Google (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).</p>
          ) : p.google.linked ? (
            <Button variant="outline" onClick={unlink} disabled={busy}><Unlink /> Gỡ liên kết Google</Button>
          ) : (
            <GoogleButton href="/api/auth/google?link=1" label="Liên kết tài khoản Google" className="sm:w-auto" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
