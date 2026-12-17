import { getUser } from "@/features/user";
import { logActivity } from "@/features/activity";
import { buyShield } from "@/features/streak-shield";
import { SHIELD_PRICE_STARS } from "@/lib/streak-shield";
import { fail, handle, ok, readJson } from "@/lib/api-server";

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Mua một Khiên chuỗi bằng Nova Stars.
 * Body: { requestId } — mã ngẫu nhiên client tạo cho mỗi lần bấm mua; gửi lại cùng mã không bị trừ sao lần hai.
 * 201: vừa mua · 200: requestId đã xử lý trước đó · 409: thiếu sao hoặc đã giữ tối đa.
 */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const { requestId } = await readJson<{ requestId?: unknown }>(req);
  if (typeof requestId !== "string" || !REQUEST_ID.test(requestId)) return fail("Yêu cầu mua không hợp lệ.");
  const r = await buyShield(user.id, requestId);
  if (!r.ok) return fail(r.message, 409);
  if (r.created) await logActivity(user.id, "SHIELD_BUY", `Mua 1 Khiên chuỗi (−${SHIELD_PRICE_STARS} Nova Stars)`);
  return ok({ owned: r.owned, stars: r.stars }, r.created ? 201 : 200);
});
