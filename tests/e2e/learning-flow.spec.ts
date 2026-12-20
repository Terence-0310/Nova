import { expect, test, type Page } from "@playwright/test";

// Chạy trên database riêng nova_e2e (xem scripts/e2e-server.mjs) – có tài khoản demo với dữ liệu học.
test.describe.configure({ mode: "serial" });

const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };

async function login(page: Page, email = DEMO.email, password = DEMO.password) {
  const r = await page.request.post("/api/auth/login", { data: { email, password } });
  expect(r.ok()).toBe(true);
}

test("chưa đăng nhập → chuyển tới trang đăng nhập, API trả 401", async ({ page }) => {
  await page.goto("/review");
  await expect(page).toHaveURL(/\/login\?next=%2Freview/);
  await expect(page.getByRole("heading", { name: "Chào mừng quay lại" })).toBeVisible();
  const r = await page.request.get("/api/notes");
  expect(r.status()).toBe(401);
});

test("đăng nhập sai báo lỗi, đúng thì vào dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(DEMO.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("sai-mat-khau-1");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByText("Email hoặc mật khẩu chưa đúng.")).toBeVisible();
  await page.getByLabel("Mật khẩu", { exact: true }).fill(DEMO.password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
});

test.describe("tài khoản demo", () => {
  test.beforeEach(async ({ page }) => login(page));

test("dashboard hiển thị tiến độ và nút tiếp tục học", async ({ page }) => {
  await page.goto("/");
  // Dashboard V8: CTA học tiếp, nhiệm vụ ngày từ sổ cái phần thưởng, lịch học, tiến độ khóa đã ghi danh
  await expect(page.getByRole("link", { name: /Tiếp tục học/ })).toBeVisible();
  await expect(page.getByText(/Nhiệm vụ hôm nay \d\/3/)).toBeVisible();
  await expect(page.getByRole("group", { name: /Lịch tháng/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tiến độ của bạn" })).toBeVisible();
});

test("resume mở đúng bài và lưu bước học sau khi tải lại", async ({ page }) => {
  await page.goto("/resume");
  await expect(page).toHaveURL(/\/lessons\/ham-function/);
  // Bài mở thẳng vào nội dung (không còn màn "Mục tiêu" riêng) → 8 bước; bài demo đang ở bước "Cách làm"
  await expect(page.getByText(/Bước 3\/8/)).toBeVisible();
  // đồng hồ học bắt đầu chạy = React đã hydrate xong
  await expect(page.getByTitle("Thời gian học thật trong phiên này")).not.toHaveText(/0:00/);
  const saved = page.waitForResponse((r) => r.url().includes("/progress") && r.request().method() === "POST" && (r.request().postData() ?? "").includes('"section"'));
  await page.getByRole("button", { name: /Hiểu rồi, tiếp tục/ }).click();
  await expect(page.getByText(/Bước 4\/8/)).toBeVisible();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(page.getByText(/Bước 4\/8/)).toBeVisible();
});

test("làm quiz: chấm điểm thật, câu sai vào Sổ lỗi sai", async ({ page }) => {
  await page.goto("/quiz/ham-function");
  await page.waitForLoadState("networkidle"); // chờ hydrate trên dev server
  // Chọn đáp án đầu tiên cho mọi câu trắc nghiệm, gõ sai câu điền khuyết
  for (let i = 0; i < 5; i++) {
    const input = page.getByLabel("Câu trả lời");
    if (await input.isVisible().catch(() => false)) await input.fill("sai-chac-chan");
    else await page.locator("button[aria-pressed]").first().click();
    if (i < 4) await page.getByRole("button", { name: /Câu tiếp|Bỏ qua/ }).click();
  }
  await page.getByRole("button", { name: /Nộp bài/ }).click();
  await expect(page.getByText(/câu đúng/)).toBeVisible();
  await expect(page.getByText("Đáp án đúng:").first()).toBeVisible();

  await page.goto("/mistakes");
  await expect(page.getByText("Hàm (function) – đóng gói hành động").first()).toBeVisible();
});

test("ôn flashcard: lật thẻ, chấm \"Nhớ\" (nhãn tiếng Việt kèm thời gian ôn lại)", async ({ page }) => {
  await page.goto("/review?limit=5");
  await page.waitForLoadState("networkidle"); // chờ hydrate trên dev server
  const counter = page.getByText(/^0\/\d+$/);
  await expect(counter).toBeVisible();
  await page.getByRole("button", { name: /Hiện đáp án/ }).click();
  const good = page.getByRole("button", { name: /^Nhớ/ });
  await expect(good).toContainText(/ôn lại sau \d+ (phút|ngày|tháng)/);
  await good.click();
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
});

test("ôn tập 3 bước: tự mở bước nên làm, luyện câu hỏi bài đã học không đổi điểm bài, câu sai sang bước Sửa sai", async ({ page }) => {
  await page.goto("/review");
  const steps = page.getByRole("navigation", { name: "Các bước ôn tập" });
  await expect(steps.getByRole("link")).toHaveCount(3);
  await expect(steps.locator('[aria-current="step"]')).toHaveCount(1); // tự mở đúng một bước, không chuyển hướng
  await expect(page).toHaveURL(/\/review$/);

  await page.goto("/review?tab=practice");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Làm bài ôn thế nào?" })).toBeVisible();
  // Trả lời câu đầu rồi nộp (các câu còn lại bỏ trống → chắc chắn có câu sai)
  const firstOption = page.locator("main button[aria-pressed]").first();
  if (await firstOption.count()) await firstOption.click();
  else await page.getByLabel("Câu trả lời").fill("x");
  for (let i = 0; i < 12 && !(await page.getByRole("button", { name: /Nộp bài/ }).isVisible()); i++) await page.getByRole("button", { name: /Bỏ qua|Câu tiếp/ }).click();
  const submit = page.waitForResponse((r) => r.url().includes("/api/quiz/submit"));
  await page.getByRole("button", { name: /Nộp bài/ }).click();
  const body = await (await submit).json();
  expect(body.lesson).toBeNull(); // không đụng điểm/trạng thái bài
  await expect(page.getByText(/Lượt ôn không đổi điểm bài/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Lượt mới" })).toBeVisible();

  await page.goto("/review?tab=mistakes");
  await expect(page.getByRole("heading", { name: "Sửa lỗi sai thế nào?" })).toBeVisible();
  await expect(page.getByText(/câu bạn từng làm sai/)).toBeVisible();
});

test("ghi chú lưu vào kho và tìm được bằng từ khóa không dấu", async ({ page }) => {
  await page.goto("/vault");
  await page.waitForLoadState("networkidle"); // chờ hydrate trên dev server
  await page.getByRole("button", { name: "Ghi chú", exact: true }).click();
  await page.getByLabel("Tiêu đề").fill("Mẹo vòng lặp E2E");
  await page.getByLabel("Nội dung (Markdown)").fill("Luôn kiểm tra điều kiện dừng.");
  await page.getByRole("button", { name: "Lưu vào kho" }).click();
  await expect(page.getByText("Mẹo vòng lặp E2E")).toBeVisible();

  await page.goto("/search?q=meo%20vong%20lap");
  await expect(page.getByText("Mẹo vòng lặp E2E")).toBeVisible();
});

});

test("bắt đầu lại → onboarding → vào dashboard", async ({ page }) => {
  // Tài khoản riêng: thao tác này xóa dữ liệu học, không được chạm vào tài khoản demo mà các test song song đang dùng
  const reg = await page.request.post("/api/auth/register", { data: { name: "Reset", email: `e2e-reset-${Date.now()}@nova.test`, password: "matkhau123" } });
  expect(reg.ok()).toBe(true);
  expect((await page.request.post("/api/onboarding", { data: { name: "Reset", level: "BEGINNER" } })).ok()).toBe(true);
  await page.goto("/settings");
  await page.waitForLoadState("networkidle"); // chờ hydrate trên dev server
  await page.getByLabel(/Gõ/).fill("BAT DAU LAI");
  await page.getByRole("button", { name: /Xóa dữ liệu học/ }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: /Bắt đầu thiết lập/ }).click();
  await page.getByLabel("Tên").fill("Tester");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("button", { name: /Lấy lại nền tảng/ }).click();
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByText(/Lộ trình đề xuất cho Tester/)).toBeVisible();
  await page.getByRole("button", { name: /Vào học ngay/ }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
  await expect(page.getByText(/Tester/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Bắt đầu học/ })).toBeVisible();
});

test("người mới vào thẳng bài lập trình đầu tiên: không có bài phân tích 'vì sao mất gốc', bài mở ngay vào nội dung", async ({ page }) => {
  // IP thử nghiệm riêng (RFC 5737): giới hạn 5 lượt đăng ký/giờ/IP không ăn vào lượt của các test khác
  const ip = `203.0.113.${1 + Math.floor(Math.random() * 250)}`;
  const reg = await page.request.post("/api/auth/register", { data: { name: "Mới", email: `e2e-first-${Date.now()}@nova.test`, password: "matkhau123" }, headers: { "x-forwarded-for": ip } });
  expect(reg.ok()).toBe(true);
  expect((await page.request.post("/api/onboarding", { data: { name: "Mới", level: "ZERO" } })).ok()).toBe(true);

  // Bài kế tiếp là "Chương trình là gì?" và đủ điều kiện ngay (không còn bài tiên quyết)
  await page.goto("/resume");
  await expect(page).toHaveURL(/\/lessons\/chuong-trinh-la-gi/);
  await expect(page.getByRole("heading", { level: 1, name: /Chương trình là gì/ })).toBeVisible();
  // Mở ra là bước nội dung 1/8, mục tiêu bài nằm gọn trong bước này; không có màn "Mục tiêu" và không có "Nên xem trước"
  await expect(page.getByText(/Bước 1\/8/)).toBeVisible();
  await expect(page.getByText("Học xong bài này, bạn sẽ")).toBeVisible();
  await expect(page.getByText(/Nên xem trước/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Bước \d+: Mục tiêu/ })).toHaveCount(0);

  // Module "Tư duy học lập trình lại từ đầu" không còn ở danh mục, tìm kiếm hay hành trình
  await page.goto("/modules");
  await expect(page.locator("article[data-course]").first()).toBeVisible();
  await expect(page.getByText("Tư duy học lập trình lại từ đầu")).toHaveCount(0);
  await expect(page.locator('article[data-course="programming-fundamentals"]')).toContainText("Module 1");
  await page.goto("/search?q=tu%20duy%20hoc%20lai");
  await expect(page.getByText("Tư duy học lập trình lại từ đầu")).toHaveCount(0);
});

test("đăng ký tài khoản mới: dữ liệu tách biệt hoàn toàn với tài khoản khác", async ({ page }) => {
  // Tài khoản demo có một ghi chú riêng
  await login(page);
  const created = await page.request.post("/api/notes", { data: { title: "Bí mật của demo", content: "Chỉ demo thấy" } });
  const demoNoteId = (await created.json()).note.id as number;
  await page.request.post("/api/auth/logout");

  const email = `e2e-${Date.now()}@nova.test`;
  await page.goto("/register");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Tên hiển thị").fill("Bình");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("matkhau123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page).toHaveURL(/\/onboarding/);

  // Tài khoản mới không thấy ghi chú/flashcard của tài khoản demo
  const notes = await page.request.get("/api/notes");
  expect((await notes.json()).notes).toHaveLength(0);
  await page.goto("/search?q=bi%20mat%20cua%20demo");
  await expect(page.getByText("Bí mật của demo")).toHaveCount(0);
  // Không sửa/xóa được ghi chú của người khác (IDOR)
  await page.request.patch(`/api/notes/${demoNoteId}`, { data: { title: "bị sửa" } });
  await page.request.delete(`/api/notes/${demoNoteId}`);
  await login(page);
  const demoNotes = (await (await page.request.get("/api/notes")).json()).notes as { id: number; title: string }[];
  expect(demoNotes.find((n) => n.id === demoNoteId)?.title).toBe("Bí mật của demo");
});

test("lộ trình đồ án Nova: boss cần đủ tiêu chí, lab đánh dấu xong được", async ({ page }) => {
  await login(page);
  await page.goto("/path");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Đồ án Nova", level: 1 })).toBeVisible();
  await expect(page.getByText("Khởi động: Nova trong 60 giây")).toBeVisible();
  const early = await page.request.post("/api/path", { data: { key: "V00-boss", done: true } });
  expect(early.status()).toBe(400);
  const ok = await page.request.post("/api/path", { data: { key: "V00-boss", crit: [true, true, true, true, true], done: true } });
  expect(ok.ok()).toBe(true);
  const bad = await page.request.post("/api/path", { data: { key: "khong-ton-tai", done: true } });
  expect(bad.status()).toBe(404);
  await page.reload();
  await expect(page.getByText("Người kể chuyện").first()).toBeVisible();
});

test("bài Database Nova hiển thị nội dung HTML gốc và đổi tên bước", async ({ page }) => {
  await login(page);
  await page.goto("/lessons/nova-db-git");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Git và GitHub trong Nova" })).toBeVisible();
  await page.getByRole("button", { name: /Học$/ }).click();
  await expect(page.getByRole("heading", { name: "Ba vùng của Git" })).toBeVisible();
  await expect(page.locator(".rich .flow .box").first()).toBeVisible();
});

test("khách vào trang chủ thấy trang giới thiệu công khai, có header bảo mật", async ({ page }) => {
  const res = await page.goto("/");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Hai lộ trình" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Đồ án Nova" })).toBeVisible();
  expect(res?.headers()["x-frame-options"]).toBe("DENY");
  expect((await page.request.get("/robots.txt")).ok()).toBe(true);
  expect((await page.request.get("/sitemap.xml")).ok()).toBe(true);
});

