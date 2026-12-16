import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/**
 * Chụp ảnh giao diện thật (dev server + DB nova_e2e, tài khoản demo) ở nhiều viewport
 * và kiểm tra lỗi bố cục có thể đo được: tràn ngang, lỗi console.
 *
 *   SHOT_DIR=docs/design/screenshots/after npx playwright test visual
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);

const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };
const SHOT_DIR = process.env.SHOT_DIR ?? "docs/design/screenshots/latest";
const VIEWPORTS = [
  { name: "360", width: 360, height: 800 },
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1366", width: 1366, height: 768 },
  { name: "1440", width: 1440, height: 900 },
  { name: "1920", width: 1920, height: 1080 },
];
const PAGES = [
  { name: "dashboard", url: "/" },
  { name: "roadmap", url: "/roadmap" },
  { name: "modules", url: "/modules" },
  { name: "module-detail", url: "/modules/sql-database-basics" },
  { name: "lesson", url: "/lessons/ham-function" },
  { name: "review", url: "/review" },
  { name: "admin", url: "/admin" },
  // Chỉ đo tràn ngang (không chụp ảnh)
  { name: "vault", url: "/vault", shot: false },
  { name: "analytics", url: "/analytics", shot: false },
  { name: "notifications", url: "/notifications", shot: false },
  { name: "mistakes", url: "/mistakes", shot: false },
  { name: "search", url: "/search?q=sql", shot: false },
  { name: "settings", url: "/settings", shot: false },
  { name: "path", url: "/path", shot: false },
  { name: "method", url: "/method", shot: false },
  { name: "focus", url: "/focus", shot: false },
];
const SHOT_VIEWPORTS = new Set(["390", "768", "1440"]);

async function login(page: Page) {
  const r = await page.request.post("/api/auth/login", { data: { email: DEMO.email, password: DEMO.password } });
  expect(r.ok()).toBe(true);
}

/** Độ rộng tràn ngang của tài liệu (px). 0 = không tràn. */
async function overflowX(page: Page): Promise<number> {
  for (let i = 0; i < 3; i++) {
    try { return await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); }
    catch { await page.waitForLoadState("load"); } // trang vừa chuyển hướng (vd. /admin với tài khoản không phải admin)
  }
  return 0;
}

test("welcome (khách) không tràn ngang", async ({ page }) => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.goto("/welcome");
    await page.waitForLoadState("networkidle");
    expect(await overflowX(page), `welcome @${vp.name}`).toBeLessThanOrEqual(0);
    if (SHOT_VIEWPORTS.has(vp.name)) await page.screenshot({ path: path.join(SHOT_DIR, `welcome-${vp.name}.png`), fullPage: true });
  }
});

test("các trang học viên: không tràn ngang, không lỗi console", async ({ page }) => {
  await login(page);
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${page.url()} :: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${page.url()} :: ${e.message}`));
  const overflow: string[] = [];
  for (const p of PAGES) {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await page.goto(p.url);
      await page.waitForLoadState("load");
      await page.waitForTimeout(400);
      const base = p.url.split("?")[0];
      const stillHere = () => new URL(page.url()).pathname.startsWith(base);
      if (!stillHere()) break; // bị chuyển hướng (không có quyền)
      const ox = await overflowX(page);
      if (!stillHere()) break; // chuyển hướng muộn (client) → số đo thuộc trang khác, bỏ qua
      if (ox > 0) overflow.push(`${p.name}@${vp.name}: +${ox}px`);
      if (p.shot !== false && SHOT_VIEWPORTS.has(vp.name)) await page.screenshot({ path: path.join(SHOT_DIR, `${p.name}-${vp.name}.png`), fullPage: true });
    }
  }
  fs.writeFileSync(path.join(SHOT_DIR, "_measurements.json"), JSON.stringify({ overflow, errors }, null, 2));
  expect(overflow, "tràn ngang").toEqual([]);
  expect(errors, "lỗi console").toEqual([]);
});
