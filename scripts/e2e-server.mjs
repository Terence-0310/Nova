#!/usr/bin/env node
/** Dựng database riêng nova_e2e (cùng cụm PostgreSQL của .env) rồi chạy server cổng 3100 cho Playwright (dev, hoặc production khi E2E_PROD=1). */
import { execFileSync, execSync, spawn } from "node:child_process";
import { databaseUrl, libpqUrl, pgTool } from "./pg-tools.mjs";

const base = new URL(databaseUrl());
const e2e = new URL(base);
e2e.pathname = "/nova_e2e";
const admin = new URL(libpqUrl());
admin.pathname = "/postgres";
for (const sql of ["DROP DATABASE IF EXISTS nova_e2e WITH (FORCE)", "CREATE DATABASE nova_e2e"]) {
  execFileSync(pgTool("psql"), [admin.toString(), "-v", "ON_ERROR_STOP=1", "-qc", sql], { stdio: "inherit" });
}
const env = { ...process.env, DATABASE_URL: e2e.toString(), NEXT_DIST_DIR: ".next-e2e", ADMIN_EMAIL: "", ADMIN_PASSWORD: "", SCHEDULER: "off", SMTP_USER: "", SMTP_PASS: "", PUBLIC_URL: "" };
execSync("npx prisma migrate deploy", { stdio: "inherit", env, shell: true });
execSync("npx tsx prisma/seed.ts --demo", { stdio: "inherit", env, shell: true });
// Như sau migration thật: ghi phần thưởng cho tiến độ có sẵn của tài khoản demo
execSync("npx tsx scripts/rewards-backfill.ts", { stdio: "inherit", env, shell: true });
// E2E_PROD=1: chạy trên bản build production (next build + next start) — không có biên dịch theo yêu cầu,
// gần môi trường thật hơn. Mặc định: dev server (nhanh để lặp lại khi viết test).
if (process.env.E2E_PROD === "1") execSync("npx next build", { stdio: "inherit", env, shell: true });
const child = spawn(process.env.E2E_PROD === "1" ? "npx next start -p 3100" : "npx next dev -p 3100", { stdio: "inherit", env, shell: true });
process.on("SIGTERM", () => child.kill());
process.on("SIGINT", () => child.kill());
