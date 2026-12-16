import { getUser } from "@/features/user";
import { getRewardSummary } from "@/features/rewards";
import { handle, ok } from "@/lib/api-server";

/** XP, cấp, Nova Stars, nhiệm vụ hôm nay. Chỉ đọc — không ghi thưởng khi tải trang. */
export const GET = handle(async () => {
  const user = await getUser();
  return ok(await getRewardSummary(user.id));
});
