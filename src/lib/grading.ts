/** Chấm điểm câu hỏi – thuần, không phụ thuộc DB. */

export type QuestionType = "MCQ" | "TRUE_FALSE" | "FILL_BLANK" | "PREDICT_OUTPUT" | "CODE_READING" | "SCENARIO";

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  MCQ: "Trắc nghiệm",
  TRUE_FALSE: "Đúng / Sai",
  FILL_BLANK: "Điền khuyết",
  PREDICT_OUTPUT: "Dự đoán output",
  CODE_READING: "Đọc code",
  SCENARIO: "Tình huống thực tế",
};

export interface GradableQuestion {
  type: string;
  answer: string;
}

/** Chuẩn hóa câu trả lời tự luận ngắn: bỏ khoảng trắng thừa, dấu nháy, chữ thường, dấu ; cuối. */
export function normalizeFreeText(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[`"']/g, "")
    .replace(/;+\s*$/, "")
    .replace(/\s+/g, " ");
}

export function isCorrect(q: GradableQuestion, given: string): boolean {
  if (given == null || given === "") return false;
  if (q.type === "FILL_BLANK") {
    let accepted: string[] = [];
    try {
      const parsed = JSON.parse(q.answer);
      accepted = Array.isArray(parsed) ? parsed.map(String) : [String(parsed)];
    } catch {
      accepted = [q.answer];
    }
    const g = normalizeFreeText(given);
    return accepted.some((a) => normalizeFreeText(a) === g);
  }
  return String(given).trim() === String(q.answer).trim();
}

export function scorePercent(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

export function scoreMessage(score: number, passScore = 70, reviewStep = "Cách làm"): { title: string; body: string } {
  if (score === 100) return { title: "Tuyệt đối! 🎯", body: "Bạn nắm bài này rất chắc. Đây là chiến thắng đáng ghi nhận." };
  if (score >= 90) return { title: "Rất vững!", body: "Gần như hoàn hảo. Lướt lại câu sai là xong." };
  if (score >= passScore) return { title: "Qua bài rồi!", body: "Bạn đã hiểu phần trọng tâm. Các câu sai đã được lưu vào Sổ lỗi sai để ôn nhẹ sau." };
  if (score >= 40) return { title: "Sắp được rồi", body: "Bạn đã hiểu một phần. Đọc lại phần tóm tắt 2 phút rồi thử lại nhé — lần sau sẽ khác." };
  return { title: "Không sao cả", body: `Sai là một phần của học. Xem giải thích từng câu, rồi đọc lại bước “${reviewStep}” của bài — chỉ mất vài phút.` };
}
