import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getUser } from "@/features/user";
import { prisma } from "@/lib/db";
import { googleConfig } from "@/lib/auth/google";
import { permissionsOf } from "@/lib/auth/permissions";
import { mailEnabled } from "@/server/mail";
import { PageHeader } from "@/components/ui/page-header";
import { SecurityPanel } from "./security-panel";

export const metadata = { title: "Bảo mật đăng nhập" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await getUser();
  const sp = await searchParams;
  const recoveryLeft = user.totpEnabledAt ? await prisma.mfaRecoveryCode.count({ where: { userId: user.id, usedAt: null } }) : 0;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/settings" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-headline"><ArrowLeft className="h-4 w-4" /> Cài đặt</Link>
      <PageHeader eyebrow="Security" title="Bảo mật đăng nhập" description="Xác thực hai lớp, xác nhận email và đăng nhập bằng Google." />
      <SecurityPanel
        email={user.email}
        isAdmin={permissionsOf(user.role).length > 0}
        notice={sp.required === "admin" ? "admin" : sp.recovery === "used" ? "recovery" : sp.google === "linked" ? "linked" : null}
        googleError={sp.error?.startsWith("google_") ? sp.error : null}
        mfa={user.totpEnabledAt ? { since: user.totpEnabledAt.toISOString(), recoveryLeft } : null}
        emailVerified={!!user.emailVerifiedAt}
        mail={mailEnabled()}
        google={{ enabled: !!googleConfig(), linked: !!user.googleSub }}
      />
    </div>
  );
}
