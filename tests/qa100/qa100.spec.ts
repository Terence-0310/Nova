import { expect, test, type Page } from "@playwright/test";
import { Case, correctGiven, newUser, quizOf, settle, sql, vnDay, xpOf, type QuestionRow } from "./harness";

/**
 * 100 ca theo mục 5 của tài liệu yêu cầu: 10 luồng × 10 kích thước, mỗi ca một tài khoản QA mới trên DB nova_e2e.
 * Mỗi ca thực hiện hành động thật trên trình duyệt, kiểm tra kết quả (kể cả sau khi tải lại) và lưu ảnh + JSON.
 * Kiểm tra "mềm": một điều kiện lỗi không dừng ca, để thu đủ bằng chứng cho các điều kiện còn lại.
 */

const FIRST = "chuong-trinh-la-gi";
const SECOND = "bien-va-kieu-du-lieu";

async function waitSection(page: Page) {
  return page.waitForResponse((r) => r.url().includes("/progress") && r.request().method() === "POST" && (r.request().postData() ?? "").includes('"section"'));
}

/** Trả lời quiz trên giao diện: `correct[i]` = true thì chọn đáp án đúng. */
async function answerQuiz(page: Page, qs: QuestionRow[], correct: boolean[]) {
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    await page.getByRole("button", { name: `Câu ${i + 1}`, exact: true }).click();
    if (q.type === "FILL_BLANK") {
      await page.getByLabel("Câu trả lời").fill(correct[i] ? correctGiven(q) : "khong biet");
    } else {
      const right = Number(q.answer);
      const pick = correct[i] ? right : (right + 1) % q.options.length;
      await page.locator("button[aria-pressed]").filter({ hasText: q.options[pick] }).first().click();
    }
  }
}

