/**
 * Kiểm thử kỹ thuật (§16) cho test case SQL của kho tri thức.
 *
 *   npx tsx knowledge/scripts/test-technical.ts [--only TC-0001,...]
 *
 * PostgreSQL: chạy trên database SANDBOX riêng `nova_kb_sandbox` của cụm local (KHÔNG phải database ứng dụng).
 *   Mỗi test có schema riêng tc_<id>_<rand>, xóa sau khi chạy. Hai phiên A/B là hai tiến trình psql độc lập
 *   → kiểm thử isolation thật (không mô phỏng). Mỗi bước có timeout, bị khóa chờ quá lâu → FAIL.
 * SQLite: sqlite3 CLI với database :memory:.
 * Kết quả: PASS / FAIL / ENVIRONMENT_UNAVAILABLE — không bao giờ ghi PASS khi chưa thực thi.
 *
 * Code kiểm thử chỉ là SQL do NOVA viết trong knowledge/tests/test-cases.jsonl; không chạy code tải từ nguồn ngoài.
 * Tiến trình con không nhận biến môi trường bí mật ngoài mật khẩu sandbox.
 */
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";
import crypto from "node:crypto";
import { P, readJsonl, writeJsonl } from "../lib/io";
import type { TestCase, TechResultRecord, SqlEngine } from "../lib/schema";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — module .mjs không có khai báo kiểu
import { pgTool, libpqUrl } from "../../scripts/pg-tools.mjs";

const SANDBOX_DB = "nova_kb_sandbox";
const STEP_TIMEOUT_MS = 8000;
const argv = process.argv.slice(2);
const onlyIdx = argv.indexOf("--only");
const ONLY = onlyIdx >= 0 ? argv[onlyIdx + 1].split(",") : null;

/** Một phiên SQL tương tác: gửi lệnh, chờ marker, trả stdout/stderr của riêng bước đó. */
class Session {
  private out = "";
  private err = "";
  private n = 0;
  constructor(private proc: ChildProcessWithoutNullStreams, private engine: SqlEngine) {
    proc.stdout.setEncoding("utf8").on("data", (d: string) => (this.out += d));
    proc.stderr.setEncoding("utf8").on("data", (d: string) => (this.err += d));
  }
  async run(sql: string): Promise<{ stdout: string; stderr: string }> {
    const marker = `__NOVA_END_${++this.n}__`;
    this.out = ""; this.err = "";
    const tail = this.engine === "postgresql" ? `\n\\echo ${marker}\n\\warn ${marker}\n` : `\n.print ${marker}\n`;
    this.proc.stdin.write(sql.trim() + tail);
    const t0 = Date.now();
    for (;;) {
      const outDone = this.out.includes(marker);
      const errDone = this.engine === "sqlite" || this.err.includes(marker);
      if (outDone && errDone) break;
      if (Date.now() - t0 > STEP_TIMEOUT_MS) throw new Error(`timeout ${STEP_TIMEOUT_MS}ms (có thể bị khóa chờ)`);
      await new Promise((r) => setTimeout(r, 15));
    }
    if (this.engine === "sqlite") await new Promise((r) => setTimeout(r, 40)); // stderr của sqlite3 không có marker
    const clean = (s: string) => s.replace(new RegExp(`${marker}\\r?\\n?`, "g"), "").replace(/\r/g, "").trim();
    return { stdout: clean(this.out), stderr: clean(this.err) };
  }
  close() { try { this.proc.stdin.end(); } catch { /* đã đóng */ } setTimeout(() => this.proc.kill(), 500); }
}

function sandboxUrl(): string | null {
  try {
    const u = new URL(libpqUrl());
    u.pathname = "/" + SANDBOX_DB;
    return u.toString();
  } catch { return null; }
}

function ensureSandbox(): { ok: boolean; version: string | null; detail?: string } {
  const app = libpqUrl();
  const psql = pgTool("psql");
  const exists = spawnSync(psql, ["-X", "-At", app, "-c", `SELECT 1 FROM pg_database WHERE datname='${SANDBOX_DB}'`], { encoding: "utf8" });
  if (exists.status !== 0) return { ok: false, version: null, detail: exists.stderr.trim() || "không kết nối được PostgreSQL" };
  if (exists.stdout.trim() !== "1") {
    const c = spawnSync(psql, ["-X", "-At", app, "-c", `CREATE DATABASE ${SANDBOX_DB}`], { encoding: "utf8" });
    if (c.status !== 0) return { ok: false, version: null, detail: c.stderr.trim() };
  }
  const v = spawnSync(psql, ["-X", "-At", sandboxUrl()!, "-c", "SHOW server_version"], { encoding: "utf8" });
  return { ok: v.status === 0, version: v.stdout.trim() || null, detail: v.stderr.trim() };
}

function sqliteVersion(): string | null {
  const r = spawnSync("sqlite3", ["-version"], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim().split(" ")[0] : null;
}

function openPg(schema: string): Session {
  const p = spawn(pgTool("psql"), ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=0", sandboxUrl()!], {
    env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "", PGCLIENTENCODING: "UTF8", PGOPTIONS: `-c search_path=${schema}` } as unknown as NodeJS.ProcessEnv,
  });
  return new Session(p, "postgresql");
}

function openSqlite(): Session {
  const p = spawn("sqlite3", ["-batch", "-list", ":memory:"], { env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "" } as unknown as NodeJS.ProcessEnv });
  return new Session(p, "sqlite");
}

