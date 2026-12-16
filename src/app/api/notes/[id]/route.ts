import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { isNoteType } from "@/lib/notes";
import { syncRewards } from "@/features/rewards";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  const b = await readJson<{ title?: string; content?: string; pinned?: boolean; type?: string; language?: string; lessonId?: number | null }>(req);
  const note = await prisma.note.findFirst({ where: { id, userId: user.id } });
  if (!note) return fail("Không tìm thấy ghi chú", 404);
  if (b.type !== undefined && !isNoteType(b.type)) return fail("Loại ghi chú không hợp lệ");
  const updated = await prisma.note.update({
    where: { id },
    data: {
      title: b.title !== undefined ? b.title.slice(0, 120) : undefined,
      content: b.content !== undefined ? b.content.slice(0, 20000) : undefined,
      pinned: b.pinned,
      type: b.type,
      language: b.language,
      lessonId: b.lessonId === undefined ? undefined : b.lessonId,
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
