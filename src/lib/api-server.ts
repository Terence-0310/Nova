import { NextResponse } from "next/server";

export function ok(data: unknown = { ok: true }, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** getUser() gọi redirect("/login") khi chưa đăng nhập – trong API ta đổi thành 401. */
function isRedirect(e: unknown) {
  const digest = (e as { digest?: unknown })?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

/** Bọc handler: chưa đăng nhập → 401; lỗi bất ngờ → JSON thân thiện thay vì crash. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (isRedirect(e)) {
        const to = String((e as { digest: string }).digest).split(";")[2] ?? "";
        if (to.startsWith("/login")) return fail("Phiên đăng nhập đã hết. Hãy đăng nhập lại.", 401);
        if (to.startsWith("/settings/security")) return fail("Quản trị viên cần bật xác thực hai lớp trước (Cài đặt → Bảo mật đăng nhập).", 403);
        return fail("Bạn không có quyền làm việc này.", 403);
      }
      // Tham số sai kiểu (ví dụ id không phải số) → lỗi của yêu cầu, không phải của máy chủ
      if ((e as { name?: string })?.name === "PrismaClientValidationError") return fail("Yêu cầu không hợp lệ.", 400);
      console.error(e);
      return fail("Máy chủ gặp sự cố. Dữ liệu của bạn vẫn an toàn — thử lại sau giây lát.", 500);
    }
  };
}

/** IP của client (sau reverse proxy). */
export function clientIp(req: Request) {
  return (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim();
}

/**
 * Chuẩn hóa lessonId tùy chọn từ body: undefined → giữ nguyên (không đổi), null/0/"" → null (bỏ liên kết),
 * số nguyên dương của bài có thật → id, còn lại → false (yêu cầu sai, trả 400 thay vì lỗi khóa ngoại 500).
 */
export async function optionalLessonId(v: unknown, exists: (id: number) => Promise<boolean>): Promise<number | null | undefined | false> {
  if (v === undefined) return undefined;
  if (v === null || v === 0 || v === "") return null;
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0) return false;
  return (await exists(id)) ? id : false;
}

/** Chuỗi tùy chọn: undefined → undefined, chuỗi → cắt độ dài, kiểu khác → false. */
export function optionalString(v: unknown, max: number): string | undefined | false {
  if (v === undefined) return undefined;
  return typeof v === "string" ? v.slice(0, max) : false;
}
