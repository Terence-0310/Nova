import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Lịch & công việc — kiểm qua API và giao diện thật trên DB nova_e2e. Mỗi test một tài khoản mới.

const e2eSql = (sql: string) => execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8" }).trim();
/** Ngày theo giờ Việt Nam, cách hôm nay `offset` ngày. */
const vnDay = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

let ipSeq = Math.floor(Math.random() * 200);
async function freshUser(request: APIRequestContext, tag: string) {
  const email = `e2e-planner-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@nova.test`;
  // Mỗi tài khoản một IP riêng (dải TEST-NET-2) để không đụng giới hạn đăng ký 5 lần/giờ/IP của chính ứng dụng
  const ip = `198.51.100.${(++ipSeq % 250) + 1}`;
  expect((await request.post("/api/auth/register", { data: { name: "Lịch", email, password: "matkhau123" }, headers: { "x-forwarded-for": ip } })).ok()).toBe(true);
  expect((await request.post("/api/onboarding", { data: { name: "Lịch", level: "BEGINNER" } })).ok()).toBe(true);
  return email;
}
const task = (p: Record<string, unknown> = {}) => ({ title: "Việc", description: "", kind: "WORK", priority: "HIGH", status: "TODO", projectId: null, lessonId: null, scheduledStart: "", scheduledEnd: "", dueAt: "", ...p });
const create = (r: APIRequestContext, p: Record<string, unknown>) => r.post("/api/planner/tasks", { data: task(p) });
async function first(r: APIRequestContext, p: Record<string, unknown>) {
  const res = await create(r, p);
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).tasks[0];
}