test("nhập tiến độ cũ từ localStorage: xem trước rồi gộp vào tài khoản mới", async ({ page }) => {
  const email = `import-${Date.now()}@nova.test`;
  const reg = await page.request.post("/api/auth/register", { data: { name: "Lan", email, password: "matkhau123" } });
  expect(reg.ok()).toBe(true);
  await page.request.post("/api/onboarding", { data: { name: "Lan", goal: "Bảo vệ đồ án", dailyMinutes: 25, track: "NOVA" } });

  const payload = JSON.stringify({
    format: "nova-legacy-export",
    version: 1,
    keys: {
      "nova-academy-v1": JSON.stringify({ scores: { 1: { best: 5, last: 5, attempts: 1, missed: [] }, 2: { best: 2, last: 2, attempts: 1, missed: [0] } }, notes: { 1: "Nova là marketplace" }, done: { 1: true } }),
      "nova-roadmap-v1": JSON.stringify({ done: { "V00-0": 1, "V01-5": 1 }, doneAt: { "V00-0": "2026-11-20" }, notes: { "V00-0": { teach: "Kể lại Nova" } } }),
    },
  });
  await page.goto("/import");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Dữ liệu JSON").fill(payload);
  await page.getByRole("button", { name: "Kiểm tra dữ liệu" }).click();
  const preview = page.getByTestId("import-preview");
  await expect(preview).toBeVisible();
  await expect(preview.getByText(/Nova-Academy\.html, lo-trinh-hoc-nova\.html/)).toBeVisible();
  await page.getByRole("button", { name: /Nhập vào tài khoản/ }).click();
  await expect(page.getByTestId("import-result")).toContainText("1 lab/boss");

  // Bài 1 đạt 100% → hiện điểm trên lộ trình
  await page.goto("/roadmap");
  // Hành trình mặc định là bản đồ; điểm hiện ở chế độ Danh sách (và trong panel chi tiết nút)
  // Bản đồ mở ở khóa học chứa bài "học tiếp" → duyệt các khóa trong bộ chọn để tìm bài đã có điểm
  await page.getByRole("button", { name: "Danh sách" }).first().click();
  const courseSelect = page.locator("main").getByLabel("Khóa học").first();
  const values = await courseSelect.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  for (const v of values) {
    await courseSelect.selectOption(v);
    if (await page.getByText("Điểm cao nhất 100%").count()) break;
  }
  await expect(page.getByText("Điểm cao nhất 100%").first()).toBeVisible();
  // Nhập lại lần nữa không nhân đôi ghi chú
  const again = await page.request.post("/api/import/legacy", { data: { payload } });
  expect((await again.json()).result.notesCreated).toBe(0);
  // Dữ liệu rác bị từ chối
  const junk = await page.request.post("/api/import/legacy", { data: { payload: { hello: 1 }, dryRun: true } });
  expect(junk.status()).toBe(422);
});

