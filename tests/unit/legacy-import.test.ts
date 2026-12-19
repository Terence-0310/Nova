import { describe, expect, it } from "vitest";
import { classifyState, parseLegacy } from "../../src/lib/legacy-import";

const naState = { scores: { 1: { best: 5, last: 4, attempts: 2, missed: [2] }, 3: { best: 2, last: 2, attempts: 1, missed: [0, 1, 9, -1] } }, notes: { 1: "ghi chú bài 1" }, done: { 1: true }, theme: "dark" };
const daState = { "ban-do": 5, git: 6 };
const roadmapState = {
  done: { "V00-0": 1, "V00-boss": 1, "khong-hop-le": 1 },
  doneAt: { "V00-0": "2026-11-20" },
  quiz: { "V00-0": 0.8 },
  notes: { "V00-0": { guess: "Một lần", practice: "" } },
  crit: { "V00-boss": { 0: true, 1: true, 3: true } },
  mist: [{ id: "V00-1", q: "Câu hỏi?", your: "A", right: "B", w: "vì" }],
  scope: "all",
  days: 30,
  start: "2026-11-01",
};

describe("đọc tiến độ localStorage cũ", () => {
  it("nhận diện đúng 3 kiểu trạng thái (2 trang dùng chung khóa nova-academy-v1)", () => {
    expect(classifyState(naState)).toBe("na");
    expect(classifyState(daState)).toBe("da");
    expect(classifyState(roadmapState)).toBe("roadmap");
    expect(classifyState({ foo: "bar" })).toBeNull();
  });

  it("đọc định dạng nút xuất (keys là chuỗi JSON)", () => {
    const r = parseLegacy({ format: "nova-legacy-export", keys: { "nova-academy-v1": JSON.stringify(naState), "nova-roadmap-v1": JSON.stringify(roadmapState) } });
    expect(r.sources).toEqual(["Nova-Academy.html", "lo-trinh-hoc-nova.html"]);
    expect(r.data.na!.scores[1]).toEqual({ best: 5, last: 4, attempts: 2, missed: [2] });
    expect(r.data.na!.scores[3].missed).toEqual([0, 1, 9]);
    expect(r.data.na!.done).toEqual([1]);
    expect(r.data.theme).toBe("dark");
    expect(r.data.roadmap!.done).toEqual({ "V00-0": "2026-11-20", "V00-boss": null });
    expect(r.data.roadmap!.crit["V00-boss"]).toEqual([true, true, false, true]);
    expect(r.data.roadmap!.notes["V00-0"]).toEqual({ guess: "Một lần" });
    expect(r.data.roadmap!.scope).toBe("all");
  });

  it("đọc file xuất trực tiếp và chuỗi JSON dán vào", () => {
    expect(parseLegacy(naState).data.na).not.toBeNull();
    expect(parseLegacy(JSON.stringify({ "nova-academy-v1": daState })).data.da).toEqual(daState);
  });

  it("báo khi không có dữ liệu Nova", () => {
    const r = parseLegacy({ hello: 1 });
    expect(r.sources).toHaveLength(0);
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(parseLegacy("không phải json").sources).toHaveLength(0);
  });
});