test.describe("API Lịch & công việc", () => {
  test("phút lẻ, qua nửa đêm, nối tiếp không trùng, chồng 1 phút bị chặn, kiểm tra dữ liệu", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "time");
    const a = await first(r, { scheduledStart: "2031-01-01T07:17", scheduledEnd: "2031-01-01T08:43" });
    expect([a.scheduledStart, a.scheduledEnd]).toEqual(["2031-01-01T00:17:00.000Z", "2031-01-01T01:43:00.000Z"]);
    // Nối tiếp ngay sau (08:43) → hợp lệ
    await first(r, { title: "Nối tiếp", scheduledStart: "2031-01-01T08:43", scheduledEnd: "2031-01-01T09:13" });
    // Chồng 1 phút → 409
    const clash = await create(r, { title: "Chồng", scheduledStart: "2031-01-01T08:42", scheduledEnd: "2031-01-01T08:50" });
    expect(clash.status()).toBe(409);
    expect((await clash.json()).error).toContain("Trùng giờ");
    const night = await first(r, { title: "Đêm", scheduledStart: "2031-01-01T23:47", scheduledEnd: "2031-01-02T00:13" });
    expect([night.scheduledStart, night.scheduledEnd]).toEqual(["2031-01-01T16:47:00.000Z", "2031-01-01T17:13:00.000Z"]);
    for (const bad of [
      { scheduledStart: "2031-01-03T10:00" },
      { scheduledStart: "2031-02-31T10:00", scheduledEnd: "2031-02-31T11:00" },
      { scheduledStart: "2031-01-03T10:00", scheduledEnd: "2031-01-03T10:00" },
      { title: "" },
      { kind: "ADMIN" },
      { lessonId: 1 },
    ]) expect((await create(r, bad)).status(), JSON.stringify(bad)).toBe(400);
  });

  test("đồng thời: 5 request cùng khung giờ chỉ 1 thành công; sửa cùng phiên bản chỉ 1 thắng", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "race");
    const res = await Promise.all([1, 2, 3, 4, 5].map((n) => create(r, { title: `Đua ${n}`, scheduledStart: "2031-02-01T10:00", scheduledEnd: "2031-02-01T11:00" })));
    expect(res.map((x) => x.status()).sort()).toEqual([201, 409, 409, 409, 409]);
    const t = await first(r, { title: "Phiên bản" });
    const [x, y] = await Promise.all([
      r.patch(`/api/planner/tasks/${t.id}`, { data: { title: "Máy A", version: t.version } }),
      r.patch(`/api/planner/tasks/${t.id}`, { data: { title: "Máy B", version: t.version } }),
    ]);
    expect([x.status(), y.status()].sort()).toEqual([200, 409]);
    const lost = x.status() === 409 ? x : y;
    const body = await lost.json();
    expect(body.task.version).toBe(t.version + 1); // trả bản mới nhất để giao diện thay vào
    expect((await r.patch(`/api/planner/tasks/${t.id}`, { data: { title: "Thiếu version" } })).status()).toBe(400);
  });

  test("lặp lại: tạo chuỗi, dời các lần sau, xóa các lần sau", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "repeat");
    const res = await create(r, { title: "Ôn SQL", scheduledStart: "2031-03-03T19:00", scheduledEnd: "2031-03-03T19:30", recurrence: "WEEKDAYS", recurrenceUntil: "2031-03-12" });
    expect(res.status()).toBe(201);
    const { tasks } = await res.json();
    expect(tasks).toHaveLength(8); // 03/03 (T2) → 12/03 (T4), bỏ T7/CN
    expect(new Set(tasks.map((t: { seriesId: string }) => t.seriesId)).size).toBe(1);
    // Trùng với lần lặp → chặn cả chuỗi khác
    expect((await create(r, { title: "Đè", scheduledStart: "2031-03-05T19:10", scheduledEnd: "2031-03-05T19:20" })).status()).toBe(409);
    const third = tasks[2];
    const moved = await r.patch(`/api/planner/tasks/${third.id}`, { data: { scheduledStart: "2031-03-05T20:07", scheduledEnd: "2031-03-05T20:37", version: third.version, scope: "future" } });
    expect(moved.status(), await moved.text()).toBe(200);
    const after = (await moved.json()).tasks as { scheduledStart: string }[];
    expect(after).toHaveLength(6); // lần thứ 3 + 5 lần sau
    expect(after.every((t) => new Date(t.scheduledStart).getUTCMinutes() === 7)).toBe(true);
    const all = (await (await r.get("/api/planner/tasks")).json()).tasks as { id: number; scheduledStart: string }[];
    expect(all.find((t) => t.id === tasks[0].id)!.scheduledStart).toBe("2031-03-03T12:00:00.000Z"); // lần trước không đổi
    const del = await r.delete(`/api/planner/tasks/${tasks[5].id}?scope=future`);
    expect((await del.json()).deleted).toHaveLength(3);
  });

  test("bảo mật: chưa đăng nhập 401, IDOR 404, gán hàng loạt bị bỏ, CSRF 403, xuất dữ liệu không lộ bí mật", async ({ page, browser, playwright }) => {
    const r = page.request;
    await freshUser(r, "owner");
    const anon = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
    expect((await anon.get("/api/planner/tasks")).status()).toBe(401);
    await anon.dispose();

    const p = await (await r.post("/api/planner/projects", { data: { name: "Đồ án" } })).json();
    const mine = await first(r, { title: "<img src=x onerror=alert(1)>", projectId: p.project.id, userId: 1, version: 99, completedAt: "2020-01-01T00:00", seriesId: "x" });
    expect(mine.version).toBe(1);
    expect(mine.completedAt).toBeNull();
    expect(mine.seriesId).toBeNull();
    expect(mine.title).toBe("<img src=x onerror=alert(1)>");
    const owner = e2eSql(`select "userId" from "PlannerTask" where id = ${mine.id}`);
    expect(owner).not.toBe("1");

    const ctx = await browser.newContext();
    const other = ctx.request;
    await freshUser(other, "intruder");
    expect((await other.patch(`/api/planner/tasks/${mine.id}`, { data: { title: "x", version: 1 } })).status()).toBe(404);
    expect((await other.delete(`/api/planner/tasks/${mine.id}`)).status()).toBe(404);
    expect((await other.patch(`/api/planner/projects/${p.project.id}`, { data: { name: "x" } })).status()).toBe(404);
    expect((await create(other, { projectId: p.project.id })).status()).toBe(404);
    expect((await (await other.get("/api/planner/tasks")).json()).tasks).toHaveLength(0);
    expect((await other.get("/api/planner/tasks/abc")).status()).toBe(405);
    expect((await other.patch("/api/planner/tasks/1e3", { data: { version: 1 } })).status()).toBe(400);
    await ctx.close();

    expect((await r.post("/api/planner/tasks", { data: task(), headers: { Origin: "https://evil.example" } })).status()).toBe(403);
    expect((await r.delete(`/api/planner/projects/${p.project.id}`)).status()).toBe(409); // còn công việc

    // XSS: trang hiển thị chuỗi như văn bản, không chạy
    let alerted = false;
    page.on("dialog", (d) => { alerted = true; void d.dismiss(); });
    await page.goto("/planner?view=list");
    await expect(page.getByRole("button", { name: "<img src=x onerror=alert(1)>", exact: true })).toBeVisible();
    expect(alerted).toBe(false);

    const exp = await (await r.get("/api/export")).json();
    expect(exp.plannerTasks.some((t: { id: number }) => t.id === mine.id)).toBe(true);
    for (const k of ["passwordHash", "totpSecret", "mfaSecret", "googleSub"]) expect(exp.user[k]).toBeUndefined();
  });

  test("hoàn thành việc học KHÔNG cộng XP, không đổi tiến độ bài; gợi ý không tự lưu", async ({ page }) => {
    const r = page.request;
    const email = await freshUser(r, "xp");
    const [lessonId] = e2eSql(`select id from "Lesson" order by id limit 1`).split("\n").map(Number);
    const before = await (await r.get("/api/rewards")).json();
    const progressBefore = e2eSql(`select count(*) from "LessonProgress" lp join "User" u on u.id = lp."userId" where u.email = '${email}'`);
    const t = await first(r, { title: "Học bài", kind: "STUDY", studyType: "LESSON", lessonId, scheduledStart: `${vnDay(1)}T06:00`, scheduledEnd: `${vnDay(1)}T06:30` });
    expect(t.lesson.slug).toBeTruthy();
    const done = await r.patch(`/api/planner/tasks/${t.id}`, { data: { status: "DONE", version: t.version } });
    expect((await done.json()).tasks[0].completedAt).toBeTruthy();
    const after = await (await r.get("/api/rewards")).json();
    expect([after.xp, after.stars, after.events]).toEqual([before.xp, before.stars, before.events]);
    expect(e2eSql(`select count(*) from "LessonProgress" lp join "User" u on u.id = lp."userId" where u.email = '${email}'`)).toBe(progressBefore);

    // Bài duy nhất đủ điều kiện của người mới đã được xếp ở trên, nên Smart Planner không còn bài nào để gợi ý
    // (bài chưa đủ điều kiện tiên quyết không được gợi ý). Thêm một việc có hạn chót để luôn có gợi ý xếp giờ.
    await first(r, { title: "Nộp bài tập", scheduledStart: "", scheduledEnd: "", dueAt: `${vnDay(1)}T20:00` });
    const count = async () => (await (await r.get("/api/planner/tasks")).json()).tasks.length;
    const n = await count();
    const sug = await (await r.get(`/api/planner/suggestions?day=${vnDay(1)}&from=07:00&to=22:30`)).json();
    expect(sug.suggestions.length).toBeGreaterThan(0);
    expect(sug.suggestions.some((s: { title: string }) => s.title === "Nộp bài tập")).toBe(true);
    const lockedIds = e2eSql(`select distinct "lessonId" from "LessonPrerequisite"`).split("\n").map(Number);
    for (const s of sug.suggestions as { lessonId: number | null }[]) if (s.lessonId) expect(lockedIds).not.toContain(s.lessonId);
    expect(await count()).toBe(n);
    expect((await r.get(`/api/planner/suggestions?day=2031-13-01`)).status()).toBe(400);
  });
});

