import { requirePermission } from "@/features/user";
import { applyReview, REVIEW_DECISIONS, type ReviewDecision, type ReviewRecordType } from "@/features/knowledge";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Admin ghi quyết định kiểm duyệt cho một bản ghi tri thức (KU / câu hỏi / bài thực hành). */
export const POST = handle(async (req: Request) => {
  const admin = await requirePermission("knowledge.review");
  const body = await readJson<{ recordType?: string; recordId?: string; decision?: string; note?: string }>(req);
  const types: ReviewRecordType[] = ["UNIT", "ASSESSMENT", "EXERCISE"];
  if (!types.includes(body.recordType as ReviewRecordType)) return fail("Loại bản ghi không hợp lệ");
  if (!REVIEW_DECISIONS.includes(body.decision as ReviewDecision)) return fail("Quyết định không hợp lệ");
  if (typeof body.recordId !== "string" || !body.recordId.trim()) return fail("Thiếu mã bản ghi");
  if ((body.decision === "NEEDS_REVISION" || body.decision === "REJECTED") && !body.note?.trim()) return fail("Hãy ghi lý do khi yêu cầu sửa hoặc từ chối.");
  const r = await applyReview(admin.id, body.recordType as ReviewRecordType, body.recordId.trim(), body.decision as ReviewDecision, body.note ?? "");
  if ("error" in r) return fail(r.error!, 409);
  return ok({ status: r.status });
});
