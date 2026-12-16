import { getUser } from "@/features/user";
import { enrollLessonCards } from "@/features/flashcards";
import { handle, ok, readJson } from "@/lib/api-server";

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ lessonId: number }>(req);
  const user = await getUser();
  const added = await enrollLessonCards(user.id, Number(b.lessonId));
  return ok({ added });
});