test("nhắc việc: tới mốc thì tạo đúng một thông báo, mở đúng việc; việc đã xong không nhắc", async ({ page }) => {
  const r = page.request;
  await freshUser(r, "remind");
  // Bắt đầu sau 3 phút, nhắc trước 5 phút → đã tới mốc nhắc
  const at = new Date(Date.now() + 3 * 60_000 + 7 * 3600_000).toISOString().slice(0, 16);
  const end = new Date(Date.now() + 33 * 60_000 + 7 * 3600_000).toISOString().slice(0, 16);
  const t = await first(r, { title: "Họp nhắc", scheduledStart: at, scheduledEnd: end, reminderMinutes: 5 });
  const later = new Date(Date.now() + 120 * 60_000 + 7 * 3600_000).toISOString().slice(0, 16);
  const later2 = new Date(Date.now() + 150 * 60_000 + 7 * 3600_000).toISOString().slice(0, 16);
  await first(r, { title: "Chưa tới", scheduledStart: later, scheduledEnd: later2, reminderMinutes: 5 });
  const done = await first(r, { title: "Đã xong", scheduledStart: end, scheduledEnd: later, reminderMinutes: 60 });
  await r.patch(`/api/planner/tasks/${done.id}`, { data: { status: "DONE", version: done.version } });
  await Promise.all([1, 2, 3].map(() => r.post("/api/reminders/check", { data: {} })));
  const items = ((await (await r.get("/api/notifications")).json()).items as { title: string; link: string }[]).filter((n) => ["Họp nhắc", "Chưa tới", "Đã xong"].includes(n.title));
  expect(items.map((n) => n.title)).toEqual(["Họp nhắc"]);
  expect(items[0].link).toContain(`task=${t.id}`);
  await page.goto(items[0].link);
  await expect(page.getByRole("dialog").getByLabel("Tên", { exact: true })).toHaveValue("Họp nhắc");
});

