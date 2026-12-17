import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { recordActivity } from "@/features/activity";
import { dayKey } from "@/lib/dates";
import { handle, ok, readJson } from "@/lib/api-server";
import { lessonExists } from "@/features/progress";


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
  // lessonId lạ (bài không tồn tại) → bỏ qua liên kết thay vì làm hỏng cả nhịp đo thời gian
  const lessonId = Number.isInteger(Number(b.lessonId)) && Number(b.lessonId) > 0 && (await lessonExists(Number(b.lessonId))) ? Number(b.lessonId) : null;
  const sessionId = Number.isInteger(Number(b.sessionId)) && Number(b.sessionId) > 0 ? Number(b.sessionId) : null;

  let session = sessionId ? await prisma.studySession.findFirst({ where: { id: sessionId, userId: user.id } }) : null;
  if (!session || session.date !== today) {
    session = await prisma.studySession.create({ data: { userId: user.id, lessonId, type, date: today } });
  }
  if (seconds > 0) {
    session = await prisma.studySession.update({ where: { id: session.id }, data: { durationSec: { increment: seconds }, endedAt: new Date() } });
    if (lessonId) {
      await prisma.lessonProgress.updateMany({ where: { userId: user.id, lessonId }, data: { timeSpentSec: { increment: seconds } } });
    }
    const { record, unlocked } = await recordActivity(user.id, { seconds });
    return ok({ sessionId: session.id, sessionSeconds: session.durationSec, todayMinutes: record.minutes, unlocked });
  }
  return ok({ sessionId: session.id, sessionSeconds: session.durationSec });
});
