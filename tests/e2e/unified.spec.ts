import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext } from "@playwright/test";

// Một nguồn dữ liệu: việc tạo/sửa ở một nơi phải hiện đúng ở Tổng quan, Lịch, Kanban, Danh sách và Thống kê.
// Chạy trên DB nova_e2e, mỗi test một tài khoản mới.

const e2eSql = (sql: string) => execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8" }).trim();
const vnDay = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

let ipSeq = 100 + Math.floor(Math.random() * 100);
async function freshUser(request: APIRequestContext, tag: string) {
  const email = `e2e-unified-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@nova.test`;
  const ip = `198.51.100.${(++ipSeq % 250) + 1}`;
  expect((await request.post("/api/auth/register", { data: { name: "Hợp nhất", email, password: "matkhau123" }, headers: { "x-forwarded-for": ip } })).ok()).toBe(true);
  expect((await request.post("/api/onboarding", { data: { name: "Hợp nhất", level: "BEGINNER" } })).ok()).toBe(true);
  return email;
}
async function create(r: APIRequestContext, p: Record<string, unknown>) {
  const res = await r.post("/api/planner/tasks", { data: { description: "", kind: "WORK", priority: "MEDIUM", status: "TODO", projectId: null, lessonId: null, scheduledStart: "", scheduledEnd: "", dueAt: "", ...p } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).tasks[0] as { id: number; version: number };
}
const tasks = async (r: APIRequestContext) => (await (await r.get("/api/planner/tasks")).json()).tasks as { id: number; title: string; status: string; scheduledStart: string | null; scheduledEnd: string | null }[];

test.describe("Tổng quan ↔ Lịch ↔ Kanban ↔ Thống kê", () => {
  test("Tổng quan đọc lịch thật (07:17–08:43, 23:45–00:20, quá hạn); đánh dấu xong đồng bộ sau tải lại, không cộng XP", async ({ page }) => {
    const r = page.request;
    const email = await freshUser(r, "dash");
    const today = vnDay(0);
    const study = await create(r, { title: "Ôn SQL sáng", kind: "STUDY", scheduledStart: `${today}T07:17`, scheduledEnd: `${today}T08:43` });
    await create(r, { title: "Đọc khuya", kind: "PERSONAL", scheduledStart: `${today}T23:45`, scheduledEnd: `${vnDay(1)}T00:20` });
    await create(r, { title: "Nộp báo cáo", dueAt: `${vnDay(-1)}T17:00` });

    await page.goto("/");
    const panel = page.getByTestId("today-panel");
    await expect(panel).toContainText("07:17–08:43");
    await expect(panel).toContainText("Ôn SQL sáng");
    await expect(panel).toContainText("23:45–00:20 (+1)");
    await expect(panel.getByRole("list", { name: "Việc ưu tiên" })).toContainText("Nộp báo cáo");
    await expect(panel.getByRole("list", { name: "Việc ưu tiên" })).toContainText("Quá hạn");
    // Thời gian rảnh được tính (khung mặc định 07:00–22:30) và lịch tháng có việc hôm nay
    await expect(panel.getByTestId("free-time")).toContainText("Rảnh còn lại");
    await expect(page.getByTestId("week-plan")).toContainText("Ôn SQL sáng");

    const before = await (await r.get("/api/rewards")).json();
    const progressBefore = e2eSql(`select count(*) from "LessonProgress" lp join "User" u on u.id = lp."userId" where u.email = '${email}'`);
    const patched = page.waitForResponse((res) => res.url().includes(`/api/planner/tasks/${study.id}`) && res.request().method() === "PATCH");
    await panel.getByRole("button", { name: "Đánh dấu xong: Ôn SQL sáng" }).click();
    expect((await patched).status()).toBe(200);
    await expect(panel.getByRole("button", { name: "Đánh dấu chưa xong: Ôn SQL sáng" })).toBeVisible();
    const after = await (await r.get("/api/rewards")).json();
    expect([after.xp, after.stars, after.events]).toEqual([before.xp, before.stars, before.events]);
    expect(e2eSql(`select count(*) from "LessonProgress" lp join "User" u on u.id = lp."userId" where u.email = '${email}'`)).toBe(progressBefore);

    // Tải lại: vẫn xong. Sang Kanban: cùng trạng thái. Giờ giữ đúng phút.
    await page.reload();
    await expect(page.getByTestId("today-panel").getByRole("button", { name: "Đánh dấu chưa xong: Ôn SQL sáng" })).toBeVisible();
    await page.goto("/planner?view=board");
    await expect(page.getByLabel("Trạng thái: Ôn SQL sáng")).toHaveValue("DONE");
    const saved = (await tasks(r)).find((t) => t.id === study.id)!;
    expect(saved.scheduledStart).toBe(new Date(`${today}T07:17:00+07:00`).toISOString());
    expect(saved.scheduledEnd).toBe(new Date(`${today}T08:43:00+07:00`).toISOString());

    // Thống kê (Lịch) và Thành tích cùng ra một con số: 1/2 việc xong hôm nay, 0 phút học thật
    await page.getByRole("tab", { name: "Thống kê" }).click();
    await expect(page.getByTestId("plan-summary").getByRole("region", { name: "Kết quả" })).toContainText("1/2");
    await expect(page.getByTestId("plan-summary").getByRole("region", { name: "Thực tế" })).toContainText("0 phút");
    await page.goto("/analytics");
    const report = page.getByTestId("analytics-plan");
    await expect(report.getByRole("region", { name: "Kết quả" })).toContainText("1/2");
    await expect(report.getByRole("region", { name: "Kết quả" })).toContainText("Quá hạn1");
    await expect(report.getByRole("region", { name: "Thực tế" })).toContainText("0 phút");
  });

  test("Tổng quan khi chưa có việc: hướng dẫn rõ, nút Thêm việc mở form trên Lịch", async ({ page }) => {
    await freshUser(page.request, "empty");
    await page.goto("/");
    const panel = page.getByTestId("today-panel");
    await expect(panel).toContainText("Chưa có việc nào trên lịch hôm nay.");
    await panel.getByRole("link", { name: "Thêm việc" }).click();
    await expect(page).toHaveURL(/\/planner/);
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Công việc mới" })).toBeVisible();
  });

  test("Kanban: trống có hướng dẫn, thêm nhanh tạo việc chưa xếp giờ, kéo thả đổi trạng thái", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "board");
    await page.goto("/planner?view=board");
    await expect(page.getByTestId("board")).toContainText("Bảng công việc đang trống");
    await page.getByLabel("Thêm nhanh việc cần làm").fill("Đọc tài liệu");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(page.getByLabel("Trạng thái: Đọc tài liệu")).toHaveValue("TODO");
    const t = (await tasks(r)).find((x) => x.title === "Đọc tài liệu")!;
    expect(t.scheduledStart).toBeNull();
    // Cột trống có gợi ý thay vì khoảng trắng
    await expect(page.getByRole("region", { name: "Đang làm" })).toContainText("Kéo một việc vào đây");
    await page.locator(`[data-task="${t.id}"]`).dragTo(page.getByRole("region", { name: "Đang làm" }));
    await expect(page.getByLabel("Trạng thái: Đọc tài liệu")).toHaveValue("DOING");
    await expect.poll(async () => (await tasks(r)).find((x) => x.id === t.id)!.status).toBe("DOING");
    // Đồng bộ sang Danh sách sau tải lại
    await page.goto("/planner?view=list");
    await expect(page.locator(`[data-task="${t.id}"]`)).toContainText("Đang làm");
  });

  test("form tạo nhanh: nâng cao thu gọn; bài chưa đủ điều kiện được đánh dấu; Smart Planner không gợi ý bài chưa đủ điều kiện", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "form");
    await page.goto(`/planner?view=day&day=${vnDay(1)}`);
    await page.getByRole("button", { name: "Thêm việc" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByRole("button", { name: /Tùy chọn nâng cao/ })).toHaveAttribute("aria-expanded", "false");
    await expect(dlg.getByLabel("Ưu tiên")).toBeHidden();
    await dlg.getByRole("radio", { name: "Học tập" }).click();
    const locked = e2eSql(`select l.title from "Lesson" l join "LessonPrerequisite" p on p."lessonId" = l.id order by l.id limit 1`);
    expect(locked).not.toBe("");
    await expect(dlg.getByLabel("Bài học").locator("option", { hasText: `${locked} · chưa đủ điều kiện` })).toHaveCount(1);
    await dlg.getByRole("button", { name: "Hủy" }).click();

    const lockedIds = e2eSql(`select distinct "lessonId" from "LessonPrerequisite"`).split("\n").map(Number);
    const sug = await (await r.get(`/api/planner/suggestions?day=${vnDay(1)}&from=07:00&to=22:30`)).json();
    const lessonIds = sug.suggestions.map((s: { lessonId: number | null }) => s.lessonId).filter(Boolean);
    expect(lessonIds.length).toBeGreaterThan(0);
    for (const id of lessonIds) expect(lockedIds).not.toContain(id);
  });
});

