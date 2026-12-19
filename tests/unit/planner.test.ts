import { describe, expect, it } from "vitest";
import {
  checklistProgress, composeRange, dayWindow, durationMinutes, expandRecurrence, findConflicts, findFreeSlot, intervalOnDay, localDateTime, mergeInput,
  minuteOfDay, monthGrid, moveInterval, overlaps, parseVN, plannerDay, plannerStats, queryTasks, resizeInterval, shiftDay, snapDelta, studyHref,
  toInput, validateRecurrence, validateTask, weekStart, DEFAULT_QUERY, type PlannerTaskDto,
} from "@/lib/planner";
import { suggestDay, type SmartInput } from "@/lib/smart-planner";

const vn = (s: string) => parseVN(s)!;
const base = { title: "Việc", description: "", kind: "PERSONAL", priority: "MEDIUM", status: "TODO", projectId: null, lessonId: null, scheduledStart: "", scheduledEnd: "", dueAt: "" };

function dto(p: Partial<PlannerTaskDto> & { id: number }): PlannerTaskDto {
  return {
    title: `T${p.id}`, description: "", kind: "PERSONAL", priority: "MEDIUM", status: "TODO", studyType: null, origin: "MANUAL", projectId: null, lessonId: null, lesson: null,
    scheduledStart: null, scheduledEnd: null, dueAt: null, completedAt: null, estimateMinutes: null, reminderMinutes: null, recurrence: "NONE", seriesId: null, version: 1,
    checklist: [], updatedAt: "2026-12-18T00:00:00.000Z", ...p,
  };
}

