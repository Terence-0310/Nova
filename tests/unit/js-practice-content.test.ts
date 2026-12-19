import { describe, expect, it } from "vitest";
import { MODULES } from "../../prisma/content";
import { jsPractice } from "../../prisma/content/06-js-practice";
import { TRY_IT } from "../../prisma/content/try-it";

/** Chạy một đoạn JavaScript thuần, gom console.log thành từng dòng (không có I/O, không mạng). */
function run(code: string, prelude = ""): string[] {
  const out: string[] = [];
  const log = (...a: unknown[]) => out.push(a.map(String).join(" "));
  new Function("console", `${prelude}\n${code}`)({ log });
  return out;
}

/** Các khối ~~~js trong một đoạn markdown. */
const jsBlocks = (md: string) => [...md.matchAll(/~~~js\n([\s\S]*?)~~~/g)].map((m) => m[1]);
/** Kết quả mong đợi ghi trong code bằng chú thích `// → …` trên dòng console.log. */
const expected = (code: string) => [...code.matchAll(/console\.log\(.*\);\s*\/\/ → (.*)$/gm)].map((m) => m[1].trim());

const lessons = jsPractice.chapters.flatMap((c) => c.lessons);

describe("Module “JavaScript thực hành – Tự làm lịch học”", () => {
  it("có đúng ba bài nova-phut, nova-trung, nova-ranh với thời lượng theo yêu cầu", () => {
    expect(lessons.map((l) => [l.slug, l.estMinutes])).toEqual([
      ["nova-phut", 9],
      ["nova-trung", 10],
      ["nova-ranh", 13],
    ]);
    expect(MODULES.some((m) => m.slug === jsPractice.slug)).toBe(true);
  });

  it("mỗi bài có đúng 5 câu quiz và 3 thẻ nhớ, tiên quyết nối tiếp nhau", () => {
    for (const l of lessons) {
      expect(l.quiz, l.slug).toHaveLength(5);
      expect(l.flashcards, l.slug).toHaveLength(3);
    }
    expect(lessons[1].prerequisites).toContain("nova-phut");
    expect(lessons[2].prerequisites).toContain("nova-trung");
  });

  it("mọi ví dụ code chạy được và in đúng kết quả đã ghi trong bài", () => {
    for (const l of lessons) {
      const blocks = jsBlocks(l.how);
      expect(blocks.length, l.slug).toBeGreaterThan(0);
      for (const code of blocks) {
        const want = expected(code);
        expect(want.length, `${l.slug} cần có dòng // →`).toBeGreaterThan(0);
        expect(run(code), l.slug).toEqual(want);
      }
    }
  });

  it("các đáp án kiểm thử nêu trong yêu cầu đúng khi chạy thật", () => {
    const [phut, trung, ranh] = lessons.map((l) => jsBlocks(l.how)[0].replace(/^console\.log.*$/gm, ""));
    const exportPhut = run(`${phut}\nconsole.log(duration("07:17","08:43")); console.log(duration("23:45","00:20",true)); try { duration("09:00","09:00"); console.log("ok"); } catch { console.log("lỗi"); }`);
    expect(exportPhut).toEqual(["86", "35", "lỗi"]);
    const t = run(`${trung}\nconsole.log(overlaps(["09:00","09:30"],["09:30","10:00"])); console.log(overlapMinutes(["09:00","09:30"],["09:29","10:00"]));`);
    expect(t).toEqual(["false", "1"]);
    const r = run(`${ranh}\nconsole.log(longestFree("08:00","09:00",[["08:10","08:40"]])); console.log(longestFree("08:00","09:00",[["08:10","08:40"],["08:15","08:20"]]));`);
    expect(r).toEqual(["20", "20"]);
  });

  it("câu dự đoán output trong quiz khớp kết quả chạy thật", () => {
    const helpers = jsBlocks(lessons[2].how)[0].replace(/^console\.log.*$/gm, "");
    for (const l of lessons)
      for (const q of l.quiz.filter((x) => x.type === "PREDICT_OUTPUT")) {
        const out = run(q.code!, l.slug === "nova-ranh" ? helpers : "");
        expect(out.join("\n"), `${l.slug}: ${q.prompt}`).toBe(q.options![q.answer as number]);
      }
  });
});

describe("Thử sức", () => {
  it("duy trì đúng 6 bài: 3 bài lập trình đầu tiên + 3 bài thực hành, bài nào cũng tồn tại", () => {
    const pf = MODULES.find((m) => m.slug === "programming-fundamentals")!.chapters.flatMap((c) => c.lessons).slice(0, 3).map((l) => l.slug);
    expect(Object.keys(TRY_IT).sort()).toEqual([...pf, "nova-phut", "nova-trung", "nova-ranh"].sort());
  });

  it("mỗi câu có đúng một lựa chọn đúng và phản hồi riêng cho từng lựa chọn", () => {
    for (const [slug, t] of Object.entries(TRY_IT)) {
      expect(t.options.filter((o) => o.correct), slug).toHaveLength(1);
      expect(new Set(t.options.map((o) => o.feedback)).size, slug).toBe(t.options.length);
      for (const o of t.options) expect(o.feedback.startsWith(o.correct ? "Đúng" : "Chưa đúng"), `${slug}: ${o.text}`).toBe(true);
    }
  });

  it("câu có code in ra đúng như đáp án khi chạy thật", () => {
    for (const [slug, t] of Object.entries(TRY_IT)) {
      if (!t.expectedOutput) continue;
      expect(run(t.code!).join("\n"), slug).toBe(t.expectedOutput);
      const right = t.options.find((o) => o.correct)!.text;
      expect(right.replace(/^(\d+) dòng: /, "").replace(/, /g, "\n"), slug).toBe(t.expectedOutput);
    }
  });
});
