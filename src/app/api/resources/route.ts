import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { evaluateAchievements } from "@/features/achievements";
import { logActivity } from "@/features/activity";
import { fail, handle, ok, optionalLessonId, readJson } from "@/lib/api-server";
import { lessonExists } from "@/features/progress";


const TYPES = ["LINK", "VIDEO", "DOC", "CHEATSHEET", "FILE"];

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ title?: string; url?: string; description?: string; type?: string; tags?: string; lessonId?: unknown }>(req);
  if (typeof b.title !== "string" || !b.title.trim()) return fail("Tài nguyên cần có tên.");
  for (const v of [b.url, b.description, b.type, b.tags]) if (v !== undefined && v !== null && typeof v !== "string") return fail("Dữ liệu tài nguyên không hợp lệ");
  const lessonId = await optionalLessonId(b.lessonId, lessonExists);
  if (lessonId === false) return fail("Không tìm thấy bài học để gắn tài nguyên", 404);
  if (b.url && !/^(https?:\/\/|file:\/\/|[a-zA-Z]:\|\/)/.test(b.url.trim())) return fail("Đường dẫn nên bắt đầu bằng http(s)://, file:// hoặc là đường dẫn file trên máy.");
  const user = await getUser();
  const resource = await prisma.resource.create({
    data: {
      userId: user.id,
      title: b.title.trim().slice(0, 160),
      url: b.url?.trim().slice(0, 2000) || null,
      description: (b.description ?? "").slice(0, 1000),
      type: TYPES.includes(b.type ?? "") ? b.type! : "LINK",
      tags: (b.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean).join(","),
      lessonId: lessonId ?? null,
    },
  });
  await logActivity(user.id, "RESOURCE", `Lưu tài nguyên “${resource.title}”`);
  const unlocked = await evaluateAchievements(user.id);
  return ok({ resource, unlocked }, 201);
});
