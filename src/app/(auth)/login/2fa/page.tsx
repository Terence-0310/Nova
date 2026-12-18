import Link from "next/link";
import { Suspense } from "react";
import { pendingChallenge } from "@/lib/auth/login-flow";
import { MfaForm } from "./mfa-form";

export const metadata = { title: "Xác thực hai lớp" };
export const dynamic = "force-dynamic";

export default async function MfaPage() {
  const ch = await pendingChallenge();
  if (!ch) {
    return (
      <div>
        <h2 className="font-display text-3xl font-bold text-headline">Phiên xác thực đã hết</h2>
        <p className="mt-2 text-paragraph">Bước nhập mã chỉ có hiệu lực 10 phút sau khi đăng nhập. Hãy đăng nhập lại nhé.</p>
        <Link href="/login" className="mt-6 inline-block font-semibold text-headline underline underline-offset-4">Về trang đăng nhập</Link>
      </div>
    );
  }
  return (
    <Suspense>
      <MfaForm email={ch.user.email} />
    </Suspense>
  );
}
