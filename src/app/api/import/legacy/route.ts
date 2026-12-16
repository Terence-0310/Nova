import { getUser } from "@/features/user";
import { applyImport, planImport } from "@/features/legacy-import";
import { parseLegacy } from "@/lib/legacy-import";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok } from "@/lib/api-server";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Nhập tiến độ từ localStorage của các trang HTML cũ.
 * Body: { payload: <JSON hoặc chuỗi JSON>, dryRun?: boolean } – dryRun chỉ trả về bản xem trước.
 */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return fail("File quá lớn (tối đa 5 MB).", 413);
  let body: { payload?: unknown; dryRun?: boolean };
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("Dữ liệu gửi lên không phải JSON hợp lệ.");
  }
  const { data, warnings, sources } = parseLegacy(body.payload);
  if (!sources.length) return fail(warnings[0] ?? "Không đọc được dữ liệu.", 422);
  const plan = await planImport(data);
  const preview = {
    sources,
    warnings,
    summary: plan.summary,
    unknown: plan.unknown,
    lessons: plan.lessons.map((l) => ({ slug: l.slug, title: l.title, bestPct: l.bestPct, markedDone: l.markedDone, notes: l.notes.length, mistakes: l.missedQuestionKeys.length })),
    path: plan.path.map((p) => ({ key: p.key, title: p.title, done: p.done })),
  };
  if (body.dryRun) return ok({ preview });

  const rl = rateLimit(`import:${user.id}`, 10, 60 * 60 * 1000);
  if (!rl.ok) return fail("Bạn đã nhập quá nhiều lần trong 1 giờ, đợi một lát nhé.", 429);
  const result = await applyImport(user.id, plan);
  return ok({ preview, result });
});
