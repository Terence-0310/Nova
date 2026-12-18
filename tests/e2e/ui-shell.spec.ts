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

  test("desktop: 7 mục chính theo nhóm, menu con (chuột + bàn phím), thanh dọc, thu gọn được ghi nhớ", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/modules/sql-database-basics");
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    await expect(nav.locator(":scope > div > ul > li")).toHaveText(["Tổng quan", "Khóa học", "Hành trình", "Ôn tập", "Phần thưởng", "Thành tích", "Tập trung"].map((t) => new RegExp(`^${t}`)));
    // Nhóm có tiêu đề; Cài đặt ở chân thanh, cạnh hồ sơ
    await expect(nav.getByRole("list", { name: "Học" }).getByRole("listitem")).toHaveCount(4);
    await expect(nav.getByRole("list", { name: "Tiến bộ" }).getByRole("listitem")).toHaveCount(3);
    await expect(nav.getByText("Tiến bộ", { exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Cài đặt" })).toHaveCount(0);
    await expect(page.locator("aside[data-chrome]").getByRole("link", { name: "Cài đặt" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Khóa học" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current", "page");

    // Không nhãn nào trong sidebar mở rộng bị cắt (tên thương hiệu, mục chính, hồ sơ) ở desktop rộng và hẹp nhất
    for (const width of [1440, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      const clipped = await page.locator("aside[data-chrome] .truncate").evaluateAll((els) =>
        els.filter((e) => (e as HTMLElement).offsetParent && e.scrollWidth > e.clientWidth + 0.5 && !e.closest("[inert]")).map((e) => e.textContent),
      );
      expect(clipped, `${width}px`).toEqual([]);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // Menu con: đóng → mục con ẩn và không nhận focus (inert); mở bằng chuột, đóng bằng bàn phím
    const journey = nav.getByRole("button", { name: "Hành trình" });
    await expect(journey).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link", { name: "Đồ án Nova" })).toBeHidden();
    expect(await nav.getByRole("link", { name: "Đồ án Nova", includeHidden: true }).evaluate((el) => !!el.closest("[inert]"))).toBe(true);
    await journey.click();
    await expect(journey).toHaveAttribute("aria-expanded", "true");
    await journey.focus();
    await page.keyboard.press("Enter");
    await expect(journey).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await nav.getByRole("link", { name: "Đồ án Nova" }).click();
    await expect(page).toHaveURL(/\/path$/);
    await expect(nav.getByRole("link", { name: "Đồ án Nova" })).toHaveAttribute("aria-current", "page");
    await expect(journey).toHaveAttribute("data-nav-active", "true");

    // Thanh dọc: nút icon dẫn tới trang thật; demo không phải admin → không có Quản trị
    const rail = page.locator("[data-nav-rail]");
    await expect(rail.getByRole("link")).toHaveCount(3);
    await expect(rail.getByRole("link", { name: "Quản trị" })).toHaveCount(0);
    await rail.getByRole("link", { name: "Kho kiến thức" }).click();
    await expect(page).toHaveURL(/\/vault/);
    await expect(rail.getByRole("link", { name: "Kho kiến thức" })).toHaveAttribute("aria-current", "page");

    // Thu gọn: vừa bấm xong, chuột còn trên thanh nhưng thanh KHÔNG bung lại
    await page.getByRole("button", { name: "Thu gọn thanh bên" }).click();
    const aside = page.locator("aside[data-chrome]");
    await expect(aside).toHaveClass(/\bw-16\b/);
    await page.waitForTimeout(400);
    await expect(aside).toHaveClass(/\bw-16\b/);
    await expect(rail).toHaveCount(0);
    await page.reload();
    await expect(aside).toHaveClass(/\bw-16\b/);
    await expect(nav.getByRole("link", { name: "Lịch học & nhắc nhở" })).toBeVisible();
    const main = page.locator("main").first();
    const mainX = (await main.boundingBox())!.x;

    // Rê chuột vào → mở rộng dạng nổi (thấy nhãn), nội dung trang không bị đẩy; rời chuột → thu lại
    await nav.getByRole("link", { name: "Hành trình" }).hover();
    await expect(aside).toHaveAttribute("data-peek", "true");
    await expect(aside).toHaveClass(/w-\[296px\]/);
    await expect(nav.getByRole("button", { name: "Hành trình" })).toBeVisible();
    expect((await main.boundingBox())!.x).toBe(mainX);
    await page.mouse.move(900, 500);
    await expect(aside).not.toHaveAttribute("data-peek", "true");
    await expect(aside).toHaveClass(/\bw-16\b/);

    // Bàn phím: Tab vào thanh cũng mở, Esc đóng
    await page.locator("body").click({ position: { x: 900, y: 500 } });
    await nav.getByRole("link", { name: "Khóa học" }).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(aside).toHaveAttribute("data-peek", "true");
    await page.keyboard.press("Escape");
    await expect(aside).toHaveClass(/\bw-16\b/);

    // Ghim: đang mở tạm mà bấm Ghim → luôn mở, rời chuột vẫn mở
    await aside.hover();
    await expect(aside).toHaveAttribute("data-peek", "true");
    await page.getByRole("button", { name: "Ghim mở thanh bên" }).click();
    await page.mouse.move(900, 500);
    await page.waitForTimeout(400);
    await expect(aside).toHaveClass(/w-\[296px\]/);
    await expect(aside).not.toHaveAttribute("data-peek", "true");
  });

  test("capsule nối thanh dọc bám đúng mục: click, click liên tục, Back/Forward, menu con, thu gọn khi đang trượt, đổi cỡ, màn thấp, giảm chuyển động", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    /**
     * Sai lệch lớn nhất (px) giữa capsule và mục đang active.
     * Mở rộng: mép phải capsule phải trùng mép trái thanh dọc (nối liền). Thu gọn: capsule trùng khung mục.
     */
    const offset = () =>
      page.evaluate(() => {
        const navEl = document.querySelector('nav[aria-label="Điều hướng chính"]');
        const ind = navEl?.querySelector("[data-nav-indicator]")?.getBoundingClientRect();
        const act = navEl?.querySelector("[data-nav-active]")?.getBoundingClientRect();
        if (!ind || !act) return null;
        const rail = document.querySelector("[data-nav-rail]")?.getBoundingClientRect();
        const right = rail ? Math.abs(ind.right - rail.left) : Math.abs(ind.width - act.width);
        return Math.max(Math.abs(ind.top - act.top), Math.abs(ind.left - act.left), Math.abs(ind.height - act.height), right);
      });
    const aligned = () => expect.poll(offset, { timeout: 5000 }).toBeLessThanOrEqual(1);

    await page.goto("/");
    await aligned();
    await expect(nav.locator("[data-nav-indicator] .nav-notch")).toHaveCount(2);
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

    // Mục con: capsule nằm ở mục cha của nhóm
    await nav.getByRole("button", { name: "Ôn tập" }).click();
    await nav.getByRole("link", { name: /^Sổ lỗi sai/ }).click();
    await expect(page).toHaveURL(/\/mistakes$/);
    await expect(nav.getByRole("button", { name: "Ôn tập" })).toHaveAttribute("data-nav-active", "true");
    await aligned();

    // Thu gọn ngay khi capsule đang trượt
    await nav.getByRole("link", { name: "Tổng quan" }).click();
    await page.getByRole("button", { name: "Thu gọn thanh bên" }).click();
    await expect(page).toHaveURL(/\/$/);
    await aligned();
    await page.getByRole("button", { name: "Ghim mở thanh bên" }).click();
    await aligned();

    // Đổi kích thước cửa sổ khi đang trượt
    await nav.getByRole("link", { name: "Khóa học" }).click();
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page).toHaveURL(/\/modules$/);
    await aligned();

    // Màn hình thấp: menu cuộn được, có dải mờ báo còn mục bên dưới (không dùng thanh cuộn vì sẽ chèn giữa capsule và thanh dọc)
    await page.setViewportSize({ width: 1280, height: 600 });
    const navBox = () => page.evaluate(() => {
      const n = document.querySelector('nav[aria-label="Điều hướng chính"]') as HTMLElement;
      return { scrollable: n.scrollHeight > n.clientHeight };
    });
    await page.evaluate(() => (document.querySelector('nav[aria-label="Điều hướng chính"]') as HTMLElement).scrollTo(0, 0));
    await nav.getByRole("button", { name: "Ôn tập" }).click(); // mở thêm nhóm để danh sách chắc chắn dài hơn khung
    expect((await navBox()).scrollable).toBe(true);
    await expect(nav.locator("[data-nav-more]")).toHaveCount(1);
    await nav.getByRole("link", { name: "Tập trung" }).click();
    await expect(page).toHaveURL(/\/focus$/);
    await aligned();
    await page.evaluate(() => {
      const n = document.querySelector('nav[aria-label="Điều hướng chính"]') as HTMLElement;
      n.scrollTo(0, n.scrollHeight);
    });
    await expect(nav.locator("[data-nav-more]")).toHaveCount(0);
    await aligned();

    // Trang của thanh dọc (không thuộc menu chính): không có capsule trong danh sách chính
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-nav-rail]").getByRole("link", { name: "Phương pháp học" }).click();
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

  test("Rail thông minh: lướt qua thấy tooltip, dừng lại mới bung; Ctrl+B; Cài đặt ở chân thanh; trang học bài tự thu gọn", async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await context.addCookies([{ name: "nova_sidebar", value: "expanded", url: baseURL! }]);
    await page.goto("/");
    // Thanh bên desktop (trang học bài còn có khung ghi chú dạng <aside> khác)
    const aside = page.locator("aside[data-chrome]").filter({ has: page.getByRole("navigation", { name: "Điều hướng chính" }) });
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });

    // Cài đặt ở chân thanh: active đúng trang, không có capsule trong danh sách chính
    await aside.getByRole("link", { name: "Cài đặt" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(aside.getByRole("link", { name: "Cài đặt" })).toHaveAttribute("aria-current", "page");
    await expect(nav.locator("[data-nav-indicator]")).toHaveCount(0);

    // Ctrl+B thu gọn / ghim lại, lựa chọn được lưu; đang gõ trong ô nhập thì không bắt phím
    const blur = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await blur();
    await page.keyboard.press("Control+b");
    await expect(aside).toHaveClass(/\bw-16\b/);
    expect((await context.cookies()).find((c) => c.name === "nova_sidebar")?.value).toBe("collapsed");
    await page.getByRole("search").first().getByRole("searchbox").focus();
    await page.keyboard.press("Control+b");
    await expect(aside).toHaveClass(/\bw-16\b/);
    await blur();

    // Thu gọn: Công cụ dồn xuống đáy, mục đang mở có vạch màu; rê qua icon → tooltip ngay, dừng lại → bung, tooltip ẩn
    await expect(nav.getByRole("list", { name: "Công cụ" })).toBeVisible();
    await page.goto("/");
    await expect(nav.locator("[data-nav-accent]")).toHaveCount(1);
    await nav.getByRole("link", { name: "Khóa học" }).hover();
    await expect(page.getByRole("tooltip")).toHaveText("Khóa học");
    await expect(aside).toHaveAttribute("data-peek", "true");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await page.mouse.move(900, 500);
    await expect(aside).not.toHaveAttribute("data-peek", "true");
    // Logo khi thu gọn là nút mở thanh bên
    await page.getByRole("button", { name: "Ghim mở thanh bên" }).click();
    await expect(aside).toHaveClass(/w-\[296px\]/);
    await page.keyboard.press("Control+b");
    await expect(aside).toHaveClass(/\bw-16\b/);
    await page.keyboard.press("Control+b");
    await expect(aside).toHaveClass(/w-\[296px\]/);
    expect((await context.cookies()).find((c) => c.name === "nova_sidebar")?.value).toBe("expanded");

    // Trang học bài: tự thu gọn (không đổi lựa chọn đã lưu); ghim tại đây chỉ mở cho trang này
    await page.goto("/lessons/ham-function");
    await expect(aside).toHaveClass(/\bw-16\b/);
    await page.keyboard.press("Control+b");
    await expect(aside).toHaveClass(/w-\[296px\]/);
    expect((await context.cookies()).find((c) => c.name === "nova_sidebar")?.value).toBe("expanded");
    await page.goto("/modules");
    await expect(aside).toHaveClass(/w-\[296px\]/);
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
    expect(colors.main).toBe("rgb(35, 74, 118)"); // #234A76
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
    await expect(page.getByText(/Chưa có đơn vị tri thức nào của khóa học này được kiểm duyệt/)).toBeVisible();
  });
});

test("chuyển trang: không skeleton giữ 300ms; mạng nhanh không nhấp nháy, mạng chậm có thanh tiến trình", async ({ page }) => {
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

  // Mạng chậm: thanh tiến trình hiện, trang cũ vẫn giữ (không có skeleton), xong thì thanh biến mất
  await aside.getByRole("link", { name: /^Phần thưởng/ }).click();
  await expect(page.locator('[data-nav-progress="loading"]')).toBeVisible();
  await expect(page.locator("[data-loading]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.locator("[data-nav-progress]")).toHaveCount(0);

  // Mạng nhanh: không hiện thanh nào
  let flashed = false;
  await page.exposeFunction("__navFlash", () => (flashed = true));
  await page.evaluate(() => new MutationObserver(() => document.querySelector('[data-nav-progress="loading"]') && (window as unknown as { __navFlash: () => void }).__navFlash()).observe(document.body, { subtree: true, childList: true }));
  await aside.getByRole("link", { name: /^Cài đặt/ }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator("main h1")).toBeVisible();
  expect(flashed).toBe(false);
});
