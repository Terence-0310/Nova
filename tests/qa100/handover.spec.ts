import fs from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { OUT, vnDay } from "./harness";

/**
 * Kiểm tra bàn giao bổ sung (mục 6 của yêu cầu) chưa có trong tests/e2e:
 * đăng xuất, hai tài khoản QA không thấy dữ liệu của nhau, lỗi mạng (giữ dữ liệu nhập, hoàn tác thao tác lạc quan),
 * zoom 200% (CSS viewport = màn hình / 2) không tràn ngang. Chạy trên server QA cổng 3100, mỗi test một tài khoản mới.
 */
let seq = 0;
async function register(req: APIRequestContext, page: Page | null, tag: string) {
  const ip = `198.19.${(Number(process.env.QA_RUN ?? 0) * 7) % 250}.${++seq + Math.floor(Math.random() * 150)}`;
  if (page) await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  const email = `qa-handover-${tag}-${Date.now().toString(36)}@nova.test`;
  const r = await req.post("/api/auth/register", { data: { name: `QA ${tag}`, email, password: "matkhau123" }, headers: { "x-forwarded-for": ip } });
  expect(r.ok(), await r.text()).toBe(true);
  expect((await req.post("/api/onboarding", { data: { name: `QA ${tag}`, level: "ZERO", goal: "Lấy lại nền tảng", dailyMinutes: 15, track: "FOUNDATION" } })).ok()).toBe(true);
  return email;
}
/** Đủ trường như form gửi lên (giống tests/e2e/planner.spec.ts). */
const task = (p: Record<string, unknown>) => ({ title: "Việc", description: "", kind: "PERSONAL", priority: "MEDIUM", status: "TODO", projectId: null, lessonId: null, scheduledStart: "", scheduledEnd: "", dueAt: "", ...p });
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, "handover", `${name}.png`), fullPage: false });

// Mỗi test ghi một JSON riêng (chạy song song nhiều worker): OUT/handover/<tên>.json
test.afterEach(async ({}, info) => {
  const dir = path.join(OUT, "handover");
  fs.mkdirSync(dir, { recursive: true });
  const detail = info.error?.message?.replace(/\x1b\[[0-9;]*m/g, "").split("\n").slice(0, 3).join(" ");
  fs.writeFileSync(path.join(dir, info.title.replace(/[^\p{L}\d]+/gu, "-").slice(0, 60) + ".json"), JSON.stringify({ name: info.title, status: info.status === "passed" ? "PASS" : "FAIL", detail, durationMs: info.duration }, null, 1));
});

test("đăng xuất: về trang đăng nhập, API trả 401, quay lại không vào được dashboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await register(page.request, page, "logout");
  await page.goto("/");
  await page.getByRole("button", { name: "Tài khoản" }).click();
  await page.getByRole("menuitem", { name: /Đăng xuất/ }).click();
  await expect(page).toHaveURL(/\/login/);
  expect((await page.request.get("/api/planner/tasks")).status()).toBe(401);
  await page.goto("/planner");
  await expect(page).toHaveURL(/\/login/);
});

test("hai tài khoản QA: B không thấy, không sửa, không xóa được việc và ghi chú của A", async ({ browser }) => {
  const a = await browser.newContext({ baseURL: "http://localhost:3100" });
  const b = await browser.newContext({ baseURL: "http://localhost:3100" });
  await register(a.request, null, "perm-a");
  await register(b.request, null, "perm-b");
  const day = vnDay(2);
  const t = await a.request.post("/api/planner/tasks", { data: task({ title: "Việc riêng của A", scheduledStart: `${day}T09:00`, scheduledEnd: `${day}T09:30` }) });
  expect(t.ok(), await t.text()).toBe(true);
  const id = (await t.json()).tasks[0].id as number;
  const listB = (await (await b.request.get("/api/planner/tasks")).json()).tasks as { id: number }[];
  expect(listB.some((x) => x.id === id)).toBe(false);
  expect((await b.request.patch(`/api/planner/tasks/${id}`, { data: { title: "B sửa", version: 0 } })).status()).toBe(404);
  expect((await b.request.delete(`/api/planner/tasks/${id}`)).status()).toBe(404);
  const listA = (await (await a.request.get("/api/planner/tasks")).json()).tasks as { id: number; title: string }[];
  expect(listA.find((x) => x.id === id)?.title).toBe("Việc riêng của A");
  // Ghi chú
  const n = await a.request.post("/api/notes", { data: { content: "Ghi chú riêng của A" } });
  expect(n.status(), await n.text()).toBe(201);
  const noteId = (await n.json()).note.id as number;
  const notesB = (await (await b.request.get("/api/notes")).json()).notes as { id: number }[];
  expect(notesB.some((x) => x.id === noteId)).toBe(false);
  expect((await b.request.patch(`/api/notes/${noteId}`, { data: { content: "B sửa" } })).status()).toBe(404);
  // DELETE ghi chú lọc theo người gọi (deleteMany … userId) → B xóa 0 dòng; điều cần kiểm: ghi chú của A còn nguyên
  await b.request.delete(`/api/notes/${noteId}`);
  const notesA = (await (await a.request.get("/api/notes")).json()).notes as { id: number; content: string }[];
  expect(notesA.find((x) => x.id === noteId)?.content).toBe("Ghi chú riêng của A");
  await a.close();
  await b.close();
});

