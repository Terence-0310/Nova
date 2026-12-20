import { expect, test, type Page } from "@playwright/test";
import { CATEGORY_META, courseCategory } from "../../src/lib/course-category";

// Kiểm thử điều hướng (sidebar/drawer) và NOVA Journey Map trên DB nova_e2e (tài khoản demo).
test.describe.configure({ mode: "serial" });

const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };
async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", { data: DEMO });
  expect(r.ok()).toBe(true);
}

test.describe("điều hướng", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("desktop: rail icon cố định, rê vào chỉ hiện tên, nhóm có menu trang con (chuột + bàn phím), Công cụ, Cài đặt", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/modules/sql-database-basics");
    const aside = page.locator("aside[data-chrome]").filter({ has: page.getByRole("navigation", { name: "Điều hướng chính" }) });
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    const labels = await nav.locator(":scope > div > ul > li > a").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect(labels.map((l) => l!.replace(/ \(\d+\)$/, ""))).toEqual(["Tổng quan", "Khóa học", "Hành trình", "Ôn tập", "Phần thưởng", "Thành tích", "Lịch & công việc", "Tập trung"]);
    await expect(nav.getByRole("list", { name: "Học" }).getByRole("listitem")).toHaveCount(4);
    await expect(nav.getByRole("list", { name: "Tiến bộ" }).getByRole("listitem")).toHaveCount(4);
    await expect(nav.getByRole("link", { name: "Cài đặt" })).toHaveCount(0);
    await expect(aside.getByRole("link", { name: "Cài đặt" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Khóa học" })).toHaveAttribute("aria-current", "page");
    // Không còn nút mở rộng/ghim; Ctrl+B không làm gì
    await expect(aside.getByRole("button")).toHaveCount(0);
    await expect(aside).toHaveClass(/\bw-16\b/);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Control+b");
    await expect(aside).toHaveClass(/\bw-16\b/);

    // Rê vào icon: chỉ hiện tên, thanh không bung, nội dung không xê dịch
    const main = page.locator("main").first();
    const mainX = (await main.boundingBox())!.x;
    await nav.getByRole("link", { name: "Thành tích" }).hover();
    await expect(page.getByRole("tooltip")).toHaveText("Thành tích");
    await page.waitForTimeout(500);
    expect((await aside.boundingBox())!.width).toBeLessThanOrEqual(64.5);
    expect((await main.boundingBox())!.x).toBe(mainX);
    await page.mouse.move(900, 500);
    await expect(page.getByRole("tooltip")).toHaveCount(0);

    // Nhóm: rê vào → menu nhỏ các trang con; đưa chuột sang menu vẫn giữ, bấm mục con để chuyển trang
    await nav.getByRole("link", { name: /^Hành trình/ }).hover();
    const flyout = page.getByRole("group", { name: "Hành trình" });
    await expect(flyout.getByRole("link")).toHaveText(["Lộ trình nền tảng", "Đồ án Nova"]);
    await flyout.getByRole("link", { name: "Đồ án Nova" }).hover();
    await page.waitForTimeout(300);
    await flyout.getByRole("link", { name: "Đồ án Nova" }).click();
    await expect(page).toHaveURL(/\/path$/);
    await expect(flyout).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /^Hành trình/ })).toHaveAttribute("data-nav-active", "true");
    await nav.getByRole("link", { name: /^Hành trình/ }).hover();
    await expect(flyout.getByRole("link", { name: "Đồ án Nova" })).toHaveAttribute("aria-current", "page");
    await page.mouse.move(900, 500);
    await expect(flyout).toHaveCount(0);

    // Bàn phím: focus icon nhóm → menu; → vào menu, ↓ chuyển mục, Esc quay lại icon; Enter mở trang con
    const review = nav.getByRole("link", { name: /^Ôn tập/ });
    await review.focus();
    const reviewMenu = page.getByRole("group", { name: "Ôn tập" });
    await expect(reviewMenu).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(reviewMenu.getByRole("link", { name: /^Flashcards/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(reviewMenu.getByRole("link", { name: /^Sổ lỗi sai/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(review).toBeFocused();
    await expect(reviewMenu).toHaveCount(0);
    // → mở lại menu rồi chuyển focus vào mục đầu ở khung hình kế tiếp (requestAnimationFrame):
    // chờ focus tới đúng mục rồi mới bấm phím tiếp, nếu không ↓/Enter có thể rơi vào icon "Ôn tập" → mở /review
    await page.keyboard.press("ArrowRight");
    await expect(reviewMenu.getByRole("link", { name: /^Flashcards/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(reviewMenu.getByRole("link", { name: /^Sổ lỗi sai/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/mistakes$/);

    // Công cụ dồn đáy: nút icon dẫn tới trang thật; demo không phải admin → không có Quản trị
    const tools = nav.getByRole("list", { name: "Công cụ" });
    await expect(tools.getByRole("link")).toHaveCount(3);
    await expect(tools.getByRole("link", { name: "Quản trị" })).toHaveCount(0);
    await tools.getByRole("link", { name: "Kho kiến thức" }).click();
    await expect(page).toHaveURL(/\/vault/);
    await expect(tools.getByRole("link", { name: "Kho kiến thức" })).toHaveAttribute("aria-current", "page");

    // Cài đặt ở chân thanh: active đúng trang, không có capsule trong danh sách chính
    await aside.getByRole("link", { name: "Cài đặt" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(aside.getByRole("link", { name: "Cài đặt" })).toHaveAttribute("aria-current", "page");
    await expect(nav.locator("[data-nav-indicator]")).toHaveCount(0);

    // Mục đang mở có vạch màu; trang học bài cùng một rail
    await page.goto("/");
    await expect(nav.locator("[data-nav-accent]")).toHaveCount(1);
    await page.goto("/lessons/ham-function");
    await expect(aside).toHaveClass(/\bw-16\b/);
  });

  test("capsule bám đúng mục: click, click liên tục, Back/Forward, mục con, đổi cỡ, màn thấp, giảm chuyển động", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    /** Sai lệch lớn nhất (px) giữa capsule và mục đang active. */
    const offset = () =>
      page.evaluate(() => {
        const navEl = document.querySelector('nav[aria-label="Điều hướng chính"]');
        const ind = navEl?.querySelector("[data-nav-indicator]")?.getBoundingClientRect();
        const act = navEl?.querySelector("[data-nav-active]")?.getBoundingClientRect();
        if (!ind || !act) return null;
        return Math.max(Math.abs(ind.top - act.top), Math.abs(ind.left - act.left), Math.abs(ind.height - act.height), Math.abs(ind.width - act.width));
      });
    const aligned = () => expect.poll(offset, { timeout: 5000 }).toBeLessThanOrEqual(1);

    await page.goto("/");
    await aligned();
    await nav.getByRole("link", { name: "Phần thưởng" }).click();
    await expect(page).toHaveURL(/\/rewards$/);
    await aligned();
    await nav.getByRole("link", { name: "Thành tích" }).click();
    await expect(page).toHaveURL(/\/analytics$/);
    await aligned();

    // Back / Forward: capsule theo route, không theo lần click cuối
    await page.goBack();
    await expect(page).toHaveURL(/\/rewards$/);
    await expect(nav.getByRole("link", { name: "Phần thưởng" })).toHaveAttribute("aria-current", "page");
    await aligned();
    await page.goForward();
    await expect(page).toHaveURL(/\/analytics$/);
    await aligned();

    // Click liên tục: dừng ở mục cuối cùng
    await nav.getByRole("link", { name: "Khóa học" }).click();
    await nav.getByRole("link", { name: "Thành tích" }).click();
    await nav.getByRole("link", { name: "Tập trung" }).click();
    await expect(page).toHaveURL(/\/focus$/);
    await aligned();

    // Mục con (qua menu nhỏ): capsule nằm ở icon nhóm
    await nav.getByRole("link", { name: /^Ôn tập/ }).hover();
    await page.getByRole("group", { name: "Ôn tập" }).getByRole("link", { name: /^Sổ lỗi sai/ }).click();
    await expect(page).toHaveURL(/\/mistakes$/);
    await expect(nav.getByRole("link", { name: /^Ôn tập/ })).toHaveAttribute("data-nav-active", "true");
    await aligned();

    // Đổi kích thước cửa sổ khi đang trượt
    await nav.getByRole("link", { name: "Khóa học" }).click();
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page).toHaveURL(/\/modules$/);
    await aligned();

    // Màn hình thấp: rail cuộn được, capsule vẫn bám mục
    await page.setViewportSize({ width: 1280, height: 560 });
    await nav.getByRole("link", { name: "Tập trung" }).click();
    await expect(page).toHaveURL(/\/focus$/);
    await aligned();
    await page.evaluate(() => {
      const n = document.querySelector('nav[aria-label="Điều hướng chính"]') as HTMLElement;
      n.scrollTo(0, n.scrollHeight);
    });
    await aligned();

    // Trang Công cụ (không thuộc menu chính): không có capsule trong danh sách chính
    await page.setViewportSize({ width: 1440, height: 900 });
    await nav.getByRole("list", { name: "Công cụ" }).getByRole("link", { name: "Phương pháp học" }).click();
    await expect(page).toHaveURL(/\/method$/);
    await expect(nav.locator("[data-nav-indicator]")).toHaveCount(0);

    // Giảm chuyển động: capsule không có hiệu ứng
    await page.emulateMedia({ reducedMotion: "reduce" });
    await nav.getByRole("link", { name: "Tổng quan" }).click();
    await expect(page).toHaveURL(/\/$/);
    await aligned();
    const dur = await nav.locator("[data-nav-indicator]").evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
    expect(dur).toBeLessThanOrEqual(0.001);
  });

  test("bấm liên tiếp: URL vừa đổi đã bấm mục khác, trang cuối cùng vẫn mở (router không kẹt)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    // Lỗi cũ (Suspense bọc {children} trong app layout): bấm mục khác khi trang vừa mở chưa nhận xong dữ liệu
    // → trang kẹt mãi ở mục trước. Không chặn/giả lập mạng (page.route làm đổi thời điểm, che mất lỗi); lặp vài vòng
    // vì cuộc đua chỉ xảy ra khi dữ liệu trang trước về ngay sau cú bấm.
    for (let i = 0; i < 3; i++) {
      await page.goto("/");
      await nav.getByRole("link", { name: "Phần thưởng" }).click();
      await expect(page).toHaveURL(/\/rewards$/);
      await nav.getByRole("link", { name: "Thành tích" }).click();
      await expect(page, `vòng ${i + 1}: kẹt ở trang trước`).toHaveURL(/\/analytics$/, { timeout: 10_000 });
      await expect(nav.getByRole("link", { name: "Thành tích" })).toHaveAttribute("aria-current", "page");
    }
  });

  test("di động: drawer mở/đóng bằng Esc, đóng sau khi chọn route; bottom nav", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const mobile = page.getByRole("navigation", { name: "Điều hướng di động" });
    await expect(mobile.getByRole("link", { name: "Tổng quan" })).toHaveAttribute("aria-current", "page");

    await page.getByRole("button", { name: "Mở menu điều hướng" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu điều hướng" });
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);

    await mobile.getByRole("button", { name: "Mở menu đầy đủ" }).click();
    await expect(drawer).toBeVisible();
    // Chụp sau khi hiệu ứng trượt vào kết thúc thật (không đoán bằng thời gian chờ)
    await drawer.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const box = await drawer.locator("nav").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    await page.screenshot({ path: "docs/design/screenshots/latest/drawer-390.png" });
    await drawer.getByRole("link", { name: "Kho kiến thức" }).click();
    await expect(page).toHaveURL(/\/vault/);
    await expect(drawer).toHaveCount(0);
  });
});

test.describe("dashboard & danh mục khóa học", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("hero: minh họa không chồng lên chữ, ẩn trên di động; CTA chính ocean, CTA phụ nền trắng", async ({ page }) => {
    for (const [width, height] of [[1440, 900], [1024, 768], [768, 1024]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      const hero = page.getByTestId("dash-hero");
      const art = page.getByTestId("hero-illustration");
      await expect(art).toBeVisible();
      const text = await hero.locator(":scope > div").first().boundingBox();
      const pic = await art.boundingBox();
      const heroBox = await hero.boundingBox();
      expect(text && pic && heroBox, `${width}px`).toBeTruthy();
      // Hai khung không giao nhau và minh họa nằm trọn trong hero
      const overlap = Math.max(0, Math.min(text!.x + text!.width, pic!.x + pic!.width) - Math.max(text!.x, pic!.x)) * Math.max(0, Math.min(text!.y + text!.height, pic!.y + pic!.height) - Math.max(text!.y, pic!.y));
      expect(overlap, `${width}px`).toBe(0);
      expect(pic!.x + pic!.width, `${width}px`).toBeLessThanOrEqual(heroBox!.x + heroBox!.width + 0.5);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByTestId("hero-illustration")).toBeHidden();
    const colors = await page.getByTestId("dash-hero").evaluate((el) => {
      const [main, alt] = Array.from(el.querySelectorAll("a")).map((a) => getComputedStyle(a).backgroundColor);
      return { main, alt };
    });
    expect(colors.main).toBe("rgb(36, 77, 118)"); // #244D76 (bảng màu 12/2026; taskbar vẫn giữ #234A76)
    expect(colors.alt).toBe("rgb(255, 255, 255)");
  });

  test("thẻ khóa học mang đúng nhãn danh mục theo slug (dashboard và catalog)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const check = async (cards: ReturnType<Page["locator"]>) => {
      // count() không tự chờ: đợi danh sách render xong (trang có trạng thái "Đang tải")
      await expect(cards.first()).toBeVisible();
      const n = await cards.count();
      for (let i = 0; i < n; i++) {
        const href = (await cards.nth(i).getAttribute("href"))!;
        const label = CATEGORY_META[courseCategory(href.split("/").pop()!)].label;
        await expect(cards.nth(i), href).toContainText(label);
      }
    };
    await page.goto("/");
    await check(page.locator('section[aria-labelledby="dash-courses"] a[href^="/modules/"]'));
    await page.goto("/modules");
    await check(page.locator('main a[href^="/modules/"]'));
  });

  test("danh mục: ghi danh chỉ hiện sau khi server xác nhận, lọc 'Đã ghi danh', rời khóa có xác nhận", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/modules");
    // Bộ lọc trạng thái hiện đủ chữ ở 1440px (không phải cuộn ngang mới thấy "Đã hoàn thành")
    const statusGroup = page.getByRole("group", { name: "Lọc theo trạng thái" });
    expect(await statusGroup.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    // Chọn một khóa demo chưa ghi danh (đọc từ trang, không đoán)
    const btn = page.getByRole("button", { name: /^Ghi danh khóa / }).first();
    await expect(btn).toBeVisible();
    const title = (await btn.getAttribute("aria-label"))!.replace(/^Ghi danh khóa /, "");
    const slug = (await btn.locator("xpath=ancestor::article[1]").getAttribute("data-course"))!;
    const card = page.locator(`article[data-course="${slug}"]`); // theo slug: nút "Ghi danh" sẽ biến mất sau khi ghi danh

    // Bấm ghi danh: chờ đúng phản hồi POST rồi mới thấy "Đã ghi danh"
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/enrollments") && r.request().method() === "POST");
    await btn.click();
    expect((await posted).status()).toBe(201);
    await expect(card.getByText("Đã ghi danh")).toBeVisible();
    await expect(page.locator("[data-toast]", { hasText: `Đã ghi danh “${title}”` })).toBeVisible();

    // Bộ lọc "Đã ghi danh" có khóa này; bộ lọc danh mục + xóa bộ lọc hoạt động
    await page.getByRole("group", { name: "Lọc theo trạng thái" }).getByRole("button", { name: /Đã ghi danh/ }).click();
    await expect(page.locator(`article[data-course="${slug}"]`)).toBeVisible();
    await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
    await expect(page.getByRole("button", { name: "Xóa bộ lọc" })).toHaveCount(0);

    // Dashboard: khóa vừa ghi danh nằm trong "Tiến độ của bạn" (sắp xếp mới nhất trước)
    await page.goto("/");
    await expect(page.locator(`section[aria-labelledby="dash-courses"] a[href="/modules/${slug}"]`)).toBeVisible();

    // Trang chi tiết: rời khóa cần xác nhận; Hủy thì không gọi API
    await page.goto(`/modules/${slug}`);
    await page.getByRole("button", { name: `Rời khóa ${title}` }).click();
    const confirm = page.getByRole("group", { name: "Xác nhận rời khóa" });
    await confirm.getByRole("button", { name: "Hủy" }).click();
    await expect(confirm).toHaveCount(0);
    await page.getByRole("button", { name: `Rời khóa ${title}` }).click();
    const deleted = page.waitForResponse((r) => r.url().includes("/api/enrollments?module=") && r.request().method() === "DELETE");
    await confirm.getByRole("button", { name: "Rời khóa" }).click();
    expect((await deleted).ok()).toBe(true);
    await expect(page.getByRole("button", { name: `Ghi danh khóa ${title}` })).toBeVisible();
    // Ghi danh lại được ngay (201 = bản ghi mới), rồi dọn về trạng thái ban đầu
    expect((await page.request.post("/api/enrollments", { data: { module: slug } })).status()).toBe(201);
    expect((await page.request.delete(`/api/enrollments?module=${slug}`)).ok()).toBe(true);
  });

  test("lịch học: ô chọn trượt khớp ngày, bàn phím, đổi tháng, chi tiết ngày", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const cal = page.getByTestId("week-plan");
    const grid = cal.getByRole("group", { name: /Lịch tháng/ });
    const selected = grid.locator('button[aria-pressed="true"]');
    // Độ lệch giữa khối highlight dùng chung và ô đang chọn (đo thật trên DOM)
    const offset = () =>
      grid.evaluate((g) => {
        const ind = g.querySelector("[data-cal-indicator]")?.getBoundingClientRect();
        const cell = g.querySelector('button[aria-pressed="true"]')?.getBoundingClientRect();
        if (!ind || !cell) return 999;
        return Math.max(Math.abs(ind.left - cell.left), Math.abs(ind.top - cell.top), Math.abs(ind.width - cell.width), Math.abs(ind.height - cell.height));
      });
    const aligned = () => expect.poll(offset, { timeout: 3000 }).toBeLessThanOrEqual(1);

    // Mặc định chọn hôm nay
    await expect(selected).toHaveCount(1);
    await expect(selected).toHaveAttribute("aria-label", /hôm nay/);
    await aligned();
    await expect(cal).toContainText("Hôm nay");

    // Click một ngày khác → highlight trượt theo, chi tiết đổi, có nút "Về hôm nay"
    const first = grid.locator('button[data-day$="-01"]');
    await first.click();
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await aligned();
    await expect(cal.getByRole("button", { name: "Về hôm nay" })).toBeVisible();

    // Bàn phím: → sang ngày 2 (focus đi theo), ↓ sang ngày 9
    await page.keyboard.press("ArrowRight");
    await expect(grid.locator('button[data-day$="-02"]')).toBeFocused();
    await expect(grid.locator('button[data-day$="-02"]')).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowDown");
    await expect(grid.locator('button[data-day$="-09"]')).toHaveAttribute("aria-pressed", "true");
    await aligned();
    // ← từ ngày 1 sang tháng trước
    await first.click();
    const title = cal.getByText(/^Tháng \d+, \d{4}$/);
    const before = await title.textContent();
    await page.keyboard.press("ArrowLeft");
    await expect(title).not.toHaveText(before!);
    await expect(selected).toHaveCount(1);
    await aligned();

    // Nút tháng sau/trước, rồi quay về hôm nay
    await cal.getByRole("button", { name: "Tháng sau" }).click();
    await expect(title).toHaveText(before!);
    await cal.getByRole("button", { name: "Tháng sau" }).click();
    await expect(title).not.toHaveText(before!);
    await cal.getByRole("button", { name: "Về hôm nay" }).click();
    await expect(selected).toHaveAttribute("aria-label", /hôm nay/);
    await aligned();
  });
});

test("tìm kiếm toàn cục: có khóa học, không lộ tri thức chưa xuất bản", async ({ page }) => {
  await login(page);
  await page.goto("/search?q=sql");
  await expect(page.getByRole("heading", { name: /Khóa học \(\d+\)/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Bài học \(\d+\)/ })).toBeVisible();
  // Dataset chưa có KU nào PUBLISHED → mục tri thức không được xuất hiện
  await expect(page.getByRole("heading", { name: /Kiến thức đã kiểm duyệt/ })).toHaveCount(0);
});

test.describe("NOVA Journey Map", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("desktop: nút thật, về vị trí đang học, panel chi tiết, phím mũi tên, chế độ danh sách", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/roadmap");
    const nodes = page.locator("[data-node]");
    await expect(nodes.first()).toBeVisible();
    expect(await nodes.count()).toBeGreaterThan(1);

    await page.getByRole("button", { name: "Về vị trí đang học" }).first().click();
    const pressed = page.locator('[data-node][aria-pressed="true"]');
    await expect(pressed).toHaveCount(1);
    await expect(pressed).toBeFocused();
    await expect(page.locator("#journey-node-title")).toBeVisible();

    const key = await pressed.getAttribute("data-node");
    await page.keyboard.press("ArrowRight");
    const focusedKey = await page.evaluate(() => document.activeElement?.getAttribute("data-node"));
    expect(focusedKey).not.toBe(key);

    // SVG trang trí không chặn click
    expect(await page.locator("svg[data-journey-path]").first().evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");

    await page.getByRole("button", { name: "Danh sách" }).first().click();
    await expect(page.locator("[data-node]")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^1\. / }).first()).toBeVisible();
    await page.getByRole("button", { name: "Bản đồ" }).first().click();
  });

  test("di động: chạm nút mở bottom sheet, Esc đóng, không cuộn ngang", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/roadmap");
    const first = page.locator("[data-node]").first();
    await first.scrollIntoViewIfNeeded();
    await first.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("trang chi tiết khóa học có bản xem trước hành trình, không có nguồn chưa duyệt", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/modules/sql-database-basics");
    await expect(page.getByRole("heading", { name: "Hành trình của khóa học" })).toBeVisible();
    await expect(page.locator("[data-node]").first()).toBeVisible();
    // Dataset hiện chưa có KU PUBLISHED → trạng thái trống trung thực
    await expect(page.getByText("Chưa có nguồn đã duyệt.")).toBeVisible();
  });
});

test("chuyển trang: mạng nhanh không nhấp nháy; mạng chậm có thanh tiến trình rồi skeleton đúng hình trang, sidebar giữ nguyên", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // Trang Phần thưởng giả lập mạng chậm 900ms (chỉ request điều hướng thật, không đụng prefetch)
  await page.route(/\/rewards\?_rsc=/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await new Promise((r) => setTimeout(r, 900));
    return route.continue();
  });
  const aside = page.locator("aside[data-chrome]");

  // Mạng chậm: thanh tiến trình hiện trước; quá 400ms thì skeleton dạng lưới (trang Phần thưởng) phủ vùng <main>,
  // sidebar vẫn hiển thị và bấm được. Trang mới về thì skeleton và thanh đều biến mất.
  await aside.getByRole("link", { name: /^Phần thưởng/ }).click();
  await expect(page.locator('[data-nav-progress="loading"]')).toBeVisible();
  const skeleton = page.locator("main [data-loading]");
  await expect(skeleton).toHaveAttribute("data-loading", "grid");
  await expect(skeleton).toHaveAttribute("role", "status");
  await expect(aside).toBeVisible();
  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.locator("[data-loading]")).toHaveCount(0);
  await expect(page.locator("[data-nav-progress]")).toHaveCount(0);

  // Không nhấp nháy: thanh chỉ được hiện khi điều hướng kéo dài quá 150ms (SHOW_AFTER_MS), và không hiện sau khi
  // trang mới đã xong. Đo mốc thời gian ngay trong trình duyệt nên không phụ thuộc máy nhanh hay chậm
  // (chạy song song, máy chủ bận thì điều hướng có thể quá 150ms và thanh hiện là đúng thiết kế).
  type Marks = { clickAt?: number; barAt?: number; skelAt?: number; doneAt?: number };
  await page.evaluate(() => {
    const m: Marks = {};
    (window as unknown as { __marks: Marks }).__marks = m;
    document.addEventListener("click", () => (m.clickAt ??= performance.now()), true);
    new MutationObserver(() => {
      const now = performance.now();
      if (m.clickAt === undefined) return;
      if (m.barAt === undefined && document.querySelector('[data-nav-progress="loading"]')) m.barAt = now;
      if (m.skelAt === undefined && document.querySelector("[data-loading]")) m.skelAt = now;
      if (m.doneAt === undefined && location.pathname === "/settings" && document.querySelector("main h1")) m.doneAt = now;
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await aside.getByRole("link", { name: /^Cài đặt/ }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator("[data-nav-progress]")).toHaveCount(0);
  const m = await page.evaluate(() => (window as unknown as { __marks: Marks }).__marks);
  expect(m.clickAt, "đã ghi nhận cú bấm").toBeDefined();
  expect(m.doneAt, "đã ghi nhận trang mới").toBeDefined();
  if (m.barAt !== undefined) {
    // Có hiện thanh → phải sau ngưỡng 150ms (sai số đồng hồ 5ms) và trước khi trang mới xong
    expect(m.barAt - m.clickAt!, "thanh hiện quá sớm").toBeGreaterThanOrEqual(145);
    expect(m.barAt, "thanh hiện sau khi trang đã xong").toBeLessThanOrEqual(m.doneAt!);
  } else {
    // Không hiện thanh → điều hướng phải xong trong khoảng chờ (nếu chậm hơn mà không hiện thanh là lỗi)
    expect(m.doneAt! - m.clickAt!, "điều hướng chậm nhưng không có thanh tiến trình").toBeLessThan(150 + 200);
  }
  // Skeleton: chỉ được hiện khi quá 400ms (SKELETON_AFTER_MS) và trước khi trang mới xong
  if (m.skelAt !== undefined) {
    expect(m.skelAt - m.clickAt!, "skeleton hiện quá sớm").toBeGreaterThanOrEqual(395);
    expect(m.skelAt, "skeleton hiện sau khi trang đã xong").toBeLessThanOrEqual(m.doneAt!);
  }
});

test("phòng tập trung: chuyển Tập trung ↔ Nghỉ, bắt đầu/tạm dừng/đặt lại, bài đang học", async ({ page }) => {
  await login(page);
  await page.goto("/focus");
  const timer = page.getByTestId("focus-timer");
  const focusTab = page.getByRole("tab", { name: /^Tập trung/ });
  const breakTab = page.getByRole("tab", { name: /^Nghỉ/ });
  await expect(focusTab).toHaveAttribute("aria-selected", "true");
  const focusMin = Number((await focusTab.textContent())!.match(/(\d+) phút/)![1]);
  await expect(timer).toHaveText(`${String(focusMin).padStart(2, "0")}:00`);

  // Chuyển sang Nghỉ: đồng hồ đặt lại theo thời lượng nghỉ
  await breakTab.click();
  await expect(breakTab).toHaveAttribute("aria-selected", "true");
  const breakMin = Number((await breakTab.textContent())!.match(/(\d+) phút/)![1]);
  const full = `${String(breakMin).padStart(2, "0")}:00`;
  await expect(timer).toHaveText(full);

  // Bắt đầu → chạy thật → Tạm dừng → Tiếp tục; Đặt lại về đủ giờ
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.getByRole("button", { name: "Tạm dừng" })).toBeVisible();
  await expect(timer).not.toHaveText(full, { timeout: 3000 });
  await page.getByRole("button", { name: "Tạm dừng" }).click();
  await expect(page.getByRole("button", { name: "Tiếp tục" })).toBeVisible();
  await page.getByRole("button", { name: "Đặt lại" }).click();
  await expect(timer).toHaveText(full);
  await expect(page.getByRole("button", { name: "Bắt đầu" })).toBeVisible();

  // Quay lại Tập trung; có lối vào bài đang học
  await focusTab.click();
  await expect(timer).toHaveText(`${String(focusMin).padStart(2, "0")}:00`);
  await expect(page.getByRole("link", { name: /Mở bài/ })).toHaveAttribute("href", /^\/lessons\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
