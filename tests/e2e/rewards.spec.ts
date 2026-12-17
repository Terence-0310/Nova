import { execFileSync } from "node:child_process";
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
  const email = `e2e-${tag}-${Date.now()}@nova.test`;
  const reg = await request.post("/api/auth/register", { data: { name: "Thưởng", email, password: "matkhau123" } });
  expect(reg.ok()).toBe(true);
  expect((await request.post("/api/onboarding", { data: { name: "Thưởng", level: "BEGINNER" } })).ok()).toBe(true);
  return email;
}
/**
 * Dữ liệu dựng sẵn ghi thẳng vào DB nova_e2e (qua scripts/e2e-sql.mjs) — chỉ dùng cho
 * thứ API không cho tạo: ngày học trong quá khứ và số sao ban đầu. Mọi hành vi cần kiểm vẫn đi qua API/UI thật.
 */
function e2eSql(sql: string) {
  return execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8" }).trim();
}
/** YYYY-MM-DD theo giờ máy, cách hôm nay `offset` ngày — giống dayKey() của server (cùng máy). */
function localDay(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const buy = (request: APIRequestContext, requestId: string) => request.post("/api/rewards/shield", { data: { requestId } });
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
  let userId = 0;
  test.beforeAll(async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL });
    const email = await freshUser(ctx.request, "shared");
    userId = Number(e2eSql(`SELECT id FROM "User" WHERE email = '${email}'`));
    expect(userId).toBeGreaterThan(0);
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

  test("mua Khiên chuỗi: thiếu sao bị từ chối; mua qua UI trừ đúng 5 sao; song song không vượt giới hạn; lặp requestId không trừ thêm", async ({ page }) => {
    const { request } = page;
    // 0 sao → 409 kèm lý do; requestId sai định dạng → 400; không có bản ghi tiêu sao nào được tạo
    const poor = await buy(request, "e2e-poor-0001");
    expect(poor.status()).toBe(409);
    expect((await poor.json()).error).toContain("Cần 5 Nova Stars");
    expect((await buy(request, "x")).status()).toBe(400);
    expect((await buy(request, "khong hop le!!")).status()).toBe(400);
    expect(Number(e2eSql(`SELECT count(*) FROM "RewardEvent" WHERE "userId" = ${userId} AND kind = 'SHIELD_PURCHASE'`))).toBe(0);

    // Dựng sẵn 17 sao (API không có đường cộng sao tùy ý)
    e2eSql(`INSERT INTO "RewardEvent" ("userId", "sourceKey", kind, xp, stars, label) VALUES (${userId}, 'e2e:grant', 'ACHIEVEMENT', 0, 17, 'Sao dựng sẵn cho E2E')`);
    expect((await summary(request)).stars).toBe(17);

    await page.goto("/rewards");
    await expect(page.getByTestId("stars-card")).toContainText("17");
    const shieldCard = page.getByTestId("shield-card");
    await expect(shieldCard).toContainText("0/2 khiên");
    const offer = page.getByTestId("shield-offer");
    const bought = page.waitForResponse((r) => r.url().endsWith("/api/rewards/shield") && r.request().method() === "POST");
    await offer.getByRole("button", { name: "Mua với 5 Nova Stars" }).click();
    expect((await bought).status()).toBe(201);
    await expect(page.locator("[data-toast]", { hasText: "Đã mua Khiên chuỗi" })).toBeVisible();
    // Số liệu trên trang lấy lại từ server sau khi mua
    await expect(page.getByTestId("stars-card")).toContainText("12");
    await expect(page.getByTestId("stars-card")).toContainText("đã dùng 5");
    await expect(shieldCard).toContainText("1/2 khiên");
    await expect(page.getByTestId("reward-history")).toContainText("−5 sao");
    await expect(page.getByTestId("streak-shield")).toBeVisible();

    // 5 request song song khi đang giữ 1 khiên → đúng 1 request mua được (giới hạn 2), còn lại 409
    const ids = Array.from({ length: 5 }, (_, i) => `e2e-burst-${i}-${Date.now()}`);
    const burst = await Promise.all(ids.map((id) => buy(request, id)));
    expect(burst.map((r) => r.status()).sort()).toEqual([201, 409, 409, 409, 409]);
    let s = await summary(request);
    expect(s.stars).toBe(7);

    // Gửi lại đúng requestId đã thành công → 200, không trừ sao lần nữa
    const winner = ids[burst.findIndex((r) => r.status() === 201)];
    const replay = await buy(request, winner);
    expect(replay.status()).toBe(200);
    s = await summary(request);
    expect(s.stars).toBe(7);
    expect(Number(e2eSql(`SELECT count(*) FROM "RewardEvent" WHERE "userId" = ${userId} AND kind = 'SHIELD_PURCHASE'`))).toBe(2);
    // Nhật ký: mỗi lần mua thật ghi đúng một dòng (request bị từ chối hoặc lặp lại không ghi)
    expect(e2eSql(`SELECT count(*) FROM "ActivityLog" WHERE "userId" = ${userId} AND type = 'SHIELD_BUY'`)).toBe("2");

    // Đủ sao nhưng đã giữ tối đa → nút bị khóa và nói rõ lý do
    await page.reload();
    await expect(shieldCard).toContainText("2/2 khiên");
    await expect(offer.getByRole("button", { name: "Mua với 5 Nova Stars" })).toBeDisabled();
    await expect(page.locator("#shield-buy-note")).toContainText("tối đa 2 khiên");
    const capped = await buy(request, `e2e-cap-${Date.now()}`);
    expect(capped.status()).toBe(409);
    expect((await capped.json()).error).toContain("tối đa 2 khiên");
  });

  test("khiên chỉ bị dùng khi quay lại học: che 2 ngày lỡ, chuỗi nối tiếp, ghi nhật ký; học thêm không dùng lại", async ({ page }) => {
    const { request } = page;
    // Học thật 2 ngày (−4, −3), lỡ 2 ngày (−2, −1); đang giữ 2 khiên từ test trước
    e2eSql(`INSERT INTO "StreakRecord" ("userId", date, minutes) VALUES (${userId}, '${localDay(-4)}', 15), (${userId}, '${localDay(-3)}', 15)`);
    const uses = () => e2eSql(`SELECT coalesce(string_agg(date, ',' ORDER BY date), '') FROM "StreakShieldUse" WHERE "userId" = ${userId}`);

    // Chỉ xem trang: chưa ghi gì, khiên vẫn còn 2, trang báo các ngày sẽ được che
    await page.goto("/rewards");
    const shieldCard = page.getByTestId("shield-card");
    await expect(shieldCard).toContainText("2/2 khiên");
    const dm = (k: string) => `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`;
    await expect(shieldCard).toContainText(`Bạn đã lỡ ngày ${dm(localDay(-2))}, ${dm(localDay(-1))}`);
    expect(uses()).toBe("");

    // Học hôm nay (nhịp 60 giây) → dùng đúng 2 khiên cho 2 ngày lỡ
    const hb = await request.post("/api/sessions/heartbeat", { data: { type: "FOCUS", seconds: 60 } });
    expect(hb.ok()).toBe(true);
    expect(uses()).toBe(`${localDay(-2)},${localDay(-1)}`);
    expect(e2eSql(`SELECT count(*) FROM "ActivityLog" WHERE "userId" = ${userId} AND type = 'SHIELD_USED'`)).toBe("1");

    await page.reload();
    // Chuỗi đếm ngày học thật (−4, −3, hôm nay) và nối qua 2 ngày được che
    await expect(shieldCard).toContainText("3 ngày");
    await expect(shieldCard).toContainText("0/2 khiên");
    await expect(page.getByTestId("shield-offer")).toContainText(dm(localDay(-2)));

    // Học thêm lần nữa: không dùng thêm khiên, không ghi trùng nhật ký
    expect((await request.post("/api/sessions/heartbeat", { data: { type: "FOCUS", seconds: 60 } })).ok()).toBe(true);
    expect(uses()).toBe(`${localDay(-2)},${localDay(-1)}`);
    expect(e2eSql(`SELECT count(*) FROM "ActivityLog" WHERE "userId" = ${userId} AND type = 'SHIELD_USED'`)).toBe("1");
  });
});

test("API thưởng và ghi danh yêu cầu đăng nhập", async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL });
  expect((await anon.get("/api/rewards")).status()).toBe(401);
  expect((await anon.post("/api/enrollments", { data: { module: "sql-database-basics" } })).status()).toBe(401);
  expect((await anon.post("/api/rewards/shield", { data: { requestId: "e2e-anon-0001" } })).status()).toBe(401);
  await anon.dispose();
});
