import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { recordActivity, logActivity } from "@/features/activity";
import { ensureLessonProgress, recomputeLessonStatus, SECTION_COUNT } from "@/features/progress";
import { enrollForLesson } from "@/features/enrollment";
import { fail, handle, ok, readJson } from "@/lib/api-server";

interface Body {
  action: "visit" | "section" | "checklist";
  section?: number;
  checklistState?: boolean[];
}

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const lessonId = Number(id);
  if (!Number.isInteger(lessonId) || lessonId <= 0) return fail("Không tìm thấy bài học", 404);
  const b = await readJson<Body>(req);
  const user = await getUser();
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
  if (!lesson) return fail("Không tìm thấy bài học", 404);

  const now = new Date();
  const { progress: p, created } = await ensureLessonProgress(user.id, lessonId, now);
  if (created) {
    await logActivity(user.id, "LESSON_STARTED", `Bắt đầu bài “${lesson.title}”`, { lessonId });
    await enrollForLesson(user.id, lessonId);
  }

  let newSection = false;
  if (b.action === "visit") {
    await prisma.lessonProgress.update({
      where: { id: p.id },
      data: { lastVisitedAt: now, status: p.status === "NOT_STARTED" ? "IN_PROGRESS" : p.status, startedAt: p.startedAt ?? now },
    });
  } else if (b.action === "section") {
    const s = Math.max(0, Math.min(SECTION_COUNT - 1, Number(b.section) || 0));
    await prisma.lessonProgress.update({ where: { id: p.id }, data: { currentSection: s, lastVisitedAt: now } });
    // maxSection chỉ tăng, kể cả khi hai request chạy song song (điều kiện nằm trong câu UPDATE)
    const bumped = await prisma.lessonProgress.updateMany({ where: { id: p.id, maxSection: { lt: s } }, data: { maxSection: s } });
    newSection = bumped.count > 0;
    if (newSection) await recordActivity(user.id, { sectionsDone: Math.max(1, s - p.maxSection) });
  } else if (b.action === "checklist") {
    await prisma.lessonProgress.update({ where: { id: p.id }, data: { checklistState: JSON.stringify(b.checklistState ?? []), lastVisitedAt: now } });
    if (p.lastScore != null) await recomputeLessonStatus(user.id, lessonId);
  }
  const updated = await prisma.lessonProgress.findUnique({ where: { id: p.id } });
  return ok({ progress: updated, newSection });
});
