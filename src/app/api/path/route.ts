import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { findPathItem } from "@/features/path";
import { logActivity, recordActivity } from "@/features/activity";
import { bossPassed } from "@/lib/path-logic";
import { dayKey } from "@/lib/dates";
import { parseJson } from "@/lib/utils";
import { fail, handle, ok, readJson } from "@/lib/api-server";

interface Body {
  key?: string;
  done?: boolean;
  crit?: boolean[];
  note?: string;
}

/** Cập nhật một mục lab/boss: đánh dấu xong, tick tiêu chí boss, ghi chú. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const b = await readJson<Body>(req);
  const item = b.key ? await findPathItem(b.key) : null;
  if (!item) return fail("Không tìm thấy mục này trong lộ trình", 404);
  const key = b.key!;

  const existing = await prisma.pathProgress.findUnique({ where: { userId_itemKey: { userId: user.id, itemKey: key } } });
  const data = parseJson<{ crit?: boolean[]; note?: string }>(existing?.data, {});
  if (Array.isArray(b.crit) && item.type === "boss") data.crit = item.boss.criteria.map((_, i) => !!b.crit![i]);
  if (typeof b.note === "string") data.note = b.note.slice(0, 5000);

  let done = existing?.done ?? false;
  if (typeof b.done === "boolean") {
    if (b.done && item.type === "boss" && !bossPassed(data.crit ?? [], item.boss.criteria.length)) {
      return fail(`Cần đạt ít nhất 80% tiêu chí (${Math.ceil(item.boss.criteria.length * 0.8)}/${item.boss.criteria.length}) mới qua boss.`);
    }
    done = b.done;
  }
  // Bỏ tick tiêu chí làm boss không còn đạt → bỏ trạng thái xong
  if (item.type === "boss" && done && !bossPassed(data.crit ?? [], item.boss.criteria.length)) done = false;

  const becameDone = done && !existing?.done;
  const saved = await prisma.pathProgress.upsert({
    where: { userId_itemKey: { userId: user.id, itemKey: key } },
    create: { userId: user.id, itemKey: key, done, doneAt: done ? new Date() : null, data: JSON.stringify(data) },
    update: { done, doneAt: done ? (existing?.doneAt ?? new Date()) : null, data: JSON.stringify(data) },
  });

  if (becameDone) {
    const title = item.type === "boss" ? `Boss “${item.boss.title}”` : `“${item.lab.title}”`;
    await logActivity(user.id, "PATH", `Hoàn thành ${title} – chặng ${item.stage.code}`, { key });
    await recordActivity(user.id, {});
    if (item.type === "boss") {
      await prisma.notification.create({
        data: { userId: user.id, type: "ACHIEVEMENT", title: `Huy hiệu lộ trình: ${item.boss.badge} 🏆`, body: `Bạn đã qua boss chặng ${item.stage.code} – ${item.stage.title}.`, link: "/path" },
      });
    }
  }
  return ok({ done: saved.done, data });
});

/** Cài đặt lộ trình: phạm vi (db | all), số ngày, bắt đầu lại lịch từ hôm nay. */
export const PATCH = handle(async (req: Request) => {
  const user = await getUser();
  const b = await readJson<{ scope?: string; days?: number; restart?: boolean }>(req);
  await prisma.userSettings.update({
    where: { userId: user.id },
    data: {
      pathScope: b.scope === "all" || b.scope === "db" ? b.scope : undefined,
      pathDays: b.days !== undefined ? Math.max(3, Math.min(120, Math.round(Number(b.days)) || 21)) : undefined,
      pathStart: b.restart ? dayKey() : undefined,
    },
  });
  return ok();
});
