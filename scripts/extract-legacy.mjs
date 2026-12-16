#!/usr/bin/env node
/**
 * Trích nội dung từ 3 trang HTML cũ (thư mục legacy/) thành prisma/content/legacy/nova.json.
 *
 *   node scripts/extract-legacy.mjs
 *
 * - lo-trinh-hoc-nova.html  → nguồn chính: 30 bài "NA", 15 bài chuyên sâu "DA", 11 chặng lộ trình (lab, boss, vấn đáp)
 * - Nova-Academy.html       → danh sách 7 module của 30 bài NA (+ đối chiếu nội dung)
 * - nova-database-academy.html → đối chiếu nội dung 15 bài DA
 *
 * Chỉ cần chạy lại khi sửa các file HTML gốc. Seed đọc file JSON, không đọc HTML.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const legacy = (f) => fs.readFileSync(path.join(root, "legacy", f), "utf8");

/** Lấy giá trị literal (object/array) của `const NAME = ...` bằng cách dò cặp ngoặc, bỏ qua chuỗi và comment. */
function literal(src, name) {
  const m = new RegExp(`const ${name}\\s*=\\s*`).exec(src);
  if (!m) throw new Error(`Không thấy const ${name}`);
  const start = m.index + m[0].length;
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === "\"" || c === "'" || c === "`") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      i = src.indexOf("*/", i + 2) + 1;
    } else if (c === "/" && src[i + 1] === "/") {
      i = src.indexOf("\n", i);
    } else if ("[{(".includes(c)) depth++;
    else if ("]})".includes(c) && --depth === 0) {
      // Dữ liệu tĩnh do chính dự án viết ra (object/array literal), không có lời gọi hàm.
      return new Function(`"use strict"; return (${src.slice(start, i + 1)});`)();
    }
  }
  throw new Error(`Không tìm thấy điểm kết thúc của ${name}`);
}

const roadmap = legacy("lo-trinh-hoc-nova.html");
const DATA = literal(roadmap, "DATA");
const STAGES = literal(roadmap, "STAGES");
const LEVELS = literal(roadmap, "LEVELS");
const bossMatch = /const BOSS_MIN=(\d+),BOSS_XP=(\d+),PASS=([\d.]+)/.exec(roadmap);

const novaAcademy = legacy("Nova-Academy.html");
const modulesFixed = literal(novaAcademy, "MODULES");
const LESSONS_OLD = literal(novaAcademy, "LESSONS");

// Đối chiếu với các bản cũ để chắc không bỏ sót nội dung
const warn = [];
for (const l of LESSONS_OLD) {
  const n = DATA.NA[l.id];
  if (!n) warn.push(`NA #${l.id} có trong Nova-Academy.html nhưng thiếu trong lộ trình`);
  else if (JSON.stringify(n.quiz.map((x) => [x.q, x.o, x.a])) !== JSON.stringify(l.quiz.map((x) => [x.q, x.options, x.answer]))) warn.push(`NA #${l.id}: quiz khác bản Nova-Academy.html (dùng bản lộ trình mới hơn)`);
}
const dbAcademy = legacy("nova-database-academy.html");
const Q = literal(dbAcademy, "Q");
for (const k of Object.keys(DATA.DA)) {
  if (!Q[k]) warn.push(`DA ${k} không có quiz trong nova-database-academy.html`);
}

const out = {
  source: "legacy/*.html",
  extractedAt: new Date().toISOString(),
  naModules: modulesFixed,
  na: DATA.NA,
  da: DATA.DA,
  stages: STAGES,
  levels: LEVELS,
  boss: bossMatch ? { minutes: +bossMatch[1], xp: +bossMatch[2], pass: +bossMatch[3] } : { minutes: 30, xp: 100, pass: 0.8 },
};

const dir = path.join(root, "prisma", "content", "legacy");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "nova.json"), JSON.stringify(out, null, 1));
console.log(`✔ ${Object.keys(out.na).length} bài NA, ${Object.keys(out.da).length} bài DA, ${out.stages.length} chặng, ${out.naModules.length} module → prisma/content/legacy/nova.json`);
for (const w of warn) console.log("  ! " + w);
