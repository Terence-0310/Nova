#!/usr/bin/env node
/**
 * Đo hiệu năng phòng thí nghiệm (lab data) trên bản build production chạy local.
 *
 *   node scripts/perf-measure.mjs <output.json> [--skip-build]
 *
 * - Dùng database riêng `nova_perf` (tạo lại mỗi lần, seed tài khoản demo) — không đụng database thật.
 * - Build vào `.next-perf`, chạy `next start` ở cổng 3200.
 * - Mỗi trang đo 3 lần, lấy trung vị: FCP, LCP, CLS, tổng long task, TBT (xấp xỉ), dung lượng JS tải về.
 * - Hồ sơ "mobile": 390×844 + CPU chậm 4×. Hồ sơ "desktop": 1440×900, không giới hạn CPU.
 * - Độ trễ tương tác: Event Timing API khi bấm nút thu gọn sidebar (desktop) — chỉ là một tương tác mẫu, không phải INP thực địa.
 * Đây là số đo trên một máy, không phải dữ liệu người dùng thật (field data).
 */
import { execFileSync, execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { databaseUrl, libpqUrl, pgTool } from "./pg-tools.mjs";

const out = process.argv[2];
if (!out) throw new Error("Thiếu đường dẫn file kết quả");
const skipBuild = process.argv.includes("--skip-build");
const PORT = 3200;
const BASE = `http://localhost:${PORT}`;
const DEMO = { email: "demo@nova.academy", password: "NovaDemo2026" };

const db = new URL(databaseUrl());
db.pathname = "/nova_perf";
const admin = new URL(libpqUrl());
admin.pathname = "/postgres";
for (const sql of ["DROP DATABASE IF EXISTS nova_perf WITH (FORCE)", "CREATE DATABASE nova_perf"]) {
  execFileSync(pgTool("psql"), [admin.toString(), "-v", "ON_ERROR_STOP=1", "-qc", sql], { stdio: "inherit" });
}
const env = { ...process.env, DATABASE_URL: db.toString(), NEXT_DIST_DIR: ".next-perf", ADMIN_EMAIL: "", ADMIN_PASSWORD: "", SCHEDULER: "off", SMTP_USER: "", SMTP_PASS: "", PUBLIC_URL: "", NODE_ENV: "production" };
execSync("npx prisma migrate deploy", { stdio: "inherit", env, shell: true });
execSync("npx tsx prisma/seed.ts --demo", { stdio: "inherit", env, shell: true });
// Như sau migration thật: ghi phần thưởng cho tiến độ có sẵn của tài khoản demo
execSync("npx tsx scripts/rewards-backfill.ts", { stdio: "inherit", env, shell: true });
if (!skipBuild) execSync("npx next build", { stdio: "inherit", env, shell: true });

const server = spawn(`npx next start -p ${PORT}`, { env, shell: true, stdio: "ignore" });
const stop = () => { try { process.platform === "win32" ? execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: "ignore" }) : server.kill(); } catch {} };
process.on("exit", stop);

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 1000));
}

const PAGES = [
  { name: "welcome", url: "/welcome", auth: false },
  { name: "login", url: "/login", auth: false },
  { name: "dashboard", url: "/", auth: true },
  { name: "roadmap", url: "/roadmap", auth: true },
  { name: "modules", url: "/modules", auth: true },
  { name: "module-detail", url: "/modules/sql-database-basics", auth: true },
  { name: "lesson", url: "/lessons/ham-function", auth: true },
];
const PROFILES = [
  { name: "desktop", viewport: { width: 1440, height: 900 }, cpu: 1 },
  { name: "mobile", viewport: { width: 390, height: 844 }, cpu: 4 },
];

/** Gắn observer trước khi trang chạy script để bắt cả mục "buffered". */
const INIT = () => {
  const w = window;
  w.__perf = { lcp: 0, cls: 0, longTasks: [], events: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) w.__perf.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.longTasks.push({ start: e.startTime, dur: e.duration }); }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) w.__perf.events.push(e.duration); }).observe({ type: "event", buffered: true, durationThreshold: 16 });
};

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

const browser = await chromium.launch();
const results = [];
for (const profile of PROFILES) {
  for (const p of PAGES) {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const ctx = await browser.newContext({ viewport: profile.viewport });
      if (p.auth) { const r = await ctx.request.post(`${BASE}/api/auth/login`, { data: DEMO }); if (!r.ok()) throw new Error("Đăng nhập demo thất bại"); }
      const page = await ctx.newPage();
      await page.addInitScript(INIT);
      const cdp = await ctx.newCDPSession(page);
      if (profile.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
      await page.goto(BASE + p.url, { waitUntil: "load" });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1500);
      if (profile.name === "desktop" && p.name === "dashboard") {
        const btn = page.getByRole("button", { name: /Thu gọn thanh bên|Mở rộng thanh bên|Ghim mở thanh bên/ });
        await btn.click(); await page.waitForTimeout(400); await btn.click(); await page.waitForTimeout(400);
      }
      const m = await page.evaluate(() => {
        const w = window;
        const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
        const res = performance.getEntriesByType("resource");
        const js = res.filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"));
        const tbt = w.__perf.longTasks.filter((t) => fcp == null || t.start >= fcp).reduce((s, t) => s + Math.max(0, t.dur - 50), 0);
        return {
          fcp, lcp: w.__perf.lcp || null, cls: w.__perf.cls,
          longTaskCount: w.__perf.longTasks.length, longTaskTotal: w.__perf.longTasks.reduce((s, t) => s + t.dur, 0), tbt,
          jsKB: js.reduce((s, r) => s + (r.encodedBodySize || 0), 0) / 1024,
          interactionMax: w.__perf.events.length ? Math.max(...w.__perf.events) : null,
        };
      });
      runs.push({ ...m, interaction: m.interactionMax });
      await ctx.close();
    }
    const pick = (k) => { const v = runs.map((r) => r[k]).filter((x) => x != null); return v.length ? Math.round(median(v) * 1000) / 1000 : null; };
    const row = { profile: profile.name, page: p.name, fcp: pick("fcp"), lcp: pick("lcp"), cls: pick("cls"), tbt: pick("tbt"), longTaskCount: pick("longTaskCount"), jsKB: pick("jsKB"), interaction: profile.name === "desktop" && p.name === "dashboard" ? pick("interaction") : null };
    results.push(row);
    console.log(JSON.stringify(row));
  }
}
await browser.close();
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ measuredAt: new Date().toISOString(), note: "Lab data, một máy, bản build production local, trung vị 3 lần", results }, null, 2));
stop();
process.exit(0);
