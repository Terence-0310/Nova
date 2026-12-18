#!/usr/bin/env node
/** Chạy lại seed nội dung trên database nova_e2e (không --demo) — dùng trong test E2E để kiểm seed idempotent. */
import { execSync } from "node:child_process";
import { e2eDatabaseUrl } from "./pg-tools.mjs";

execSync("npx tsx prisma/seed.ts", { stdio: "inherit", env: { ...process.env, DATABASE_URL: e2eDatabaseUrl(), ADMIN_EMAIL: "", ADMIN_PASSWORD: "" }, shell: true });
