/**
 * Seed Nova Academy.
 *
 *   npx tsx prisma/seed.ts           → nội dung bài học + lộ trình đồ án Nova + tài khoản quản trị (nếu đặt ADMIN_EMAIL/ADMIN_PASSWORD)
 *   npx tsx prisma/seed.ts --demo    → như trên + tài khoản demo (demo@nova.academy / NovaDemo2026) có sẵn 16 ngày dữ liệu học
 *
 * Nội dung được upsert theo slug/key nên chạy lại an toàn, KHÔNG đụng tới tiến độ của người dùng.
 */
import { prisma } from "../src/lib/db";
import { ARCHIVED_MODULE_SLUGS, MODULES } from "./content";
import { ARCHIVED_TRACK } from "../src/lib/tracks";
import { NOVA_STAGES } from "./content/nova";
import { normalizeEmail, passwordProblem } from "../src/lib/auth/password";
import type { QuestionContent } from "./content/types";
import { syncAchievementDefs, evaluateAchievements } from "../src/features/achievements";
import { recomputeLessonStatus, SECTION_COUNT } from "../src/features/progress";
import { createAccount } from "../src/features/user";
import { schedule, type Rating, type SrsState } from "../src/lib/srs";
import { isCorrect, scorePercent } from "../src/lib/grading";
import { addDays, dayKey, endOfDay, startOfDay } from "../src/lib/dates";

const args = new Set(process.argv.slice(2));
const DEMO = args.has("--demo");
export const DEMO_EMAIL = "demo@nova.academy";
export const DEMO_PASSWORD = "NovaDemo2026";

function encodeQuestion(q: QuestionContent) {
  const options = q.type === "TRUE_FALSE" ? ["Đúng", "Sai"] : q.type === "FILL_BLANK" ? [] : q.options ?? [];
  const answer = Array.isArray(q.answer) ? JSON.stringify(q.answer) : String(q.answer);
  return { options: JSON.stringify(options), answer };
}

