import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { evaluateAchievements } from "@/features/achievements";
import { logActivity } from "@/features/activity";
import { syncRewards } from "@/features/rewards";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { isNoteType } from "@/lib/notes";

export const GET = handle(async (req: Request) => {
  const user = await getUser();
  const lessonId = new URL(req.url).searchParams.get("lessonId");
  const notes = await prisma.note.findMany({
    where: { userId: user.id, ...(lessonId ? { lessonId: Number(lessonId) } : {}) },
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
  });
  return ok({ notes });
});

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ title?: string; content?: string; type?: string; lessonId?: number | null; language?: string | null; pinned?: boolean }>(req);
  if (!b.content?.trim()) return fail("Ghi chú đang trống.");
  const user = await getUser();
  const type = isNoteType(b.type) ? b.type : "NOTE";
  const note = await prisma.note.create({
    data: {
      userId: user.id,
      type,
      title: (b.title?.trim() || b.content.trim().split("\n")[0].slice(0, 60)).slice(0, 120),
      content: b.content.slice(0, 20000),
      lessonId: b.lessonId || null,
      language: type === "SNIPPET" ? b.language || "js" : null,
      pinned: !!b.pinned,
    },
  });
  await logActivity(user.id, "NOTE", `Lưu ${type === "SNIPPET" ? "đoạn code" : type === "REFLECTION" ? "nhìn lại trong ngày" : "ghi chú"} “${note.title}”`);
  const unlocked = await evaluateAchievements(user.id);
  // Tự giải thích là một nhiệm vụ ngày; huy hiệu kho kiến thức cũng có thể vừa mở
  const rewards = await syncRewards(user.id);
  return ok({ note, unlocked, rewards }, 201);
});
