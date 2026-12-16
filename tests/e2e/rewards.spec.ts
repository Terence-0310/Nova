import { expect, test, type APIRequestContext, type BrowserContext } from "@playwright/test";

// Sổ cái XP / Nova Stars và ghi danh — kiểm qua API thật trên DB nova_e2e, mỗi test một tài khoản mới.

interface Summary {
  xp: number;
  stars: number;
  level: { level: number };
  quests: { id: string; done: boolean; xp: number }[];
  recent: { kind: string; label: string; xp: number; stars: number }[];
  events: number;
}

async function freshUser(request: APIRequestContext, tag: string) {
  const reg = await request.post("/api/auth/register", { data: { name: "Thưởng", email: `e2e-${tag}-${Date.now()}@nova.test`, password: "matkhau123" } });
  expect(reg.ok()).toBe(true);
  expect((await request.post("/api/onboarding", { data: { name: "Thưởng", level: "BEGINNER" } })).ok()).toBe(true);
}
const summary = async (request: APIRequestContext) => (await (await request.get("/api/rewards")).json()) as Summary;

test("không có thưởng cho đăng nhập/tải lại; tự giải thích quá ngắn không tính; 5 request song song chỉ cộng 1 lần", async ({ page }) => {
  const { request } = page;
  await freshUser(request, "xp");

  // Đăng nhập + tải trang nhiều lần → vẫn 0
  await page.goto("/");
  await page.reload();
  let s = await summary(request);
  expect([s.xp, s.stars, s.events]).toEqual([0, 0, 0]);
  expect(s.quests.every((q) => !q.done)).toBe(true);

  // Ghi chú tự giải thích quá ngắn → nhiệm vụ chưa xong, không có XP
  expect((await request.post("/api/notes", { data: { type: "REFLECTION", content: "ok" } })).status()).toBe(201);
  s = await summary(request);
  expect(s.xp).toBe(0);
  expect(s.quests.find((q) => q.id === "teach")?.done).toBe(false);

  // 5 request song song cùng hoàn thành nhiệm vụ → đúng 1 bản ghi nhiệm vụ, +10 XP
  const text = "Hôm nay mình hiểu filter trả về mảng mới, không sửa mảng cũ.";
  const res = await Promise.all(Array.from({ length: 5 }, () => request.post("/api/notes", { data: { type: "REFLECTION", content: text } })));
  const bodies = await Promise.all(res.map(async (r) => ({ status: r.status(), body: await r.json() })));
  expect(bodies.map((x) => x.status), JSON.stringify(bodies.filter((x) => x.status !== 201))).toEqual([201, 201, 201, 201, 201]);
  const granted = bodies.map((x) => x.body).flatMap((b: { rewards: { sourceKey: string }[] }) => b.rewards.map((x) => x.sourceKey));
  // RETURNING chỉ trả cho request thực sự ghi → khóa nhiệm vụ xuất hiện đúng một lần trên tổng 5 phản hồi
  expect(granted.filter((k) => k.endsWith(":teach"))).toHaveLength(1);

  s = await summary(request);
  expect(s.xp).toBe(10);
  expect(s.quests.find((q) => q.id === "teach")?.done).toBe(true);
  expect(s.recent.filter((e) => e.kind === "QUEST")).toHaveLength(1);

  // Gọi lại sau đó cũng không cộng thêm
  await request.post("/api/notes", { data: { type: "REFLECTION", content: text } });
  expect((await summary(request)).xp).toBe(10);
});

// /api/auth/register giới hạn 5 tài khoản/giờ mỗi IP → hai test độc lập dưới đây (ghi danh không
// sinh phần thưởng) dùng chung MỘT tài khoản mới, chạy tuần tự.
test.describe.serial("một tài khoản mới dùng chung", () => {
  let state: Awaited<ReturnType<BrowserContext["storageState"]>>;
  test.beforeAll(async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL });
    await freshUser(ctx.request, "shared");
    state = await ctx.storageState();
    await ctx.close();
  });
  test.use({ storageState: async ({}, use) => use(state) });

  test("ghi danh: idempotent, rời khóa giữ nguyên dữ liệu, slug sai → 404", async ({ page }) => {
    const { request } = page;
    // Song song: đúng một request tạo mới (201), các request còn lại 200
    const burst = await Promise.all(Array.from({ length: 4 }, () => request.post("/api/enrollments", { data: { module: "sql-database-basics" } })));
    expect(burst.map((r) => r.status()).sort()).toEqual([200, 200, 200, 201]);
    const again = await request.post("/api/enrollments", { data: { module: "sql-database-basics" } });
    expect(again.status()).toBe(200);
    expect(await again.json()).toEqual({ enrolled: true });

    const del = await request.delete("/api/enrollments?module=sql-database-basics");
    expect(await del.json()).toEqual({ enrolled: false });
    expect((await request.post("/api/enrollments", { data: { module: "khong-ton-tai" } })).status()).toBe(404);
    expect((await request.delete("/api/enrollments?module=khong-ton-tai")).status()).toBe(404);
  });

  test("sửa nhật ký ngắn thành đủ nội dung qua dashboard → đếm ký tự, +XP từ server, nhiệm vụ 1/3; loại ghi chú sai bị từ chối", async ({ page }) => {
    const { request } = page;
    const created = await (await request.post("/api/notes", { data: { type: "REFLECTION", content: "ok" } })).json();
    expect((await summary(request)).xp).toBe(0);

    await page.goto("/");
    await expect(page.getByText(/Nhiệm vụ hôm nay 0\/3/)).toBeVisible();
    const teach = page.locator("#teach-back");
    await expect(teach).toContainText("Đã ghi lại hôm nay");
    await teach.getByRole("button", { name: "Sửa" }).click();
    const box = teach.getByLabel("Điều bạn học được hôm nay");
    await box.fill("ngắn   quá");
    // đếm như server: gộp khoảng trắng thừa → "ngắn quá" = 8 ký tự
    await expect(teach.locator("#teach-back-hint")).toHaveText("8/20 ký tự để tính nhiệm vụ");
    await box.fill("Hôm nay mình hiểu vì sao WHERE chạy trước SELECT.");
    await expect(teach.locator("#teach-back-hint")).toContainText("Đủ để tính nhiệm vụ");

    const patched = page.waitForResponse((r) => r.url().endsWith(`/api/notes/${created.note.id}`) && r.request().method() === "PATCH");
    await teach.getByRole("button", { name: "Lưu lại" }).click();
    const body = await (await patched).json();
    expect(body.rewards.map((r: { sourceKey: string }) => r.sourceKey).some((k: string) => k.endsWith(":teach"))).toBe(true);
    // toast lấy số XP từ phản hồi server (khác với nhãn "+10 XP" cố định trên thẻ nhiệm vụ)
    await expect(page.locator("[data-toast]", { hasText: "+10 XP" })).toBeVisible();
    await expect(page.getByText(/Nhiệm vụ hôm nay 1\/3/)).toBeVisible();
    expect((await summary(request)).xp).toBe(10);

    expect((await request.patch(`/api/notes/${created.note.id}`, { data: { type: "HACK" } })).status()).toBe(400);
  });
});

test("API thưởng và ghi danh yêu cầu đăng nhập", async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL });
  expect((await anon.get("/api/rewards")).status()).toBe(401);
  expect((await anon.post("/api/enrollments", { data: { module: "sql-database-basics" } })).status()).toBe(401);
  await anon.dispose();
});
