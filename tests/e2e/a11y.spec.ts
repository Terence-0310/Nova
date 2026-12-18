import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/**
 * Kiểm tra a11y tự động bằng axe-core (WCAG 2.0/2.1 mức A + AA) ở chế độ sáng và tối,
 * kèm ảnh chụp chế độ tối. axe chỉ phát hiện được một phần lỗi a11y; không thay cho kiểm tra thủ công.
 *
 *   A11Y_DIR=docs/design/a11y SHOT_DIR=docs/design/screenshots/after npx playwright test a11y
 *
 * Chế độ tối: thêm class `dark` vào <html> sau khi tải trang (giống nút đổi giao diện trong app-shell),
 * không ghi `theme` vào DB để không ảnh hưởng các test chạy song song dùng chung tài khoản demo.
 */
test.setTimeout(900_000);

const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };
const A11Y_DIR = process.env.A11Y_DIR ?? "docs/design/a11y";
const SHOT_DIR = process.env.SHOT_DIR ?? "docs/design/screenshots/latest";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
/** Mức nghiêm trọng làm test thất bại. Mức moderate/minor vẫn được ghi vào báo cáo. */
const BLOCKING = new Set(["critical", "serious"]);

const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];
const SHOT_VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1440", width: 1440, height: 900 },
];
const PAGES = [
  { name: "dashboard", url: "/", shot: true },
  { name: "roadmap", url: "/roadmap", shot: true },
  { name: "modules", url: "/modules", shot: true },
  { name: "module-detail", url: "/modules/sql-database-basics", shot: true },
  { name: "lesson", url: "/lessons/ham-function", shot: true },
  { name: "review", url: "/review", shot: true },
  { name: "rewards", url: "/rewards", shot: true },
  { name: "vault", url: "/vault" },
  { name: "analytics", url: "/analytics" },
  { name: "notifications", url: "/notifications" },
  { name: "mistakes", url: "/mistakes" },
  { name: "search", url: "/search?q=sql" },
  { name: "settings", url: "/settings" },
  { name: "path", url: "/path" },
  { name: "method", url: "/method" },
  { name: "focus", url: "/focus" },
  { name: "planner", url: "/planner" },
  { name: "planner-board", url: "/planner?view=board" },
];

type Finding = { page: string; mode: string; viewport: string; id: string; impact: string; help: string; nodes: number; targets: string[] };

async function open(page: Page, url: string, dark: boolean) {
  await page.goto(url);
  await page.waitForLoadState("load");
  if (dark) await page.evaluate(() => document.documentElement.classList.add("dark"));
  // Đo màu ở trạng thái cuối: chờ transition màu + hiệu ứng xuất hiện (opacity) kết thúc thật
  await settle(page);
}

/**
 * Chờ mọi animation/transition hữu hạn kết thúc thật (bỏ qua hiệu ứng lặp vô hạn như node đang học "thở").
 * Quá 5 giây mà vẫn còn hiệu ứng chưa xong → báo lỗi kèm danh sách (một hiệu ứng kẹt là lỗi thật, không chờ mù).
 */
async function settle(page: Page) {
  // Không còn skeleton toàn cục (loading.tsx đã bỏ vì React giữ fallback tối thiểu ~300ms); kiểm để không ai thêm lại
  await expect(page.locator("[data-loading]")).toHaveCount(0);
  // Nội dung trang stream trong một khối Suspense: chờ React hiện xong mọi khối (div ẩn "S:*" đã được hoán vào)
  await page.waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'));
  const stuck = await page.evaluate(async () => {
    const pending = document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity);
    const done = Promise.all(pending.map((a) => a.finished.catch(() => undefined))).then(() => true);
    if (await Promise.race([done, new Promise<false>((r) => setTimeout(() => r(false), 5000))])) return [];
    return pending
      .filter((a) => a.playState !== "finished" && a.playState !== "idle")
      .map((a) => {
        const el = (a.effect as KeyframeEffect | null)?.target as Element | null;
        const name = "animationName" in a ? `animation ${(a as CSSAnimation).animationName}` : "transitionProperty" in a ? `transition ${(a as CSSTransition).transitionProperty}` : "waapi";
        return `${name} · ${a.playState} · t=${Math.round(Number(a.currentTime))}/${Math.round(Number(a.effect?.getComputedTiming().endTime))} · <${el?.tagName.toLowerCase()} class="${el?.getAttribute("class")?.slice(0, 80)}">`;
      });
  });
  expect(stuck, `hiệu ứng không kết thúc trên ${page.url()}`).toEqual([]);
}

async function scan(page: Page, where: Omit<Finding, "id" | "impact" | "help" | "nodes" | "targets">): Promise<Finding[]> {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return r.violations.map((v) => ({
    ...where,
    id: v.id,
    impact: v.impact ?? "unknown",
    help: v.help,
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
  }));
}

function save(name: string, findings: Finding[], scanned: number) {
  fs.mkdirSync(A11Y_DIR, { recursive: true });
  const byRule: Record<string, { impact: string; help: string; occurrences: number }> = {};
  for (const f of findings) {
    byRule[f.id] ??= { impact: f.impact, help: f.help, occurrences: 0 };
    byRule[f.id].occurrences += f.nodes;
  }
  fs.writeFileSync(path.join(A11Y_DIR, `${name}.json`), JSON.stringify({ tags: TAGS, scannedPages: scanned, byRule, findings }, null, 2));
}

const blocking = (fs_: Finding[]) => fs_.filter((f) => BLOCKING.has(f.impact)).map((f) => `${f.page}/${f.mode}@${f.viewport} ${f.id} (${f.impact}) ×${f.nodes}: ${f.targets[0]}`);

test("axe: trang công khai (khách)", async ({ page }) => {
  const findings: Finding[] = [];
  let scanned = 0;
  for (const p of [{ name: "welcome", url: "/welcome" }, { name: "login", url: "/login" }]) {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await open(page, p.url, false);
      findings.push(...(await scan(page, { page: p.name, mode: "light", viewport: vp.name })));
      scanned++;
    }
  }
  save("axe-public", findings, scanned);
  expect(blocking(findings), "vi phạm critical/serious").toEqual([]);
});

test("axe: trang học viên, sáng và tối + ảnh chụp chế độ tối", async ({ page }) => {
  const r = await page.request.post("/api/auth/login", { data: DEMO });
  expect(r.ok()).toBe(true);
  const darkDir = path.join(SHOT_DIR, "..", "after-dark");
  fs.mkdirSync(darkDir, { recursive: true });
  const findings: Finding[] = [];
  let scanned = 0;
  for (const mode of ["light", "dark"] as const) {
    for (const p of PAGES) {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize(vp);
        await open(page, p.url, mode === "dark");
        if (!new URL(page.url()).pathname.startsWith(p.url.split("?")[0])) continue;
        findings.push(...(await scan(page, { page: p.name, mode, viewport: vp.name })));
        scanned++;
      }
    }
  }
  for (const p of PAGES.filter((x) => x.shot)) {
    for (const vp of SHOT_VIEWPORTS) {
      await page.setViewportSize(vp);
      await open(page, p.url, true);
      await page.screenshot({ path: path.join(darkDir, `${p.name}-${vp.name}.png`), fullPage: true });
    }
  }
  save("axe-app", findings, scanned);
  expect(blocking(findings), "vi phạm critical/serious").toEqual([]);
});
