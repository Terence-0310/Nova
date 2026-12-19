import { describe, expect, it } from "vitest";
import { SECTION_COUNT, VISIBLE_STEP_COUNT, stepLabel, stepProgress } from "@/lib/lesson-steps";

describe("bước bài học (nguồn chung cho bài học, Tổng quan, phòng Tập trung)", () => {
  it("giữ 9 chỉ số lưu trong DB, người học thấy 8 bước", () => {
    expect(SECTION_COUNT).toBe(9);
    expect(VISIBLE_STEP_COUNT).toBe(8);
  });
  it("tên bước tiếng Việt; bước 0 cũ hiển thị như bước đầu tiên", () => {
    expect(stepLabel(0)).toBe("Để làm gì");
    expect(stepLabel(3)).toBe("Cách làm");
    expect(stepLabel(8)).toBe("Kiểm tra");
    expect(stepLabel(99)).toBe("Kiểm tra");
  });
  it("% đã xong = số bước đứng trước bước xa nhất đã mở", () => {
    expect(stepProgress(0)).toBe(0);
    expect(stepProgress(1)).toBe(0);
    expect(stepProgress(3)).toBe(25);
    expect(stepProgress(8)).toBe(88);
    expect(stepProgress(9)).toBe(100);
  });
});