test("chọn lộ trình, lịch tháng trên Tổng quan và trang phương pháp", async ({ page }) => {
  await login(page);
  await page.request.patch("/api/settings", { data: { activeTrack: "NOVA" } });
  await page.goto("/roadmap");
  await expect(page.getByRole("radio", { name: "Đồ án Nova" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("heading", { name: "Đồ án Nova", level: 2 })).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("week-plan")).toContainText("Đồ án Nova · ");
  await expect(page.getByTestId("week-plan")).toContainText("Hôm nay");
  await page.goto("/method");
  await expect(page.getByTestId("habit-report")).toContainText("Học đều");
  await page.request.patch("/api/settings", { data: { activeTrack: "FOUNDATION" } });
});

test("kênh nhắc: khóa push, gửi thử, đăng ký thiết bị, quên mật khẩu khi chưa có email", async ({ page }) => {
  await login(page);
  const key = await (await page.request.get("/api/push/key")).json();
  expect(key.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
  expect(key.mail).toBe(false);
  // Đăng ký thiết bị giả: endpoint phải là https
  const bad = await page.request.post("/api/push/subscribe", { data: { subscription: { endpoint: "http://x", keys: { p256dh: "a", auth: "b" } } } });
  expect(bad.status()).toBe(400);
  const sub = await page.request.post("/api/push/subscribe", { data: { subscription: { endpoint: "https://push.example.invalid/e2e", keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } } } });
  expect((await sub.json()).devices).toBe(1);
  const test1 = await (await page.request.post("/api/notifications/test")).json();
  expect(test1).toEqual({ push: 0, email: false }); // endpoint giả không nhận được
  await page.goto("/notifications");
  await expect(page.getByTestId("delivery-channels")).toContainText("Máy chủ chưa cấu hình gửi email");
  await expect(page.getByText("Thông báo thử ✅").first()).toBeVisible();
  await page.request.delete("/api/push/subscribe", { data: { all: true } });

  await page.request.post("/api/auth/logout");
  await page.goto("/forgot-password");
  await expect(page.getByText("Máy chủ này chưa bật gửi email")).toBeVisible();
  expect((await page.request.post("/api/auth/forgot", { data: { email: "demo@nova.academy" } })).status()).toBe(503);
  expect((await page.request.post("/api/auth/reset", { data: { token: "x".repeat(40), password: "matkhau123" } })).status()).toBe(410);
});