describe("giờ Việt Nam, chính xác tới phút", () => {
  it("parseVN ↔ localDateTime khứ hồi, không phụ thuộc múi giờ máy", () => {
    expect(vn("2026-12-18T07:17").toISOString()).toBe("2026-12-18T00:17:00.000Z");
    expect(localDateTime("2026-12-18T00:17:00.000Z")).toBe("2026-12-18T07:17");
    expect(plannerDay("2026-12-18T17:30:00.000Z")).toBe("2026-12-19"); // 00:30 sáng hôm sau ở VN
    expect(minuteOfDay(vn("2026-12-18T08:43"))).toBe(8 * 60 + 43);
  });
  it("từ chối định dạng sai và ngày không tồn tại", () => {
    for (const bad of ["2026-02-31T10:00", "2026-12-18 10:00", "2026-12-18T24:00", "2026-12-18T10:00:00", "", null, 5]) expect(parseVN(bad)).toBeNull();
  });
  it("07:17–08:43 giữ nguyên phút lẻ (86 phút)", () => {
    const r = composeRange("2026-12-18", "07:17", "08:43")!;
    expect(r).toEqual({ start: "2026-12-18T07:17", end: "2026-12-18T08:43", nextDay: false });
    const t = validateTask({ ...base, scheduledStart: r.start, scheduledEnd: r.end });
    expect(durationMinutes({ start: t.scheduledStart!, end: t.scheduledEnd! })).toBe(86);
    expect(localDateTime(t.scheduledStart!)).toBe("2026-12-18T07:17");
  });
  it("23:47–00:13 sang ngày hôm sau (26 phút), hiện ở cả hai ngày", () => {
    const r = composeRange("2026-12-31", "23:47", "00:13")!;
    expect(r).toEqual({ start: "2026-12-31T23:47", end: "2027-01-01T00:13", nextDay: true });
    const iv = { start: vn(r.start), end: vn(r.end) };
    expect(durationMinutes(iv)).toBe(26);
    expect(intervalOnDay(iv, "2026-12-31")).toEqual({ startMinute: 1427, endMinute: 1440, continuesBefore: false, continuesAfter: true });
    expect(intervalOnDay(iv, "2027-01-01")).toEqual({ startMinute: 0, endMinute: 13, continuesBefore: true, continuesAfter: false });
    expect(intervalOnDay(iv, "2027-01-02")).toBeNull();
  });
  it("giờ bắt đầu = kết thúc là không hợp lệ", () => {
    expect(composeRange("2026-12-18", "10:00", "10:00")).toBeNull();
    expect(() => validateTask({ ...base, scheduledStart: "2026-12-18T10:00", scheduledEnd: "2026-12-18T10:00" })).toThrow(/sau giờ bắt đầu/);
  });
  it("tuần bắt đầu Thứ Hai; lưới tháng đủ tuần", () => {
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // Chủ nhật → Thứ Hai trước đó
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    const g = monthGrid("2026-12-18");
    expect(g[0]).toBe("2026-11-30");
    expect(g.length % 7).toBe(0);
    expect(g).toContain("2026-12-31");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("trùng giờ (nửa mở)", () => {
  const a = { start: vn("2026-12-18T08:00"), end: vn("2026-12-18T09:00") };
  it("hai việc nối tiếp KHÔNG trùng", () => {
    expect(overlaps(a, { start: vn("2026-12-18T09:00"), end: vn("2026-12-18T10:00") })).toBe(false);
    expect(overlaps(a, { start: vn("2026-12-18T07:00"), end: vn("2026-12-18T08:00") })).toBe(false);
  });
  it("chồng 1 phút là trùng; bao trùm là trùng", () => {
    expect(overlaps(a, { start: vn("2026-12-18T08:59"), end: vn("2026-12-18T10:00") })).toBe(true);
    expect(overlaps(a, { start: vn("2026-12-18T08:10"), end: vn("2026-12-18T08:20") })).toBe(true);
  });
  it("findConflicts đánh dấu đúng các việc trùng, bỏ qua việc nối tiếp", () => {
    const tasks = [
      dto({ id: 1, scheduledStart: "2026-12-18T01:00:00.000Z", scheduledEnd: "2026-12-18T02:00:00.000Z" }),
      dto({ id: 2, scheduledStart: "2026-12-18T02:00:00.000Z", scheduledEnd: "2026-12-18T03:00:00.000Z" }),
      dto({ id: 3, scheduledStart: "2026-12-18T02:30:00.000Z", scheduledEnd: "2026-12-18T02:45:00.000Z" }),
      dto({ id: 4 }),
    ];
    expect([...findConflicts(tasks)].sort()).toEqual([2, 3]);
  });
  it("findFreeSlot tìm khoảng trống thật, chấp nhận vừa khít", () => {
    const busy = [a, { start: vn("2026-12-18T09:30"), end: vn("2026-12-18T10:00") }];
    const s = findFreeSlot({ start: vn("2026-12-18T08:00"), end: vn("2026-12-18T12:00") }, busy, 30)!;
    expect(localDateTime(s.start)).toBe("2026-12-18T09:00");
    expect(localDateTime(s.end)).toBe("2026-12-18T09:30");
    expect(findFreeSlot({ start: vn("2026-12-18T08:00"), end: vn("2026-12-18T09:00") }, busy, 1)).toBeNull();
    expect(findFreeSlot({ start: vn("2026-12-18T08:00"), end: vn("2026-12-18T09:00") }, [], 0)).toBeNull();
  });
});

describe("kéo thả", () => {
  it("chỉ làm tròn ĐỘ DỜI: 07:17 kéo ~12 phút → 07:27 (phút lẻ giữ nguyên)", () => {
    const d = snapDelta(12, 1, 5);
    expect(d).toBe(10);
    const r = moveInterval({ start: vn("2026-12-18T07:17"), end: vn("2026-12-18T08:43") }, d);
    expect(localDateTime(r.start)).toBe("2026-12-18T07:27");
    expect(localDateTime(r.end)).toBe("2026-12-18T08:53");
  });
  it("bước 1 phút (Alt) và kéo lên", () => {
    expect(snapDelta(7, 1, 1)).toBe(7);
    expect(snapDelta(-13, 1, 5)).toBe(-15);
    expect(snapDelta(2, 1, 5)).toBe(0);
    expect(snapDelta(NaN, 1, 5)).toBe(0);
  });
  it("kéo qua nửa đêm và đổi độ dài tối thiểu 1 phút", () => {
    const r = moveInterval({ start: vn("2026-12-18T23:30"), end: vn("2026-12-18T23:50") }, 17);
    expect(localDateTime(r.start)).toBe("2026-12-18T23:47");
    expect(localDateTime(r.end)).toBe("2026-12-19T00:07");
    const z = resizeInterval({ start: vn("2026-12-18T10:00"), end: vn("2026-12-18T10:30") }, -120);
    expect(durationMinutes(z)).toBe(1);
  });
});

describe("lặp lại", () => {
  const first = { start: vn("2026-12-18T19:00"), end: vn("2026-12-18T19:45") }; // Thứ Sáu
  it("hằng ngày tới hết ngày kết thúc, giữ giờ tường", () => {
    const o = expandRecurrence(first, "DAILY", "2026-12-21");
    expect(o.map((x) => localDateTime(x.start))).toEqual(["2026-12-18T19:00", "2026-12-19T19:00", "2026-12-20T19:00", "2026-12-21T19:00"]);
  });
  it("Thứ 2–6 bỏ cuối tuần; hằng tuần cách 7 ngày", () => {
    expect(expandRecurrence(first, "WEEKDAYS", "2026-12-22").map((x) => plannerDay(x.start))).toEqual(["2026-12-18", "2026-12-21", "2026-12-22"]);
    expect(expandRecurrence(first, "WEEKLY", "2027-01-08").map((x) => plannerDay(x.start))).toEqual(["2026-12-18", "2026-12-25", "2027-01-01", "2027-01-08"]);
  });
  it("tối đa 100 lần", () => {
    expect(expandRecurrence(first, "DAILY", "2027-12-31").length).toBe(100);
  });
  it("validateRecurrence", () => {
    expect(validateRecurrence({})).toEqual({ rule: "NONE", until: null });
    expect(() => validateRecurrence({ recurrence: "DAILY" })).toThrow();
    expect(() => validateRecurrence({ recurrence: "HOURLY", recurrenceUntil: "2026-12-20" })).toThrow();
    expect(validateRecurrence({ recurrence: "WEEKLY", recurrenceUntil: "2027-01-08" })).toEqual({ rule: "WEEKLY", until: "2027-01-08" });
  });
});

describe("kiểm tra dữ liệu (chống gán hàng loạt, XSS là dữ liệu thường)", () => {
  it("bỏ qua khóa lạ: userId, version, completedAt, seriesId", () => {
    const t = validateTask({ ...base, userId: 999, version: 50, completedAt: "2020-01-01T00:00", seriesId: "x" }) as Record<string, unknown>;
    expect(t.userId).toBeUndefined();
    expect(t.version).toBeUndefined();
    expect(t.completedAt).toBeUndefined();
    expect(t.seriesId).toBeUndefined();
  });
  it("mergeInput chỉ phủ khóa được phép", () => {
    const m = mergeInput(toInput(dto({ id: 1, title: "Cũ" })), { title: "Mới", userId: 2, version: 9 });
    expect(m.title).toBe("Mới");
    expect(m.userId).toBeUndefined();
    expect(m.version).toBeUndefined();
  });
  it("giữ nguyên chuỗi HTML (React tự thoát khi hiển thị), bỏ ký tự điều khiển", () => {
    expect(validateTask({ ...base, title: "<img src=x onerror=alert(1)>\u0007" }).title).toBe("<img src=x onerror=alert(1)>");
  });
  it("ràng buộc liên kết học tập", () => {
    expect(() => validateTask({ ...base, lessonId: 3 })).toThrow(/học tập/);
    expect(() => validateTask({ ...base, kind: "STUDY", studyType: "LESSON" })).toThrow(/chọn bài học/);
    expect(() => validateTask({ ...base, kind: "STUDY", studyType: "FLASHCARDS", lessonId: 2 })).toThrow();
    expect(validateTask({ ...base, kind: "STUDY", studyType: "LESSON", lessonId: 2 }).lessonId).toBe(2);
  });
  it("giới hạn độ dài, số, việc con", () => {
    expect(() => validateTask({ ...base, title: "x".repeat(201) })).toThrow();
    expect(() => validateTask({ ...base, title: "   " })).toThrow();
    expect(() => validateTask({ ...base, estimateMinutes: 1.5 })).toThrow();
    expect(() => validateTask({ ...base, reminderMinutes: 5 })).toThrow(/giờ bắt đầu/);
    expect(() => validateTask({ ...base, checklist: Array.from({ length: 51 }, () => ({ text: "a", done: false })) })).toThrow(/50/);
    expect(() => validateTask({ ...base, checklist: [{ text: "a", done: "yes" }] })).toThrow();
    expect(() => validateTask({ ...base, scheduledStart: "2026-12-18T10:00", scheduledEnd: "2026-12-26T10:01" })).toThrow(/7 ngày/);
    expect(() => validateTask({ ...base, scheduledStart: "2026-12-18T10:00" })).toThrow(/cả giờ/);
    expect(() => validateTask([])).toThrow();
  });
});

describe("liên kết, tiến độ, thống kê, tìm kiếm", () => {
  it("studyHref mở đúng trang học", () => {
    const lesson = { slug: "ham-function", title: "Hàm" };
    expect(studyHref({ kind: "STUDY", studyType: "LESSON", lesson })).toBe("/lessons/ham-function");
    expect(studyHref({ kind: "STUDY", studyType: "FLASHCARDS", lesson: null })).toBe("/review");
    expect(studyHref({ kind: "STUDY", studyType: "MISTAKES", lesson: null })).toBe("/mistakes");
    expect(studyHref({ kind: "STUDY", studyType: "FOCUS", lesson })).toBe("/focus?lesson=ham-function");
    expect(studyHref({ kind: "WORK", studyType: null, lesson: null })).toBeNull();
  });
  it("checklistProgress", () => {
    expect(checklistProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
    expect(checklistProgress([{ done: true }, { done: false }, { done: true }])).toEqual({ done: 2, total: 3, percent: 67 });
  });
  it("plannerStats chỉ tính phần trong khoảng; đúng hạn/quá hạn", () => {
    const w = dayWindow("2026-12-14");
    const tasks = [
      dto({ id: 1, kind: "STUDY", status: "DONE", dueAt: "2026-12-16T10:00:00.000Z", completedAt: "2026-12-15T10:00:00.000Z", scheduledStart: "2026-12-15T01:00:00.000Z", scheduledEnd: "2026-12-15T02:30:00.000Z" }),
      dto({ id: 2, status: "DONE", dueAt: "2026-12-15T00:00:00.000Z", completedAt: "2026-12-16T00:00:00.000Z" }),
      dto({ id: 3, dueAt: "2026-12-10T00:00:00.000Z" }),
      // 23:00 CN 20/12 → 01:00 T2 21/12 (VN): chỉ 60 phút thuộc tuần 14–20
      dto({ id: 4, kind: "WORK", scheduledStart: "2026-12-20T16:00:00.000Z", scheduledEnd: "2026-12-20T18:00:00.000Z" }),
    ];
    const s = plannerStats(tasks, new Date("2026-12-18T00:00:00Z"), "2026-12-14", "2026-12-20");
    expect(w.start.toISOString()).toBe("2026-12-13T17:00:00.000Z");
    expect(s.doneInRange).toBe(2);
    expect(s.onTimeRate).toBe(50);
    expect(s.overdue).toBe(1);
    expect(s.plannedStudyMinutes).toBe(90);
    expect(s.byKind.WORK).toBe(60);
  });
  it("queryTasks: tìm không dấu, lọc, sắp xếp ổn định", () => {
    const tasks = [
      dto({ id: 1, title: "Ôn tập SQL", priority: "LOW", dueAt: "2026-12-20T00:00:00.000Z" }),
      dto({ id: 2, title: "Viết báo cáo", priority: "HIGH", kind: "WORK", projectId: 7 }),
      dto({ id: 3, title: "Đọc sách", status: "DONE", dueAt: "2026-12-19T00:00:00.000Z" }),
    ];
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, q: "on tap" }).map((t) => t.id)).toEqual([1]);
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, q: "doc" }).map((t) => t.id)).toEqual([]); // mặc định ẩn việc đã xong
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, status: "ALL", q: "doc" }).map((t) => t.id)).toEqual([3]);
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, status: "ALL" }).map((t) => t.id)).toEqual([3, 1, 2]); // theo hạn, không hạn ở cuối
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, sort: "priority" }).map((t) => t.id)).toEqual([2, 1]);
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, project: 7 }).map((t) => t.id)).toEqual([2]);
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, project: "NONE", kind: "PERSONAL" }).map((t) => t.id)).toEqual([1]);
  });

  it("queryTasks: hòa hạn chót (hoặc ưu tiên) thì theo giờ bắt đầu, việc chưa xếp giờ xuống cuối", () => {
    const tasks = [
      dto({ id: 1, title: "Mua sách" }),
      dto({ id: 2, title: "Chạy bộ", scheduledStart: "2026-12-19T10:00:00.000Z", scheduledEnd: "2026-12-19T10:40:00.000Z" }),
      dto({ id: 3, title: "Nộp báo cáo", dueAt: "2026-12-18T10:00:00.000Z" }),
      dto({ id: 4, title: "Ôn SQL", scheduledStart: "2026-12-19T00:30:00.000Z", scheduledEnd: "2026-12-19T01:15:00.000Z" }),
      dto({ id: 5, title: "Học HTTP", scheduledStart: "2026-12-20T12:00:00.000Z", scheduledEnd: "2026-12-20T13:00:00.000Z" }),
    ];
    expect(queryTasks(tasks, DEFAULT_QUERY).map((t) => t.id)).toEqual([3, 4, 2, 5, 1]);
    expect(queryTasks(tasks, { ...DEFAULT_QUERY, sort: "priority" }).map((t) => t.id)).toEqual([4, 2, 5, 3, 1]);
  });
});