test("lỗi mạng khi đổi cột Kanban: báo lỗi, thẻ trở về cột cũ; có mạng lại thì đổi được", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await register(page.request, page, "net-kanban");
  expect((await page.request.post("/api/planner/tasks", { data: task({ title: "Ôn mất mạng" }) })).ok()).toBe(true);
  await page.goto("/planner?view=board");
  const sel = page.getByLabel("Trạng thái: Ôn mất mạng");
  await expect(sel).toHaveValue("TODO");
  await page.route("**/api/planner/tasks/*", (r) => (r.request().method() === "PATCH" ? r.abort("internetdisconnected") : r.continue()));
  await sel.selectOption({ label: "Đang làm" });
  await expect(page.getByText(/Mất kết nối/).first()).toBeVisible();
  await expect(sel).toHaveValue("TODO");
  await shot(page, "kanban-mat-mang");
  await page.unroute("**/api/planner/tasks/*");
  await sel.selectOption({ label: "Đang làm" });
  await expect(page.getByTestId("planner-saving")).toHaveText("");
  await page.reload();
  await expect(page.getByLabel("Trạng thái: Ôn mất mạng")).toHaveValue("DOING");
});

test("lỗi mạng khi tạo việc: form không đóng, giữ nguyên tên đã nhập, báo lỗi rõ; thử lại thì lưu được đúng một việc", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await register(page.request, page, "net-create");
  await page.goto(`/planner?view=day&day=${vnDay(1)}`);
  await page.getByRole("button", { name: "Thêm việc" }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Tên").fill("Học lúc mạng yếu");
  await page.route("**/api/planner/tasks", (r) => (r.request().method() === "POST" ? r.abort("internetdisconnected") : r.continue()));
  await dlg.getByRole("button", { name: "Lưu" }).click();
  await expect(dlg.getByRole("alert").filter({ hasText: /Mất kết nối/ })).toBeVisible();
  await expect(dlg.getByLabel("Tên")).toHaveValue("Học lúc mạng yếu");
  await shot(page, "tao-viec-mat-mang");
  await page.unroute("**/api/planner/tasks");
  await dlg.getByRole("button", { name: "Lưu" }).click();
  await expect(dlg).toBeHidden();
  const tasks = (await (await page.request.get("/api/planner/tasks")).json()).tasks as { title: string }[];
  expect(tasks.filter((x) => x.title === "Học lúc mạng yếu")).toHaveLength(1);
});

for (const [w, h] of [[640, 360], [683, 384], [960, 540]] as const) {
  test(`zoom 200% (CSS ${w}×${h}): các trang chính không tràn ngang, taskbar vẫn dùng được`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await register(page.request, page, `zoom${w}`);
    const over: string[] = [];
    for (const url of ["/", "/modules", "/roadmap", "/lessons/chuong-trinh-la-gi", "/planner?view=day", "/planner?view=board", "/review", "/mistakes", "/vault", "/notifications", "/rewards"]) {
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      if (sw > w + 1) over.push(`${url}: ${sw}px`);
    }
    await shot(page, `zoom200-${w}`);
    expect(over, over.join(", ")).toEqual([]);
    // Taskbar: rail (desktop) hoặc thanh điều hướng di động phải hiện
    const rail = page.locator("aside.fixed").first();
    const mobile = page.getByRole("navigation", { name: "Điều hướng di động" });
    expect((await rail.isVisible()) || (await mobile.isVisible())).toBe(true);
  });
}