async function seedContent() {
  const slugToId = new Map<string, number>();
  const pendingPrereqs: [string, string[]][] = [];
  let lessonCount = 0;

  for (const [mi, m] of MODULES.entries()) {
    const mod = await prisma.module.upsert({
      where: { slug: m.slug },
      create: { slug: m.slug, title: m.title, description: m.description, icon: m.icon, level: m.level, track: m.track ?? "FOUNDATION", order: mi + 1 },
      update: { title: m.title, description: m.description, icon: m.icon, level: m.level, track: m.track ?? "FOUNDATION", order: mi + 1 },
    });
    for (const [ci, c] of m.chapters.entries()) {
      const ch = await prisma.chapter.upsert({
        where: { slug: c.slug },
        create: { slug: c.slug, title: c.title, order: ci + 1, moduleId: mod.id },
        update: { title: c.title, order: ci + 1, moduleId: mod.id },
      });
      for (const [li, l] of c.lessons.entries()) {
        const data = {
          title: l.title,
          order: li + 1,
          chapterId: ch.id,
          estMinutes: l.estMinutes,
          difficulty: l.difficulty,
          objectives: JSON.stringify(l.objectives),
          keyPoints: JSON.stringify(l.keyPoints),
          why: l.why,
          what: l.what,
          how: l.how,
          visualExample: l.visualExample,
          realExample: l.realExample,
          summary: l.summary,
          checklist: JSON.stringify(l.checklist),
          tags: l.tags.join(","),
          kind: l.kind ?? "CORE",
          format: l.format ?? "md",
          source: l.source ?? "",
        };
        const lesson = await prisma.lesson.upsert({ where: { slug: l.slug }, create: { slug: l.slug, ...data }, update: data });
        slugToId.set(l.slug, lesson.id);
        pendingPrereqs.push([l.slug, l.prerequisites ?? []]);
        lessonCount++;

        // Quiz
        const quiz = await prisma.quiz.upsert({
          where: { lessonId: lesson.id },
          create: { lessonId: lesson.id, title: `Kiểm tra: ${l.title}` },
          update: { title: `Kiểm tra: ${l.title}` },
        });
        const keys: string[] = [];
        for (const [qi, q] of l.quiz.entries()) {
          const key = `${l.slug}#q${qi + 1}`;
          keys.push(key);
          const enc = encodeQuestion(q);
          const qd = { quizId: quiz.id, type: q.type, prompt: q.prompt, code: q.code ?? null, options: enc.options, answer: enc.answer, explanation: q.explanation, order: qi + 1, topic: q.topic ?? l.title };
          await prisma.quizQuestion.upsert({ where: { key }, create: { key, ...qd }, update: qd });
        }
        // Chỉ xóa câu do seed quản lý. Câu tri thức (source KNOWLEDGE) do knowledge/lib/quiz-sync.ts quản lý và không bao giờ bị xóa.
        await prisma.quizQuestion.deleteMany({ where: { quizId: quiz.id, source: "LESSON", key: { notIn: keys } } });

        // Flashcards
        const fkeys: string[] = [];
        for (const [fi, [front, back]] of l.flashcards.entries()) {
          const key = `${l.slug}#f${fi + 1}`;
          fkeys.push(key);
          await prisma.flashcard.upsert({ where: { key }, create: { key, front, back, lessonId: lesson.id }, update: { front, back, lessonId: lesson.id } });
        }
        await prisma.flashcard.deleteMany({ where: { lessonId: lesson.id, userCreated: false, key: { notIn: fkeys } } });
      }
    }
  }

  // Module đã gỡ khỏi lộ trình: không xóa (giữ tiến độ, ghi chú, thẻ của người đã học), chỉ ẩn khỏi mọi danh sách
  await prisma.module.updateMany({ where: { slug: { in: ARCHIVED_MODULE_SLUGS } }, data: { track: ARCHIVED_TRACK, order: 1000 } });

  // Xóa + tạo lại trong MỘT transaction cho mỗi bài: người đọc đồng thời (seed chạy lại khi app đang phục vụ, hoặc
  // test E2E chạy seed song song) luôn thấy bộ điều kiện cũ hoặc mới, không bao giờ thấy bài "không có điều kiện"
  // → bài khóa không bị coi là sẵn sàng (Smart Planner sẽ gợi ý nhầm).
  for (const [slug, prereqs] of pendingPrereqs) {
    const lessonId = slugToId.get(slug)!;
    const data = prereqs.map((p) => {
      const pid = slugToId.get(p);
      if (!pid) throw new Error(`Bài tiên quyết không tồn tại: ${p} (trong ${slug})`);
      return { lessonId, prerequisiteId: pid };
    });
    await prisma.$transaction([
      prisma.lessonPrerequisite.deleteMany({ where: { lessonId } }),
      prisma.lessonPrerequisite.createMany({ data }),
    ]);
  }

  // Lộ trình đồ án Nova: 11 chặng (bước học, lab, boss, vấn đáp)
  for (const [i, st] of NOVA_STAGES.entries()) {
    const row = {
      order: i + 1,
      title: st.title,
      short: st.short,
      scope: st.scope,
      group: st.group,
      icon: st.icon,
      hook: st.hook,
      hard: st.hard,
      data: JSON.stringify({ steps: st.steps, boss: st.boss, oral: st.oral }),
    };
    await prisma.pathStage.upsert({ where: { code: st.code }, create: { code: st.code, ...row }, update: row });
  }
  await prisma.pathStage.deleteMany({ where: { code: { notIn: NOVA_STAGES.map((s) => s.code) } } });

  await syncAchievementDefs();
  console.log(`✔ Nội dung: ${MODULES.length} module, ${lessonCount} bài học, ${NOVA_STAGES.length} chặng lộ trình đồ án Nova`);
}

/** Tài khoản quản trị từ biến môi trường (không ghi đè mật khẩu nếu đã tồn tại). */
async function ensureAdmin() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || !password) return;
  const problem = passwordProblem(password);
  if (problem) throw new Error(`ADMIN_PASSWORD chưa hợp lệ: ${problem}`);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== "ADMIN") await prisma.user.update({ where: { id: existing.id }, data: { role: "ADMIN" } });
    console.log(`• Quản trị viên: ${email} (đã có)`);
    return;
  }
  await createAccount({ email, password, name: "Quản trị viên", role: "ADMIN" });
  console.log(`✔ Tạo tài khoản quản trị ${email}`);
}

