import { describe, expect, it } from "vitest";
import { MODULES } from "../../prisma/content";
import { lichHocMau } from "../../prisma/content/07-lich-hoc-mau";

/**
 * Bài mẫu đợt 1 (SQL, Git, Dart). Ví dụ code được chạy thật bằng `npx tsx scripts/verify-sample-lessons.mjs`
 * (cần PostgreSQL, git, dart). Test này kiểm cấu trúc và để các câu "dự đoán kết quả" khớp đúng output đã kiểm chứng.
 */
const lessons = lichHocMau.chapters.flatMap((c) => c.lessons);
const allSlugs = new Set(MODULES.flatMap((m) => m.chapters.flatMap((c) => c.lessons.map((l) => l.slug))));
/** Khối ~~~text ngay sau khối code đầu tiên trong phần "how" = output đã chạy thật. */
const verifiedOutput = (how: string) => /~~~(?:sql|bash|dart)\n[\s\S]*?~~~[\s\S]*?~~~text\n([\s\S]*?)~~~/.exec(how)?.[1] ?? "";

describe("Bài mẫu đợt 1: SQL, Git, Flutter/Dart", () => {
  it("có ba bài, một cho mỗi nhóm, nằm trong lộ trình", () => {
    expect(lessons.map((l) => l.slug)).toEqual(["sql-phut-hoc-moi-tuan", "git-khoi-phuc-an-toan", "dart-offline-ban-luu"]);
    expect(MODULES.some((m) => m.slug === lichHocMau.slug)).toBe(true);
  });

  it("mỗi bài: 5 câu quiz, 3 thẻ nhớ, có nguồn, bài tự làm có đáp án, tiên quyết là bài có thật", () => {
    for (const l of lessons) {
      expect(l.quiz, l.slug).toHaveLength(5);
      expect(l.flashcards, l.slug).toHaveLength(3);
      expect(l.summary, l.slug).toMatch(/\*\*Nguồn kiểm chứng:\*\* \[.+\]\(https:\/\//);
      expect(l.realExample, l.slug).toMatch(/\*\*Bài tự làm\*\*/);
      expect(l.realExample, l.slug).toMatch(/\*\*Đáp án:\*\*/);
      for (const p of l.prerequisites ?? []) expect(allSlugs.has(p), `${l.slug} → ${p}`).toBe(true);
      expect(verifiedOutput(l.how), l.slug).not.toBe("");
    }
  });

  it("đáp án quiz nằm trong phạm vi lựa chọn và câu dự đoán khớp output đã chạy", () => {
    for (const l of lessons)
      for (const q of l.quiz)
        if (typeof q.answer === "number") {
          const n = q.type === "TRUE_FALSE" ? 2 : q.options!.length;
          expect(q.answer, `${l.slug}: ${q.prompt}`).toBeLessThan(n);
        }
    const [sql, git, dart] = lessons;
    // SQL: tổng tuần đúng giờ VN là 166/50; truy vấn gộp theo UTC ra 186/30
    expect(verifiedOutput(sql.how)).toMatch(/2026-12-14 \|\s+166/);
    expect(verifiedOutput(sql.how)).toMatch(/2026-12-21 \|\s+50/);
    // Git: sau revert có 3 commit
    const gq = git.quiz.find((q) => q.type === "PREDICT_OUTPUT")!;
    expect(gq.options![gq.answer as number]).toBe(verifiedOutput(git.how).trim().split("\n").pop());
    // Dart: dòng đầu của output chính là đáp án câu dự đoán
    const dq = dart.quiz.find((q) => q.type === "PREDICT_OUTPUT")!;
    expect(dq.options![dq.answer as number]).toBe(verifiedOutput(dart.how).split("\n")[0]);
  });
});
