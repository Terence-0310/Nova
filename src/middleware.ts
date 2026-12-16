import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "nova_session";
const PUBLIC_PAGES = ["/login", "/register", "/welcome", "/forgot-password", "/reset-password"];
const PUBLIC_API = ["/api/auth/login", "/api/auth/register", "/api/auth/forgot", "/api/auth/reset", "/api/health"];

/**
 * Lớp chặn đầu (Edge): chỉ kiểm tra có cookie phiên hay không – không đụng DB.
 * Việc xác thực phiên thật sự (hết hạn, bị thu hồi) nằm ở getUser() phía server.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const method = req.method.toUpperCase();

  // Chống CSRF: request thay đổi dữ liệu phải đến từ chính trang này
  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin && host && new URL(origin).host !== host) {
      return NextResponse.json({ error: "Yêu cầu không hợp lệ (khác nguồn)." }, { status: 403 });
    }
  }

  const hasSession = !!req.cookies.get(SESSION_COOKIE)?.value;
  if (isApi) {
    if (!hasSession && !PUBLIC_API.some((p) => pathname === p)) {
      return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
    }
    return NextResponse.next();
  }

  const isPublicPage = PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (!hasSession && !isPublicPage) {
    const url = req.nextUrl.clone();
    // Khách vào trang chủ → trang giới thiệu; vào trang khác → đăng nhập rồi quay lại
    url.pathname = pathname === "/" ? "/welcome" : "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Bỏ qua file tĩnh và tài nguyên build
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)"],
};
