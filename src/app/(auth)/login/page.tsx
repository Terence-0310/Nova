import { Suspense } from "react";
import { AuthForm } from "../auth-form";
import { googleConfig } from "@/lib/auth/google";

export const dynamic = "force-dynamic";

export const metadata = { title: "Đăng nhập" };

export default function LoginPage() {
  return (
    <Suspense>
      <AuthForm mode="login" google={!!googleConfig()} />
    </Suspense>
  );
}
