import { execFileSync, execSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Browser } from "@playwright/test";

// Phương án B (docs/knowledge/14-quiz-publishing-proposal.md): câu hỏi tri thức đã xuất bản hiện thành
// "Câu hỏi kiểm chứng", KHÔNG tính vào điểm bài / "Đã vững", gỡ xuất bản thì ẩn nhưng không xóa dữ liệu học.
// Chạy trên DB nova_e2e (scripts/e2e-server.mjs đã nạp dataset tri thức bằng kb:import).

const PW = "matkhau123";
const LESSON = "truy-van-con-cte";
// Ba câu tri thức gắn với KU-SQL-SUBQ-001/002 → bài truy-van-con-cte. Đáp án đúng của cả ba là lựa chọn 0.
const KB = ["Q-SQLSUBQ-0001", "Q-SQLSUBQ-0002", "Q-SQLSUBQ-0007"];

function e2eSql(sql: string) {
  return execFileSync(process.execPath, ["scripts/e2e-sql.mjs", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGCLIENTENCODING: "UTF8" } }).trim();
}

async function newUser(browser: Browser, baseURL: string | undefined, tag: string) {
  const ctx = await browser.newContext({ baseURL });
  const email = `e2e-kbq-${tag}-${Date.now()}@nova.test`;
  const ip = `10.88.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const r = await ctx.request.post("/api/auth/register", { data: { name: tag, email, password: PW }, headers: { "x-forwarded-for": ip } });
  expect(r.status()).toBe(201);
  expect((await ctx.request.post("/api/onboarding", { data: { name: tag } })).ok()).toBe(true);
  const id = Number(e2eSql(`SELECT id FROM "User" WHERE email = '${email}'`));
  return { id, ctx, request: ctx.request };
}

async function review(A: APIRequestContext, id: string, decision: string) {
  const r = await A.post("/api/admin/knowledge/review", { data: { recordType: "ASSESSMENT", recordId: id, decision, note: "e2e" } });
  expect(r.status(), `${id} ${decision}`).toBe(200);
}

test("câu hỏi kiểm chứng: xuất bản → luyện tập riêng, không tính vào Đã vững, gỡ thì ẩn nhưng giữ lỗi sai, seed lại không xóa", async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  const admin = await newUser(browser, baseURL, "admin");
  // Quản trị viên phải bật 2FA mới dùng được quyền quản trị (luồng bật 2FA thật: tests/e2e/mfa.spec.ts)
  e2eSql(`UPDATE "User" SET role = 'ADMIN', "totpEnabledAt" = now() WHERE id = ${admin.id}`);
  const learner = await newUser(browser, baseURL, "learner");
  const L = learner.request;

  const quizId = Number(e2eSql(`SELECT q.id FROM "Quiz" q JOIN "Lesson" l ON l.id = q."lessonId" WHERE l.slug = '${LESSON}'`));
  const lessonId = Number(e2eSql(`SELECT id FROM "Lesson" WHERE slug = '${LESSON}'`));
  const lessonCount = Number(e2eSql(`SELECT count(*) FROM "QuizQuestion" WHERE "quizId" = ${quizId} AND source = 'LESSON'`));
  expect(lessonCount).toBe(11);

  // Chưa xuất bản: không có câu kiểm chứng nào; chỉ PUBLISHED mới vào quiz (APPROVED thì chưa)
  expect((await L.post("/api/quiz/submit", { data: { quizId, mode: "KNOWLEDGE_PRACTICE", answers: [{ questionId: 1, given: "0" }] } })).status()).toBe(404);
  for (const id of KB) await review(admin.request, id, "APPROVED");
  expect(e2eSql(`SELECT count(*) FROM "QuizQuestion" WHERE "quizId" = ${quizId} AND source = 'KNOWLEDGE' AND "retiredAt" IS NULL`)).toBe("0");
  for (const id of KB) await review(admin.request, id, "PUBLISHED");
  const kbRows = e2eSql(`SELECT id FROM "QuizQuestion" WHERE "quizId" = ${quizId} AND source = 'KNOWLEDGE' AND "retiredAt" IS NULL ORDER BY "order"`).split("\n").map(Number);
  expect(kbRows).toHaveLength(3);

  // Làm sai cả 3 câu kiểm chứng → 3 lỗi sai chưa khắc phục, nhưng KHÔNG đụng điểm bài
  const kb = await (await L.post("/api/quiz/submit", { data: { quizId, mode: "KNOWLEDGE_PRACTICE", answers: kbRows.map((questionId) => ({ questionId, given: "1" })) } })).json();
  expect(kb).toMatchObject({ total: 3, correctCount: 0, lesson: null });
  expect(e2eSql(`SELECT count(*) FROM "MistakeRecord" WHERE "userId" = ${learner.id} AND resolved = false`)).toBe("3");
  expect(e2eSql(`SELECT count(*) FROM "LessonProgress" WHERE "userId" = ${learner.id} AND "lessonId" = ${lessonId}`)).toBe("0");

  // Quiz bài học chỉ chấm 11 câu viết tay. Trả lời đúng hết → PASSED dù còn 3 lỗi sai ở câu kiểm chứng
  // (nếu lỗi kiểm chứng bị tính, ≥ 3 lỗi chưa khắc phục sẽ làm bài thành NEEDS_REVIEW).
  const lessonQs = e2eSql(`SELECT id || '|' || type || '|' || answer FROM "QuizQuestion" WHERE "quizId" = ${quizId} AND source = 'LESSON' ORDER BY "order"`).split("\n");
  const answers = lessonQs.map((row) => {
    const [id, type, ...rest] = row.split("|");
    const answer = rest.join("|");
    return { questionId: Number(id), given: type === "FILL_BLANK" ? (JSON.parse(answer) as string[])[0] : answer };
  });
  const lr = await (await L.post("/api/quiz/submit", { data: { quizId, mode: "LESSON", answers } })).json();
  expect(lr).toMatchObject({ total: lessonCount, correctCount: lessonCount, score: 100 });
  expect(lr.lesson.status).toBe("PASSED");

  // Giao diện: mục "Câu hỏi kiểm chứng" nằm ở bước Kiểm tra, ghi rõ không tính vào Đã vững
  const page = await learner.ctx.newPage();
  await page.goto(`/lessons/${LESSON}`);
  await expect(page.getByRole("heading", { name: /Câu hỏi kiểm chứng/ })).toBeVisible();
  await expect(page.getByText(/không tính vào điểm bài và trạng thái “Đã vững”/).first()).toBeVisible();

  // Gỡ xuất bản 1 câu → câu bị ẩn (retiredAt), lỗi sai của học viên vẫn còn trong DB nhưng không hiện ra
  await review(admin.request, "Q-SQLSUBQ-0007", "UNPUBLISHED");
  const gone = e2eSql(`SELECT id FROM "QuizQuestion" WHERE "kbQuestionId" = 'Q-SQLSUBQ-0007'`);
  expect(e2eSql(`SELECT "retiredAt" IS NOT NULL FROM "QuizQuestion" WHERE id = ${gone}`)).toBe("t");
  expect(e2eSql(`SELECT count(*) FROM "MistakeRecord" WHERE "userId" = ${learner.id} AND "questionId" = ${gone}`)).toBe("1");
  expect(e2eSql(`SELECT count(*) FROM "AttemptAnswer" WHERE "questionId" = ${gone}`)).toBe("1");
  const after = await (await L.post("/api/quiz/submit", { data: { quizId, mode: "KNOWLEDGE_PRACTICE", answers: kbRows.map((questionId) => ({ questionId, given: "0" })) } })).json();
  expect(after).toMatchObject({ total: 2, correctCount: 2 });
  // Ôn lỗi sai không chấm câu đã ẩn
  expect((await L.post("/api/quiz/submit", { data: { mode: "MISTAKE_REVIEW", answers: [{ questionId: Number(gone), given: "0" }] } })).status()).toBe(404);

  // Chạy lại seed (cập nhật nội dung) → câu tri thức không bị xóa, dữ liệu học còn nguyên
  execSync("node scripts/e2e-seed.mjs", { stdio: "ignore" });
  expect(e2eSql(`SELECT count(*) FROM "QuizQuestion" WHERE "quizId" = ${quizId} AND source = 'KNOWLEDGE'`)).toBe("3");
  expect(e2eSql(`SELECT count(*) FROM "MistakeRecord" WHERE "userId" = ${learner.id}`)).toBe("3");
  expect(e2eSql(`SELECT count(*) FROM "QuizQuestion" WHERE "quizId" = ${quizId} AND source = 'LESSON'`)).toBe(String(lessonCount));

  await learner.ctx.close();
  await admin.ctx.close();
});
