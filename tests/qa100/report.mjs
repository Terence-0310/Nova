#!/usr/bin/env node
/**
 * Gộp kết quả 100 ca trước/sau thành docs/qa/qa100/KET-QUA-100-CA.md và so dấu vân tay taskbar.
 *   node tests/qa100/report.mjs docs/qa/qa100/before docs/qa/qa100/after
 */
import fs from "node:fs";
import path from "node:path";

const [beforeDir = "docs/qa/qa100/before", afterDir = "docs/qa/qa100/after"] = process.argv.slice(2);
const root = path.dirname(afterDir);
const load = (dir) => {
  const d = path.join(dir, "results");
  if (!fs.existsSync(d)) return new Map();
  return new Map(fs.readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => { const r = JSON.parse(fs.readFileSync(path.join(d, f), "utf8")); return [r.id, r]; }));
};
const before = load(beforeDir);
const after = load(afterDir);
const ids = Array.from({ length: 100 }, (_, i) => String(i + 1).padStart(3, "0"));
const strip = (s) => String(s ?? "").replace(/\x1b\[[0-9;]*m/g, "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const count = (m) => {
  const c = { PASS: 0, FAIL: 0, BLOCKED: 0, NOT_RUN: 0 };
  for (const id of ids) c[m.get(id)?.status ?? "NOT_RUN"]++;
  return c;
};
const cb = count(before);
const ca = count(after);
const exists = (dir, f) => fs.existsSync(path.join(dir, f));
const rel = (dir, f) => path.relative(root, path.join(dir, f)).replace(/\\/g, "/");

let md = `# Kết quả 100 ca kiểm thử như sinh viên dùng thật\n\n`;
md += `Sinh tự động bởi \`tests/qa100/report.mjs\` từ JSON của từng ca. Không sửa tay.\n\n`;
md += `- **Trước:** ${[...before.values()][0]?.version ?? "chưa chạy"}\n- **Sau:** ${[...after.values()][0]?.version ?? "chưa chạy"}\n`;
md += `- Môi trường: server production (\`next build\` + \`next start\`) cổng 3100, DB QA riêng \`nova_e2e\`, Chromium (Playwright), giờ máy Asia/Ho_Chi_Minh, server chạy TZ=UTC. Mỗi ca một tài khoản QA mới (đăng ký thật), không đụng dữ liệu người dùng thật.\n\n`;
md += `| | Đạt | Lỗi | Bị chặn | Chưa chạy |\n|---|---|---|---|---|\n`;
md += `| Trước | ${cb.PASS} | ${cb.FAIL} | ${cb.BLOCKED} | ${cb.NOT_RUN} |\n| Sau | ${ca.PASS} | ${ca.FAIL} | ${ca.BLOCKED} | ${ca.NOT_RUN} |\n\n`;
md += `Một ca **Đạt** khi mọi điều kiện kiểm tra trong ca đều đúng (kể cả không tràn ngang ở kích thước đó). Chỉ một điều kiện sai là **Lỗi**. Đây là số liệu kiểm thử chức năng, không phải tỉ lệ hài lòng hay học thành công.\n\n`;

// Theo luồng
const flows = [...new Set(ids.map((id) => (after.get(id) ?? before.get(id))?.flow).filter(Boolean))];
md += `## Theo luồng\n\n| Mã | Luồng | Điều kiện đạt | Trước | Sau |\n|---|---|---|---|---|\n`;
flows.forEach((f, i) => {
  const sub = ids.slice(i * 10, i * 10 + 10);
  const p = (m) => sub.filter((id) => m.get(id)?.status === "PASS").length;
  const ex = (after.get(sub[0]) ?? before.get(sub[0]))?.expected ?? "";
  md += `| ${sub[0]}–${sub[9]} | ${f} | ${ex} | ${p(before)}/10 | ${p(after)}/10 |\n`;
});

// Điều kiện lỗi nhiều nhất
const tally = (m) => {
  const t = {};
  for (const r of m.values()) for (const c of r.checks.filter((x) => !x.ok)) { const k = c.name.replace(/ \(\d+px\)/, ""); t[k] = (t[k] ?? 0) + 1; }
  return t;
};
const tb = tally(before);
const ta = tally(after);
const keys = [...new Set([...Object.keys(tb), ...Object.keys(ta)])].sort((a, b) => (tb[b] ?? 0) - (tb[a] ?? 0));
md += `\n## Điều kiện không đạt (số ca)\n\n| Điều kiện | Trước | Sau |\n|---|---|---|\n`;
for (const k of keys) md += `| ${strip(k)} | ${tb[k] ?? 0} | ${ta[k] ?? 0} |\n`;

// Chi tiết 100 ca
const hasShots = fs.existsSync(path.join(afterDir, "shots"));
md += `\n## Chi tiết từng ca\n\n${hasShots ? "Ảnh chụp nằm trong \`before/shots\` và \`after/shots\` (tên tệp bắt đầu bằng mã ca). " : ""}JSON đầy đủ (thao tác, dữ liệu vào, từng điều kiện, lỗi console): \`before/results/NNN.json\`, \`after/results/NNN.json\`.\n\n`;
md += hasShots ? `| Mã | Luồng | Màn hình | Trước | Sau | Thực tế (sau) | Ảnh sau |\n|---|---|---|---|---|---|---|\n` : `| Mã | Luồng | Màn hình | Trước | Sau | Thực tế (sau) |\n|---|---|---|---|---|---|\n`;
for (const id of ids) {
  const b = before.get(id);
  const a = after.get(id);
  const r = a ?? b;
  const shot = [...(a?.shots ?? [])].reverse().find((f) => exists(afterDir, f)); // ảnh không commit: chỉ link khi tệp còn
  md += `| ${id} | ${r?.flow ?? ""} | ${r?.viewport ?? ""} | ${b?.status ?? "CHƯA CHẠY"} | ${a?.status ?? "CHƯA CHẠY"} | ${strip(a?.actual ?? "")} |${hasShots ? ` ${shot ? `[ảnh](${rel(afterDir, shot)})` : ""} |` : ""}\n`;
}

// Taskbar
const fp = (dir) => { const f = path.join(dir, "taskbar-fingerprint.json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const fb = fp(beforeDir);
const fa = fp(afterDir);
md += `\n## Taskbar (rail desktop 1440px và thanh điều hướng di động 390px)\n\n`;
if (fb && fa) {
  const diffs = [];
  for (const k of Object.keys(fb)) {
    const x = fb[k] ?? [];
    const y = fa[k] ?? [];
    if (x.length !== y.length) diffs.push(`${k}: số phần tử ${x.length} → ${y.length}`);
    for (let i = 0; i < Math.min(x.length, y.length); i++)
      for (const prop of Object.keys(x[i])) if (JSON.stringify(x[i][prop]) !== JSON.stringify(y[i][prop])) diffs.push(`${k} #${i} (${x[i].label || x[i].tag}) ${prop}: ${JSON.stringify(x[i][prop])} → ${JSON.stringify(y[i][prop])}`);
  }
  md += diffs.length ? `**Có ${diffs.length} khác biệt:**\n\n${diffs.slice(0, 60).map((d) => `- ${strip(d)}`).join("\n")}\n` : `**Không khác biệt:** vị trí, kích thước, màu nền, gradient, màu chữ, viền, bo góc, cỡ chữ, bóng đổ và thời lượng chuyển động của mọi phần tử trong taskbar giống hệt trước khi sửa (${Object.values(fa).reduce((n, l) => n + (l?.length ?? 0), 0)} phần tử được đo).\n`;
} else md += `Chưa có đủ dữ liệu trước/sau.\n`;
if (["before", "after"].every((d) => exists(d === "before" ? beforeDir : afterDir, "screens/taskbar-1440.png"))) md += `\nẢnh: [trước 1440](${rel(beforeDir, "screens/taskbar-1440.png")}) · [sau 1440](${rel(afterDir, "screens/taskbar-1440.png")}) · [trước 390](${rel(beforeDir, "screens/taskbar-390.png")}) · [sau 390](${rel(afterDir, "screens/taskbar-390.png")})\n`;

// Ảnh màn hình chính
const screens = fs.existsSync(path.join(afterDir, "screens")) ? fs.readdirSync(path.join(afterDir, "screens")).filter((f) => !f.startsWith("taskbar")).sort() : [];
if (screens.length) md += `\n## Ảnh trước/sau các màn hình chính (tài khoản demo)\n\n| Màn hình | Trước | Sau |\n|---|---|---|\n`;
for (const f of screens) md += `| ${f.replace(".png", "")} | [trước](${rel(beforeDir, "screens/" + f)}) | [sau](${rel(afterDir, "screens/" + f)}) |\n`;

// Kiểm tra bàn giao bổ sung (tests/qa100/handover.spec.ts)
const hdir = path.join(afterDir, "handover");
const hand = fs.existsSync(hdir) ? fs.readdirSync(hdir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(hdir, f), "utf8"))) : [];
if (hand.length) {
  md += `\n## Kiểm tra bàn giao bổ sung (đăng xuất, hai tài khoản, lỗi mạng, zoom 200%)\n\n| Kiểm tra | Kết quả | Ghi chú |\n|---|---|---|\n`;
  for (const h of hand.sort((a, b) => a.name.localeCompare(b.name))) md += `| ${strip(h.name)} | ${h.status} | ${strip(h.detail ?? "")} |\n`;
  md += `\nẢnh: \`after/handover/*.png\`.\n`;
}

fs.writeFileSync(path.join(root, "KET-QUA-100-CA.md"), md);
// Không ghi results.json gộp: trùng với JSON từng ca trong before/results và after/results.
console.log(`Trước: ${JSON.stringify(cb)}  Sau: ${JSON.stringify(ca)}  → ${path.join(root, "KET-QUA-100-CA.md")}`);
