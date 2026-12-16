import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";

/** "Quick win" cho lúc đang nản: ôn 5 thẻ nếu có thẻ đến hạn, nếu không thì vào bài đang dở. */
export default async function QuickWinPage() {
  const user = await getUser();
  const due = await prisma.flashcardState.count({ where: { userId: user.id, dueAt: { lte: new Date() } } });
  redirect(due > 0 ? "/review?limit=5&quick=1" : "/resume");
}
