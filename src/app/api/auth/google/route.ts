import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getOptionalUser, getUser } from "@/features/user";
import { cookieOptions } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/permissions";
import { OAUTH_AAD, OAUTH_COOKIE, authorizationUrl, googleConfig, newOAuthState } from "@/lib/auth/google";
import { encryptField } from "@/lib/crypto/field";
import { rateLimit } from "@/lib/auth/rate-limit";
import { requestOrigin } from "@/lib/request-origin";
import { clientIp, fail, handle, ok } from "@/lib/api-server";

/**
 * GET /api/auth/google[?next=/duong-dan][&link=1] → chuyển sang trang chọn tài khoản của Google.
 * state, PKCE verifier và nonce nằm trong cookie httpOnly được MÃ HÓA (AES-256-GCM), sống 10 phút.
 */
export const GET = handle(async (req: Request) => {
  const origin = await requestOrigin();
  const cfg = googleConfig();
  if (!cfg) return NextResponse.redirect(`${origin}/login?error=google_off`);
  if (!rateLimit(`google:${clientIp(req)}`, 30, 15 * 60 * 1000).ok) return NextResponse.redirect(`${origin}/login?error=google_rate`);
  const url = new URL(req.url);
  const link = url.searchParams.get("link") === "1";
  if (link && !(await getOptionalUser())) return NextResponse.redirect(`${origin}/login?next=/settings/security`);
  const s = newOAuthState(safeNextPath(url.searchParams.get("next")) ?? "", link);
  (await cookies()).set(OAUTH_COOKIE, encryptField(JSON.stringify(s), OAUTH_AAD), await cookieOptions(new Date(s.exp)));
  return NextResponse.redirect(authorizationUrl(cfg, s, `${origin}/api/auth/google/callback`));
});

/** Gỡ liên kết Google khỏi tài khoản đang đăng nhập (đăng nhập bằng mật khẩu vẫn dùng được). */
export const DELETE = handle(async () => {
  const user = await getUser();
  if (!user.googleSub) return fail("Tài khoản chưa liên kết Google.", 409);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { googleSub: null } }),
    prisma.activityLog.create({ data: { userId: user.id, type: "SECURITY", message: "Gỡ liên kết Google" } }),
  ]);
  return ok({ ok: true, message: "Đã gỡ liên kết Google. Nếu chưa từng đặt mật khẩu, dùng \"Quên mật khẩu\" để đặt trước khi đăng xuất." });
});
