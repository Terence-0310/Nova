import { describe, expect, it } from "vitest";
import { isCorrect, normalizeFreeText, scorePercent } from "@/lib/grading";

describe("grading", () => {
  it("MCQ so sánh index", () => {
    expect(isCorrect({ type: "MCQ", answer: "2" }, "2")).toBe(true);
    expect(isCorrect({ type: "MCQ", answer: "2" }, "1")).toBe(false);
    expect(isCorrect({ type: "MCQ", answer: "0" }, "")).toBe(false);
  });

  it("FILL_BLANK chấp nhận nhiều đáp án, không phân biệt hoa thường/khoảng trắng/dấu ;", () => {
    const q = { type: "FILL_BLANK", answer: JSON.stringify(["useState", "usestate()"]) };
    expect(isCorrect(q, "  UseState ")).toBe(true);
    expect(isCorrect(q, "useState();")).toBe(true); // bỏ ; cuối → "usestate()"
    expect(isCorrect(q, "usestate();")).toBe(true);
    expect(isCorrect(q, "useEffect")).toBe(false);
  });

  it("normalizeFreeText bỏ dấu nháy", () => {
    expect(normalizeFreeText(' "Ghi   chú" ')).toBe("ghi chú");
  });

  it("scorePercent", () => {
    expect(scorePercent(4, 5)).toBe(80);
    expect(scorePercent(0, 0)).toBe(0);
    expect(scorePercent(2, 3)).toBe(67);
  });
});
