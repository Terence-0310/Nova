import { spawnSync } from "node:child_process";
import { expect, test } from "@playwright/test";

// Hồi quy: nhiều lượt duyệt câu tri thức cùng lúc. Mỗi lượt duyệt chạy đồng bộ quiz toàn bộ (knowledge/lib/quiz-sync.ts).
// Trước khi khóa tuần tự (pg_advisory_xact_lock 7204), hai lần đồng bộ song song cùng tạo một câu → P2002 (API trả 500),
// hoặc lần đồng bộ đọc dữ liệu cũ ẩn mất câu vừa xuất bản / để sót câu vừa gỡ.
// Gọi thẳng applyReview-tương-đương vào DB nova_e2e (scripts/e2e-kb-sync-race.ts), không qua `next dev`, để kết quả chỉ phụ
// thuộc vào logic đồng bộ. Dùng nhóm Q-SQLJOIN (KU-SQL-JOIN-001 → bài where-orderby-join), không trùng test khác.

const KB = ["Q-SQLJOIN-0001", "Q-SQLJOIN-0002", "Q-SQLJOIN-0003"];

test("duyệt và gỡ xuất bản đồng thời nhiều câu tri thức: không lỗi trùng khóa, không mất câu", () => {
  test.setTimeout(120_000);
  const r = spawnSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/e2e-kb-sync-race.ts", "8", ...KB], { encoding: "utf8" });
  const out = r.stdout.trim().split("\n").pop() ?? "";
  expect(r.status, `${out}\n${r.stderr.slice(-2000)}`).toBe(0);
  expect(JSON.parse(out)).toMatchObject({ ok: true, rounds: 8, failures: [] });
});
