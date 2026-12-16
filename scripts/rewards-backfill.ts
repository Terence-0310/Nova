/**
 * Ghi phần thưởng cho tiến độ đã có trước khi có sổ cái XP (chạy một lần sau migration
 * `rewards_enrollment`; chạy lại an toàn vì sổ cái idempotent).
 *   npm run rewards:backfill
 * Đồng thời ghi danh các module đã có tiến độ (dữ liệu tạo ngoài luồng học thường, ví dụ seed demo).
 * Chỉ CHÈN vào RewardEvent / Enrollment; không sửa tiến độ học.
 */
import { prisma } from "../src/lib/db";
import { syncRewards } from "../src/features/rewards";
import { backfillEnrollments } from "../src/features/enrollment";

async function main() {
  const enrolled = await backfillEnrollments();
  const users = await prisma.user.findMany({ select: { id: true } });
  let total = 0;
  for (const u of users) total += (await syncRewards(u.id)).length;
  console.log(`✔ ${users.length} tài khoản · ghi thêm ${total} phần thưởng · ${enrolled} lượt ghi danh`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
