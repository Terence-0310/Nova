#!/usr/bin/env node
/**
 * Kiểm chứng bài mẫu đợt 1 (prisma/content/07-lich-hoc-mau.ts) bằng công cụ THẬT:
 *   ~~~sql  → psql trên PostgreSQL (DATABASE_URL; chỉ dùng bảng TẠM, không ghi dữ liệu thật)
 *   ~~~bash → bash trong thư mục tạm mới (git init riêng)
 *   ~~~dart → dart run trên tệp tạm
 * Mỗi khối code phải được theo sau bởi một khối ~~~text là kết quả mong đợi; so từng dòng (bỏ khoảng trắng cuối dòng).
 * Công cụ không có trên máy → ENVIRONMENT_UNAVAILABLE (không bao giờ ghi PASS khi chưa chạy).
 *
 *   node scripts/verify-sample-lessons.mjs        (cần tsx để đọc tệp .ts: chạy qua `npx tsx`)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { lichHocMau } = await import(pathToFileURL(path.join(root, "prisma/content/07-lich-hoc-mau.ts")).href);

function envUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const m = /^DATABASE_URL\s*=\s*"?([^"\n]+)"?/m.exec(fs.readFileSync(path.join(root, ".env"), "utf8"));
  return m?.[1];
}
function findPsql() {
  const win = "C:/Program Files/PostgreSQL/18/bin/psql.exe";
  return fs.existsSync(win) ? win : "psql";
}
const has = (cmd, args = ["--version"]) => spawnSync(cmd, args, { encoding: "utf8", shell: process.platform === "win32" && cmd === "dart" }).status === 0;

function run(lang, code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nova-verify-"));
  try {
    if (lang === "sql") {
      const url = envUrl()?.replace(/\?.*$/, "");
      if (!url) return { env: "Không có DATABASE_URL" };
      const r = spawnSync(findPsql(), [url, "-X", "-q", "-v", "ON_ERROR_STOP=1"], { input: code, encoding: "utf8" });
      if (r.error) return { env: String(r.error.message) };
      return { out: r.stdout, err: r.stderr, status: r.status };
    }
    if (lang === "bash") {
      if (!has("git")) return { env: "Không có git" };
      const r = spawnSync("bash", ["-e", "-c", code], { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", HOME: dir } });
      if (r.error) return { env: String(r.error.message) };
      return { out: r.stdout, err: r.stderr, status: r.status };
    }
    if (lang === "dart") {
      if (!has("dart")) return { env: "Không có dart" };
      fs.writeFileSync(path.join(dir, "main.dart"), code);
      const r = spawnSync("dart", ["run", "main.dart"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32", timeout: 180_000 });
      if (r.error) return { env: String(r.error.message) };
      return { out: r.stdout, err: r.stderr, status: r.status };
    }
    return { env: `Chưa hỗ trợ ${lang}` };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const norm = (s) => s.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).filter((l) => l !== "").join("\n");
const results = [];
for (const ch of lichHocMau.chapters)
  for (const lesson of ch.lessons) {
    const re = /~~~(sql|bash|dart)\n([\s\S]*?)~~~[\s\S]*?~~~text\n([\s\S]*?)~~~/g;
    let m;
    let n = 0;
    while ((m = re.exec(lesson.how))) {
      n++;
      const [, lang, code, expected] = m;
      const r = run(lang, code);
      let status;
      let detail = "";
      if (r.env) {
        status = "ENVIRONMENT_UNAVAILABLE";
        detail = r.env;
      } else if (r.status !== 0) {
        status = "FAIL";
        detail = `exit ${r.status}: ${r.err.trim().slice(0, 400)}`;
      } else if (norm(r.out) === norm(expected)) status = "PASS";
      else {
        status = "FAIL";
        detail = `Mong đợi:\n${norm(expected)}\nThực tế:\n${norm(r.out)}`;
      }
      results.push({ lesson: lesson.slug, block: n, lang, status, detail });
      console.log(`${status.padEnd(24)} ${lesson.slug} #${n} (${lang})${detail ? `\n${detail}\n` : ""}`);
    }
    if (!n) {
      results.push({ lesson: lesson.slug, block: 0, lang: "-", status: "FAIL", detail: "Không có khối code + ~~~text để kiểm chứng" });
      console.log(`FAIL ${lesson.slug}: không có khối kiểm chứng`);
    }
  }
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n${results.filter((r) => r.status === "PASS").length} PASS · ${fails} FAIL · ${results.filter((r) => r.status === "ENVIRONMENT_UNAVAILABLE").length} ENVIRONMENT_UNAVAILABLE`);
process.exit(fails ? 1 : 0);
