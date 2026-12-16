import { mailEnabled } from "@/server/mail";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Quên mật khẩu" };
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return <ForgotForm mail={mailEnabled()} />;
}
