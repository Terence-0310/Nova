import { Suspense } from "react";
import { AuthForm } from "../auth-form";

export const metadata = { title: "Đăng ký" };

export default function RegisterPage() {
  return (
    <Suspense>
      <AuthForm mode="register" signupOpen={process.env.ALLOW_SIGNUP !== "false"} />
    </Suspense>
  );
}
