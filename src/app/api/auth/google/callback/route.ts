import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createAccount, getOptionalUser } from "@/features/user";
import { beginLogin } from "@/lib/auth/login-flow";
import { OAUTH_AAD, OAUTH_COOKIE, decodeJwtPayload, googleConfig, validateIdToken, type OAuthState } from "@/lib/auth/google";
import { hashPassword } from "@/lib/auth/password";
import { roleForSignup } from "@/lib/auth/permissions";
import { decryptField } from "@/lib/crypto/field";
import { requestOrigin } from "@/lib/request-origin";
import { handle } from "@/lib/api-server";

type Fail = { error: string };

/** Google chuyển về đây kèm ?code&state. Đổi code lấy id_token (kèm PKCE), kiểm claim, rồi đăng nhập / liên kết / tạo tài khoản. */
export const GET = handle(async (req: Request) => {
  const origin = await requestOrigin();
  const back = (code: string, path = "/login") => NextResponse.redirect(`${origin}${path}?error=${code}`);
  const cfg = googleConfig();
  if (!cfg) return back("google_off");

  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete(OAUTH_COOKIE); // state dùng đúng một lần
  let s: OAuthState | null = null;
  try {
    s = raw ? (JSON.parse(decryptField(raw, OAUTH_AAD) ?? "null") as OAuthState) : null;
  } catch {
    s = null;
  }
  const url = new URL(req.url);
  const state = url.searchParams.get("state") ?? "";
  if (!s || s.exp < Date.now() || state.length !== s.state.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(s.state))) return back("google_state");
  const errPath = s.link ? "/settings/security" : "/login";
  if (url.searchParams.get("error")) return back("google_cancel", errPath);
  const code = url.searchParams.get("code");
  if (!code) return back("google_failed", errPath);

  // Đổi code → token (máy chủ ↔ Google qua TLS, kèm client_secret và code_verifier)
  let idToken: string | undefined;
  try {
    const r = await fetch(cfg.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: `${origin}/api/auth/google/callback`, grant_type: "authorization_code", code_verifier: s.verifier }),
      signal: AbortSignal.timeout(10_000),
    });
    idToken = r.ok ? ((await r.json()) as { id_token?: string }).id_token : undefined;
    if (!r.ok) console.warn("[google] token endpoint", r.status);
  } catch (e) {
    console.warn("[google] token endpoint lỗi:", (e as Error).message);
  }
  if (!idToken) return back("google_failed", errPath);
  const id = validateIdToken(decodeJwtPayload(idToken), { clientId: cfg.clientId, nonce: s.nonce });
  if ("error" in id) {
    console.warn("[google] id_token bị từ chối:", id.error);
    return back("google_failed", errPath);
  }

  // ── Liên kết vào tài khoản đang đăng nhập ──
  if (s.link) {
    const me = await getOptionalUser();
    if (!me) return back("google_state");
    const owner = await prisma.user.findUnique({ where: { googleSub: id.sub }, select: { id: true } });
    if (owner && owner.id !== me.id) return back("google_taken", errPath);
    await prisma.$transaction([
      prisma.user.update({ where: { id: me.id }, data: { googleSub: id.sub, ...(id.email === me.email && !me.emailVerifiedAt ? { emailVerifiedAt: new Date() } : {}) } }),
      prisma.activityLog.create({ data: { userId: me.id, type: "SECURITY", message: "Liên kết tài khoản Google" } }),
    ]);
    return NextResponse.redirect(`${origin}/settings/security?google=linked`);
  }

  // ── Đăng nhập ──
  let user = await prisma.user.findUnique({ where: { googleSub: id.sub } });
  if (!user) {
    const byEmail = await prisma.user.findUnique({ where: { email: id.email } });
    if (byEmail) {
      const linked = await linkByEmail(byEmail, id.sub);
      if ("error" in linked) return back(linked.error);
      user = linked;
    } else {
      if (process.env.ALLOW_SIGNUP === "false") return back("google_signup_closed");
      const created = await createGoogleAccount(id);
      if ("error" in created) return back(created.error);
      user = created;
    }
  }
  const r = await beginLogin(user);
  const next = s.next ? `?next=${encodeURIComponent(s.next)}` : "";
  if (r.mfa) return NextResponse.redirect(`${origin}/login/2fa${next}`);
  return NextResponse.redirect(`${origin}${r.next === "/onboarding" ? r.next : s.next || r.next}`);
});

/**
 * Email Google (đã được Google xác minh) trùng tài khoản có sẵn → liên kết.
 * Chống "chiếm trước tài khoản": nếu email của tài khoản đó CHƯA được xác nhận, có thể ai khác đã đăng ký bằng email
 * của bạn và đặt mật khẩu → vô hiệu mật khẩu cũ và mọi phiên, chủ email thật (người vừa qua Google) giữ tài khoản.
 * Tài khoản chưa xác nhận nhưng đã bật 2FA thì không tự liên kết (tránh xóa 2FA của chủ thật) – phải đăng nhập rồi liên kết.
 */
async function linkByEmail(u: { id: number; emailVerifiedAt: Date | null; totpEnabledAt: Date | null }, sub: string) {
  if (u.emailVerifiedAt) {
    return prisma.user.update({ where: { id: u.id }, data: { googleSub: sub } });
  }
  if (u.totpEnabledAt) return { error: "google_link_manual" } satisfies Fail;
  const [, , user] = await prisma.$transaction([
    prisma.authSession.deleteMany({ where: { userId: u.id } }),
    prisma.mfaChallenge.deleteMany({ where: { userId: u.id } }),
    prisma.user.update({
      where: { id: u.id },
      data: { googleSub: sub, emailVerifiedAt: new Date(), passwordHash: await hashPassword(crypto.randomBytes(32).toString("base64url")) },
    }),
    prisma.notification.create({
      data: { userId: u.id, type: "SYSTEM", title: "Đã liên kết Google và xác nhận email", body: "Email của tài khoản chưa từng được xác nhận nên mật khẩu cũ đã bị vô hiệu để bảo vệ bạn. Dùng \"Quên mật khẩu\" nếu muốn đặt mật khẩu mới.", link: "/settings/security" },
    }),
    prisma.activityLog.create({ data: { userId: u.id, type: "SECURITY", message: "Liên kết Google (email chưa xác nhận → vô hiệu mật khẩu cũ)" } }),
  ]);
  return user;
}

/** Tài khoản mới từ Google: email đã xác minh, mật khẩu ngẫu nhiên không ai biết (đặt sau bằng "Quên mật khẩu"). */
async function createGoogleAccount(id: { sub: string; email: string; name: string }) {
  const passwordHash = await hashPassword(crypto.randomBytes(32).toString("base64url"));
  const user = await prisma
    .$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7202)`;
      const role = roleForSignup(await tx.user.count());
      const u = await createAccount({ email: id.email, passwordHash, name: id.name, role }, tx);
      return tx.user.update({ where: { id: u.id }, data: { googleSub: id.sub, emailVerifiedAt: new Date() } });
    })
    .catch((e: { code?: string }) => {
      if (e?.code === "P2002") return null;
      throw e;
    });
  return user ?? ({ error: "google_failed" } satisfies Fail);
}
