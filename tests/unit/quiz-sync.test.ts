import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { mapAssessment, pickLessonSlug, kbKey, type AssessmentData } from "../../knowledge/lib/quiz-sync";
import { isCorrect } from "../../src/lib/grading";

const base: AssessmentData = { question_id: "Q-T-0001", question_type: "MULTIPLE_CHOICE", prompt_vi: "p", code: null, options: ["a", "b", "c"], correct_answer: 1, explanation_vi: "e" };

describe("mapAssessment (câu tri thức → QuizQuestion)", () => {
  it("đổi tên kiểu: MULTIPLE_CHOICE → MCQ, DEBUGGING → CODE_READING", () => {
    const m = mapAssessment(base);
    expect(m).toMatchObject({ ok: true, type: "MCQ", options: '["a","b","c"]', answer: "1" });
    expect(mapAssessment({ ...base, question_type: "DEBUGGING" })).toMatchObject({ ok: true, type: "CODE_READING" });
  });
  it("FILL_BLANK mã hóa danh sách đáp án như seed và chấm được bằng bộ chấm hiện có", () => {
    const m = mapAssessment({ ...base, question_type: "FILL_BLANK", options: [], correct_answer: ["BEGIN", "START TRANSACTION"] });
    expect(m.ok).toBe(true);
    if (!m.ok) return;
    expect(m.options).toBe("[]");
    expect(isCorrect({ type: m.type, answer: m.answer }, " start  transaction; ")).toBe(true);
    expect(isCorrect({ type: m.type, answer: m.answer }, "commit")).toBe(false);
  });
  it("TRUE_FALSE giữ lựa chọn [Đúng, Sai] và chấm theo chỉ số", () => {
    const m = mapAssessment({ ...base, question_type: "TRUE_FALSE", options: ["Đúng", "Sai"], correct_answer: 1 });
    expect(m).toMatchObject({ ok: true, type: "TRUE_FALSE", answer: "1" });
    if (m.ok) expect(isCorrect({ type: m.type, answer: m.answer }, "1")).toBe(true);
  });
  it("bỏ qua kiểu chưa hỗ trợ và đáp án sai định dạng", () => {
    expect(mapAssessment({ ...base, question_type: "MULTIPLE_SELECT", correct_answer: [0, 1] }).ok).toBe(false);
    expect(mapAssessment({ ...base, correct_answer: 5 }).ok).toBe(false);
    expect(mapAssessment({ ...base, question_type: "TRUE_FALSE", options: ["Có", "Không"], correct_answer: 0 }).ok).toBe(false);
  });
  it("mọi câu trong dataset thật đều ánh xạ được, trừ MULTIPLE_SELECT", () => {
    const file = path.join(__dirname, "../../knowledge/assessments/assessments.jsonl");
    const rows = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as AssessmentData);
    expect(rows.length).toBeGreaterThan(0);
    for (const a of rows) {
      const m = mapAssessment(a);
      if (a.question_type === "MULTIPLE_SELECT") expect(m.ok, a.question_id).toBe(false);
      else expect(m.ok, `${a.question_id}: ${m.ok ? "" : m.reason}`).toBe(true);
    }
  });
});

describe("pickLessonSlug", () => {
  const links = new Map([["KU-A-B-001", ["zeta", "alpha"]], ["KU-A-B-002", ["beta"]]]);
  it("lấy KU đầu tiên có liên kết, bài đầu theo thứ tự tên (tất định)", () => {
    expect(pickLessonSlug(["KU-A-B-001", "KU-A-B-002"], links)).toBe("alpha");
    expect(pickLessonSlug(["KU-X-Y-009", "KU-A-B-002"], links)).toBe("beta");
  });
  it("không có liên kết → null", () => {
    expect(pickLessonSlug(["KU-X-Y-009"], links)).toBeNull();
  });
  it("khóa ổn định, không trùng khóa seed <slug>#qN", () => {
    expect(kbKey("Q-SQLTXN-0001")).toBe("kb:Q-SQLTXN-0001");
  });
});
