import { prisma } from "@/lib/db";

/** Ghi danh một module (idempotent, an toàn khi song song). Trả về true nếu vừa tạo mới. */
export async function enroll(userId: number, moduleId: number) {
  const { count } = await prisma.enrollment.createMany({ data: [{ userId, moduleId }], skipDuplicates: true });
  return count === 1;
}

/** Mở một bài học = tự ghi danh module chứa bài đó. Ghi danh không bao giờ chặn việc học. */
export async function enrollForLesson(userId: number, lessonId: number) {
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { chapter: { select: { moduleId: true } } } });
  if (lesson) await enroll(userId, lesson.chapter.moduleId);
}

/**
 * Ai đã có tiến độ ở một module thì coi như đã ghi danh module đó (cùng quy tắc với backfill
 * trong migration `rewards_enrollment`). Chỉ chèn thêm, chạy lại an toàn.
 * Dùng cho dữ liệu sinh ngoài luồng học thường (seed demo, script). Trả về số bản ghi mới.
 */
export async function backfillEnrollments() {
  return prisma.$executeRaw`
    INSERT INTO "Enrollment" ("userId", "moduleId", "createdAt")
    SELECT lp."userId", c."moduleId", COALESCE(MIN(lp."startedAt"), CURRENT_TIMESTAMP)
    FROM "LessonProgress" lp
    JOIN "Lesson" l ON l."id" = lp."lessonId"
    JOIN "Chapter" c ON c."id" = l."chapterId"
    GROUP BY lp."userId", c."moduleId"
    ON CONFLICT ("userId", "moduleId") DO NOTHING`;
}

/** Rời khóa: chỉ xóa bản ghi ghi danh, KHÔNG đụng tiến độ, điểm hay phần thưởng đã có. */
export async function unenroll(userId: number, moduleId: number) {
  await prisma.enrollment.deleteMany({ where: { userId, moduleId } });
}
