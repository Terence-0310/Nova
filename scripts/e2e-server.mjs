#!/usr/bin/env node
/** Dựng database riêng nova_e2e (cùng cụm PostgreSQL của .env) rồi chạy server cổng 3100 cho Playwright.
 * Mặc định: bản build production (next build + next start). E2E_DEV=1: dev server (biên dịch theo yêu cầu, nhanh khi viết test,
 * nhưng không đáng tin khi chạy cả bộ song song — Next dev đọc manifest đang ghi dở → 500 "Unexpected end of JSON input"). */
import { execFileSync, execSync, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { e2eDatabaseUrl, libpqUrl, pgTool } from "./pg-tools.mjs";
import { GOOGLE_MOCK, startGoogleMock } from "./e2e-google-mock.mjs";

const DEV = process.env.E2E_DEV === "1";
const e2e = new URL(e2eDatabaseUrl());
const admin = new URL(libpqUrl());
admin.pathname = "/postgres";
for (const sql of ["DROP DATABASE IF EXISTS nova_e2e WITH (FORCE)", "CREATE DATABASE nova_e2e"]) {
  execFileSync(pgTool("psql"), [admin.toString(), "-v", "ON_ERROR_STOP=1", "-qc", sql], { stdio: "inherit" });
}
const env = { ...process.env, DATABASE_URL: e2e.toString(), NEXT_DIST_DIR: DEV ? ".next-e2e" : ".next-e2e-prod", ADMIN_EMAIL: "", ADMIN_PASSWORD: "", SCHEDULER: "off", SMTP_USER: "", SMTP_PASS: "", PUBLIC_URL: "",
  // Server thử nghiệm chạy giờ UTC để chứng minh ngày/giờ của app không phụ thuộc TZ của máy (src/lib/dates.ts cố định Asia/Ho_Chi_Minh)
  TZ: "UTC",
  // Biên bản kiểm chứng AI dành riêng cho E2E (tests/e2e/knowledge-bulk.spec.ts tự ghi), không dùng file thật trong knowledge/reports
  KB_AI_VERIFICATION_FILE: path.join(os.tmpdir(), "nova-e2e-ai-verification.json"),
  // Đăng nhập Google qua máy chủ OIDC giả (scripts/e2e-google-mock.mjs) – không dùng client thật trong .env
  GOOGLE_CLIENT_ID: GOOGLE_MOCK.clientId, GOOGLE_CLIENT_SECRET: GOOGLE_MOCK.clientSecret,
  GOOGLE_OAUTH_AUTH_URL: `http://localhost:${GOOGLE_MOCK.port}/auth`, GOOGLE_OAUTH_TOKEN_URL: `http://localhost:${GOOGLE_MOCK.port}/token` };
execSync("npx prisma migrate deploy", { stdio: "inherit", env, shell: true });
execSync("npx tsx prisma/seed.ts --demo", { stdio: "inherit", env, shell: true });
// Nạp dataset tri thức (qua quality gate, như production) để test được luồng kiểm duyệt → câu hỏi kiểm chứng.
execSync("npx tsx knowledge/scripts/import-db.ts", { stdio: "inherit", env, shell: true });
// Như sau migration thật: ghi phần thưởng cho tiến độ có sẵn của tài khoản demo
execSync("npx tsx scripts/rewards-backfill.ts", { stdio: "inherit", env, shell: true });
// Production: không biên dịch theo yêu cầu, gần môi trường thật. Dev và production dùng HAI thư mục build riêng
// (.next-e2e / .next-e2e-prod): dùng chung thì dev server nạp nhầm file của bản build production → chunk hỏng.
if (!DEV) execSync("npx next build", { stdio: "inherit", env, shell: true });
// keepAliveTimeout: mặc định của Node là 5s. Khi một test đứng yên > 5s rồi gửi POST bằng page.request, client
// của Playwright có thể dùng lại socket mà server vừa đóng → ECONNRESET (trình duyệt thật tự thử lại, client này thì không).
// Giữ kết nối rảnh 65s để số đo phản ánh ứng dụng, không phải cuộc đua đóng socket.
const googleMock = startGoogleMock();
const child = spawn(!DEV ? "npx next start -p 3100 --keepAliveTimeout 65000" : "npx next dev -p 3100", { stdio: "inherit", env, shell: true });
process.on("SIGTERM", () => { googleMock.close(); child.kill(); });
process.on("SIGINT", () => { googleMock.close(); child.kill(); });
