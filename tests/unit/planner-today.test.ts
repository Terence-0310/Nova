import { describe, expect, it } from "vitest";
import { parseVN, type PlannerTaskDto } from "@/lib/planner";
import { agendaForDay, dayRange, freeTime, nextUp, parseFreeWindow, planVsActual, priorityTasks } from "@/lib/planner-today";

const vn = (s: string) => parseVN(s)!;
const iso = (s: string) => vn(s).toISOString();
function dto(p: Partial<PlannerTaskDto> & { id: number }): PlannerTaskDto {
  return {
    title: `T${p.id}`, description: "", kind: "PERSONAL", priority: "MEDIUM", status: "TODO", studyType: null, origin: "MANUAL", projectId: null, lessonId: null, lesson: null,
    scheduledStart: null, scheduledEnd: null, dueAt: null, completedAt: null, estimateMinutes: null, reminderMinutes: null, recurrence: "NONE", seriesId: null, version: 1,
    checklist: [], updatedAt: "2026-12-18T00:00:00.000Z", ...p,
  };
}
const at = (id: number, s: string, e: string, extra: Partial<PlannerTaskDto> = {}) => dto({ id, scheduledStart: iso(s), scheduledEnd: iso(e), ...extra });
const DAY = "2026-12-18";
const WIN = { from: "07:00", to: "22:30" };

describe("khung giờ rảnh", () => {
  it("đọc giá trị đã lưu; sai thì về mặc định", () => {
    expect(parseFreeWindow({ from: "06:15", to: "21:45" })).toEqual({ from: "06:15", to: "21:45" });
    for (const bad of [null, "x", { from: "7:00", to: "22:00" }, { from: "22:00", to: "07:00" }, { from: "10:00", to: "10:00" }]) {
      expect(parseFreeWindow(bad)).toEqual({ from: "07:00", to: "22:30" });
    }
  });
});

describe("thời gian rảnh", () => {
  const morning = vn(`${DAY}T06:00`);
  it("trừ việc đã xếp, giữ phút lẻ (07:17–08:43)", () => {
    const f = freeTime(DAY, WIN, [{ start: vn(`${DAY}T07:17`), end: vn(`${DAY}T08:43`) }], morning);
    expect(f.windowMinutes).toBe(15 * 60 + 30);
    expect(f.freeMinutes).toBe(15 * 60 + 30 - 86);
    expect(f.slots[0]).toMatchObject({ minutes: 17 });
    expect(f.longest!.minutes).toBe(22 * 60 + 30 - (8 * 60 + 43));
  });
  it("hôm nay: phần đã qua không còn rảnh", () => {
    const f = freeTime(DAY, WIN, [], vn(`${DAY}T20:00`));
    expect(f.freeMinutes).toBe(150);
  });
  it("việc chồng nhau và việc qua nửa đêm chỉ trừ một lần, chỉ phần trong khung", () => {
    const busy = [
      { start: vn(`${DAY}T09:00`), end: vn(`${DAY}T10:00`) },
      { start: vn(`${DAY}T09:30`), end: vn(`${DAY}T10:30`) },
      { start: vn(`${DAY}T22:15`), end: vn("2026-12-19T00:20") },
    ];
    const f = freeTime(DAY, WIN, busy, morning);
    expect(f.freeMinutes).toBe(15 * 60 + 30 - 90 - 15);
  });
  it("ngày đã qua hoặc khung sai → 0", () => {
    expect(freeTime("2026-12-17", WIN, [], vn(`${DAY}T08:00`)).freeMinutes).toBe(0);
    expect(freeTime(DAY, { from: "10:00", to: "09:00" }, [], morning).freeMinutes).toBe(0);
  });
});

