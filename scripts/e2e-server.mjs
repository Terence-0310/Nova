#!/usr/bin/env node
/** Dựng database riêng nova_e2e (cùng cụm PostgreSQL của .env) rồi chạy dev server cổng 3100 cho Playwright. */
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
const child = spawn("npx next dev -p 3100", { stdio: "inherit", env, shell: true });
process.on("SIGTERM", () => child.kill());
process.on("SIGINT", () => child.kill());
