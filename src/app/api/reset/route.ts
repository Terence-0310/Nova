import { prisma } from "@/lib/db";
import { getUser, DEFAULT_REMINDERS } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Xóa toàn bộ dữ liệu học cá nhân (giữ nội dung bài học) → quay lại onboarding. */
export const POST = handle(async (req: Request) => {
  const { confirm } = await readJson<{ confirm?: string }>(req);
  if (confirm !== "BAT DAU LAI") return fail("Cần gõ đúng cụm xác nhận.");
  const user = await getUser();
  const where = { userId: user.id };
  await prisma.$transaction([
    prisma.attemptAnswer.deleteMany({ where: { attempt: { userId: user.id } } }),
    prisma.quizAttempt.deleteMany({ where }),
    prisma.lessonProgress.deleteMany({ where }),
    prisma.studySession.deleteMany({ where }),
    prisma.flashcardReview.deleteMany({ where }),
    prisma.flashcardState.deleteMany({ where }),
    prisma.flashcard.deleteMany({ where: { ownerId: user.id } }),
    prisma.pathProgress.deleteMany({ where }),
    prisma.mistakeRecord.deleteMany({ where }),
    prisma.note.deleteMany({ where }),
    prisma.resource.deleteMany({ where }),
    prisma.bookmark.deleteMany({ where }),
    prisma.dailyGoal.deleteMany({ where }),
    prisma.streakRecord.deleteMany({ where }),
    prisma.activityLog.deleteMany({ where }),
    prisma.userAchievement.deleteMany({ where }),
    prisma.notification.deleteMany({ where }),
    prisma.searchHistory.deleteMany({ where }),
    prisma.reminder.deleteMany({ where }),
    prisma.reminder.createMany({ data: DEFAULT_REMINDERS.map((r) => ({ ...r, userId: user.id })) }),
    prisma.user.update({ where: { id: user.id }, data: { onboarded: false, name: "Bạn", goal: "", focusAreas: "[]" } }),
  ]);
  return ok();
});
