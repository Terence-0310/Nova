import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Browser } from "@playwright/test";

// Phân quyền (RBAC): học viên bị chặn ở trang và API quản trị; quản trị viên thao tác theo chính sách
// trong src/lib/auth/permissions.ts. Chạy trên DB nova_e2e.

const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };
const PW = "matkhau123";

/** SQL chỉ dùng ký tự ASCII (tham số dòng lệnh trên Windows không giữ được tiếng Việt); kết quả đọc bằng UTF-8. */
function e2eSql(sql: string) {
  return execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGCLIENTENCODING: "UTF8" } }).trim();
}

/** Đăng ký qua API thật; IP giả riêng cho mỗi lần để không đụng giới hạn 5 tài khoản/giờ/IP của các spec khác. */
async function register(request: APIRequestContext, tag: string) {
  const email = `e2e-rbac-${tag}-${Date.now()}@nova.test`;
  const ip = `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const r = await request.post("/api/auth/register", { data: { name: tag, email, password: PW }, headers: { "x-forwarded-for": ip } });
  expect(r.status()).toBe(201);
  expect((await request.post("/api/onboarding", { data: { name: tag } })).ok()).toBe(true);
  const id = Number(e2eSql(`SELECT id FROM "User" WHERE email = '${email}'`));
  return { email, id };
}

async function newUser(browser: Browser, baseURL: string | undefined, tag: string) {
  const ctx = await browser.newContext({ baseURL });
  const u = await register(ctx.request, tag);
  return { ...u, ctx, request: ctx.request };
}

test("học viên: trang quản trị → trang 403 rõ ràng, API quản trị → 403, không thấy mục Quản trị", async ({ page }) => {
  expect((await page.request.post("/api/auth/login", { data: DEMO })).ok()).toBe(true);
  // Tài khoản mới đăng ký khi đã có người dùng thì là học viên (không tự thành quản trị viên)
  expect(e2eSql(`SELECT role FROM "User" WHERE email = '${DEMO.email}'`)).toBe("USER");

  for (const url of ["/admin", "/admin/knowledge"]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByRole("heading", { name: "Trang này cần quyền quản trị" })).toBeVisible();
    await expect(page.getByText("Học viên", { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Quản trị" })).toHaveCount(0);

  const req = page.request;
  expect((await req.patch("/api/admin/users/1", { data: { role: "ADMIN" } })).status()).toBe(403);
  expect((await req.delete("/api/admin/users/1")).status()).toBe(403);
  expect((await req.post("/api/admin/users/1/password")).status()).toBe(403);
  expect((await req.post("/api/admin/knowledge/review", { data: { recordType: "UNIT", recordId: "x", decision: "APPROVED" } })).status()).toBe(403);
  const me = await (await req.get("/api/auth/account")).json();
  expect(me).toMatchObject({ role: "USER", permissions: [] });
});

test("đăng ký: không ai tự thành quản trị viên khi hệ thống đã có người dùng", async ({ request }) => {
  const u = await register(request, "signup");
  expect(e2eSql(`SELECT role FROM "User" WHERE id = ${u.id}`)).toBe("USER");
});

test("DB chỉ nhận vai trò hợp lệ (CHECK constraint)", async () => {
  expect(() => e2eSql(`UPDATE "User" SET role = 'ROOT' WHERE email = '${DEMO.email}'`)).toThrow();
  expect(e2eSql(`SELECT role FROM "User" WHERE email = '${DEMO.email}'`)).toBe("USER");
});

test("quản trị viên: cấp/thu quyền, tài khoản quản trị được bảo vệ, nhật ký, giao diện khóa nút kèm lý do", async ({ browser, baseURL, page }) => {
  const admin = await newUser(browser, baseURL, "admin");
  // Quản trị viên phải bật 2FA mới dùng được quyền quản trị (luồng bật 2FA thật: tests/e2e/mfa.spec.ts)
  e2eSql(`UPDATE "User" SET role = 'ADMIN', "totpEnabledAt" = now() WHERE id = ${admin.id}`);
  const learner = await newUser(browser, baseURL, "learner");
  const A = admin.request;

  // Quyền được trả về cho client
  expect(await (await A.get("/api/auth/account")).json()).toMatchObject({ role: "ADMIN", permissions: expect.arrayContaining(["users.role", "users.delete", "knowledge.review"]) });

  // Không thao tác lên chính mình
  expect((await A.patch(`/api/admin/users/${admin.id}`, { data: { role: "USER" } })).status()).toBe(400);
  expect((await A.delete(`/api/admin/users/${admin.id}`)).status()).toBe(400);
  // Dữ liệu sai
  expect((await A.patch(`/api/admin/users/${learner.id}`, { data: { role: "ROOT" } })).status()).toBe(400);
  expect((await A.patch(`/api/admin/users/99999999`, { data: { role: "ADMIN" } })).status()).toBe(404);
  expect((await A.patch(`/api/admin/users/abc`, { data: { role: "ADMIN" } })).status()).toBe(404);

  // Cấp quyền → người kia vào được /admin ngay (vai trò đọc lại mỗi request), có thông báo
  expect((await A.patch(`/api/admin/users/${learner.id}`, { data: { role: "ADMIN" } })).status()).toBe(200);
  expect((await A.patch(`/api/admin/users/${learner.id}`, { data: { role: "ADMIN" } })).status()).toBe(409);
  expect((await learner.request.get("/api/auth/account").then((r) => r.json())).role).toBe("ADMIN");
  expect(Number(e2eSql(`SELECT count(*) FROM "Notification" WHERE "userId" = ${learner.id} AND type = 'SYSTEM' AND link = '/admin'`))).toBe(1);

  // Tài khoản quản trị: phải thu quyền trước khi đặt lại mật khẩu hoặc xóa
  expect((await A.post(`/api/admin/users/${learner.id}/password`)).status()).toBe(409);
  expect((await A.delete(`/api/admin/users/${learner.id}`)).status()).toBe(409);

  // Giao diện: đúng nút, nút bị khóa có lý do
  await page.context().addCookies((await admin.ctx.storageState()).cookies);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Phân quyền" })).toBeVisible();
  await page.getByLabel("Tìm người dùng").fill(learner.email);
  await expect(page.getByRole("button", { name: `Thu quyền quản trị ${learner.email}` })).toBeEnabled();
  await expect(page.getByRole("button", { name: new RegExp(`^Xóa tài khoản ${learner.email.replace(/\./g, "\\.")} \\(không khả dụng`) })).toBeDisabled();

  // Thu quyền → người kia mất quyền ngay
  expect((await A.patch(`/api/admin/users/${learner.id}`, { data: { role: "USER" } })).status()).toBe(200);
  expect((await learner.request.patch(`/api/admin/users/${admin.id}`, { data: { role: "USER" } })).status()).toBe(403);

  // Học viên: đặt lại mật khẩu (thu hồi phiên) rồi xóa
  const reset = await A.post(`/api/admin/users/${learner.id}/password`);
  expect(reset.status()).toBe(200);
  const { password } = await reset.json();
  expect(password).toMatch(/^[A-Za-z2-9]{5}-[A-Za-z2-9]{6}$/);
  expect((await learner.request.get("/api/auth/account")).status()).toBe(401);
  expect((await A.delete(`/api/admin/users/${learner.id}`)).status()).toBe(200);
  expect(e2eSql(`SELECT count(*) FROM "User" WHERE id = ${learner.id}`)).toBe("0");

  // Mọi thao tác đều có nhật ký
  const logs = e2eSql(`SELECT message FROM "ActivityLog" WHERE "userId" = ${admin.id} AND type = 'ADMIN' ORDER BY id`).split("\n").map((l) => l.trim());
  expect(e2eSql(`SELECT count(*) FROM "ActivityLog" WHERE "userId" = ${admin.id} AND message <> btrim(message)`)).toBe("0");
  expect(logs).toEqual([
    `Cấp quyền quản trị: ${learner.email}`,
    `Thu quyền quản trị: ${learner.email}`,
    `Đặt lại mật khẩu cho ${learner.email}`,
    `Xóa tài khoản ${learner.email}`,
  ]);

  // Dọn: trả quản trị viên tạm về học viên để các spec khác thấy đúng trạng thái ban đầu
  e2eSql(`UPDATE "User" SET role = 'USER' WHERE id = ${admin.id}`);
  await admin.ctx.close();
  await learner.ctx.close();
});

test("đăng nhập không chuyển hướng ra ngoài (next=/\\evil.com)", async ({ page }) => {
  await page.goto("/login?next=" + encodeURIComponent("/\\evil.example"));
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(DEMO.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(DEMO.password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:3100\/$/);
});

test("API dữ liệu cá nhân: đầu vào sai → 4xx, không phải 500", async ({ page }) => {
  expect((await page.request.post("/api/auth/login", { data: DEMO })).ok()).toBe(true);
  const r = page.request;
  expect((await r.post("/api/notes", { data: { content: "x", lessonId: 99999999 } })).status()).toBe(404);
  expect((await r.post("/api/flashcards", { data: { front: "a", back: "b", lessonId: 99999999 } })).status()).toBe(404);
  expect((await r.post("/api/resources", { data: { title: "t", lessonId: 99999999 } })).status()).toBe(404);
  expect((await r.post("/api/bookmarks", { data: { lessonId: 99999999 } })).status()).toBe(404);
  expect((await r.post("/api/sessions/heartbeat", { data: { type: "LESSON", seconds: 0, lessonId: 99999999 } })).status()).toBe(200);
  expect((await r.post("/api/quiz/submit", { data: { mode: "MISTAKE_REVIEW", answers: [{ questionId: 99999999, given: "0" }] } })).status()).toBe(404);
  expect((await r.post("/api/quiz/submit", { data: { mode: "LESSON", quizId: "x", answers: [null] } })).status()).toBe(400);
  const note = await (await r.post("/api/notes", { data: { content: "kiểm tra" } })).json();
  expect((await r.patch(`/api/notes/${note.note.id}`, { data: { title: 123 } })).status()).toBe(400);
  expect((await r.delete(`/api/notes/${note.note.id}`)).status()).toBe(200);
  const rem = await (await r.post("/api/reminders", { data: { type: "STUDY_TIME", time: "07:00" } })).json();
  expect((await r.patch(`/api/reminders/${rem.reminder.id}`, { data: { days: "9,9" } })).status()).toBe(400);
  expect((await r.patch(`/api/reminders/${rem.reminder.id}`, { data: { days: "" } })).status()).toBe(200);
  expect((await r.delete(`/api/reminders/${rem.reminder.id}`)).status()).toBe(200);
});
