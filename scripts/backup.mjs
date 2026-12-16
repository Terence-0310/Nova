#!/usr/bin/env node
/**
 * Sao lưu toàn bộ database (mọi tài khoản) bằng pg_dump, định dạng custom (-Fc, đã nén).
 *   npm run backup                → data/backups/nova-YYYYMMDD-HHMMSS.dump
 *   npm run backup -- D:\path\x.dump
 * Giữ lại 20 bản gần nhất trong data/backups.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { libpqUrl, pgTool, root } from "./pg-tools.mjs";

const dir = path.join(root, "data", "backups");
fs.mkdirSync(dir, { recursive: true });
const p = (n) => String(n).padStart(2, "0");
const d = new Date();
const target = process.argv[2] ?? path.join(dir, `nova-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.dump`);

execFileSync(pgTool("pg_dump"), ["--format=custom", "--no-owner", "--no-privileges", `--file=${target}`, libpqUrl()], { stdio: "inherit" });
console.log(`✔ Đã sao lưu: ${target} (${(fs.statSync(target).size / 1024).toFixed(0)} KB)`);

const old = fs.readdirSync(dir).filter((f) => /^nova-.*\.dump$/.test(f)).sort().reverse().slice(20);
for (const f of old) fs.rmSync(path.join(dir, f));