async function openDay(page: Page, day: string) {
  await page.goto(`/planner?view=day&day=${day}`);
  await expect(page.getByTestId("timeline")).toBeVisible();
}

test.describe("Giao diện Lịch & công việc", () => {
  test("tạo việc 23:47–00:13 bằng form; hiện ở cả hai ngày; đồng bộ Danh sách ↔ Kanban", async ({ page }) => {
    await freshUser(page.request, "ui");
    const day = vnDay(2);
    await openDay(page, day);
    await page.getByRole("button", { name: "Thêm việc" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Tên", { exact: true }).fill("Ôn khuya");
    await dlg.getByLabel("Ngày", { exact: true }).fill(day);
    await dlg.getByLabel("Bắt đầu", { exact: true }).fill("23:47");
    await dlg.getByLabel("Kết thúc", { exact: true }).fill("00:13");
    // Kết thúc sớm hơn bắt đầu: không tự đoán là hôm sau, người dùng phải xác nhận ngày kết thúc
    await expect(dlg.getByTestId("range-hint")).toContainText("Giờ kết thúc sớm hơn giờ bắt đầu");
    await dlg.getByLabel(/Kết thúc vào hôm sau/).check();
    await expect(dlg.getByTestId("range-hint")).toHaveText("26 phút · kết thúc ngày hôm sau");
    await dlg.getByRole("button", { name: "Lưu" }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByRole("button", { name: /^Ôn khuya, 23:47–00:13/ })).toBeVisible();
    await page.getByRole("button", { name: "Sau" }).click();
    await expect(page.getByRole("button", { name: /^Ôn khuya, 23:47–00:13/ })).toBeVisible();

    await page.getByRole("tab", { name: "Danh sách" }).click();
    await page.getByRole("button", { name: "Đánh dấu xong: Ôn khuya" }).click();
    await expect(page.getByRole("button", { name: "Ôn khuya", exact: true })).toBeHidden(); // mặc định ẩn việc đã xong
    await page.getByRole("tab", { name: "Kanban" }).click();
    await expect(page.getByLabel("Trạng thái: Ôn khuya")).toHaveValue("DONE");
    // Giao diện đổi ngay (optimistic); chờ máy chủ lưu xong rồi mới tải lại để kiểm tra dữ liệu bền
    await expect.poll(async () => (await (await page.request.get("/api/planner/tasks")).json()).tasks.find((x: { title: string }) => x.title === "Ôn khuya").status).toBe("DONE");
    await expect(page.getByTestId("planner-saving")).toHaveText("");
    await page.reload();
    await expect(page.getByLabel("Trạng thái: Ôn khuya")).toHaveValue("DONE");
  });

  test("ô giờ luôn 24 giờ: khung giờ rảnh nhận 1930 → 19:30, giờ sai bị trả lại, ↑ tăng 1 phút; form việc cũng 24 giờ", async ({ page }) => {
    await freshUser(page.request, "time24");
    const day = vnDay(1);
    await openDay(page, day);
    const from = page.getByLabel("Rảnh từ");
    const to = page.getByLabel("Rảnh đến");
    await expect(from).toHaveAttribute("type", "text");
    await expect(from).toHaveValue(/^([01]\d|2[0-3]):[0-5]\d$/);
    await expect(to).toHaveValue(/^([01]\d|2[0-3]):[0-5]\d$/);

    await to.fill("1930");
    await to.blur();
    await expect(to).toHaveValue("19:30");
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem("nova_planner_window"))) ?? "{}").to).toBe("19:30");

    await to.fill("25:00");
    await to.blur();
    await expect(to).toHaveValue("19:30");

    await from.fill("08:00");
    await from.press("ArrowUp");
    await expect(from).toHaveValue("08:01");
    await from.press("Shift+ArrowDown");
    await expect(from).toHaveValue("07:46");
    await page.reload();
    await expect(page.getByLabel("Rảnh đến")).toHaveValue("19:30");

    await page.getByRole("button", { name: "Thêm việc" }).click();
    const dlg = page.getByRole("dialog");
    const start = dlg.getByLabel("Bắt đầu", { exact: true });
    await expect(start).toHaveAttribute("type", "text");
    await start.fill("2105");
    await start.blur();
    await expect(start).toHaveValue("21:05");
  });

  test("Nhiều ngày và Hạn chót nhập ngày + giờ 24 giờ; báo lỗi kết thúc trước bắt đầu; xóa hạn chót", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "dt24");
    const day = vnDay(1);
    const after = (n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    await openDay(page, day);
    await page.getByRole("button", { name: "Thêm việc" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Tên", { exact: true }).fill("Dự án dài");
    await dlg.getByLabel("Nhiều ngày").check();
    await expect(dlg.locator('input[type="datetime-local"]')).toHaveCount(0); // không còn ô AM/PM của trình duyệt

    await dlg.getByLabel("Bắt đầu", { exact: true }).fill(day);
    await dlg.getByLabel("Bắt đầu – giờ").fill("2215");
    await dlg.getByLabel("Bắt đầu – giờ").blur();
    await expect(dlg.getByLabel("Bắt đầu – giờ")).toHaveValue("22:15");
    await dlg.getByLabel("Kết thúc", { exact: true }).fill(day);
    await dlg.getByLabel("Kết thúc – giờ").fill("21:00");
    await expect(dlg.getByTestId("range-hint")).toHaveText("Kết thúc phải sau bắt đầu.");
    await dlg.getByLabel("Kết thúc", { exact: true }).fill(after(2));
    await dlg.getByLabel("Kết thúc – giờ").fill("06:30");
    await expect(dlg.getByTestId("range-hint")).toHaveText("Kéo dài 1 ngày 8 giờ 15 phút");

    // Hạn chót nằm trong "Tùy chọn nâng cao" (form tạo nhanh chỉ hiện trường cần thiết)
    await expect(dlg.getByLabel("Hạn chót", { exact: true })).toBeHidden();
    await dlg.getByRole("button", { name: /Tùy chọn nâng cao/ }).click();
    // Hạn chót: chọn ngày thì giờ mặc định 23:59; sửa giờ; có nút xóa
    await dlg.getByLabel("Hạn chót", { exact: true }).fill(after(3));
    await expect(dlg.getByLabel("Hạn chót – giờ")).toHaveValue("23:59");
    await dlg.getByLabel("Hạn chót – giờ").fill("1700");
    await dlg.getByLabel("Hạn chót – giờ").blur();
    await expect(dlg.getByLabel("Hạn chót – giờ")).toHaveValue("17:00");
    await dlg.getByRole("button", { name: "Lưu" }).click();
    await expect(dlg).toBeHidden();

    const saved = (await (await r.get("/api/planner/tasks")).json()).tasks.find((x: { title: string }) => x.title === "Dự án dài");
    expect(saved.scheduledStart).toBe(new Date(`${day}T22:15:00+07:00`).toISOString());
    expect(saved.scheduledEnd).toBe(new Date(`${after(2)}T06:30:00+07:00`).toISOString());
    expect(saved.dueAt).toBe(new Date(`${after(3)}T17:00:00+07:00`).toISOString());

    await page.goto(`/planner?view=day&day=${day}&task=${saved.id}`);
    const edit = page.getByRole("dialog");
    // Việc đã có hạn chót → phần nâng cao tự mở khi sửa
    await expect(edit.getByRole("button", { name: /Tùy chọn nâng cao/ })).toHaveAttribute("aria-expanded", "true");
    await expect(edit.getByLabel("Nhiều ngày")).toBeChecked();
    await expect(edit.getByLabel("Kết thúc – giờ")).toHaveValue("06:30");
    await expect(edit.getByLabel("Hạn chót – giờ")).toHaveValue("17:00");
    await edit.getByRole("button", { name: "Xóa hạn chót" }).click();
    await expect(edit.getByLabel("Hạn chót", { exact: true })).toHaveValue("");
    await edit.getByRole("button", { name: "Lưu" }).click();
    await expect(edit).toBeHidden();
    await expect.poll(async () => (await (await r.get("/api/planner/tasks")).json()).tasks.find((x: { id: number }) => x.id === saved.id).dueAt).toBeNull();
  });

  test("kéo dời giữ phút lẻ; gợi ý (nét đứt) chỉ vào lịch khi bấm Thêm; mở bài học từ lịch", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "drag");
    const day = vnDay(1);
    const t = await first(r, { title: "Kéo tôi", kind: "PERSONAL", scheduledStart: `${day}T07:17`, scheduledEnd: `${day}T08:43` });
    await openDay(page, day);
    const block = page.locator(`[data-task="${t.id}"]`);
    await block.scrollIntoViewIfNeeded();
    const box = (await block.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + box.width / 2, box.y + 10 + i * 5);
    await page.mouse.up();
    await expect(page.getByRole("button", { name: /^Kéo tôi, 07:47–09:13/ })).toBeVisible();
    await expect.poll(async () => (await (await r.get("/api/planner/tasks")).json()).tasks.find((x: { id: number }) => x.id === t.id).scheduledStart).toBe(new Date(`${day}T07:47:00+07:00`).toISOString());
    // Phím mũi tên: Shift+↓ = 1 phút
    await block.focus();
    await page.keyboard.press("Shift+ArrowDown");
    await expect(page.getByRole("button", { name: /^Kéo tôi, 07:48–09:14/ })).toBeVisible();

    const panel = page.getByTestId("smart-planner");
    const items = panel.locator("[data-suggestion-item]");
    await expect(items.first()).toBeVisible();
    const n = (await (await r.get("/api/planner/tasks")).json()).tasks.length;
    const ghost = page.locator("[data-suggestion]").first();
    await expect(ghost).toBeVisible();
    const firstTitle = (await items.first().locator("p").first().textContent())!.trim();
    await items.first().getByRole("button", { name: /^Thêm vào lịch/ }).click();
    await expect.poll(async () => (await (await r.get("/api/planner/tasks")).json()).tasks.length).toBe(n + 1);
    const added = (await (await r.get("/api/planner/tasks")).json()).tasks.find((x: { origin: string }) => x.origin === "SMART");
    expect(added.title).toBe(firstTitle);
    await expect(page.locator(`[data-task="${added.id}"]`)).toBeVisible();

    const [lesson] = e2eSql(`select id || '|' || slug from "Lesson" order by id limit 1`).split("\n");
    const [lessonId, slug] = lesson.split("|");
    const st = await first(r, { title: "Bài trong lịch", kind: "STUDY", studyType: "LESSON", lessonId: Number(lessonId), scheduledStart: `${day}T05:03`, scheduledEnd: `${day}T05:29` });
    await page.goto(`/planner?view=day&day=${day}&task=${st.id}`);
    await page.getByRole("dialog").getByRole("link", { name: "Mở bài học" }).click();
    await expect(page).toHaveURL(new RegExp(`/lessons/${slug}$`));
  });

  test("tuần/tháng hiển thị cùng dữ liệu; thống kê có nhật ký", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "views");
    const day = vnDay(3);
    await first(r, { title: "Họp nhóm", scheduledStart: `${day}T14:05`, scheduledEnd: `${day}T15:00` });
    await page.goto(`/planner?view=week&day=${day}`);
    await expect(page.getByRole("button", { name: /^Họp nhóm, 14:05–15:00/ })).toBeVisible();
    await page.getByRole("tab", { name: "Tháng" }).click();
    // Lưới tháng (desktop) và danh sách việc của ngày (chỉ hiện trên di động) cùng có tiêu đề: lấy cái đang hiện
    await expect(page.getByTestId("month").getByText("Họp nhóm").filter({ visible: true })).toBeVisible();
    await page.getByRole("tab", { name: "Thống kê" }).click();
    await expect(page.getByTestId("activity")).toContainText("Tạo công việc “Họp nhóm”");
  });
  test("form không kéo con trỏ về ô Tên khi trang đồng bộ lại; Tháng bấm việc để mở; tiêu đề tuần thẳng cột", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "ux");
    const day = vnDay(2);
    const t = await first(r, { title: "Ôn mạng máy tính", kind: "STUDY", scheduledStart: `${day}T14:05`, scheduledEnd: `${day}T15:00` });

    // Đang gõ ô Kết thúc thì trang tải lại dữ liệu (quay lại tab) → con trỏ vẫn ở ô Kết thúc
    await openDay(page, day);
    await page.getByRole("button", { name: "Thêm việc" }).click();
    const end = page.getByRole("dialog").getByLabel("Kết thúc", { exact: true });
    await end.click();
    const synced = page.waitForResponse((res) => res.url().endsWith("/api/planner/tasks") && res.request().method() === "GET");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await synced;
    await page.waitForTimeout(300);
    await expect(end).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // Tháng: bấm tên việc mở đúng việc đó
    await page.goto(`/planner?view=month&day=${day}`);
    await page.getByTestId("month").getByRole("button", { name: /Ôn mạng máy tính/ }).click();
    await expect(page.getByRole("dialog").getByLabel("Tên", { exact: true })).toHaveValue("Ôn mạng máy tính");
    await page.keyboard.press("Escape");

    // Tuần: tiêu đề ngày nằm thẳng cột với cột giờ của chính ngày đó
    await page.goto(`/planner?view=week&day=${day}`);
    const block = page.locator(`[data-task="${t.id}"]`);
    await expect(block).toBeVisible();
    const col = await page.locator(`[data-day="${day}"]`).boundingBox();
    const head = await page.getByTestId("timeline").locator(".sticky > div").nth((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7).boundingBox();
    expect(Math.abs(col!.x + col!.width / 2 - (head!.x + head!.width / 2))).toBeLessThan(2);
    expect(Math.abs(col!.width - head!.width)).toBeLessThan(2);
  });

  test("di động: tuần hiện dạng danh sách theo ngày, chạm để mở; tháng chạm ngày để xem ngày; không cuộn ngang", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const r = page.request;
    await freshUser(r, "mobile");
    const day = vnDay(1);
    await first(r, { title: "Học bài HTTP", kind: "STUDY", scheduledStart: `${day}T19:00`, scheduledEnd: `${day}T20:00` });
    await page.goto(`/planner?view=week&day=${day}`);
    const agenda = page.getByTestId("week-agenda");
    await expect(agenda).toBeVisible();
    await expect(page.getByTestId("timeline")).toBeHidden();
    await agenda.getByRole("button", { name: /Học bài HTTP/ }).click();
    await expect(page.getByRole("dialog").getByLabel("Tên", { exact: true })).toHaveValue("Học bài HTTP");
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

    await page.getByRole("tab", { name: "Tháng" }).click();
    await page.getByTestId("month").getByRole("button", { name: new RegExp(`^Xem ngày ${Number(day.slice(8))}/${Number(day.slice(5, 7))}, 1 việc`) }).click();
    await expect(page.getByRole("tab", { name: "Ngày" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: /^Học bài HTTP, 19:00–20:00/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});
