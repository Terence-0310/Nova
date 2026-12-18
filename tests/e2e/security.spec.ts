import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

// Lớp bảo vệ của trình duyệt (CSP nonce, HSTS sau HTTPS, CSRF) và mã hóa dữ liệu nhạy cảm khi lưu (docs/SECURITY.md).

function e2eSql(sql: string) {
  return execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGCLIENTENCODING: "UTF8" } }).trim();
}

test("CSP có nonce riêng mỗi request, trang vẫn chạy script; không có lỗi CSP trên console", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && /Content Security Policy|CSP/i.test(m.text())) violations.push(m.text()); });
  const r1 = await page.goto("/welcome");
  const csp = r1!.headers()["content-security-policy"];
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  const nonce1 = /'nonce-([^']+)'/.exec(csp)![1];
  const r2 = await page.request.get("/welcome");
  expect(/'nonce-([^']+)'/.exec(r2.headers()["content-security-policy"])![1]).not.toBe(nonce1);
  // Script của Next.js mang đúng nonce → trang tương tác được (chuyển sang trang đăng nhập phía client)
  await page.getByRole("link", { name: /Đăng nhập/ }).first().click();
  await expect(page).toHaveURL(/\/login/);
  expect(violations).toEqual([]);
  // Không có HSTS khi chạy qua http (localhost); có khi proxy báo HTTPS
  expect(r1!.headers()["strict-transport-security"]).toBeUndefined();
  const viaHttps = await page.request.get("/welcome", { headers: { "x-forwarded-proto": "https" } });
  expect(viaHttps.headers()["strict-transport-security"]).toContain("max-age=63072000");
  expect(viaHttps.headers()["content-security-policy"]).toContain("upgrade-insecure-requests");
});

test("CSRF: request ghi dữ liệu từ trang khác bị chặn (Origin lạ hoặc Sec-Fetch-Site cross-site)", async ({ request }) => {
  const data = { email: "x@nova.test", password: "sai-mat-khau-1" };
  expect((await request.post("/api/auth/login", { data, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  expect((await request.post("/api/auth/login", { data, headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(403);
  expect((await request.post("/api/auth/login", { data, headers: { origin: "null" } })).status()).toBe(403);
  expect((await request.post("/api/auth/login", { data, headers: { "sec-fetch-site": "same-origin" } })).status()).not.toBe(403);
});

test("IP, trình duyệt của phiên và khóa thiết bị nhận thông báo được mã hóa khi lưu", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, userAgent: "NovaSecurityTest/1.0" });
  const email = `e2e-sec-${Date.now()}@nova.test`;
  const reg = await ctx.request.post("/api/auth/register", { data: { name: "Sec", email, password: "matkhau123" }, headers: { "x-forwarded-for": "203.0.113.77" } });
  expect(reg.status()).toBe(201);
  const id = e2eSql(`SELECT id FROM "User" WHERE email = '${email}'`);
  const s = e2eSql(`SELECT ip || '|' || "userAgent" FROM "AuthSession" WHERE "userId" = ${id}`);
  expect(s).toMatch(/^enc:v1:[^|]+\|enc:v1:/);
  expect(s).not.toContain("203.0.113.77");
  expect(s).not.toContain("NovaSecurityTest");

  const sub = { endpoint: `https://push.example.test/${Date.now()}`, keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } };
  expect((await ctx.request.post("/api/push/subscribe", { data: { subscription: sub } })).ok()).toBe(true);
  const row = e2eSql(`SELECT p256dh || '|' || auth FROM "PushSubscription" WHERE endpoint = '${sub.endpoint}'`);
  expect(row).toMatch(/^enc:v1:[^|]+\|enc:v1:/);
  expect(row).not.toContain(sub.keys.auth);
  await ctx.close();
});

test("HTML máy chủ trả về không chứa email liền mạch (Cloudflare Email Obfuscation sẽ sửa HTML → CSP chặn + lệch hydration #418)", async ({ page }) => {
  const email = `e2e-cf-${Date.now()}@nova.test`;
  const reg = await page.request.post("/api/auth/register", { data: { name: "CF", email, password: "matkhau123" }, headers: { "x-forwarded-for": "203.0.113.91" } });
  expect(reg.ok()).toBe(true);
  expect((await page.request.post("/api/onboarding", { data: { name: "CF", level: "BEGINNER" } })).ok()).toBe(true);
  for (const path of ["/", "/settings", "/settings/security", "/planner"]) {
    const html = await (await page.request.get(path)).text();
    // Cloudflare bỏ qua nội dung trong <script> (dữ liệu RSC); phần còn lại là HTML nó quét
    const visible = html.replace(/<script\b[\s\S]*?<\/script>/gi, "");
    expect(visible.includes(email), `${path} còn chuỗi email liền mạch trong HTML`).toBe(false);
  }
  // Người dùng vẫn thấy đúng địa chỉ
  await page.goto("/settings");
  await expect(page.getByText(email, { exact: true })).toBeVisible();
});
