import { redirect } from "next/navigation";
import { getUser } from "@/features/user";
import { getResumeTarget } from "@/features/progress";

/** "Continue where you left off" – nhảy thẳng tới bài & bước đang dở. */
export default async function ResumePage() {
  const user = await getUser();
  const t = await getResumeTarget(user.id);
  redirect(t ? `/lessons/${t.lesson.slug}` : "/roadmap");
}
