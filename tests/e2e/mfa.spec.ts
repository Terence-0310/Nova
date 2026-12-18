import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { totp } from "../../src/lib/auth/totp";

// Xác thực hai lớp (TOTP), bắt buộc 2FA với quản trị viên, xác nhận email, đăng nhập Google (qua máy chủ OIDC giả
// scripts/e2e-google-mock.mjs). Chạy trên DB nova_e2e.

const PW = "matkhau123";
const MOCK = "http://localhost:3199";

function e2eSql(sql: string) {
  return execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGCLIENTENCODING: "UTF8" } }).trim();
}
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const uniq = (tag: string) => `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@nova.test`;

async function register(request: APIRequestContext, tag: string) {
  const email = uniq(tag);
  const ip = `10.88.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const r = await request.post("/api/auth/register", { data: { name: tag, email, password: PW }, headers: { "x-forwarded-for": ip } });
  expect(r.status()).toBe(201);
  expect((await request.post("/api/onboarding", { data: { name: tag } })).ok()).toBe(true);
  return { email, id: Number(e2eSql(`SELECT id FROM "User" WHERE email = '${email}'`)) };
}

async function newUser(browser: Browser, baseURL: string | undefined, tag: string) {
  const ctx = await browser.newContext({ baseURL });
  const u = await register(ctx.request, tag);
  return { ...u, ctx, page: await ctx.newPage() };
}

async function loginUi(page: Page, email: string, password = PW) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
}

/** Gõ mã rồi chờ nút mở khóa; gõ lại nếu trang chưa hydrate xong lúc gõ (dev server biên dịch chậm). */
async function fillCode(page: Page, label: string, code: string, button: string) {
  const btn = page.getByRole("button", { name: button, exact: true });
  await expect(async () => {
    const input = page.getByLabel(label, { exact: true });
    // Xóa trước: nếu React hydrate sau lần gõ đầu, gõ lại đúng giá trị cũ sẽ không phát sinh onChange
    await input.fill("");
    await input.fill(code);
    await expect(btn).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await btn.click();
}

const setIdentity = (request: APIRequestContext, id: Record<string, unknown>) => request.post(`${MOCK}/__identity`, { data: { email_verified: true, name: "Google User", ...id } });

/** Bật 2FA qua giao diện thật: quét (đọc) khóa, nhập mã → trả về khóa và 10 mã khôi phục. */
async function enableMfa(page: Page) {
  await page.goto("/settings/security");
  await page.getByRole("button", { name: "Bật xác thực hai lớp" }).click();
  await expect(page.getByTestId("mfa-qr")).toBeVisible();
  const secret = (await page.getByTestId("mfa-secret").innerText()).replace(/\s/g, "");
  await fillCode(page, "Mã 6 số", totp(secret), "Xác nhận và bật");
  const list = page.getByTestId("recovery-codes").locator("li");
  await expect(list).toHaveCount(10);
  return { secret, codes: await list.allInnerTexts() };
}

test("2FA: bật bằng QR, đăng nhập cần mã, chặn dùng lại mã, mã khôi phục dùng một lần, đặt lại mật khẩu không vượt được 2FA", async ({ browser, baseURL }) => {
  const u = await newUser(browser, baseURL, "mfa");
  const { secret, codes } = await enableMfa(u.page);

  // Lưu trữ: bí mật mã hóa AES-256-GCM, mã khôi phục chỉ lưu SHA-256
  expect(e2eSql(`SELECT "totpSecret" FROM "User" WHERE id = ${u.id}`)).toMatch(/^enc:v1:/);
  expect(e2eSql(`SELECT count(*) FROM "MfaRecoveryCode" WHERE "userId" = ${u.id}`)).toBe("10");
  expect(e2eSql(`SELECT count(*) FROM "MfaRecoveryCode" WHERE "userId" = ${u.id} AND id = '${sha256(codes[0].replace("-", ""))}'`)).toBe("1");

  // Đăng nhập bằng mật khẩu đúng: CHƯA có phiên, chỉ có cookie thử thách
  const api = await browser.newContext({ baseURL });
  const r = await api.request.post("/api/auth/login", { data: { email: u.email, password: PW } });
  expect(await r.json()).toMatchObject({ mfa: true, next: "/login/2fa" });
  expect((await api.storageState()).cookies.map((c) => c.name)).toEqual(["nova_mfa"]);
  expect((await api.request.get("/api/auth/account")).status()).toBe(401);
  // Bước 2 không nhận mã sai; mã đúng mới tạo phiên
  expect((await api.request.post("/api/auth/mfa", { data: { code: "000000" } })).status()).toBe(401);
  const usedCode = totp(secret, Date.now() + 30_000);
  const step2 = await api.request.post("/api/auth/mfa", { data: { code: usedCode } });
  expect(step2.ok()).toBe(true);
  expect((await api.request.get("/api/auth/account")).ok()).toBe(true);
  await api.close();

  // Giao diện: mã đã dùng (cùng bước thời gian) bị từ chối, mã khôi phục vào được
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await loginUi(page, u.email);
  await expect(page).toHaveURL(/\/login\/2fa$/);
  await fillCode(page, "Mã 6 số", usedCode, "Xác nhận"); // đúng mã vừa dùng ở trên
  await expect(page.getByRole("alert").filter({ hasText: "đã được dùng" })).toBeVisible();
  await page.getByRole("button", { name: /Dùng mã khôi phục/ }).click();
  await fillCode(page, "Mã khôi phục", codes[1], "Xác nhận");
  await expect(page).toHaveURL(/\/settings\/security\?recovery=used/);
  await expect(page.getByText(/còn 9 mã/)).toBeVisible();
  await ctx.close();

  // Mã khôi phục đã dùng không dùng lại được
  const again = await browser.newContext({ baseURL });
  await again.request.post("/api/auth/login", { data: { email: u.email, password: PW } });
  expect((await again.request.post("/api/auth/mfa", { data: { code: codes[1] } })).status()).toBe(401);
  // Quá 5 lần sai → phải đăng nhập lại từ đầu
  for (let i = 0; i < 3; i++) await again.request.post("/api/auth/mfa", { data: { code: "111111" } });
  expect((await again.request.post("/api/auth/mfa", { data: { code: "222222" } })).status()).toBe(429);
  expect((await again.request.post("/api/auth/mfa", { data: { code: codes[2] } })).status()).toBe(410);
  await again.close();

  // Đặt lại mật khẩu qua email KHÔNG bỏ qua 2FA
  const token = crypto.randomBytes(32).toString("base64url");
  e2eSql(`INSERT INTO "PasswordResetToken" (id, "userId", "expiresAt") VALUES ('${sha256(token)}', ${u.id}, now() + interval '1 hour')`);
  const reset = await browser.newContext({ baseURL });
  const rr = await reset.request.post("/api/auth/reset", { data: { token, password: "matkhaumoi456" } });
  expect(await rr.json()).toMatchObject({ mfa: true });
  expect((await reset.request.get("/api/auth/account")).status()).toBe(401);
  // Đặt lại mật khẩu thu hồi mọi phiên cũ
  expect((await u.ctx.request.get("/api/auth/account")).status()).toBe(401);
  expect((await reset.request.post("/api/auth/mfa", { data: { code: codes[3] } })).ok()).toBe(true);

  // Tắt 2FA cần mã hợp lệ (ở đây: mã khôi phục), cookie phiên thôi chưa đủ
  expect((await reset.request.post("/api/auth/mfa/disable", { data: { code: "123456" } })).status()).toBe(400);
  expect((await reset.request.post("/api/auth/mfa/disable", { data: { code: codes[4] } })).ok()).toBe(true);
  await reset.close();
  expect(e2eSql(`SELECT coalesce("totpSecret", 'null') || '|' || (SELECT count(*) FROM "MfaRecoveryCode" WHERE "userId" = ${u.id}) FROM "User" WHERE id = ${u.id}`)).toBe("null|0");
  await u.ctx.close();
});

test("quản trị viên chưa bật 2FA: trang quản trị chuyển tới trang bật 2FA, API quản trị trả 403 kèm hướng dẫn", async ({ browser, baseURL }) => {
  const a = await newUser(browser, baseURL, "admin-nomfa");
  e2eSql(`UPDATE "User" SET role = 'ADMIN' WHERE id = ${a.id}`);
  await a.page.goto("/admin");
  await expect(a.page).toHaveURL(/\/settings\/security\?required=admin/);
  await expect(a.page.getByRole("alert").filter({ hasText: "Tài khoản quản trị cần bật xác thực hai lớp" })).toBeVisible();
  const r = await a.ctx.request.patch(`/api/admin/users/${a.id}`, { data: { role: "USER" } });
  expect(r.status()).toBe(403);
  expect((await r.json()).error).toContain("xác thực hai lớp");

  // Bật 2FA ngay trên trang đó → vào được khu Quản trị
  await enableMfa(a.page);
  await a.page.goto("/admin");
  await expect(a.page.getByRole("heading", { name: "Phân quyền" })).toBeVisible();
  e2eSql(`UPDATE "User" SET role = 'USER' WHERE id = ${a.id}`);
  await a.ctx.close();
});

test("xác nhận email: liên kết dùng một lần, người dùng phải bấm nút", async ({ browser, baseURL }) => {
  const u = await newUser(browser, baseURL, "verify");
  expect(e2eSql(`SELECT coalesce("emailVerifiedAt"::text, 'null') FROM "User" WHERE id = ${u.id}`)).toBe("null");
  // Máy chủ E2E không có SMTP → gửi lại báo rõ, không giả vờ đã gửi
  expect((await u.ctx.request.post("/api/auth/verify-email/resend")).status()).toBe(503);

  const token = crypto.randomBytes(32).toString("base64url");
  e2eSql(`INSERT INTO "EmailVerificationToken" (id, "userId", "expiresAt") VALUES ('${sha256(token)}', ${u.id}, now() + interval '1 day')`);
  // Đang đăng nhập vẫn mở được trang xác nhận (không bị đẩy về trang chủ)
  await u.page.goto(`/verify-email?token=${token}`);
  expect(e2eSql(`SELECT coalesce("emailVerifiedAt"::text, 'null') FROM "User" WHERE id = ${u.id}`)).toBe("null"); // chỉ mở trang thì chưa xác nhận
  await u.page.getByRole("button", { name: "Xác nhận email" }).click();
  await expect(u.page.getByRole("heading", { name: "Email đã được xác nhận" })).toBeVisible();
  expect(e2eSql(`SELECT coalesce("emailVerifiedAt"::text, 'null') FROM "User" WHERE id = ${u.id}`)).not.toBe("null");
  expect((await u.ctx.request.post("/api/auth/verify-email", { data: { token } })).status()).toBe(410);
  await u.page.goto("/settings/security");
  await expect(u.page.getByTestId("email-card")).toContainText("Đã xác nhận");
  await u.ctx.close();
});

test("Google: tạo tài khoản mới, liên kết tài khoản có sẵn, 2FA vẫn áp dụng, hủy/sai state bị từ chối", async ({ browser, baseURL, request }) => {
  // 1. Email mới → tạo tài khoản học viên, email đã xác nhận
  const g1 = uniq("google-new");
  await setIdentity(request, { sub: `sub-${g1}`, email: g1, name: "Google Mới" });
  const c1 = await browser.newContext({ baseURL });
  const p1 = await c1.newPage();
  await p1.goto("/login");
  await p1.getByTestId("google-login").click();
  await expect(p1).toHaveURL(/\/onboarding$/);
  expect(e2eSql(`SELECT role || '|' || "googleSub" || '|' || ("emailVerifiedAt" IS NOT NULL) || '|' || name FROM "User" WHERE email = '${g1}'`)).toBe(`USER|sub-${g1}|true|Google Mới`);
  await c1.close();

  // 2. Tài khoản mật khẩu ĐÃ xác nhận email → liên kết, mật khẩu vẫn dùng được
  const v = await newUser(browser, baseURL, "google-verified");
  e2eSql(`UPDATE "User" SET "emailVerifiedAt" = now() WHERE id = ${v.id}`);
  await setIdentity(request, { sub: `sub-${v.email}`, email: v.email.toUpperCase() });
  const c2 = await browser.newContext({ baseURL });
  const p2 = await c2.newPage();
  await p2.goto("/login?next=/notifications");
  await p2.getByTestId("google-login").click();
  await expect(p2).toHaveURL(/\/notifications$/);
  expect(e2eSql(`SELECT "googleSub" FROM "User" WHERE id = ${v.id}`)).toBe(`sub-${v.email}`);
  expect((await v.ctx.request.post("/api/auth/login", { data: { email: v.email, password: PW } })).ok()).toBe(true);
  await c2.close();

  // 3. Tài khoản CHƯA xác nhận email trùng email Google → chống chiếm trước: mật khẩu cũ và mọi phiên bị vô hiệu
  const pre = await newUser(browser, baseURL, "google-prehijack");
  await setIdentity(request, { sub: `sub-${pre.email}`, email: pre.email });
  const c3 = await browser.newContext({ baseURL });
  const p3 = await c3.newPage();
  await p3.goto("/login");
  await p3.getByTestId("google-login").click();
  await expect(p3).toHaveURL(/localhost:3100\/$/);
  expect((await pre.ctx.request.get("/api/auth/account")).status()).toBe(401);
  expect((await pre.ctx.request.post("/api/auth/login", { data: { email: pre.email, password: PW } })).status()).toBe(401);
  await c3.close();
  await pre.ctx.close();

  // 4. Tài khoản bật 2FA đăng nhập bằng Google → vẫn phải nhập mã
  const { secret } = await enableMfa(v.page);
  await setIdentity(request, { sub: `sub-${v.email}`, email: v.email });
  const c4 = await browser.newContext({ baseURL });
  const p4 = await c4.newPage();
  await p4.goto("/login");
  await p4.getByTestId("google-login").click();
  await expect(p4).toHaveURL(/\/login\/2fa$/);
  expect((await c4.storageState()).cookies.some((c) => c.name === "nova_session")).toBe(false);
  await fillCode(p4, "Mã 6 số", totp(secret, Date.now() + 30_000), "Xác nhận");
  await expect(p4).toHaveURL(/localhost:3100\/$/);
  await c4.close();
  await v.ctx.close();

  // 5. Người dùng hủy ở Google / state bị đánh tráo → từ chối, có thông báo
  const c5 = await browser.newContext({ baseURL });
  const p5 = await c5.newPage();
  await setIdentity(request, { sub: "x", email: uniq("cancel"), cancel: true });
  await p5.goto("/login");
  await p5.getByTestId("google-login").click();
  await expect(p5).toHaveURL(/\/login\?error=google_cancel/);
  await expect(p5.getByRole("alert").filter({ hasText: "hủy" })).toBeVisible();
  await setIdentity(request, { sub: "y", email: uniq("state"), badState: true });
  await p5.getByTestId("google-login").click();
  await expect(p5).toHaveURL(/\/login\?error=google_state/);
  expect(e2eSql(`SELECT count(*) FROM "User" WHERE "googleSub" IN ('x', 'y')`)).toBe("0");
  // Gọi thẳng callback không qua bước bắt đầu (không có cookie state) → từ chối
  await p5.goto("/api/auth/google/callback?code=abc&state=def");
  await expect(p5).toHaveURL(/\/login\?error=google_state/);
  await c5.close();
});

test("Google: liên kết từ trang Bảo mật; tài khoản Google đã thuộc người khác thì không liên kết được", async ({ browser, baseURL, request }) => {
  const u = await newUser(browser, baseURL, "google-link");
  await setIdentity(request, { sub: `sub-link-${u.id}`, email: "someone-else@gmail.test" });
  await u.page.goto("/settings/security");
  await u.page.getByTestId("google-card").getByTestId("google-login").click();
  await expect(u.page).toHaveURL(/\/settings\/security\?google=linked/);
  await expect(u.page.getByTestId("google-card")).toContainText("Đã liên kết");
  expect(e2eSql(`SELECT "googleSub" FROM "User" WHERE id = ${u.id}`)).toBe(`sub-link-${u.id}`);

  const other = await newUser(browser, baseURL, "google-link-2");
  await other.page.goto("/settings/security");
  await other.page.getByTestId("google-card").getByTestId("google-login").click();
  await expect(other.page).toHaveURL(/\/settings\/security\?error=google_taken/);
  await expect(other.page.getByRole("alert").filter({ hasText: "đã liên kết với một tài khoản Nova khác" })).toBeVisible();

  // Gỡ liên kết
  expect((await u.ctx.request.delete("/api/auth/google")).ok()).toBe(true);
  expect(e2eSql(`SELECT coalesce("googleSub", 'null') FROM "User" WHERE id = ${u.id}`)).toBe("null");
  await u.ctx.close();
  await other.ctx.close();
});
