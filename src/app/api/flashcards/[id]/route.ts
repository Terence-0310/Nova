import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";

type Ctx = { params: Promise<{ id: string }> };

/** Chỉ chủ thẻ mới sửa/xóa được thẻ tự tạo; thẻ có sẵn của bài học thì không ai sửa được. */
async function ownCard(id: number, userId: number) {
  const card = await prisma.flashcard.findUnique({ where: { id } });
  if (!card || (card.userCreated && card.ownerId !== userId)) return { error: fail("Không tìm thấy thẻ", 404) };
  return { card };
}

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  const b = await readJson<{ front?: unknown; back?: unknown }>(req);
  if ((b.front !== undefined && typeof b.front !== "string") || (b.back !== undefined && typeof b.back !== "string")) return fail("Nội dung thẻ không hợp lệ");
  const { card, error } = await ownCard(id, user.id);
  if (error) return error;
  if (!card.userCreated) return fail("Thẻ có sẵn của bài học không sửa được — hãy tạo thẻ riêng của bạn.", 403);
  const updated = await prisma.flashcard.update({
    where: { id },
    data: { front: (b.front as string | undefined)?.trim().slice(0, 500) || card.front, back: (b.back as string | undefined)?.trim().slice(0, 2000) || card.back },
  });
  return ok({ card: updated });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  const { card, error } = await ownCard(id, user.id);
  if (error) return error;
  if (!card.userCreated) return fail("Chỉ xóa được thẻ do bạn tạo.", 403);
  await prisma.flashcard.delete({ where: { id } });
  return ok();
});
