import { describe, expect, it } from "vitest";
import { isTime24, normalizeTime, stepTime } from "@/lib/time-input";

describe("ô nhập giờ 24 giờ", () => {
  it("chỉ nhận HH:mm hợp lệ khi đang gõ", () => {
    expect(isTime24("07:30")).toBe(true);
    expect(isTime24("23:59")).toBe(true);
    expect(isTime24("7:30")).toBe(false);
    expect(isTime24("24:00")).toBe(false);
    expect(isTime24("12:60")).toBe(false);
    expect(isTime24("07:30 AM")).toBe(false);
  });

  it("chuẩn hóa các kiểu gõ tắt", () => {
    expect(normalizeTime("7")).toBe("07:00");
    expect(normalizeTime("19")).toBe("19:00");
    expect(normalizeTime("730")).toBe("07:30");
    expect(normalizeTime("2230")).toBe("22:30");
    expect(normalizeTime("7:5")).toBe("07:05");
    expect(normalizeTime("19h30")).toBe("19:30");
    expect(normalizeTime("19h")).toBe("19:00");
    expect(normalizeTime(" 08.15 ")).toBe("08:15");
    expect(normalizeTime("00:00")).toBe("00:00");
  });

  it("từ chối giờ sai", () => {
    for (const bad of ["", "24", "2400", "1260", "7:60", "abc", "7:30 PM", "12345", "-1"]) expect(normalizeTime(bad)).toBeNull();
  });

  it("đổi phút quay vòng trong 24 giờ", () => {
    expect(stepTime("07:30", 1)).toBe("07:31");
    expect(stepTime("23:59", 1)).toBe("00:00");
    expect(stepTime("00:00", -1)).toBe("23:59");
    expect(stepTime("23:50", 15)).toBe("00:05");
    expect(stepTime("rác", 15)).toBe("00:15");
  });
});