const flows: ((c: Case) => Promise<void>)[] = [
  // 001–010 Bắt đầu từ số 0
  async (c) => {
    const { page } = c;
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.18.200.${c.n}` });
    c.email = `qa100-${c.id}-${Date.now().toString(36)}@nova.test`;
    c.input = { account: "tài khoản mới đăng ký qua giao diện", goal: "Lấy lại nền tảng lập trình", level: "Gần như bắt đầu từ số 0" };
    c.step("Mở /register, nhập tên, email, mật khẩu, bấm Tạo tài khoản");
    await page.goto("/register");
    await settle(page);
    await page.getByLabel("Tên hiển thị").fill(`SV ${c.id}`);
    await page.getByLabel("Email").fill(c.email);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("matkhau123");
    await page.getByRole("button", { name: "Tạo tài khoản" }).click();
    await c.check("Đăng ký xong chuyển tới thiết lập", () => expect(page).toHaveURL(/\/onboarding/));
    await settle(page);
    await c.noOverflow("thiết lập");
    await c.shot("onboarding");
    c.step("Thiết lập: tên → mục tiêu “Lấy lại nền tảng lập trình” → giữ mức “bắt đầu từ số 0” → các bước còn lại → Vào học ngay");
    await page.getByRole("button", { name: /Bắt đầu thiết lập/ }).click();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByRole("button", { name: /Lấy lại nền tảng/ }).click();
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Tiếp tục" }).click();
    await c.check("Thấy lộ trình đề xuất", () => expect(page.getByText(/Lộ trình đề xuất cho/)).toBeVisible());
    await page.getByRole("button", { name: /Vào học ngay/ }).click();
    await c.check("Vào Tổng quan", () => expect(page).toHaveURL(/\/$/));
    await settle(page);
    await c.noOverflow("Tổng quan");
    await c.shot("dashboard");
    c.step("Bấm Bắt đầu học trên Tổng quan");
    await page.getByRole("link", { name: /Bắt đầu học/ }).first().click();
    await c.check("Mở đúng bài đầu “Chương trình là gì?”", () => expect(page).toHaveURL(new RegExp(`/lessons/${FIRST}`)));
    await c.check("Bài mở ở bước 1/8", () => expect(page.getByText(/Bước 1\/8/)).toBeVisible());
    await c.noOverflow("bài học");
    await c.shot("lesson");
    c.step("Đối chiếu lộ trình Nền tảng trong DB: không có bài trùng slug hay trùng tên");
    await c.check("Lộ trình không có bài trùng", async () => {
      const dup = sql(`select count(*) - count(distinct l.slug) + count(*) - count(distinct lower(l.title)) from "Lesson" l join "Chapter" ch on ch.id = l."chapterId" join "Module" m on m.id = ch."moduleId" where m.track = 'FOUNDATION'`);
      expect(Number(dup)).toBe(0);
    });
  },

  // 011–020 Học trong 5 phút
  async (c) => {
    const { page } = c;
    await newUser(c);
    c.step("Tổng quan → bấm “5 phút” (phiên ngắn)");
    await page.goto("/");
    await settle(page);
    const quick = page.getByRole("link", { name: /5 phút/ }).first();
    await c.check("Có lối vào phiên ngắn trên Tổng quan", () => expect(quick).toBeVisible());
    if (await quick.isVisible().catch(() => false)) await quick.click();
    else await page.goto("/resume");
    await c.check("Phiên ngắn mở đúng bài đang học", () => expect(page).toHaveURL(new RegExp(`/lessons/${FIRST}`)));
    await settle(page);
    c.step("Học 1 bước: Hiểu rồi, tiếp tục");
    const saved = waitSection(page);
    await page.getByRole("button", { name: /Hiểu rồi, tiếp tục/ }).click();
    await c.check("Bước được lưu (POST progress 200)", async () => expect((await saved).ok()).toBe(true));
    await c.check("Đang ở bước 2/8", () => expect(page.getByText(/Bước 2\/8/)).toBeVisible());
    const xp1 = await xpOf(page);
    c.input.xpAfterStep = xp1;
    c.step("Dừng: tải lại trang");
    await page.reload();
    await settle(page);
    await c.check("Tải lại vẫn ở bước 2/8", () => expect(page.getByText(/Bước 2\/8/)).toBeVisible());
    await c.noOverflow("bài học");
    await c.shot("lesson-after-reload");
    c.step("Lùi một bước rồi đi lại bước đã học");
    await page.getByRole("button", { name: /Quay lại/ }).click();
    const again = waitSection(page);
    await page.getByRole("button", { name: /Hiểu rồi, tiếp tục/ }).click();
    await again.catch(() => undefined);
    await page.reload();
    await settle(page);
    const xp2 = await xpOf(page);
    c.input.xpAfterRepeat = xp2;
    await c.check(`XP không cộng trùng (${xp1} → ${xp2})`, async () => expect(xp2).toBe(xp1));
    c.step("Quay lại Tổng quan: bài đang học hiện đúng bước và %");
    await page.goto("/");
    await settle(page);
    await c.check("Tổng quan ghi “Đang ở bước Để làm gì · đã xong 13%”", () => expect(page.getByTestId("dash-hero")).toContainText(/đã xong 13%/));
    await c.check("Nút Tiếp tục học mở đúng bước 2/8", async () => {
      await page.getByRole("link", { name: /Tiếp tục học/ }).first().click();
      await expect(page.getByText(/Bước 2\/8/)).toBeVisible();
    });
    await c.shot("resume");
  },

  // 021–030 Vừa học vừa làm
  async (c) => {
    const { page } = c;
    await newUser(c);
    const day = vnDay(1);
    const title = `Học nhóm SQL ${c.id}`;
    c.input = { ...c.input, title, kind: "Học tập", day, start: "19:05", end: "19:50" };
    c.step("Tổng quan → Thêm việc");
    await page.goto("/");
    await settle(page);
    await page.getByRole("link", { name: /Thêm việc/ }).first().click();
    await c.check("Mở form Công việc mới", () => expect(page.getByRole("dialog", { name: "Công việc mới" })).toBeVisible());
    await settle(page);
    await c.shot("editor");
    c.step(`Nhập “${title}”, loại Học tập, ngày ${day}, 19:05–19:50, Lưu`);
    await page.locator("#pt-title").fill(title);
    await page.getByRole("radio", { name: "Học tập" }).click();
    await page.locator("#pt-day").fill(day);
    await page.locator("#pt-start").fill("19:05");
    await page.locator("#pt-start").press("Tab");
    await page.locator("#pt-end").fill("19:50");
    await page.locator("#pt-end").press("Tab");
    await c.check("Thời lượng hiện ngay 45 phút", () => expect(page.getByTestId("range-hint").first()).toContainText("45 phút"));
    await c.noOverflow("form công việc");
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await c.check("Lưu thành công, form đóng", () => expect(page.getByRole("dialog")).toHaveCount(0));
    c.step(`Mở lại lịch ngày ${day} sau khi tải lại, mở việc vừa tạo`);
    await page.goto(`/planner?view=day&day=${day}`);
    await settle(page);
    const item = page.getByRole("button", { name: new RegExp(title) }).first();
    await c.check("Việc hiện trên lịch ngày", () => expect(item).toBeVisible());
    await c.shot("planner-day");
    if (await item.isVisible().catch(() => false)) {
      await item.click();
      await c.check("Đúng loại Học tập", () => expect(page.getByRole("radio", { name: "Học tập" })).toHaveAttribute("aria-checked", "true"));
      await c.check("Đúng ngày", () => expect(page.locator("#pt-day")).toHaveValue(day));
      await c.check("Đúng giờ bắt đầu 19:05", () => expect(page.locator("#pt-start")).toHaveValue("19:05"));
      await c.check("Đúng giờ kết thúc 19:50", () => expect(page.locator("#pt-end")).toHaveValue("19:50"));
    }
    await c.check("Dữ liệu máy chủ đúng (UTC 12:05–12:50)", async () => {
      const t = ((await (await page.request.get("/api/planner/tasks")).json()).tasks as { title: string; kind: string; scheduledStart: string; scheduledEnd: string }[]).find((x) => x.title === title);
      expect([t?.kind, t?.scheduledStart, t?.scheduledEnd]).toEqual(["STUDY", `${day}T12:05:00.000Z`, `${day}T12:50:00.000Z`]);
    });
  },

  // 031–040 Ôn thi
  async (c) => {
    const { page } = c;
    await newUser(c);
    c.input = { ...c.input, query: "programming", filter: "Chưa bắt đầu" };
    c.step("Mở Khóa học, gõ “programming”, lọc Chưa bắt đầu");
    await page.goto("/modules");
    await settle(page);
    const search = page.getByRole("searchbox", { name: "Tìm khóa học" });
    await search.fill("programming");
    await page.getByRole("button", { name: "Chưa bắt đầu" }).click();
    const card = page.locator('article[data-course="programming-fundamentals"]');
    await c.check("Thấy khóa Programming Fundamentals", () => expect(card).toBeVisible());
    await c.noOverflow("Khóa học");
    await c.shot("catalog-filtered");
    c.step("Tìm không dấu theo tên bài: “bien va kieu”");
    await search.fill("bien va kieu");
    await c.check("Tìm theo tên bài, không dấu, vẫn ra khóa chứa bài “Biến và kiểu dữ liệu”", () => expect(card).toBeVisible());
    await search.fill("programming");
    c.step("Mở khóa → mở bài đầu → quay về danh sách bằng nút “Tất cả khóa học”");
    await card.getByRole("link").first().click();
    await c.check("Vào trang khóa", () => expect(page).toHaveURL(/\/modules\/programming-fundamentals/));
    await settle(page);
    await page.locator(`a[href="/lessons/${FIRST}"]`).first().click();
    await c.check("Mở được bài", () => expect(page).toHaveURL(new RegExp(`/lessons/${FIRST}`)));
    await page.goBack();
    await settle(page);
    await page.getByRole("link", { name: /Tất cả khóa học/ }).click();
    await settle(page);
    await c.check("Quay lại vẫn giữ từ khóa", () => expect(page.getByRole("searchbox", { name: "Tìm khóa học" })).toHaveValue("programming"));
    await c.check("Quay lại vẫn giữ bộ lọc Chưa bắt đầu", () => expect(page.getByRole("button", { name: "Chưa bắt đầu" })).toHaveAttribute("aria-pressed", "true"));
    await c.shot("catalog-back");
    c.step("Gõ từ khóa không có kết quả");
    await page.getByRole("searchbox", { name: "Tìm khóa học" }).fill("zzqx khong ton tai");
    await c.check("Trạng thái trống nêu lý do (từ khóa/bộ lọc đang dùng)", () => expect(page.getByText(/zzqx khong ton tai/).first()).toBeVisible());
  },

  // 041–050 Xem hành trình
  async (c) => {
    const { page } = c;
    await newUser(c);
    const vh = c.viewport[1];
    c.step("Mở Hành trình, tìm “Biến và kiểu dữ liệu” và điều kiện mở khóa");
    await page.goto("/roadmap");
    await settle(page);
    const target = page.locator("section, article, li, div").filter({ hasText: "Biến và kiểu dữ liệu" }).filter({ hasText: /Chương trình là gì/ }).filter({ hasText: /(học trước|qua bài|mở khóa|điều kiện)/i }).last();
    await c.check("Thấy “Biến và kiểu dữ liệu” kèm điều kiện: qua bài “Chương trình là gì?”", () => expect(target).toBeVisible());
    await c.check("Bài hiện tại và bài tiếp theo nằm trong màn hình đầu", async () => {
      const box = await page.getByText("Biến và kiểu dữ liệu").first().boundingBox();
      expect(box, "không tìm thấy").not.toBeNull();
      expect(box!.y).toBeLessThan(vh);
    });
    await c.noOverflow("Hành trình");
    await c.shot("journey-before");
    c.step("Qua bài “Chương trình là gì?” (nộp quiz đúng 5/5 qua API)");
    const { quizId, questions } = quizOf(FIRST);
    await page.request.post(`/api/lessons/${Number(sql(`select id from "Lesson" where slug='${FIRST}'`))}/progress`, { data: { action: "visit" } });
    const sub = await page.request.post("/api/quiz/submit", { data: { quizId, mode: "LESSON", answers: questions.map((q) => ({ questionId: q.id, given: correctGiven(q) })), durationSec: 120 } });
    await c.check("Nộp quiz đạt", async () => expect((await sub.json()).score).toBe(100));
    await page.reload();
    await settle(page);
    const after = page.locator("section, article, li, div").filter({ hasText: "Biến và kiểu dữ liệu" }).filter({ hasText: /(đã đủ điều kiện|đã mở|sẵn sàng|bài hiện tại|đang học)/i }).last();
    await c.check("Sau khi qua bài: “Biến và kiểu dữ liệu” được nêu là đã đủ điều kiện", () => expect(after).toBeVisible());
    await c.shot("journey-after");
  },

  // 051–060 Học và thi lại
  async (c) => {
    const { page } = c;
    await newUser(c);
    c.step("Mở bài đầu, làm phần Thử sức: chọn sai rồi chọn đúng");
    await page.goto(`/lessons/${FIRST}`);
    await settle(page);
    // Thử sức nằm ở bước “Cách làm” (bước 3): Để làm gì → Là gì → Cách làm
    for (let i = 0; i < 2; i++) {
      const s = waitSection(page);
      await page.getByRole("button", { name: /Hiểu rồi, tiếp tục/ }).click();
      await s.catch(() => undefined);
    }
    const tryIt = page.getByTestId("try-it");
    const hasTry = await c.check("Bài có mục Thử sức", () => expect(tryIt).toBeVisible({ timeout: 5000 }));
    if (hasTry) {
      const xp0 = await xpOf(page);
      await tryIt.locator("button[data-correct=false]").first().click();
      await c.check("Chọn sai: có phản hồi riêng cho lựa chọn đó", () => expect(tryIt.getByRole("status")).toContainText(/Chưa đúng/));
      await tryIt.locator("button[data-correct=true]").first().click();
      await c.check("Chọn đúng: báo đúng", () => expect(tryIt.getByRole("status")).toContainText(/Đúng/));
      await c.check("Thử sức không cộng XP", async () => expect(await xpOf(page)).toBe(xp0));
      await c.shot("try-it");
    }
    const { questions } = quizOf(FIRST);
    c.step("Làm quiz lần 1: chỉ câu 1 đúng → 1/5");
    await page.goto(`/quiz/${FIRST}`);
    await settle(page);
    await answerQuiz(page, questions, [true, false, false, false, false]);
    await page.getByRole("button", { name: /Nộp bài/ }).click();
    await c.check("Kết quả 1/5", () => expect(page.getByText(/1\/5 câu đúng/)).toBeVisible());
    await c.check("Khi chữa bài có hiện lại đoạn code của câu có code", async () => {
      const withCode = questions.findIndex((q) => q.code);
      expect(await page.locator("pre").filter({ hasText: questions[withCode].code!.split("\n")[0] }).count()).toBeGreaterThan(0);
    });
    await c.check("Lời nhắn không nhắc “HOW”", async () => expect(await page.locator("main").innerText()).not.toMatch(/\bHOW\b/));
    await c.noOverflow("kết quả quiz");
    await c.shot("quiz-1of5", true);
    c.step("Làm lại: đúng cả 5 câu → 5/5");
    await page.getByRole("button", { name: /Làm lại/ }).click();
    await answerQuiz(page, questions, [true, true, true, true, true]);
    await page.getByRole("button", { name: /Nộp bài/ }).click();
    await c.check("Kết quả 5/5", () => expect(page.getByText(/5\/5 câu đúng/)).toBeVisible());
    await c.shot("quiz-5of5");
    c.step("Mở Sổ lỗi sai");
    await page.goto("/mistakes?show=resolved");
    await settle(page);
    await c.check("Có 4 câu đã khắc phục", () => expect(page.getByRole("link", { name: /Đã khắc phục\s*\(4\)/ })).toBeVisible());
    await page.goto("/mistakes");
    await settle(page);
    await c.check("Tab Cần ôn không báo “trống” như chưa từng sai mà nêu 4 câu đã sửa", () => expect(page.getByText(/khắc phục cả 4|đã sửa 4|4 câu đã khắc phục/i).first()).toBeVisible());
    await c.shot("mistakes");
    await c.check("Tiến độ: bài ở trạng thái Đã qua/Đã vững", async () => expect(sql(`select lp.status from "LessonProgress" lp join "User" u on u.id = lp."userId" join "Lesson" l on l.id = lp."lessonId" where u.email = '${c.email}' and l.slug = '${FIRST}'`)).toMatch(/PASSED|MASTERED/));
    await c.check("XP qua bài được ghi đúng một lần", async () => expect(Number(sql(`select count(*) from "RewardEvent" r join "User" u on u.id = r."userId" where u.email = '${c.email}' and r.kind = 'LESSON_PASSED'`))).toBe(1));
    c.step("Học tiếp từ Tổng quan");
    await page.goto("/");
    await settle(page);
    await page.getByRole("link", { name: /(Tiếp tục|Bắt đầu) học/ }).first().click();
    await c.check("Học tiếp mở bài “Biến và kiểu dữ liệu”", () => expect(page).toHaveURL(new RegExp(`/lessons/${SECOND}`)));
  },

  // 061–070 Ôn thẻ
  async (c) => {
    const { page } = c;
    await newUser(c);
    c.step("Tài khoản chưa có thẻ mở Ôn tập");
    await page.goto("/review");
    await settle(page);
    await c.check("Không báo “đã ôn đủ” khi chưa có thẻ nào", async () => expect(await page.locator("main").innerText()).not.toMatch(/ôn đủ/i));
    await c.check("Nêu đúng: chưa có thẻ, thẻ có khi học tới bước Thẻ nhớ", () => expect(page.getByText(/chưa có thẻ/i).first()).toBeVisible());
    await c.noOverflow("Ôn tập trống");
    await c.shot("review-empty");
    c.step("Học bài đầu tới bước Thẻ nhớ");
    await page.goto(`/lessons/${FIRST}`);
    await settle(page);
    for (let i = 0; i < 6; i++) {
      const s = waitSection(page);
      await page.getByRole("button", { name: /Hiểu rồi, tiếp tục/ }).click();
      await s.catch(() => undefined);
    }
    await c.check("Đến bước Thẻ nhớ", () => expect(page.getByText(/Bước 7\/8/)).toBeVisible());
    await page.waitForResponse((r) => r.url().includes("/api/flashcards/enroll")).catch(() => undefined);
    await c.shot("lesson-cards");
    c.step("Mở Ôn tập: có 4 thẻ đến hạn, ôn 1 thẻ (Nhớ)");
    await page.goto("/review");
    await settle(page);
    await c.check("4 thẻ đến hạn", () => expect(page.getByRole("link", { name: /Đến hạn\s*\(4\)/ })).toBeVisible());
    await page.getByRole("button", { name: /Hiện đáp án/ }).click();
    const rv = page.waitForResponse((r) => r.url().includes("/api/flashcards/review"));
    await page.getByRole("button", { name: /^Nhớ/ }).click();
    await c.check("Lưu lượt ôn", async () => expect((await rv).ok()).toBe(true));
    c.step("Tải lại");
    await page.reload();
    await settle(page);
    await c.check("Còn 3 thẻ đến hạn", () => expect(page.getByRole("link", { name: /Đến hạn\s*\(3\)/ })).toBeVisible());
    await c.check("Tách rõ: lượt ôn hôm nay 1, tổng 4 thẻ", async () => {
      const t = await page.locator("main").innerText();
      expect(t).toMatch(/Đã ôn\s*1/);
      expect(t).toMatch(/4 thẻ/);
    });
    await c.noOverflow("Ôn tập");
    await c.shot("review-after");
  },

  // 071–080 Xếp giờ học
  async (c) => {
    const { page } = c;
    await newUser(c);
    const day = vnDay(1);
    c.input = { ...c.input, day, busy: "08:00–09:00", free: "07:30–10:00" };
    c.step(`Tạo khoảng bận 08:00–09:00 ngày ${day}`);
    const busy = await page.request.post("/api/planner/tasks", { data: { title: "Lớp sáng", description: "", kind: "WORK", priority: "MEDIUM", status: "TODO", projectId: null, lessonId: null, scheduledStart: `${day}T08:00`, scheduledEnd: `${day}T09:00`, dueAt: "" } });
    expect(busy.status()).toBe(201);
    c.step("Mở lịch ngày, đặt khung rảnh 07:30–10:00, đọc gợi ý");
    await page.goto(`/planner?view=day&day=${day}`);
    await settle(page);
    for (const [label, v] of [["Rảnh từ", "07:30"], ["Rảnh đến", "10:00"]]) {
      await page.getByLabel(label).fill(v);
      await page.getByLabel(label).press("Tab");
    }
    const item = page.locator("[data-suggestion-item]").first();
    await c.check("Có gợi ý giờ học", () => expect(item).toBeVisible());
    await c.check("Gợi ý nằm trong tầm nhìn đầu trang", async () => {
      const box = await page.getByTestId("smart-planner").boundingBox();
      expect(box!.y).toBeLessThan(c.viewport[1] * 1.2);
    });
    await c.noOverflow("Lịch ngày");
    await c.shot("suggestions");
    const text = (await item.innerText().catch(() => "")) || "";
    const m = /(\d{2}):(\d{2})–(\d{2}):(\d{2})/.exec(text);
    c.input.suggestion = m?.[0];
    await c.check("Gợi ý không trùng giờ bận và có lý do", async () => {
      expect(m).not.toBeNull();
      const s = Number(m![1]) * 60 + Number(m![2]);
      const e = Number(m![3]) * 60 + Number(m![4]);
      expect(e <= 8 * 60 || s >= 9 * 60).toBe(true);
      expect(text).toMatch(/·\s*\S+/);
    });
    c.step("Bấm Thêm hai lần liên tiếp");
    const add = item.getByRole("button", { name: /Thêm/ });
    await add.dblclick().catch(() => undefined);
    await page.waitForTimeout(2500);
    await c.check("Chỉ tạo một buổi", async () => {
      const tasks = (await (await page.request.get("/api/planner/tasks")).json()).tasks as { origin: string }[];
      expect(tasks.filter((t) => t.origin === "SMART")).toHaveLength(1);
    });
    await c.check("Không hiện lỗi trùng giờ khó hiểu cho người dùng", async () => expect(await page.getByText(/Trùng giờ/).count()).toBe(0));
    await c.shot("after-add");
  },

  // 081–090 Quản lý giờ lẻ
  async (c) => {
    const { page } = c;
    await newUser(c);
    const day = vnDay(2);
    const next = vnDay(3);
    const title = `Giờ lẻ ${c.id}`;
    c.input = { ...c.input, title, day, range: "07:17–08:43", edit: `${day} 23:45 → ${next} 00:20` };
    c.step(`Lịch ngày ${day} → Thêm việc ${title} 07:17–08:43`);
    await page.goto(`/planner?view=day&day=${day}`);
    await settle(page);
    await page.getByRole("button", { name: /Thêm việc/ }).first().click();
    await page.locator("#pt-title").fill(title);
    await page.locator("#pt-day").fill(day);
    await page.locator("#pt-start").fill("07:17");
    await page.locator("#pt-start").press("Tab");
    await page.locator("#pt-end").fill("08:43");
    await page.locator("#pt-end").press("Tab");
    await c.check("Thời lượng 86 phút", () => expect(page.getByTestId("range-hint").first()).toContainText("86 phút"));
    await c.shot("editor-86");
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await c.check("Đã lưu", () => expect(page.getByRole("dialog")).toHaveCount(0));
    const api = async () => ((await (await page.request.get("/api/planner/tasks")).json()).tasks as { id: number; title: string; scheduledStart: string; scheduledEnd: string }[]).filter((t) => t.title === title);
    await c.check("Máy chủ lưu đúng 86 phút", async () => {
      const [t] = await api();
      expect((Date.parse(t.scheduledEnd) - Date.parse(t.scheduledStart)) / 60000).toBe(86);
    });
    for (const [view, label] of [["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"], ["board", "Kanban"], ["list", "Danh sách"]] as const) {
      await page.goto(`/planner?view=${view}&day=${day}`);
      await settle(page);
      await c.check(`Chế độ ${label}: thấy việc sau khi tải lại`, () => expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible());
      if (view === "week" || view === "month") await c.noOverflow(`lịch ${label}`);
    }
    await page.goto(`/planner?view=day&day=${day}`);
    await settle(page);
    await c.shot("day-view");
    c.step(`Sửa thành ${day} 23:45 → ${next} 00:20`);
    await page.getByRole("button", { name: new RegExp(title) }).first().click();
    await page.getByLabel("Nhiều ngày").check();
    await page.locator("#pt-sa").fill(day);
    await page.getByLabel("Bắt đầu – giờ").fill("23:45");
    await page.getByLabel("Bắt đầu – giờ").press("Tab");
    await page.locator("#pt-ea").fill(next);
    await page.getByLabel("Kết thúc – giờ").fill("00:20");
    await page.getByLabel("Kết thúc – giờ").press("Tab");
    await c.check("Hiện thời lượng 35 phút", () => expect(page.getByTestId("range-hint").first()).toContainText("35 phút"));
    await c.shot("editor-overnight");
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await c.check("Lưu được việc qua ngày", () => expect(page.getByRole("dialog")).toHaveCount(0));
    await c.check("Máy chủ: 23:45 → 00:20 hôm sau (giờ VN)", async () => {
      const [t] = await api();
      expect([t.scheduledStart, t.scheduledEnd]).toEqual([`${day}T16:45:00.000Z`, `${day}T17:20:00.000Z`]);
    });
    await page.goto(`/planner?view=day&day=${next}`);
    await settle(page);
    await c.check("Ngày hôm sau cũng hiện phần tiếp nối", () => expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible());
    c.step("Xóa có xác nhận");
    await page.goto(`/planner?view=list&day=${day}`);
    await settle(page);
    await page.getByRole("button", { name: title, exact: true }).first().click();
    await page.getByRole("button", { name: /Xóa/ }).first().click();
    await page.getByRole("button", { name: "Xóa", exact: true }).click();
    await c.check("Đóng form sau khi xóa", () => expect(page.getByRole("dialog")).toHaveCount(0));
    await page.reload();
    await settle(page);
    await c.check("Sau tải lại không còn việc", async () => {
      expect(await api()).toHaveLength(0);
      await expect(page.getByText(title)).toHaveCount(0);
    });
    await c.shot("after-delete");
  },

  // 091–100 Dùng Kanban
  async (c) => {
    const { page } = c;
    await newUser(c);
    const title = `Kanban ${c.id}`;
    c.input = { ...c.input, title };
    c.step("Mở Kanban trống → thêm nhanh thẻ");
    await page.goto("/planner?view=board");
    await settle(page);
    await c.check("Trạng thái trống có một hành động tạo việc rõ ràng", () => expect(page.getByLabel("Thêm nhanh việc cần làm")).toBeVisible());
    await c.shot("board-empty");
    await page.getByLabel("Thêm nhanh việc cần làm").fill(title);
    await page.getByLabel("Thêm nhanh việc cần làm").press("Enter");
    const col = (s: string) => page.getByRole("region", { name: s }).or(page.locator(`section[aria-label="${s}"]`)).first();
    await c.check("Thẻ nằm ở Cần làm", () => expect(col("Cần làm").getByText(title)).toBeVisible());
    c.step("Chuyển sang Đang làm");
    await page.getByLabel(`Trạng thái: ${title}`).selectOption({ label: "Đang làm" });
    await c.check("Thẻ ở Đang làm", () => expect(col("Đang làm").getByText(title)).toBeVisible());
    c.step("Chuyển sang Xong");
    await page.getByLabel(`Trạng thái: ${title}`).selectOption({ label: "Xong" });
    await c.check("Thẻ ở Xong", () => expect(col("Xong").getByText(title)).toBeVisible());
    await c.noOverflow("Kanban");
    await c.shot("board-done");
    c.step("Chờ hết “Đang lưu…” (như người dùng thấy) → tải lại, đối chiếu Danh sách, Thống kê");
    await c.check("Hiện trạng thái lưu rồi xong", () => expect(page.getByTestId("planner-saving")).toHaveText("", { timeout: 15000 }));
    await page.reload();
    await settle(page);
    await c.check("Sau tải lại thẻ vẫn ở Xong", () => expect(col("Xong").getByText(title)).toBeVisible());
    await c.check("Máy chủ: DONE và có thời điểm hoàn thành", async () => {
      const t = ((await (await page.request.get("/api/planner/tasks")).json()).tasks as { title: string; status: string; completedAt: string | null }[]).find((x) => x.title === title);
      expect(t?.status).toBe("DONE");
      expect(t?.completedAt).toBeTruthy();
    });
    await page.getByRole("tab", { name: "Danh sách" }).click();
    await c.check("Danh sách hiện việc đã xong", async () => {
      const sel = page.getByRole("combobox").filter({ has: page.locator('option[value="DONE"]') }).first();
      if (await sel.count()) await sel.selectOption("ALL").catch(() => undefined);
      await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
    });
    await page.getByRole("tab", { name: "Thống kê" }).click();
    await c.check("Thống kê ghi nhận việc hoàn thành", () => expect(page.getByTestId("stats")).toContainText(title));
    await c.shot("stats");
  },
];

for (let n = 1; n <= 100; n++) {
  test(`SV${String(n).padStart(3, "0")}`, async ({ page }, info) => {
    const c = new Case(n, page);
    await page.setViewportSize({ width: c.viewport[0], height: c.viewport[1] });
    let error: unknown = null;
    try {
      await flows[Math.floor((n - 1) / 10)](c);
    } catch (e) {
      error = e;
      await c.shot("error").catch(() => undefined);
    } finally {
      c.write(info, error);
      // Hiện tóm tắt cho người chạy; ca không đạt vẫn được ghi đủ bằng chứng trong JSON
      const failed = c.checks.filter((x) => !x.ok);
      if (failed.length || error) console.log(`SV${c.id} ${c.viewport.join("×")}: ${[...failed.map((f) => f.name), error ? `DỪNG: ${String((error as Error).message).split("\n")[0]}` : ""].filter(Boolean).join(" | ")}`);
    }
    if (error) throw error;
  });
}
