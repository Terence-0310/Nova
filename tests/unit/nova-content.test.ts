import { describe, expect, it } from "vitest";
import { NOVA_MODULES, NOVA_STAGES, slugify } from "../../prisma/content/nova";
import { MODULES } from "../../prisma/content";

const lessons = NOVA_MODULES.flatMap((m) => m.chapters.flatMap((c) => c.lessons));

describe("nội dung đồ án Nova (chuyển từ HTML cũ)", () => {
  it("đủ 30 bài NA + 15 bài DA trong 8 module", () => {
    expect(NOVA_MODULES).toHaveLength(8);
    expect(lessons.filter((l) => l.kind === "PROJECT")).toHaveLength(30);
    expect(lessons.filter((l) => l.kind === "DEEP")).toHaveLength(15);
  });
  it("mọi bài có quiz hợp lệ, flashcards và phần học", () => {
    for (const l of lessons) {
      expect(l.quiz.length, l.slug).toBeGreaterThanOrEqual(5);
      for (const q of l.quiz) expect(q.answer as number, `${l.slug}: ${q.prompt}`).toBeLessThan(q.options!.length);
      expect(l.flashcards.length, l.slug).toBeGreaterThanOrEqual(3);
      expect(l.what.length, l.slug).toBeGreaterThan(100);
      expect(l.objectives.length, l.slug).toBeGreaterThan(0);
    }
  });
  it("bài HTML không còn khung quiz cũ, bài markdown không chứa thẻ HTML thô", () => {
    for (const l of lessons) {
      if (l.format === "html") expect(l.how).not.toContain('class="quiz"');
      else for (const k of ["why", "what", "summary"] as const) expect(l[k], `${l.slug}.${k}`).not.toMatch(/<[a-z]/i);
    }
  });
  it("lộ trình 11 chặng trỏ tới bài có thật", () => {
    const slugs = new Set(MODULES.flatMap((m) => m.chapters.flatMap((c) => c.lessons.map((l) => l.slug))));
    expect(NOVA_STAGES).toHaveLength(11);
    for (const st of NOVA_STAGES) {
      expect(st.boss.criteria.length).toBeGreaterThan(0);
      for (const s of st.steps) if (s.type === "lesson") expect(slugs.has(s.slug), s.slug).toBe(true);
    }
    expect(new Set(NOVA_STAGES.flatMap((s) => [...s.steps.map((x) => x.key), s.boss.key])).size).toBe(NOVA_STAGES.reduce((a, s) => a + s.steps.length + 1, 0));
  });
  it("slugify bỏ dấu tiếng Việt", () => {
    expect(slugify("Đơn cha và đơn con: Đối soát")).toBe("don-cha-va-don-con-doi-soat");
  });
});
