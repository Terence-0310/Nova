/**
 * Hash nội dung của một bản ghi được kiểm duyệt (KU / câu hỏi / bài tập): bỏ qua review_status.
 * Dùng chung cho import-db (gắn quyết định duyệt với nội dung) và cho biên bản kiểm chứng AI
 * (knowledge/reports/ai-verification.json) — hai nơi phải ra cùng một hash.
 * Không import io.ts để dùng được cả trong bundle của Next.js.
 */
import crypto from "node:crypto";

export const contentHashOf = (o: unknown) =>
  crypto.createHash("sha256").update(JSON.stringify(o, (k, v) => (k === "review_status" ? undefined : v))).digest("hex");