/** psql in thêm các dòng NOTICE/WARNING ra stderr — chỉ coi ERROR (hoặc "Error:"/"Runtime error" của sqlite3) là lỗi. */
function errorsOf(stderr: string): string {
  return stderr.split("\n").filter((l) => /ERROR|Error|error/.test(l) && !/^psql:.*(NOTICE|WARNING)/.test(l)).join("\n");
}

async function runCase(t: TestCase, env: { pg: { ok: boolean; version: string | null }; sqlite: string | null }): Promise<TechResultRecord> {
  const ran_at = new Date().toISOString();
  const base = { test_case_id: t.test_case_id, engine: t.engine, ran_at };
  if (t.engine === "postgresql" && !env.pg.ok) return { ...base, engine_version: null, result: "ENVIRONMENT_UNAVAILABLE", detail: "PostgreSQL local không chạy" };
  if (t.engine === "sqlite" && !env.sqlite) return { ...base, engine_version: null, result: "ENVIRONMENT_UNAVAILABLE", detail: "không tìm thấy sqlite3" };
  const version = t.engine === "postgresql" ? env.pg.version : env.sqlite;
  const schema = `tc_${t.test_case_id.toLowerCase().replace(/[^a-z0-9]/g, "")}_${crypto.randomBytes(3).toString("hex")}`;
  const sessions = new Map<string, Session>();
  const psql = pgTool("psql");
  try {
    if (t.engine === "postgresql") {
      const c = spawnSync(psql, ["-X", "-At", sandboxUrl()!, "-c", `CREATE SCHEMA ${schema}`], { encoding: "utf8" });
      if (c.status !== 0) return { ...base, engine_version: version, result: "ENVIRONMENT_UNAVAILABLE", detail: c.stderr.trim() };
    }
    const get = (k: "A" | "B") => {
      if (!sessions.has(k)) sessions.set(k, t.engine === "postgresql" ? openPg(schema) : openSqlite());
      return sessions.get(k)!;
    };
    if (t.setup.trim()) {
      const s = await get("A").run(t.setup);
      const e = errorsOf(s.stderr);
      if (e) return { ...base, engine_version: version, result: "FAIL", detail: `setup lỗi: ${e}` };
    }
    for (const [i, step] of t.steps.entries()) {
      const r = await get(step.session ?? "A").run(step.sql);
      const err = errorsOf(r.stderr);
      if (step.expect_error !== undefined) {
        if (!err.toLowerCase().includes(step.expect_error.toLowerCase()))
          return { ...base, engine_version: version, result: "FAIL", detail: `bước ${i + 1}: mong đợi lỗi chứa "${step.expect_error}", nhận: ${err || "(không lỗi)"}` };
      } else if (err) {
        return { ...base, engine_version: version, result: "FAIL", detail: `bước ${i + 1}: lỗi không mong đợi: ${err}` };
      }
      if (step.expect !== undefined && r.stdout !== step.expect.trim())
        return { ...base, engine_version: version, result: "FAIL", detail: `bước ${i + 1}: mong đợi ${JSON.stringify(step.expect)}, nhận ${JSON.stringify(r.stdout)}` };
    }
    return { ...base, engine_version: version, result: "PASS", detail: null };
  } catch (e) {
    return { ...base, engine_version: version, result: "FAIL", detail: (e as Error).message };
  } finally {
    for (const s of sessions.values()) s.close();
    if (t.engine === "postgresql") {
      await new Promise((r) => setTimeout(r, 300));
      spawnSync(psql, ["-X", "-At", sandboxUrl()!, "-c", `DROP SCHEMA IF EXISTS ${schema} CASCADE`], { encoding: "utf8" }); // chỉ schema tạm của sandbox
    }
  }
}

async function main() {
  const fileIdx = argv.indexOf("--file");
  const FILE = fileIdx >= 0 ? argv[fileIdx + 1] : null; // bộ test đối chứng: không ghi kết quả vào dataset
  const tests = readJsonl<TestCase>(FILE ?? P.tests).filter((t) => !ONLY || ONLY.includes(t.test_case_id));
  const env = { pg: ensureSandbox(), sqlite: sqliteVersion() };
  console.log(`PostgreSQL sandbox: ${env.pg.ok ? env.pg.version : "KHÔNG KHẢ DỤNG – " + env.pg.detail} · SQLite: ${env.sqlite ?? "KHÔNG KHẢ DỤNG"}`);
  const prev = ONLY ? readJsonl<TechResultRecord>(P.techResults).filter((r) => !ONLY.includes(r.test_case_id)) : [];
  const results: TechResultRecord[] = [];
  for (const t of tests) {
    const r = await runCase(t, env);
    results.push(r);
    console.log(`${r.result === "PASS" ? "✓" : "✗"} ${t.test_case_id} [${t.engine}] ${r.result}${r.detail ? " — " + r.detail : ""}`);
  }
  const all = [...prev, ...results].sort((a, b) => a.test_case_id.localeCompare(b.test_case_id));
  if (!FILE) writeJsonl(P.techResults, all);
  const c = (k: string) => results.filter((r) => r.result === k).length;
  console.log(`\nĐã chạy ${results.length}: PASS ${c("PASS")} · FAIL ${c("FAIL")} · ENV_UNAVAILABLE ${c("ENVIRONMENT_UNAVAILABLE")}`);
  process.exitCode = c("FAIL") ? 1 : 0;
}

main();
