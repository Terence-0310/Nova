import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Đặt mật khẩu mới" };

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
