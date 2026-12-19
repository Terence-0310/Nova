import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  LIMITS, PlannerValidationError, durationMinutes, expandRecurrence, isDay, isHHmm, mergeInput, plannerDay, shiftDay, toInput,
  validateRecurrence, validateTask, type PlannerTaskDto, type ValidTask,
} from "@/lib/planner";
import { nextLessonCandidates, suggestDay } from "@/lib/smart-planner";
import { dayRange } from "@/lib/planner-today";
import { getRoadmap } from "./progress";
import { hhmm } from "@/lib/dates";

export class PlannerError extends Error {
  constructor(message: string, public status = 400, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

const include = { lesson: { select: { slug: true, title: true } }, checklist: { orderBy: [{ position: "asc" }, { id: "asc" }] } } satisfies Prisma.PlannerTaskInclude;
type Row = Prisma.PlannerTaskGetPayload<{ include: typeof include }>;
const iso = (d: Date | null) => d?.toISOString() ?? null;

export function taskDto(t: Row): PlannerTaskDto {
  return {
    id: t.id, title: t.title, description: t.description, kind: t.kind, priority: t.priority, status: t.status, studyType: t.studyType, origin: t.origin,
    projectId: t.projectId, lessonId: t.lessonId, lesson: t.lesson,
    scheduledStart: iso(t.scheduledStart), scheduledEnd: iso(t.scheduledEnd), dueAt: iso(t.dueAt), completedAt: iso(t.completedAt),
    estimateMinutes: t.estimateMinutes, reminderMinutes: t.reminderMinutes, recurrence: t.recurrence, seriesId: t.seriesId, version: t.version,
    checklist: t.checklist.map(({ id, text, done }) => ({ id, text, done })), updatedAt: t.updatedAt.toISOString(),
  };
}

function parse<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PlannerValidationError) throw new PlannerError(e.message);
    throw e;
  }
}

/** Giới hạn để một tài khoản không làm phình DB (lịch cá nhân hiếm khi vượt). */
const MAX_TASKS = 5000;
const MAX_PROJECTS = 100;

