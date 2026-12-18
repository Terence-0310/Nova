import { Suspense } from "react";
import { AuthForm } from "../auth-form";
import { googleConfig } from "@/lib/auth/google";

export const dynamic = "force-dynamic";

export const metadata = { title: "Đăng ký" };

export default function RegisterPage() {
  return (
    <Suspense>
      <AuthForm mode="register" signupOpen={process.env.ALLOW_SIGNUP !== "false"} google={!!googleConfig()} />
    </Suspense>
  );
}
