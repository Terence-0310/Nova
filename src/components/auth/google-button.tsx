import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/** Logo "G" nhiều màu theo hướng dẫn nút đăng nhập của Google. */
export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Liên kết (không phải form) tới /api/auth/google: trình duyệt điều hướng thẳng sang Google. */
export function GoogleButton({ href, label = "Tiếp tục với Google", className }: { href: string; label?: string; className?: string }) {
  return (
    <a href={href} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full", className)} data-testid="google-login">
      <GoogleMark className="!size-5" /> {label}
    </a>
  );
}

/** Thông báo cho mã lỗi ?error= mà luồng Google trả về. */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_off: "Máy chủ chưa bật đăng nhập bằng Google.",
  google_rate: "Thử quá nhiều lần, đợi một lát rồi đăng nhập lại nhé.",
  google_state: "Phiên đăng nhập Google đã hết hạn hoặc không khớp. Thử lại nhé.",
  google_cancel: "Bạn đã hủy đăng nhập bằng Google.",
  google_failed: "Chưa đăng nhập được bằng Google. Thử lại sau ít phút nhé.",
  google_signup_closed: "Hiện chưa mở đăng ký tài khoản mới, nên không tạo được tài khoản từ Google.",
  google_taken: "Tài khoản Google này đã liên kết với một tài khoản Nova khác.",
  google_link_manual: "Email này đã có tài khoản Nova bật xác thực hai lớp. Hãy đăng nhập bằng mật khẩu rồi liên kết Google trong Cài đặt → Bảo mật.",
};
