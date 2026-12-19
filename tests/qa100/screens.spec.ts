import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { OUT, settle } from "./harness";

/**
 * Ảnh trước/sau các màn hình chính (tài khoản demo trên DB nova_e2e) + "dấu vân tay" của taskbar:
 * vị trí, kích thước, màu, viền, bo góc của rail desktop và thanh điều hướng di động. So hai lần chạy để
 * chứng minh taskbar không đổi do CSS dùng chung.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);

const PAGES = [
  ["dashboard", "/"],
  ["modules", "/modules"],
  ["roadmap", "/roadmap"],
  ["lesson", "/lessons/ham-function"],
  ["review", "/review"],
  ["mistakes", "/mistakes"],
  ["planner-day", "/planner?view=day"],
  ["planner-board", "/planner?view=board"],
  ["welcome", "/welcome"],
] as const;
const SIZES = [[390, 844], [1440, 900]] as const;

async function fingerprint(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return null;
    const pick = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        label: el.getAttribute("aria-label") ?? (el as HTMLElement).innerText?.trim().slice(0, 30) ?? "",
        box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        bg: s.backgroundColor,
        bgImage: s.backgroundImage.slice(0, 160),
        color: s.color,
        border: `${s.borderTopWidth} ${s.borderTopColor}`,
        radius: s.borderTopLeftRadius,
        font: `${s.fontSize}/${s.fontWeight}`,
        shadow: s.boxShadow.slice(0, 120),
        transition: s.transitionDuration,
      };
    };
    return [pick(root), ...[...root.querySelectorAll("a, button, svg")].map(pick)];
  }, selector);
}

test("ảnh màn hình chính và dấu vân tay taskbar", async ({ page }) => {
  const dir = path.join(OUT, "screens");
  fs.mkdirSync(dir, { recursive: true });
  expect((await page.request.post("/api/auth/login", { data: { email: "demo@nova.academy", password: "NovaDemo2026" } })).ok()).toBe(true);
  const prints: Record<string, unknown> = {};
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, url] of PAGES) {
      await page.goto(url);
      await settle(page);
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(dir, `${name}-${w}.png`) });
    }
    await page.goto("/");
    await settle(page);
    await page.waitForTimeout(800);
    if (w >= 1024) {
      prints[`rail-${w}`] = await fingerprint(page, "aside.fixed");
      await page.locator("aside.fixed").screenshot({ path: path.join(dir, `taskbar-${w}.png`) });
    } else {
      prints[`mobile-nav-${w}`] = await fingerprint(page, 'nav[aria-label="Điều hướng di động"]');
      await page.locator('nav[aria-label="Điều hướng di động"]').screenshot({ path: path.join(dir, `taskbar-${w}.png`) });
    }
  }
  fs.writeFileSync(path.join(OUT, "taskbar-fingerprint.json"), JSON.stringify(prints, null, 2));
});