export async function getPlanner(userId: number) {
  const [tasks, projects] = await Promise.all([
    prisma.plannerTask.findMany({ where: { userId }, include, orderBy: [{ scheduledStart: "asc" }, { id: "asc" }], take: MAX_TASKS }),
    prisma.plannerProject.findMany({ where: { userId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return { tasks: tasks.map(taskDto), projects };
}

/**
 * Dữ liệu lịch cho Tổng quan — cùng nguồn PlannerTask với trang Lịch & công việc, chỉ lấy phần cần:
 * - việc có giờ trong khoảng [from, to) (lịch tháng + lịch hôm nay, gồm việc qua nửa đêm),
 * - việc chưa xong có hạn chót tới `to` hoặc ưu tiên cao (khối "Cần chú ý").
 */
export async function getPlannerOverview(userId: number, fromDay: string, toDay: string) {
  const from = new Date(`${fromDay}T00:00:00+07:00`);
  const to = new Date(`${shiftDay(toDay, 1)}T00:00:00+07:00`);
  const rows = await prisma.plannerTask.findMany({
    where: {
      userId,
      OR: [
        { scheduledStart: { lt: to }, scheduledEnd: { gt: from } },
        { status: { not: "DONE" }, dueAt: { lt: to } },
        { status: { not: "DONE" }, priority: "HIGH" },
      ],
    },
    include,
    orderBy: [{ scheduledStart: "asc" }, { id: "asc" }],
    take: 1000,
  });
  return rows.map(taskDto);
}

/**
 * Báo cáo kế hoạch ↔ thực tế cho các ngày [fromDay, toDay]: việc có giờ trong khoảng, việc xong trong khoảng
 * (để tính tỉ lệ đúng hạn) và việc chưa xong đã quá hạn; kèm phút học thật từng ngày.
 */
export async function getPlanReport(userId: number, fromDay: string, toDay: string, now = new Date()) {
  const from = new Date(`${fromDay}T00:00:00+07:00`);
  const to = new Date(`${shiftDay(toDay, 1)}T00:00:00+07:00`);
  const days = dayRange(fromDay, toDay);
  const [rows, studied] = await Promise.all([
    prisma.plannerTask.findMany({
      where: {
        userId,
        OR: [
          { scheduledStart: { lt: to }, scheduledEnd: { gt: from } },
          { completedAt: { gte: from, lt: to } },
          { status: { not: "DONE" }, dueAt: { lt: now } },
          { status: { not: "DONE" }, scheduledStart: null },
        ],
      },
      include,
      take: MAX_TASKS,
    }),
    studiedMinutes(userId, days),
  ]);
  return { tasks: rows.map(taskDto), studied, days };
}

/**
 * Mọi thay đổi lịch của một người dùng chạy tuần tự (khóa hàng User trong giao dịch):
 * hai request đồng thời không thể cùng chiếm một khung giờ.
 */
async function locked<T>(userId: number, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    return fn(tx);
  });
}

async function checkRefs(tx: Prisma.TransactionClient, userId: number, input: ValidTask) {
  if (input.projectId !== null && !(await tx.plannerProject.findFirst({ where: { id: input.projectId, userId }, select: { id: true } }))) throw new PlannerError("Không tìm thấy dự án.", 404);
  if (input.lessonId !== null && !(await tx.lesson.findUnique({ where: { id: input.lessonId }, select: { id: true } }))) throw new PlannerError("Không tìm thấy bài học.", 404);
}

async function assertFree(tx: Prisma.TransactionClient, userId: number, slots: { start: Date; end: Date }[], exclude: number[]) {
  for (const s of slots) {
    const clash = await tx.plannerTask.findFirst({
      where: { userId, ...(exclude.length ? { id: { notIn: exclude } } : {}), scheduledStart: { lt: s.end }, scheduledEnd: { gt: s.start } },
      select: { id: true, title: true, scheduledStart: true },
    });
    if (clash) throw new PlannerError(`Trùng giờ với “${clash.title}”. Chọn khung giờ khác.`, 409, { conflictId: clash.id });
  }
}

const log = (tx: Prisma.TransactionClient, userId: number, type: string, message: string, meta: object) =>
  tx.activityLog.create({ data: { userId, type, message: message.slice(0, 300), meta: JSON.stringify(meta) } });

function dataOf(input: ValidTask, prev?: Row) {
  const { checklist: _c, ...fields } = input;
  void _c;
  const timeChanged = !prev || prev.scheduledStart?.getTime() !== input.scheduledStart?.getTime() || prev.reminderMinutes !== input.reminderMinutes;
  return {
    ...fields,
    // Hoàn thành công việc chỉ ghi thời điểm xong — không trao XP, không tạo StudySession, không đổi tiến độ bài học.
    completedAt: input.status === "DONE" ? prev?.completedAt ?? new Date() : null,
    ...(timeChanged ? { reminderSentAt: null } : {}),
  };
}

export async function createTask(userId: number, raw: unknown) {
  const input = parse(() => validateTask(raw));
  const { rule, until } = parse(() => validateRecurrence(raw));
  return locked(userId, async (tx) => {
    if ((await tx.plannerTask.count({ where: { userId } })) >= MAX_TASKS) throw new PlannerError("Đã đạt giới hạn 5.000 công việc. Hãy xóa bớt việc cũ.", 409);
    await checkRefs(tx, userId, input);
    let slots: { start: Date; end: Date }[] = [];
    if (rule !== "NONE") {
      if (!input.scheduledStart || !input.scheduledEnd) throw new PlannerError("Việc lặp lại cần có giờ bắt đầu và kết thúc.");
      const firstDay = plannerDay(input.scheduledStart);
      if (until! < firstDay) throw new PlannerError("Ngày kết thúc lặp phải từ ngày bắt đầu trở đi.");
      if (until! > shiftDay(firstDay, LIMITS.maxSeriesDays)) throw new PlannerError("Chuỗi lặp tối đa 180 ngày.");
      if (durationMinutes({ start: input.scheduledStart, end: input.scheduledEnd }) > (rule === "WEEKLY" ? 7 : 1) * 1440) throw new PlannerError("Mỗi lần lặp phải ngắn hơn khoảng cách giữa hai lần.");
      slots = expandRecurrence({ start: input.scheduledStart, end: input.scheduledEnd }, rule, until);
    } else if (input.scheduledStart && input.scheduledEnd) slots = [{ start: input.scheduledStart, end: input.scheduledEnd }];
    await assertFree(tx, userId, slots, []);
    const seriesId = slots.length > 1 ? randomUUID() : null;
    const base = dataOf(input);
    const checklist = { create: input.checklist.map((c, position) => ({ ...c, position })) };
    const created: Row[] = [];
    for (const s of slots.length ? slots : [null]) {
      created.push(
        await tx.plannerTask.create({
          data: { ...base, userId, recurrence: seriesId ? rule : "NONE", seriesId, checklist, ...(s ? { scheduledStart: s.start, scheduledEnd: s.end } : {}) },
          include,
        }),
      );
    }
    await log(tx, userId, "PLANNER_CREATE", `Tạo công việc “${input.title}”${seriesId ? ` (lặp ${created.length} lần)` : ""}`, { taskId: created[0].id, seriesId, origin: input.origin });
    return created.map(taskDto);
  });
}

export type Scope = "one" | "future";
export const scopeOf = (v: unknown): Scope => (v === "future" ? "future" : "one");

export async function updateTask(userId: number, id: number, raw: unknown, scope: Scope = "one") {
  const version = raw && typeof raw === "object" ? (raw as { version?: unknown }).version : undefined;
  if (typeof version !== "number" || !Number.isInteger(version)) throw new PlannerError("Thiếu phiên bản công việc (version).");
  return locked(userId, async (tx) => {
    const original = await tx.plannerTask.findFirst({ where: { id, userId }, include });
    if (!original) throw new PlannerError("Không tìm thấy công việc.", 404);
    // Khóa lạc quan: bản trên máy đã cũ (thiết bị/tab khác vừa sửa) → không ghi đè, trả bản mới nhất.
    if (original.version !== version) throw new PlannerError("Công việc vừa được sửa ở nơi khác. Đã tải lại bản mới nhất.", 409, { task: taskDto(original) });
    const input = parse(() => validateTask(mergeInput(toInput(taskDto(original)), raw)));
    await checkRefs(tx, userId, input);

    const series = scope === "future" && original.seriesId && original.scheduledStart
      ? await tx.plannerTask.findMany({ where: { userId, seriesId: original.seriesId, scheduledStart: { gt: original.scheduledStart }, id: { not: id } }, include })
      : [];
    const dStart = input.scheduledStart && original.scheduledStart ? input.scheduledStart.getTime() - original.scheduledStart.getTime() : null;
    const dEnd = input.scheduledEnd && original.scheduledEnd ? input.scheduledEnd.getTime() - original.scheduledEnd.getTime() : null;
    const shifted = series.map((t) => ({
      t,
      start: t.scheduledStart && dStart !== null ? new Date(t.scheduledStart.getTime() + dStart) : t.scheduledStart,
      end: t.scheduledEnd && dEnd !== null ? new Date(t.scheduledEnd.getTime() + dEnd) : t.scheduledEnd,
    }));
    if (shifted.some((s) => s.start && s.end && s.end <= s.start)) throw new PlannerError("Giờ kết thúc phải sau giờ bắt đầu ở mọi lần lặp.");
    const slots = [
      ...(input.scheduledStart && input.scheduledEnd ? [{ start: input.scheduledStart, end: input.scheduledEnd }] : []),
      ...shifted.filter((s) => s.start && s.end).map((s) => ({ start: s.start!, end: s.end! })),
    ];
    await assertFree(tx, userId, slots, [id, ...series.map((t) => t.id)]);

    const touchedChecklist = raw && typeof raw === "object" && "checklist" in raw;
    const updated = await tx.plannerTask.update({
      where: { id },
      data: {
        ...dataOf(input, original),
        version: { increment: 1 },
        ...(touchedChecklist ? { checklist: { deleteMany: {}, create: input.checklist.map((c, position) => ({ ...c, position })) } } : {}),
      },
      include,
    });
    // Lần lặp sau: đổi nội dung + dời giờ cùng độ lệch; trạng thái, hạn chót và việc con giữ riêng từng lần.
    const { title, description, kind, priority, studyType, projectId, lessonId, estimateMinutes, reminderMinutes } = input;
    const others: Row[] = [];
    for (const s of shifted) {
      others.push(
        await tx.plannerTask.update({
          where: { id: s.t.id },
          data: { title, description, kind, priority, studyType, projectId, lessonId, estimateMinutes, reminderMinutes, scheduledStart: s.start, scheduledEnd: s.end, reminderSentAt: null, version: { increment: 1 } },
          include,
        }),
      );
    }
    if (original.status !== updated.status) {
      await log(tx, userId, updated.status === "DONE" ? "PLANNER_DONE" : "PLANNER_STATUS", `${updated.status === "DONE" ? "Hoàn thành" : "Chuyển trạng thái"} “${updated.title}”`, { taskId: id, from: original.status, to: updated.status });
    } else if (dStart || dEnd) {
      await log(tx, userId, "PLANNER_RESCHEDULE", `Dời giờ “${updated.title}”${others.length ? ` và ${others.length} lần lặp sau` : ""}`, { taskId: id });
    } else {
      await log(tx, userId, "PLANNER_UPDATE", `Sửa “${updated.title}”`, { taskId: id });
    }
    return [taskDto(updated), ...others.map(taskDto)];
  });
}

export async function deleteTask(userId: number, id: number, scope: Scope = "one") {
  return locked(userId, async (tx) => {
    const t = await tx.plannerTask.findFirst({ where: { id, userId }, select: { id: true, title: true, seriesId: true, scheduledStart: true } });
    if (!t) throw new PlannerError("Không tìm thấy công việc.", 404);
    const where: Prisma.PlannerTaskWhereInput =
      scope === "future" && t.seriesId && t.scheduledStart ? { userId, seriesId: t.seriesId, scheduledStart: { gte: t.scheduledStart } } : { id, userId };
    const ids = (await tx.plannerTask.findMany({ where, select: { id: true } })).map((x) => x.id);
    await tx.plannerTask.deleteMany({ where: { id: { in: ids }, userId } });
    await log(tx, userId, "PLANNER_DELETE", `Xóa “${t.title}”${ids.length > 1 ? ` (${ids.length} lần lặp)` : ""}`, { taskId: id });
    return ids;
  });
}

function projectName(raw: unknown) {
  const name = raw && typeof raw === "object" && "name" in raw && typeof raw.name === "string" ? raw.name.replace(/[\u0000-\u001F\u007F]/g, "").trim() : "";
  if (!name || name.length > 100) throw new PlannerError("Tên dự án từ 1 đến 100 ký tự.");
  return name;
}

export async function saveProject(userId: number, raw: unknown, id?: number) {
  const name = projectName(raw);
  return locked(userId, async (tx) => {
    if (id === undefined) {
      if ((await tx.plannerProject.count({ where: { userId } })) >= MAX_PROJECTS) throw new PlannerError("Tối đa 100 dự án.", 409);
      const p = await tx.plannerProject.create({ data: { name, userId }, select: { id: true, name: true } });
      await log(tx, userId, "PLANNER_PROJECT", `Tạo dự án “${name}”`, { projectId: p.id });
      return p;
    }
    const row = await tx.plannerProject.findFirst({ where: { id, userId } });
    if (!row) throw new PlannerError("Không tìm thấy dự án.", 404);
    return tx.plannerProject.update({ where: { id }, data: { name }, select: { id: true, name: true } });
  });
}

export async function deleteProject(userId: number, id: number) {
  return locked(userId, async (tx) => {
    const row = await tx.plannerProject.findFirst({ where: { id, userId } });
    if (!row) throw new PlannerError("Không tìm thấy dự án.", 404);
    // Không xóa dây chuyền: người dùng tự chuyển hoặc xóa công việc trước — tránh mất dữ liệu ngoài ý muốn.
    if (await tx.plannerTask.count({ where: { userId, projectId: id } })) throw new PlannerError("Dự án còn công việc. Hãy chuyển hoặc xóa chúng trước.", 409);
    await tx.plannerProject.delete({ where: { id } });
    await log(tx, userId, "PLANNER_PROJECT", `Xóa dự án “${row.name}”`, { projectId: id });
  });
}

export async function getPlannerActivity(userId: number, take = 30) {
  return prisma.activityLog.findMany({ where: { userId, type: { startsWith: "PLANNER" } }, orderBy: { createdAt: "desc" }, take, select: { id: true, type: true, message: true, createdAt: true } });
}

/** Phút học THẬT (từ StreakRecord — do bài học/flashcards/tập trung ghi) trong các ngày. */
export async function studiedMinutes(userId: number, days: string[]) {
  const rows = await prisma.streakRecord.findMany({ where: { userId, date: { in: days } }, select: { date: true, minutes: true } });
  return Object.fromEntries(days.map((d) => [d, rows.find((r) => r.date === d)?.minutes ?? 0]));
}

export async function getSuggestions(userId: number, day: string, windowStart = "07:00", windowEnd = "22:30", now = new Date()) {
  if (!isDay(day) || !isHHmm(windowStart) || !isHHmm(windowEnd) || windowEnd <= windowStart) throw new PlannerError("Ngày hoặc khung giờ không hợp lệ.");
  const [roadmap, settings, dueCards, openMistakes, tasks, studied] = await Promise.all([
    getRoadmap(userId),
    prisma.userSettings.findUnique({ where: { userId }, select: { dailyGoalMinutes: true } }),
    prisma.flashcardState.count({ where: { userId, dueAt: { lte: new Date(`${day}T23:59:59+07:00`) } } }),
    prisma.mistakeRecord.count({ where: { userId, resolved: false, question: { retiredAt: null } } }),
    prisma.plannerTask.findMany({
      where: { userId, OR: [{ scheduledStart: { lt: new Date(`${shiftDay(day, 1)}T00:00:00+07:00`) }, scheduledEnd: { gt: new Date(`${day}T00:00:00+07:00`) }, }, { scheduledStart: null, status: { not: "DONE" } }] },
      select: { id: true, title: true, kind: true, studyType: true, lessonId: true, priority: true, status: true, dueAt: true, estimateMinutes: true, scheduledStart: true, scheduledEnd: true },
      take: MAX_TASKS,
    }),
    prisma.streakRecord.findUnique({ where: { userId_date: { userId, date: plannerDay(now) } }, select: { minutes: true } }),
  ]);
  const scope = roadmap.activeLessons.length ? roadmap.activeLessons : roadmap.lessons;
  return suggestDay({
    day, now, windowStart, windowEnd,
    dailyGoalMinutes: settings?.dailyGoalMinutes ?? 20,
    studiedMinutesToday: studied?.minutes ?? 0,
    scheduled: tasks.filter((t) => t.scheduledStart && t.scheduledEnd).map((t) => ({ id: t.id, kind: t.kind, studyType: t.studyType, lessonId: t.lessonId, start: t.scheduledStart!.toISOString(), end: t.scheduledEnd!.toISOString(), done: t.status === "DONE" })),
    unscheduled: tasks.filter((t) => !t.scheduledStart && t.status !== "DONE").map((t) => ({ id: t.id, title: t.title, kind: t.kind, studyType: t.studyType, lessonId: t.lessonId, priority: t.priority, dueAt: t.dueAt?.toISOString() ?? null, estimateMinutes: t.estimateMinutes })),
    dueCards,
    openMistakes,
    lessons: scope.map((l) => ({ id: l.id, slug: l.slug, title: l.title, minutes: l.estMinutes, status: l.status })),
    nextLessonIds: nextLessonCandidates(scope),
  });
}

/**
 * Nhắc việc theo giờ đã xếp: tạo Notification (đi qua kênh đẩy/email sẵn có của Nova).
 * Chỉ nhắc trong khoảng [start − reminderMinutes, start + 5 phút); trễ hơn thì bỏ, không nhắc dồn.
 */
export async function fireTaskReminders(userId: number, now = new Date()) {
  const due = await prisma.plannerTask.findMany({
    where: { userId, reminderMinutes: { not: null }, reminderSentAt: null, status: { not: "DONE" }, scheduledStart: { gt: new Date(now.getTime() - 5 * 60_000), lte: new Date(now.getTime() + 10080 * 60_000) } },
    select: { id: true, title: true, scheduledStart: true, reminderMinutes: true },
    take: 50,
  });
  const created = [];
  for (const t of due) {
    if (t.scheduledStart!.getTime() - t.reminderMinutes! * 60_000 > now.getTime()) continue;
    // Đánh dấu có điều kiện: hai tab cùng gọi thì chỉ một tab "thắng".
    const claimed = await prisma.plannerTask.updateMany({ where: { id: t.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count) continue;
    const at = hhmm(t.scheduledStart!);
    const n = await prisma.notification
      .create({ data: { userId, type: "REMINDER", title: t.title, body: `Bắt đầu lúc ${at}`, link: `/planner?day=${plannerDay(t.scheduledStart!)}&task=${t.id}`, dedupeKey: `task-${t.id}-${t.scheduledStart!.getTime()}` } })
      .catch(() => null);
    if (n) created.push(n);
  }
  return created;
}

