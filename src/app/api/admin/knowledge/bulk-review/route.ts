import { requirePermission } from "@/features/user";
import { bulkReview, type BulkDecision } from "@/features/knowledge-bulk";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/**
 * Admin duyệt (hoặc xuất bản) hàng loạt các bản ghi tri thức có nội dung trùng biên bản kiểm chứng AI.
 * Bắt buộc gửi confirm = true (người bấm xác nhận đã đọc báo cáo kiểm chứng).
 */
export const POST = handle(async (req: Request) => {
  const admin = await requirePermission("knowledge.review");
  const body = await readJson<{ decision?: string; confirm?: boolean; note?: string }>(req);
  if (body.decision !== "APPROVED" && body.decision !== "PUBLISHED") return fail("Quyết định không hợp lệ");
  if (body.confirm !== true) return fail("Hãy xác nhận đã đọc báo cáo kiểm chứng trước khi duyệt hàng loạt.");
  const r = await bulkReview(admin.id, body.decision as BulkDecision, typeof body.note === "string" ? body.note : "");
  if ("error" in r) return fail(r.error!, 409);
  return ok({ count: r.count, quiz: r.quiz });
});
