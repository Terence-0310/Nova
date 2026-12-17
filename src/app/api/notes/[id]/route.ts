import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, optionalLessonId, optionalString, readJson } from "@/lib/api-server";
import { lessonExists } from "@/features/progress";

import { isNoteType } from "@/lib/notes";
import { syncRewards } from "@/features/rewards";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  const b = await readJson<{ title?: unknown; content?: unknown; pinned?: unknown; type?: string; language?: unknown; lessonId?: unknown }>(req);
  const note = await prisma.note.findFirst({ where: { id, userId: user.id } });
  if (!note) return fail("Không tìm thấy ghi chú", 404);
  if (b.type !== undefined && !isNoteType(b.type)) return fail("Loại ghi chú không hợp lệ");
  const title = optionalString(b.title, 120);
  const content = optionalString(b.content, 20000);
  const language = b.language === null ? null : optionalString(b.language, 30);
  if (title === false || content === false || language === false) return fail("Dữ liệu ghi chú không hợp lệ");
  if (b.pinned !== undefined && typeof b.pinned !== "boolean") return fail("Dữ liệu ghi chú không hợp lệ");
  const lessonId = await optionalLessonId(b.lessonId, lessonExists);
  if (lessonId === false) return fail("Không tìm thấy bài học để gắn ghi chú", 404);
  const updated = await prisma.note.update({
    where: { id },
    data: {
      title,
      content,
      pinned: b.pinned as boolean | undefined,
      type: b.type,
      language,
      lessonId,
    },
  });
  // Sửa một bài tự giải thích có thể vừa đạt nhiệm vụ ngày (idempotent, không cộng trùng)
  const rewards = updated.type === "REFLECTION" ? await syncRewards(user.id) : [];
  return ok({ note: updated, rewards });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  await prisma.note.deleteMany({ where: { id, userId: user.id } });
  return ok();
});