test.describe("múi giờ máy khác UTC+7", () => {
  test.use({ timezoneId: "America/New_York" });
  test("nhập 07:17–08:43 vẫn lưu đúng giờ Việt Nam và có ghi chú múi giờ", async ({ page }) => {
    const r = page.request;
    await freshUser(r, "tz");
    const day = vnDay(2);
    await page.goto(`/planner?view=day&day=${day}`);
    await page.getByRole("button", { name: "Thêm việc" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByTestId("tz-hint")).toBeVisible();
    await dlg.getByLabel("Tên", { exact: true }).fill("Học giờ VN");
    await dlg.getByLabel("Ngày", { exact: true }).fill(day);
    await dlg.getByLabel("Bắt đầu", { exact: true }).fill("07:17");
    await dlg.getByLabel("Kết thúc", { exact: true }).fill("08:43");
    await expect(dlg.getByTestId("range-hint")).toHaveText("86 phút");
    await dlg.getByRole("button", { name: "Lưu" }).click();
    await expect(dlg).toBeHidden();
    const t = (await tasks(r)).find((x) => x.title === "Học giờ VN")!;
    expect(t.scheduledStart).toBe(new Date(`${day}T07:17:00+07:00`).toISOString());
    expect(t.scheduledEnd).toBe(new Date(`${day}T08:43:00+07:00`).toISOString());
    await expect(page.getByRole("button", { name: /^Học giờ VN, 07:17–08:43/ })).toBeVisible();
  });
});