describe("lịch trong ngày", () => {
  it("sắp theo giờ, gồm cả việc 23:45–00:20 ở hai ngày", () => {
    const tasks = [at(1, `${DAY}T10:00`, `${DAY}T11:00`), at(2, `${DAY}T07:17`, `${DAY}T08:43`), at(3, `${DAY}T23:45`, "2026-12-19T00:20"), dto({ id: 4 })];
    expect(agendaForDay(tasks, DAY).map((a) => a.task.id)).toEqual([2, 1, 3]);
    const next = agendaForDay(tasks, "2026-12-19");
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ startMinute: 0, endMinute: 20, continuesBefore: true });
  });
  it("việc tiếp theo: đang diễn ra hoặc sắp tới, bỏ việc đã xong", () => {
    const tasks = [at(1, `${DAY}T08:00`, `${DAY}T09:00`), at(2, `${DAY}T09:30`, `${DAY}T10:00`, { status: "DONE" }), at(3, `${DAY}T11:00`, `${DAY}T12:00`)];
    expect(nextUp(tasks, vn(`${DAY}T08:30`))?.id).toBe(1);
    expect(nextUp(tasks, vn(`${DAY}T09:00`))?.id).toBe(3);
    expect(nextUp(tasks, vn(`${DAY}T12:00`))).toBeNull();
  });
});

describe("việc ưu tiên", () => {
  it("quá hạn → hạn hôm nay → sắp tới hạn → ưu tiên cao; bỏ việc đã xong", () => {
    const now = vn(`${DAY}T09:00`);
    const tasks = [
      dto({ id: 1, priority: "HIGH" }),
      dto({ id: 2, dueAt: iso(`${DAY}T08:59`) }),
      dto({ id: 3, dueAt: iso(`${DAY}T23:59`) }),
      dto({ id: 4, dueAt: iso("2026-12-20T08:00") }),
      dto({ id: 5, dueAt: iso("2026-12-25T08:00") }),
      dto({ id: 6, dueAt: iso("2026-12-01T08:00"), status: "DONE" }),
    ];
    expect(priorityTasks(tasks, now).map((p) => [p.task.id, p.reason])).toEqual([[2, "OVERDUE"], [3, "DUE_TODAY"], [4, "DUE_SOON"], [1, "HIGH"]]);
    expect(priorityTasks(tasks, now, 2)).toHaveLength(2);
  });
});

describe("dự kiến và thực tế", () => {
  it("tách phút đã xếp lịch khỏi phút học thật; đánh dấu xong không tạo phút học", () => {
    const tasks = [
      at(1, `${DAY}T07:17`, `${DAY}T08:43`, { kind: "STUDY", status: "DONE" }),
      at(2, `${DAY}T23:45`, "2026-12-19T00:20", { kind: "STUDY" }),
      at(3, `${DAY}T13:00`, `${DAY}T14:00`, { kind: "WORK" }),
      dto({ id: 4, estimateMinutes: 40 }),
      dto({ id: 5, estimateMinutes: 25, status: "DONE" }),
    ];
    const r = planVsActual(tasks, { [DAY]: 12 }, [DAY, "2026-12-19"]);
    expect(r.days[0]).toEqual({ day: DAY, plannedStudy: 86 + 15, plannedAll: 86 + 15 + 60, actualStudy: 12, scheduled: 3, done: 1 });
    // Ngày sau: chỉ phần 00:00–00:20, không đếm lại là một việc mới
    expect(r.days[1]).toEqual({ day: "2026-12-19", plannedStudy: 20, plannedAll: 20, actualStudy: 0, scheduled: 0, done: 0 });
    expect(r.actualStudy).toBe(12);
    expect(r.unscheduledEstimate).toBe(40);
    expect(r.unscheduledCount).toBe(1);
  });
  it("dãy ngày qua năm mới", () => {
    expect(dayRange("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("Smart Planner tôn trọng điều kiện tiên quyết", async () => {
  const { nextLessonCandidates } = await import("@/lib/smart-planner");
  it("chỉ gợi ý bài mới đã đủ điều kiện, giữ thứ tự lộ trình", () => {
    const lessons = [
      { id: 1, status: "PASSED", ready: true },
      { id: 2, status: "NOT_STARTED", ready: false }, // chưa đủ điều kiện → bỏ qua
      { id: 3, status: "NOT_STARTED", ready: true },
      { id: 4, status: "IN_PROGRESS", ready: true },
      { id: 5, status: "NOT_STARTED", ready: true },
      { id: 6, status: "NOT_STARTED", ready: true },
      { id: 7, status: "NOT_STARTED", ready: true },
    ];
    expect(nextLessonCandidates(lessons)).toEqual([3, 5, 6]);
    expect(nextLessonCandidates(lessons.map((l) => ({ ...l, ready: false })))).toEqual([]);
  });
});
