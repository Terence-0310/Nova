import { describe, expect, it } from "vitest";
import { MODULES } from "../../prisma/content";

const lessons = MODULES.flatMap((m) => m.chapters.flatMap((c) => c.lessons));

describe("nội dung bài học hợp lệ", () => {
  it("slug duy nhất và tiên quyết tồn tại", () => {
    const slugs = lessons.map((l) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const l of lessons) for (const p of l.prerequisites ?? []) expect(slugs, `${l.slug} → ${p}`).toContain(p);
  });
  it("mỗi bài có đủ phần, ≥3 flashcards và ≥5 câu hỏi với đáp án hợp lệ", () => {
    for (const l of lessons) {
      // Bài đồ án Nova (PROJECT/DEEP) có thể thiếu vài phần – trình học bài tự bỏ qua bước trống
      if (!l.kind || l.kind === "CORE") for (const k of ["why", "what", "how", "visualExample", "realExample", "summary"] as const) expect(l[k].length, `${l.slug}.${k}`).toBeGreaterThan(20);
      expect(l.flashcards.length).toBeGreaterThanOrEqual(3);
      expect(l.quiz.length).toBeGreaterThanOrEqual(5);
      for (const q of l.quiz) {
        if (q.type === "FILL_BLANK") expect(Array.isArray(q.answer) && q.answer.length > 0).toBe(true);
        else if (q.type === "TRUE_FALSE") expect([0, 1]).toContain(q.answer);
        else expect(q.answer as number).toBeLessThan(q.options!.length);
      }
    }
  });
});
