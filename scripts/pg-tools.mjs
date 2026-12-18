/** Tìm công cụ PostgreSQL (pg_dump, pg_restore, psql) và đọc DATABASE_URL từ .env. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = process.platform === "win32" ? ".exe" : "";

export function pgTool(name) {
  const dirs = [];
  if (process.env.PG_BIN) dirs.push(process.env.PG_BIN);
  if (process.platform === "win32") {
    const base = "C:\\Program Files\\PostgreSQL";
    if (fs.existsSync(base)) for (const v of fs.readdirSync(base).sort((a, b) => Number(b) - Number(a))) dirs.push(path.join(base, v, "bin"));
  }
  for (const d of dirs) if (fs.existsSync(path.join(d, name + exe))) return path.join(d, name + exe);
  return name; // hy vọng có trong PATH
}

export function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envFile = path.join(root, ".env");
  if (fs.existsSync(envFile)) {
    const m = /^DATABASE_URL\s*=\s*"?([^"\n]+)"?/m.exec(fs.readFileSync(envFile, "utf8"));
    if (m) return m[1];
  }
  throw new Error("Chưa có DATABASE_URL (trong .env hoặc biến môi trường).");
}

/** pg_dump/psql không hiểu tham số ?schema= của Prisma → bỏ đi. */
export function libpqUrl(url = databaseUrl()) {
  const u = new URL(url);
  u.searchParams.delete("schema");
  return u.toString();
}

/** URL của database E2E riêng (nova_e2e) trên cùng cụm PostgreSQL với .env. */
export function e2eDatabaseUrl() {
  const u = new URL(databaseUrl());
  u.pathname = "/nova_e2e";
  return u.toString();
}

/** Nạp .env vào process.env (không ghi đè biến đã có) — cho các script chạy ngoài Next.js. */
export function loadEnv() {
  const envFile = path.join(root, ".env");
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
}
