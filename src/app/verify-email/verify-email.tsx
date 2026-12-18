"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

/** Người dùng bấm nút để xác nhận (POST) – trình quét link của hộp thư mở trang này cũng không tự xác nhận hộ. */
export function VerifyEmail() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState(token ? "" : "Liên kết thiếu mã xác nhận. Hãy mở đúng liên kết trong thư.");

  const confirm = async () => {
    setState("busy");
    setError("");
    try {
      await api("/api/auth/verify-email", "POST", { token });
      setState("done");
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  };

  return (
    <div>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink"><MailCheck className="h-6 w-6" /></span>
      <h1 className="mt-5 font-display text-3xl font-bold text-headline">{state === "done" ? "Email đã được xác nhận" : "Xác nhận email"}</h1>
      {state === "done" ? (
        <>
          <p className="mt-2 text-paragraph">Cảm ơn bạn! Nova sẽ gửi nhắc học và liên kết khôi phục tới địa chỉ này.</p>
          <Link href="/" className="mt-6 inline-block font-semibold text-headline underline underline-offset-4">Vào học</Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-paragraph">Bấm nút bên dưới để xác nhận đây đúng là email của bạn.</p>
          {error && <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          <Button size="lg" className="mt-6 w-full" onClick={confirm} disabled={!token || state === "busy"}>
            {state === "busy" ? "Đang xác nhận…" : "Xác nhận email"}
          </Button>
        </>
      )}
    </div>
  );
}
