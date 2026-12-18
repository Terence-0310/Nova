import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Browser } from "@playwright/test";

// Duyệt hàng loạt theo biên bản kiểm chứng AI: chỉ admin, phải xác nhận, chỉ mục có hash nội dung trùng biên bản.
// Server E2E đọc biên bản ở KB_AI_VERIFICATION_FILE (scripts/e2e-server.mjs) — test ghi một biên bản phạm vi nhỏ
// lấy hash từ biên bản thật, để không đụng các mục mà spec khác dùng.

const PW = "matkhau123";
const FILE = path.join(os.tmpdir(), "nova-e2e-ai-verification.json");
const REAL = JSON.parse(fs.readFileSync("knowledge/reports/ai-verification.json", "utf8")) as {
  records: { type: string; id: string; content_hash: string }[];
};
const hashOf = (type: string, id: string) => REAL.records.find((r) => r.type === type && r.id === id)!.content_hash;

function e2eSql(sql: string) {
  return execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGCLIENTENCODING: "UTF8" } }).trim();
}

async function newUser(browser: Browser, baseURL: string | undefined, tag: string) {
  const ctx = await browser.newContext({ baseURL });
  const email = `e2e-kbb-${tag}-${Date.now()}@nova.test`;
  const ip = `10.89.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const r = await ctx.request.post("/api/auth/register", { data: { name: tag, email, password: PW }, headers: { "x-forwarded-for": ip } });
  expect(r.status()).toBe(201);
  expect((await ctx.request.post("/api/onboarding", { data: { name: tag } })).ok()).toBe(true);
  const id = Number(e2eSql(`SELECT id FROM "User" WHERE email = '${email}'`));
  return { id, ctx, request: ctx.request };
}

const status = (table: string, col: string, id: string) => e2eSql(`SELECT "reviewStatus" FROM "${table}" WHERE "${col}" = '${id}'`);

test("duyệt hàng loạt: chỉ admin, phải xác nhận, chỉ mục trùng hash biên bản; xuất bản đưa câu vào quiz", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  // Biên bản: 1 câu hỏi + 1 bài tập đúng hash, 1 câu hỏi sai hash (giả lập nội dung đã sửa sau khi kiểm chứng)
  fs.writeFileSync(FILE, JSON.stringify({
    reviewer_type: "AI_AGENT", report: "docs/knowledge/15-ai-verification-report.md", verified_at: new Date().toISOString(), dataset_version: "e2e",
    records: [
      { type: "ASSESSMENT", id: "Q-SQLIDX-0003", content_hash: hashOf("ASSESSMENT", "Q-SQLIDX-0003") },
      { type: "EXERCISE", id: "EX-SQLIDX-001", content_hash: hashOf("EXERCISE", "EX-SQLIDX-001") },
      { type: "ASSESSMENT", id: "Q-SQLIDX-0006", content_hash: "0".repeat(64) },
    ],
  }));

  const learner = await newUser(browser, baseURL, "learner");
  expect((await learner.request.post("/api/admin/knowledge/bulk-review", { data: { decision: "APPROVED", confirm: true } })).status()).toBe(403);

  const admin = await newUser(browser, baseURL, "admin");
  // Quản trị viên phải bật 2FA mới dùng được quyền quản trị (luồng bật 2FA thật: tests/e2e/mfa.spec.ts)
  e2eSql(`UPDATE "User" SET role = 'ADMIN', "totpEnabledAt" = now() WHERE id = ${admin.id}`);
  expect((await admin.request.post("/api/admin/knowledge/bulk-review", { data: { decision: "APPROVED" } })).status()).toBe(400);

  // Giao diện: thẻ duyệt hàng loạt, nút khóa tới khi tick xác nhận
  const page = await admin.ctx.newPage();
  await page.goto("/admin/knowledge");
  const card = page.getByTestId("bulk-review");
  await expect(card).toContainText("Đã kiểm chứng, đang chờ duyệt: 2");
  await expect(card).toContainText("không phải duyệt chuyên môn của con người");
  const approve = card.getByRole("button", { name: /Phê duyệt 2 mục/ });
  await expect(approve).toBeDisabled();
  await card.getByRole("checkbox").check();
  page.once("dialog", (d) => d.accept());
  await approve.click();
  await expect(page.getByText("Đã phê duyệt 2 mục")).toBeVisible();
  // router.refresh() làm dev server biên dịch lại; chờ xong để request API kế tiếp không gặp manifest đang ghi dở
  await expect(card).toContainText("Đã duyệt, chờ xuất bản: 2");
  await page.waitForLoadState("networkidle");

  expect(status("KnowledgeAssessment", "questionId", "Q-SQLIDX-0003")).toBe("APPROVED");
  expect(status("KnowledgeExercise", "exerciseId", "EX-SQLIDX-001")).toBe("APPROVED");
  expect(status("KnowledgeAssessment", "questionId", "Q-SQLIDX-0006")).toBe("PENDING_REVIEW"); // hash khác → không được duyệt
  const note = e2eSql(`SELECT note FROM "KnowledgeReview" WHERE "recordId" = 'Q-SQLIDX-0003' AND "reviewerId" = ${admin.id}`);
  expect(note).toContain("Duyệt hàng loạt theo biên bản kiểm chứng AI");

  // Hết mục để duyệt → 409; xuất bản → câu vào quiz bài chi-muc-index dưới dạng câu kiểm chứng
  expect((await admin.request.post("/api/admin/knowledge/bulk-review", { data: { decision: "APPROVED", confirm: true } })).status()).toBe(409);
  const pub = await admin.request.post("/api/admin/knowledge/bulk-review", { data: { decision: "PUBLISHED", confirm: true } });
  expect(pub.status()).toBe(200);
  expect((await pub.json()).count).toBe(2);
  expect(status("KnowledgeAssessment", "questionId", "Q-SQLIDX-0003")).toBe("PUBLISHED");
  expect(e2eSql(`SELECT l.slug FROM "QuizQuestion" qq JOIN "Quiz" q ON q.id = qq."quizId" JOIN "Lesson" l ON l.id = q."lessonId" WHERE qq.key = 'kb:Q-SQLIDX-0003' AND qq."retiredAt" IS NULL`)).toBe("chi-muc-index");
});