describe("Smart Planner", () => {
  const lessons = [
    { id: 1, slug: "a", title: "Bài A", minutes: 20, status: "IN_PROGRESS" },
    { id: 2, slug: "b", title: "Bài B", minutes: 25, status: "NOT_STARTED" },
    { id: 3, slug: "c", title: "Bài C", minutes: 15, status: "NEEDS_REVIEW" },
  ];
  const input = (p: Partial<SmartInput> = {}): SmartInput => ({
    day: "2026-12-19", now: new Date("2026-12-18T12:00:00Z"), windowStart: "19:00", windowEnd: "22:00", dailyGoalMinutes: 60, studiedMinutesToday: 0,
    scheduled: [], unscheduled: [], dueCards: 0, openMistakes: 0, lessons, nextLessonIds: [2], ...p,
  });

  it("ưu tiên: thẻ đến hạn → chưa vững → lỗi sai → đang học → bài tiếp; dừng khi đủ mục tiêu", () => {
    const s = suggestDay(input({ dueCards: 12, openMistakes: 3 }));
    // Quy tắc: còn thiếu phút so với mục tiêu thì xếp thêm một mục. 6+15+6+20 = 47 < 60 → xếp "Bài B" (25) → 72 ≥ 60 → dừng.
    expect(s.map((x) => x.key)).toEqual(["cards", "lesson-3", "mistakes", "lesson-1", "lesson-2"]);
    expect(s[0]).toMatchObject({ studyType: "FLASHCARDS", minutes: 6, start: vn("2026-12-19T19:00").toISOString() });
    expect(s.reduce((m, x) => m + x.minutes, 0)).toBe(72);
    // Mục tiêu thấp hơn → dừng sớm hơn
    expect(suggestDay(input({ dueCards: 12, openMistakes: 3, dailyGoalMinutes: 20 })).map((x) => x.key)).toEqual(["cards", "lesson-3"]);
  });
  it("tránh khoảng bận, chừa 5 phút nghỉ, không trùng với nhau", () => {
    const busy = { id: 9, kind: "WORK" as const, studyType: null, lessonId: null, start: vn("2026-12-19T19:00").toISOString(), end: vn("2026-12-19T20:00").toISOString(), done: false };
    const s = suggestDay(input({ scheduled: [busy] }));
    expect(localDateTime(s[0].start)).toBe("2026-12-19T20:00"); // nối tiếp ngay sau việc bận (không trùng)
    for (let i = 1; i < s.length; i++) expect(+new Date(s[i].start)).toBeGreaterThanOrEqual(+new Date(s[i - 1].end) + 5 * 60_000);
    for (const x of s) expect(overlaps(x, busy)).toBe(false);
  });
  it("trừ phút đã học hôm nay và việc học đã xếp; đủ mục tiêu thì không gợi ý việc học", () => {
    const today = input({ day: "2026-12-18", now: vn("2026-12-18T08:00"), studiedMinutesToday: 60 });
    expect(suggestDay(today)).toEqual([]);
    const planned = { id: 5, kind: "STUDY" as const, studyType: "LESSON" as const, lessonId: 1, start: vn("2026-12-19T07:00").toISOString(), end: vn("2026-12-19T08:00").toISOString(), done: false };
    expect(suggestDay(input({ scheduled: [planned] }))).toEqual([]);
  });
  it("việc học qua nửa đêm chỉ tính phần thuộc ngày đó vào mục tiêu", () => {
    // 23:47 → 00:13: ngày 19 chỉ có 13 phút. Mục tiêu 20 → còn thiếu 7 phút nên vẫn gợi ý.
    const night = { id: 5, kind: "STUDY" as const, studyType: null, lessonId: null, start: vn("2026-12-19T23:47").toISOString(), end: vn("2026-12-20T00:13").toISOString(), done: false };
    expect(suggestDay(input({ dailyGoalMinutes: 20, scheduled: [night] })).length).toBeGreaterThan(0);
    // Ngày 20 có 13 phút → còn thiếu 7
    expect(suggestDay(input({ day: "2026-12-20", dailyGoalMinutes: 20, scheduled: [night] })).length).toBeGreaterThan(0);
    // Mục tiêu 13 → ngày 19 đã đủ
    expect(suggestDay(input({ dailyGoalMinutes: 13, scheduled: [night] }))).toEqual([]);
  });
  it("không gợi ý giờ đã qua; ngày đã qua thì rỗng", () => {
    const s = suggestDay(input({ day: "2026-12-18", now: vn("2026-12-18T20:17") }));
    expect(localDateTime(s[0].start) >= "2026-12-18T20:20").toBe(true);
    expect(suggestDay(input({ day: "2026-12-17", now: vn("2026-12-18T08:00") }))).toEqual([]);
  });
  it("việc có hạn chót gần được xếp trước, kể cả khi đã đủ mục tiêu học", () => {
    const s = suggestDay(input({ studiedMinutesToday: 0, dailyGoalMinutes: 0, unscheduled: [{ id: 7, title: "Nộp báo cáo", kind: "WORK", studyType: null, lessonId: null, priority: "HIGH", dueAt: vn("2026-12-20T09:00").toISOString(), estimateMinutes: 45 }] }));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ taskId: 7, minutes: 45, reason: "Sắp tới hạn" });
  });
  it("không còn chỗ trống → không gợi ý", () => {
    const full = { id: 1, kind: "PERSONAL" as const, studyType: null, lessonId: null, start: vn("2026-12-19T19:00").toISOString(), end: vn("2026-12-19T22:00").toISOString(), done: false };
    expect(suggestDay(input({ scheduled: [full], dueCards: 5 }))).toEqual([]);
  });
});
