import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  // dev server biên dịch trang lần đầu khá lâu
  expect: { timeout: 30_000 },
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: process.env.E2E_DEV === "1" ? 180_000 : 600_000, // mặc định production: phải build trước (E2E_DEV=1: dev server)
  },
});
