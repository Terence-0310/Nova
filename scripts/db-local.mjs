#!/usr/bin/env node
/**
 * Cụm PostgreSQL riêng cho máy dev, dùng bộ PostgreSQL đã cài sẵn (không cần Docker, không cần mật khẩu postgres).
 *
 *   npm run db:local          → tạo (lần đầu) + bật cụm ở data/pg, cổng 5433, ghi DATABASE_URL vào .env
 *   npm run db:local -- stop  → tắt cụm
 *   npm run db:local -- status
 *
 * Production KHÔNG dùng script này: đặt DATABASE_URL trỏ tới PostgreSQL thật (Neon, Supabase, RDS, VPS…).
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data", "pg");
const logFile = path.join(root, "data", "pg.log");
const port = Number(process.env.PGLOCAL_PORT || 5433);
const user = "nova";
const dbName = "nova_academy";
const cmd = process.argv[2] || "start";
const exe = process.platform === "win32" ? ".exe" : "";

function findBin() {
  const candidates = [];
  if (process.env.PG_BIN) candidates.push(process.env.PG_BIN);
  if (process.platform === "win32") {
    const base = "C:\\Program Files\\PostgreSQL";
    if (fs.existsSync(base)) {
      for (const v of fs.readdirSync(base).sort((a, b) => Number(b) - Number(a))) candidates.push(path.join(base, v, "bin"));
    }
  } else {
    candidates.push("/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/16/bin", "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin");
  }
  for (const dir of candidates) if (fs.existsSync(path.join(dir, "pg_ctl" + exe))) return dir;
  throw new Error("Không tìm thấy PostgreSQL (pg_ctl). Cài PostgreSQL 16+ hoặc đặt biến PG_BIN tới thư mục bin.");
}

const bin = findBin();
const run = (tool, args, opts = {}) => execFileSync(path.join(bin, tool + exe), args, { stdio: "inherit", ...opts });
const pgctl = (args, opts) => run("pg_ctl", ["-D", dataDir, ...args], opts);
const isRunning = () => {
  try {
    execFileSync(path.join(bin, "pg_ctl" + exe), ["-D", dataDir, "status"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

const envPath = path.join(root, ".env");
function readEnv() {
  return fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : fs.readFileSync(path.join(root, ".env.example"), "utf8");
}
function setEnv(key, value) {
  let text = readEnv();
  const line = `${key}="${value}"`;
  text = new RegExp(`^${key}=.*$`, "m").test(text) ? text.replace(new RegExp(`^${key}=.*$`, "m"), line) : text.trimEnd() + "\n" + line + "\n";
  fs.writeFileSync(envPath, text);
}

if (cmd === "stop") {
  if (isRunning()) pgctl(["stop", "-m", "fast"]);
  else console.log("Cụm PostgreSQL local đang tắt.");
  process.exit(0);
}
if (cmd === "status") {
  console.log(isRunning() ? `● Đang chạy ở cổng ${port} (${dataDir})` : "○ Đang tắt");
  process.exit(0);
}

const pwFile = path.join(root, "data", ".pg-password");
fs.mkdirSync(path.join(root, "data"), { recursive: true });

if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
  const password = crypto.randomBytes(18).toString("base64url");
  fs.writeFileSync(pwFile, password, { mode: 0o600 });
  const tmp = path.join(os.tmpdir(), `nova-pw-${process.pid}`);
  fs.writeFileSync(tmp, password, { mode: 0o600 });
  console.log(`› Khởi tạo cụm PostgreSQL mới ở ${dataDir}`);
  try {
    run("initdb", ["-D", dataDir, "-U", user, "-A", "scram-sha-256", `--pwfile=${tmp}`, "-E", "UTF8", "--no-locale"]);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
const password = fs.readFileSync(pwFile, "utf8").trim();

if (!isRunning()) {
  console.log(`› Bật PostgreSQL ở cổng ${port}`);
  // stdio "ignore": tiến trình postgres không giữ lại pipe của terminal (tránh treo trên Windows)
  pgctl(["-l", logFile, "-o", `-p ${port} -c listen_addresses=localhost`, "-w", "start"], { stdio: "ignore" });
}

const env = { ...process.env, PGPASSWORD: password };
const exists = execFileSync(path.join(bin, "psql" + exe), ["-h", "localhost", "-p", String(port), "-U", user, "-d", "postgres", "-tAc", `SELECT 1 FROM pg_database WHERE datname='${dbName}'`], { env })
  .toString()
  .trim();
if (exists !== "1") {
  run("createdb", ["-h", "localhost", "-p", String(port), "-U", user, dbName], { env });
  console.log(`✔ Tạo database ${dbName}`);
}

setEnv("DATABASE_URL", `postgresql://${user}:${password}@localhost:${port}/${dbName}?schema=public`);
console.log(`✔ PostgreSQL local sẵn sàng: localhost:${port}/${dbName} (user ${user}). Đã ghi DATABASE_URL vào .env`);
