import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getUser } from "@/features/user";
import { ROLE_INFO, toRole } from "@/lib/auth/permissions";
import { EmailText } from "@/components/email-text";

export const metadata = { title: "Không có quyền truy cập", robots: { index: false } };

/** Đích của requirePermission() khi tài khoản không đủ quyền mở một trang. */
export default async function ForbiddenPage() {
  const user = await getUser();
  const role = ROLE_INFO[toRole(user.role)];
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-brand text-brand-ink">
        <ShieldAlert className="h-7 w-7" aria-hidden />
      </div>
      <h1 className="font-display text-2xl font-bold text-headline">Trang này cần quyền quản trị</h1>
      <p className="mt-2 max-w-md text-paragraph">
        Tài khoản <b><EmailText email={user.email} /></b> đang có vai trò <b>{role.label}</b>: {role.description.charAt(0).toLowerCase() + role.description.slice(1)}
      </p>
      <p className="mt-1 max-w-md text-sm text-muted">Nếu bạn cần quyền này, hãy nhờ một quản trị viên cấp quyền ở trang Quản trị.</p>
      <Link href="/" className="mt-5 rounded-xl border border-line bg-primary px-5 py-2.5 font-semibold text-primary-ink shadow-[var(--shadow-pop)]">
        Về trang tổng quan
      </Link>
    </div>
  );
}
