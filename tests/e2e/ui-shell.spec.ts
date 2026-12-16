import { expect, test, type Page } from "@playwright/test";

// Kiểm thử điều hướng (sidebar/drawer) và NOVA Journey Map trên DB nova_e2e (tài khoản demo).
test.describe.configure({ mode: "serial" });

const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };
async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", { data: DEMO });
  expect(r.ok()).toBe(true);
}

test.describe("điều hướng", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("desktop: nhóm menu, active route lồng nhau, thu gọn được ghi nhớ", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/modules/sql-database-basics");
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    for (const g of ["Học tập", "Luyện tập", "Cá nhân"]) await expect(nav.getByText(g, { exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Khám phá khóa học" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current", "page");
    // Demo không phải admin → không có nhóm Quản trị
    await expect(nav.getByText("Quản trị", { exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "Thu gọn thanh bên" }).click();
    const aside = page.locator("aside[data-chrome]");
    await expect(aside).toHaveClass(/w-\[76px\]/);
    await page.reload();
    await expect(page.locator("aside[data-chrome]")).toHaveClass(/w-\[76px\]/);
    // Tooltip khi rê chuột vào mục đã thu gọn
    await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Hành trình của tôi" }).hover();
    await expect(page.getByRole("tooltip")).toHaveText("Hành trình của tôi");
    await page.getByRole("button", { name: "Mở rộng thanh bên" }).click();
    await expect(page.locator("aside[data-chrome]")).toHaveClass(/w-64/);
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
    await drawer.getByRole("link", { name: "Kho kiến thức" }).click();
    await expect(page).toHaveURL(/\/vault/);
    await expect(drawer).toHaveCount(0);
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