async function ensureDemoUser() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) return existing;
  const user = await createAccount({ email: DEMO_EMAIL, password: DEMO_PASSWORD, name: "An" });
  console.log(`✔ Tạo tài khoản demo ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  return user;
}

/** Bộ sinh số giả ngẫu nhiên có seed – dữ liệu demo ổn định giữa các lần chạy. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

async function seedDemo(userId: number) {
  const has = await prisma.lessonProgress.count({ where: { userId } });
  if (has > 0) {
    console.log("• Đã có tiến độ học → bỏ qua dữ liệu demo");
    return;
  }
  const rand = rng(42);
  const now = new Date();
  const at = (daysAgo: number, hour: number, min = 0) => {
    // hour:min giờ Việt Nam của ngày cách đây `daysAgo` ngày
    return new Date(startOfDay(addDays(now, -daysAgo)).getTime() + (hour * 60 + min) * 60_000);
  };

  await prisma.user.update({
    where: { id: userId },
    data: { name: "An", goal: "Đủ vững nền tảng để xin thực tập Frontend", level: "ZERO", focusAreas: JSON.stringify(["javascript-fundamentals", "react-nextjs-basics"]), onboarded: true },
  });

  type DayAgg = { minutes: number; sections: number; cards: number; quizzes: number; lessons: number };
  const days = new Map<string, DayAgg>();
  const agg = (d: Date) => {
    const k = dayKey(d);
    if (!days.has(k)) days.set(k, { minutes: 0, sections: 0, cards: 0, quizzes: 0, lessons: 0 });
    return days.get(k)!;
  };

  // Kịch bản: [ngày trước, slug, kết quả]
  type Plan = { daysAgo: number; slug: string; wrong?: number; sections?: number; minutes: number };
  const plan: Plan[] = [
    { daysAgo: 16, slug: "chuong-trinh-la-gi", wrong: 0, minutes: 12 },
    { daysAgo: 15, slug: "bien-va-kieu-du-lieu", wrong: 1, minutes: 10 },
    { daysAgo: 14, slug: "dieu-kien-va-vong-lap", wrong: 0, minutes: 14 },
    { daysAgo: 13, slug: "git-commit", wrong: 1, minutes: 15 },
    { daysAgo: 10, slug: "chia-nho-bai-toan", wrong: 2, minutes: 16 },
    { daysAgo: 8, slug: "go-url", wrong: 1, minutes: 12 },
    { daysAgo: 5, slug: "ham-function", sections: 3, minutes: 12 },
  ];
  const fullChecklist = new Set(["chuong-trinh-la-gi", "bien-va-kieu-du-lieu"]);
  const completedLessonDays = new Map<number, number>(); // lessonId -> daysAgo

  for (const p of plan) {
    const lesson = await prisma.lesson.findUniqueOrThrow({ where: { slug: p.slug }, include: { quiz: { include: { questions: { orderBy: { order: "asc" } } } } } });
    const start = at(p.daysAgo, 20, 5);
    const end = new Date(start.getTime() + p.minutes * 60000);
    const checklistLen = JSON.parse(lesson.checklist).length;
    const a = agg(start);
    a.minutes += p.minutes;

    await prisma.studySession.create({ data: { userId, lessonId: lesson.id, type: "LESSON", date: dayKey(start), startedAt: start, endedAt: end, durationSec: p.minutes * 60 } });
    await prisma.activityLog.create({ data: { userId, type: "LESSON_STARTED", message: `Bắt đầu bài “${lesson.title}”`, createdAt: start } });

    if (p.wrong === undefined) {
      a.sections += p.sections!;
      await prisma.lessonProgress.create({
        data: { userId, lessonId: lesson.id, status: "IN_PROGRESS", currentSection: p.sections!, maxSection: p.sections!, startedAt: start, lastVisitedAt: end, timeSpentSec: p.minutes * 60, checklistState: JSON.stringify([]) },
      });
      continue;
    }

    // Làm quiz: chọn câu sai (ưu tiên câu không phải điền khuyết)
    const qs = lesson.quiz!.questions;
    const wrongIdx = qs.map((q, i) => ({ q, i })).filter((x) => x.q.type !== "FILL_BLANK").slice(0, p.wrong).map((x) => x.i);
    const answers = qs.map((q, i) => {
      let given: string;
      if (q.type === "FILL_BLANK") given = JSON.parse(q.answer)[0];
      else if (wrongIdx.includes(i)) given = String((Number(q.answer) + 1) % JSON.parse(q.options).length);
      else given = q.answer;
      return { questionId: q.id, given, isCorrect: isCorrect(q, given), q };
    });
    const correct = answers.filter((x) => x.isCorrect).length;
    const score = scorePercent(correct, qs.length);
    const quizAt = new Date(end.getTime() - 3 * 60000);
    await prisma.quizAttempt.create({
      data: { userId, quizId: lesson.quiz!.id, kind: "LESSON", score, correctCount: correct, total: qs.length, durationSec: 150, createdAt: quizAt, answers: { create: answers.map(({ questionId, given, isCorrect }) => ({ questionId, given, isCorrect })) } },
    });
    for (const x of answers.filter((x) => !x.isCorrect)) {
      await prisma.mistakeRecord.create({ data: { userId, questionId: x.questionId, lessonId: lesson.id, topic: x.q.topic, wrongAnswer: x.given, lastWrongAt: quizAt } });
    }
    a.quizzes += 1;
    a.sections += SECTION_COUNT;
    await prisma.lessonProgress.create({
      data: {
        userId,
        lessonId: lesson.id,
        currentSection: SECTION_COUNT - 1,
        maxSection: SECTION_COUNT,
        bestScore: score,
        lastScore: score,
        attempts: 1,
        timeSpentSec: p.minutes * 60,
        startedAt: start,
        lastVisitedAt: end,
        checklistState: JSON.stringify(Array(checklistLen).fill(fullChecklist.has(p.slug) || score >= 80)),
      },
    });
    const r = await recomputeLessonStatus(userId, lesson.id);
    if (r?.becameDone) {
      a.lessons += 1;
      completedLessonDays.set(lesson.id, p.daysAgo);
      await prisma.lessonProgress.update({ where: { id: r.progress.id }, data: { completedAt: end } });
      await prisma.activityLog.create({ data: { userId, type: "LESSON_PASSED", message: `Qua bài “${lesson.title}” với ${score}%`, createdAt: end } });
    } else {
      await prisma.activityLog.create({ data: { userId, type: "QUIZ", message: `Làm kiểm tra “${lesson.title}”: ${score}% – cần ôn thêm`, createdAt: end } });
    }
  }

  // Ôn flashcards bằng thuật toán SRS thật, theo từng ngày hoạt động
  const reviewDays = [16, 15, 14, 13, 11, 10, 8, 7, 6, 4, 3, 1];
  const cards = await prisma.flashcard.findMany({ where: { lessonId: { not: null }, userCreated: false } });
  const states = new Map<number, SrsState & { dueAt: Date; last?: Date }>();
  for (const dAgo of reviewDays) {
    const dayStart = at(dAgo, 12, 30);
    const dayEnd = at(dAgo, 23, 59);
    let reviewed = 0;
    for (const c of cards) {
      const learnedDay = completedLessonDays.get(c.lessonId!);
      if (learnedDay === undefined || learnedDay < dAgo) continue; // chưa học bài này
      const st = states.get(c.id) ?? { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0, dueAt: dayStart };
      if (st.dueAt > dayEnd || reviewed >= 14) continue;
      const x = rand();
      const rating: Rating = x < 0.1 ? "AGAIN" : x < 0.28 ? "HARD" : x < 0.85 ? "GOOD" : "EASY";
      const when = new Date(dayStart.getTime() + reviewed * 40000);
      const next = schedule(st, rating, when);
      await prisma.flashcardReview.create({ data: { userId, flashcardId: c.id, rating, prevInterval: st.intervalDays, newInterval: next.intervalDays, reviewedAt: when } });
      states.set(c.id, { ...next, last: when });
      reviewed++;
    }
    if (reviewed) {
      const a = agg(dayStart);
      a.cards += reviewed;
      a.minutes += Math.max(2, Math.round(reviewed * 0.45));
      await prisma.studySession.create({ data: { userId, type: "FLASHCARD", date: dayKey(dayStart), startedAt: dayStart, endedAt: new Date(dayStart.getTime() + reviewed * 40000), durationSec: reviewed * 40 } });
      await prisma.activityLog.create({ data: { userId, type: "REVIEW", message: `Ôn ${reviewed} flashcards`, createdAt: dayStart } });
    }
  }
  for (const [flashcardId, s] of states) {
    await prisma.flashcardState.create({ data: { userId, flashcardId, ease: s.ease, intervalDays: s.intervalDays, repetitions: s.repetitions, lapses: s.lapses, dueAt: s.dueAt, lastReviewedAt: s.last } });
  }
  // Thẻ đến hạn trong hôm nay → ôn được ngay (demo không phụ thuộc giờ chạy seed)
  const endOfToday = endOfDay(now);
  await prisma.flashcardState.updateMany({ where: { userId, dueAt: { gt: now, lte: endOfToday } }, data: { dueAt: now } });

  // Một phiên Focus (Pomodoro) và một buổi đọc lại bài cần ôn
  const focusAt = at(2, 21, 0);
  await prisma.studySession.create({ data: { userId, type: "FOCUS", date: dayKey(focusAt), startedAt: focusAt, endedAt: new Date(focusAt.getTime() + 25 * 60000), durationSec: 25 * 60 } });
  agg(focusAt).minutes += 25;
  await prisma.activityLog.create({ data: { userId, type: "FOCUS", message: "Hoàn thành 1 phiên Pomodoro 25 phút", createdAt: focusAt } });
  const rereadAt = at(6, 19, 40);
  agg(rereadAt).minutes += 8;
  agg(rereadAt).sections += 2;

  // Ghi nhận tổng hợp từng ngày
  for (const [date, a] of days) {
    await prisma.streakRecord.create({ data: { userId, date, minutes: a.minutes, sectionsDone: a.sections, cardsReviewed: a.cards, quizzesTaken: a.quizzes, lessonsCompleted: a.lessons } });
  }

  // Kho kiến thức
  const lessonId = async (slug: string) => (await prisma.lesson.findUniqueOrThrow({ where: { slug } })).id;
  await prisma.note.createMany({
    data: [
      { userId, lessonId: await lessonId("bien-va-kieu-du-lieu"), type: "NOTE", title: "const hay let?", content: "- Mặc định dùng **const**\n- Chỉ dùng **let** khi chắc chắn sẽ gán lại\n- Không dùng `var` nữa", pinned: true, createdAt: at(13, 20, 30), updatedAt: at(13, 20, 30) },
      { userId, lessonId: await lessonId("dieu-kien-va-vong-lap"), type: "NOTE", title: "Lỗi hay gặp với vòng for", content: "Quên `i++` → vòng lặp vô hạn, trình duyệt treo.\n\nKiểm tra 3 phần: **khởi tạo – điều kiện – bước nhảy**.", createdAt: at(10, 20, 40), updatedAt: at(6, 19, 50) },
      { userId, lessonId: await lessonId("ham-function"), type: "SNIPPET", title: "Định dạng tiền VNĐ", language: "js", content: 'const dinhDangTien = (so) => so.toLocaleString("vi-VN") + "đ";\n\ndinhDangTien(150000); // "150.000đ"', createdAt: at(5, 20, 20), updatedAt: at(5, 20, 20) },
      { userId, lessonId: await lessonId("go-url"), type: "SUMMARY", title: "Hành trình của một URL", content: "1. DNS: tên miền → IP\n2. Kết nối tới server\n3. Gửi HTTP request\n4. Nhận response (HTML)\n5. Tải CSS/JS → vẽ trang", createdAt: at(8, 20, 30), updatedAt: at(8, 20, 30) },
      { userId, type: "CHEATSHEET", title: "Git cơ bản hằng ngày", content: "| Lệnh | Việc |\n|---|---|\n| `git status` | xem thay đổi |\n| `git add .` | đưa vào staging |\n| `git commit -m \"...\"` | lưu |\n| `git log --oneline` | lịch sử |", createdAt: at(7, 21, 0), updatedAt: at(7, 21, 0) },
      { userId, type: "REFLECTION", title: `Nhìn lại ngày ${dayKey(at(1, 22))}`, content: "Hôm nay mình hiểu ra map và filter đều trả về mảng mới. Ôn flashcards thấy nhớ nhanh hơn tuần trước.", createdAt: at(1, 22, 0), updatedAt: at(1, 22, 0) },
    ],
  });
  await prisma.activityLog.createMany({
    data: [
      { userId, type: "NOTE", message: "Lưu đoạn code “Định dạng tiền VNĐ”", createdAt: at(5, 20, 20) },
      { userId, type: "NOTE", message: "Ghi lại điều học được hôm nay", createdAt: at(1, 22, 0) },
    ],
  });
  await prisma.resource.createMany({
    data: [
      { userId, title: "MDN Web Docs – JavaScript", url: "https://developer.mozilla.org/vi/docs/Web/JavaScript", type: "DOC", description: "Tài liệu tham khảo chuẩn cho JavaScript, HTML, CSS.", tags: "javascript,tham khảo", createdAt: at(14, 21) },
      { userId, title: "javascript.info", url: "https://javascript.info", type: "DOC", description: "Giáo trình JavaScript hiện đại, giải thích rất kỹ.", tags: "javascript", createdAt: at(13, 21) },
      { userId, lessonId: await lessonId("bang-va-select"), title: "SQLBolt – học SQL tương tác", url: "https://sqlbolt.com", type: "LINK", description: "Bài tập SQL chạy ngay trên trình duyệt.", tags: "sql,thực hành", createdAt: at(8, 21) },
      { userId, title: "Flexbox Froggy", url: "https://flexboxfroggy.com", type: "LINK", description: "Game luyện Flexbox – học CSS mà như chơi.", tags: "css,flexbox,game", createdAt: at(7, 21) },
      { userId, title: "Pro Git (sách miễn phí)", url: "https://git-scm.com/book/vi/v2", type: "DOC", description: "Sách Git chính thức, có bản tiếng Việt.", tags: "git", createdAt: at(4, 21) },
    ],
  });
  await prisma.bookmark.createMany({
    data: [
      { userId, lessonId: await lessonId("bien-va-kieu-du-lieu"), createdAt: at(15, 21) },
      { userId, lessonId: await lessonId("dieu-kien-va-vong-lap"), createdAt: at(10, 21) },
    ],
  });

  // Huy hiệu: tính từ dữ liệu vừa tạo (không hardcode)
  const unlocked = await evaluateAchievements(userId);
  // Dữ liệu lịch sử: ghi thời điểm mở khóa vào buổi học gần nhất thay vì lúc chạy seed
  await prisma.userAchievement.updateMany({ where: { userId }, data: { unlockedAt: at(1, 21, 30) } });
  await prisma.activityLog.deleteMany({ where: { userId, type: "ACHIEVEMENT" } });
  await prisma.activityLog.create({ data: { userId, type: "ACHIEVEMENT", message: `Đã mở khóa ${unlocked.length} huy hiệu trong 16 ngày đầu`, createdAt: at(1, 21, 30) } });
  await prisma.notification.updateMany({ where: { userId }, data: { read: true, createdAt: at(1, 22) } });
  await prisma.notification.create({
    data: { userId, type: "SYSTEM", title: "Chào mừng quay lại, An 👋", body: "Bạn đang có chuỗi học liên tiếp. Hôm nay chỉ cần 1 bước nhỏ để giữ nhịp.", link: "/" },
  });

  console.log(`✔ Dữ liệu demo: ${plan.length} bài có tiến độ, ${states.size} flashcards đang ôn, ${days.size} ngày hoạt động, mở khóa ${unlocked.length} huy hiệu`);
}

async function main() {
  await seedContent();
  await ensureAdmin();
  if (DEMO) {
    const user = await ensureDemoUser();
    await seedDemo(user.id);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
