import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { recordActivity } from "@/features/activity";
import { dayKey } from "@/lib/dates";
import { handle, ok, readJson } from "@/lib/api-server";

interface Body {
  sessionId?: number;
  lessonId?: number;
  type: "LESSON" | "QUIZ" | "FLASHCARD" | "FOCUS";
  seconds: number;
}

/**
 * Ghi thời gian học thật: client gửi nhịp (mặc định 30s) chỉ khi tab đang hiển thị
 * và người dùng có tương tác trong 2 phút gần nhất. Tối đa 120s/nhịp để chống cộng dồn sai.
 */
export const POST = handle(async (req: Request) => {
  const b = await readJson<Body>(req);
  const user = await getUser();
  const seconds = Math.max(0, Math.min(120, Math.round(Number(b.seconds) || 0)));
  const type = ["LESSON", "QUIZ", "FLASHCARD", "FOCUS"].includes(b.type) ? b.type : "LESSON";
  const today = dayKey();

  let session = b.sessionId ? await prisma.studySession.findFirst({ where: { id: b.sessionId, userId: user.id } }) : null;
  if (!session || session.date !== today) {
    session = await prisma.studySession.create({ data: { userId: user.id, lessonId: b.lessonId ?? null, type, date: today } });
  }
  if (seconds > 0) {
    session = await prisma.studySession.update({ where: { id: session.id }, data: { durationSec: { increment: seconds }, endedAt: new Date() } });
    if (b.lessonId) {
      await prisma.lessonProgress.updateMany({ where: { userId: user.id, lessonId: b.lessonId }, data: { timeSpentSec: { increment: seconds } } });
    }
    const { record, unlocked } = await recordActivity(user.id, { seconds });
    return ok({ sessionId: session.id, sessionSeconds: session.durationSec, todayMinutes: record.minutes, unlocked });
  }
  return ok({ sessionId: session.id, sessionSeconds: session.durationSec });
});
