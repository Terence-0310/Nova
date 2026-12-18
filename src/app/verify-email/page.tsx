import { Suspense } from "react";
import { LogoBadge } from "@/components/brand/logo";
import { VerifyEmail } from "./verify-email";

export const metadata = { title: "Xác nhận email" };

/** Ngoài nhóm (auth): người đang đăng nhập bấm link trong thư vẫn xác nhận được (layout (auth) sẽ đẩy họ về trang chủ). */
export default function VerifyEmailPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2">
          <LogoBadge />
          <span className="font-display text-lg font-bold text-headline">Nova Academy</span>
        </div>
        <Suspense>
          <VerifyEmail />
        </Suspense>
      </div>
    </main>
  );
}
