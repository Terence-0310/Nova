import { NextResponse } from "next/server";
import { handle } from "@/lib/api-server";
import { getUser } from "@/features/user";
import { rateLimit } from "@/lib/auth/rate-limit";
import { PlannerError } from "@/features/planner";

/** Bọc route Lịch & công việc: lỗi nghiệp vụ → JSON có mã trạng thái; còn lại theo handle() chung (401/403/500). */
export function plannerHandle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return handle(async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof PlannerError) return NextResponse.json({ error: e.message, ...e.extra }, { status: e.status });
      throw e;
    }
  });
}

/** Người dùng hiện tại + giới hạn tốc độ ghi (120 thao tác/phút — đủ cho kéo thả liên tục, chặn spam). */
export async function writer() {
  const user = await getUser();
  const rl = rateLimit(`planner:${user.id}`, 120, 60_000);
  if (!rl.ok) throw new PlannerError(`Thao tác quá nhanh. Thử lại sau ${rl.retryAfterSec} giây.`, 429);
  return user;
}

export function plannerId(raw: string) {
  if (!/^\d{1,10}$/.test(raw)) throw new PlannerError("ID không hợp lệ.");
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) throw new PlannerError("ID không hợp lệ.");
  return id;
}

