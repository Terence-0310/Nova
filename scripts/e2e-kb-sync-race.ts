/**
 * Chỉ dùng cho test E2E (DB nova_e2e). Tái hiện nhiều lượt duyệt câu tri thức chạy cùng lúc đúng như applyReview
 * (src/features/knowledge.ts): đổi trạng thái → syncKnowledgeQuiz, nhưng gọi thẳng vào DB, không qua Next.
 * In JSON { ok, failures } và thoát mã 1 nếu có lỗi (P2002, câu bị mất, câu gỡ rồi vẫn hiện).
 * Cách dùng: npx tsx scripts/e2e-kb-sync-race.ts <vòng> <Q-ID> <Q-ID> ...
 */
import { PrismaClient } from "@prisma/client";
import { syncKnowledgeQuiz } from "../knowledge/lib/quiz-sync";
// @ts-expect-error — module .mjs không có khai báo kiểu
import { e2eDatabaseUrl } from "./pg-tools.mjs";

const [roundsArg, ...ids] = process.argv.slice(2);
const rounds = Number(roundsArg);
if (!rounds || ids.length < 2) {
  console.error("Cách dùng: npx tsx scripts/e2e-kb-sync-race.ts <vòng> <Q-ID> <Q-ID> ...");
  process.exit(2);
}

const prisma = new PrismaClient({ datasourceUrl: e2eDatabaseUrl() as string });
const failures: string[] = [];

async function decideAll(status: string) {
  const res = await Promise.allSettled(ids.map(async (questionId) => {
    await prisma.knowledgeAssessment.update({ where: { questionId }, data: { reviewStatus: status } });
    await syncKnowledgeQuiz(prisma);
  }));
  for (const r of res) if (r.status === "rejected") failures.push(`${status}: ${String((r.reason as Error)?.message ?? r.reason).split("\n").slice(-1)[0]}`);
}

const liveCount = () => prisma.quizQuestion.count({ where: { kbQuestionId: { in: ids }, retiredAt: null } });

async function main() {
  for (let i = 1; i <= rounds; i++) {
    await prisma.knowledgeAssessment.updateMany({ where: { questionId: { in: ids } }, data: { reviewStatus: "APPROVED" } });
    await decideAll("PUBLISHED");
    const up = await liveCount();
    if (up !== ids.length) failures.push(`vòng ${i}: xuất bản ${ids.length} câu nhưng chỉ ${up} câu đang hiện`);
    await decideAll("NEEDS_REVISION");
    const down = await liveCount();
    if (down !== 0) failures.push(`vòng ${i}: gỡ hết nhưng còn ${down} câu đang hiện`);
  }
}

main()
  .catch((e) => failures.push(`lỗi script: ${(e as Error).message}`))
  .finally(async () => {
    await prisma.$disconnect();
    console.log(JSON.stringify({ ok: failures.length === 0, rounds, failures }));
    process.exit(failures.length ? 1 : 0);
  });
