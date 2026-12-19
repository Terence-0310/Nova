import { defineConfig, devices } from "@playwright/test";

/**
 * 100 ca kiểm thử như sinh viên thật (tests/qa100). Chạy trên server QA đã bật sẵn ở cổng 3100
 * (scripts/e2e-server.mjs, DB riêng nova_e2e) — không tự dựng server, không đụng dữ liệu thật.
 *
 *   QA_OUT=docs/qa/qa100/after QA_VERSION=<mô tả> npx playwright test -c playwright.qa100.config.ts
 */
export default defineConfig({
  testDir: "tests/qa100",
  testMatch: /.*\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: Number(process.env.QA_WORKERS ?? 4),
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: process.env.QA_BASE_URL ?? "http://localhost:3100", trace: "off", locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
