import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "nova_session";
const PUBLIC_PAGES = ["/login", "/register", "/welcome", "/forgot-password", "/reset-password", "/verify-email"];
// /api/auth/mfa: bước 2 đăng nhập (chưa có phiên, chỉ có cookie thử thách). Google: bắt đầu và nhận kết quả đăng nhập.
const PUBLIC_API = ["/api/auth/login", "/api/auth/register", "/api/auth/forgot", "/api/auth/reset", "/api/auth/mfa", "/api/auth/verify-email", "/api/auth/google", "/api/auth/google/callback", "/api/health"];

const isHttps = (req: NextRequest) =>
  req.nextUrl.protocol === "https:" ||
  req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ||
  (req.headers.get("cf-visitor") ?? "").includes("https");

/**
 * Content-Security-Policy với nonce mỗi request: chỉ script của chính trang (mang nonce) được chạy → chặn XSS chèn script.
 * Next.js tự gắn nonce cho script của nó khi đọc thấy CSP trong request header (mọi trang đều render động).
 * style-src cần 'unsafe-inline' vì React dùng thuộc tính style; dev cần 'unsafe-eval' cho React Refresh.
 */
function contentSecurityPolicy(nonce: string, https: boolean) {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** Gắn header bảo mật phụ thuộc request (CSP có nonce, HSTS khi chạy qua HTTPS). */
function secure(res: NextResponse, csp: string, https: boolean) {
  res.headers.set("Content-Security-Policy", csp);
  // HSTS: trình duyệt chỉ dùng HTTPS cho tên miền này trong 2 năm (chỉ gửi khi đang ở HTTPS, không ảnh hưởng localhost)
  if (https) res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  return res;
}

/**
 * Lớp chặn đầu (Edge): chỉ kiểm tra có cookie phiên hay không – không đụng DB.
 * Việc xác thực phiên thật sự (hết hạn, bị thu hồi) nằm ở getUser() phía server.
 */
export function middleware(req: NextRequest) {
  const https = isHttps(req);
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, https);
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const method = req.method.toUpperCase();

  // Chống CSRF: request thay đổi dữ liệu phải đến từ chính trang này
  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    // Trình duyệt hiện đại gửi Sec-Fetch-Site: chặn mọi request ghi dữ liệu đến từ trang khác
    const site = req.headers.get("sec-fetch-site");
    let crossOrigin = site === "cross-site" || site === "same-site";
    if (origin && host) {
      try {
        crossOrigin ||= new URL(origin).host !== host;
      } catch {
        crossOrigin = true; // Origin không hợp lệ (vd. "null" từ iframe sandbox)
      }
    }
    if (crossOrigin) return NextResponse.json({ error: "Yêu cầu không hợp lệ (khác nguồn)." }, { status: 403 });
  }

  const hasSession = !!req.cookies.get(SESSION_COOKIE)?.value;
  if (isApi) {
    if (!hasSession && !PUBLIC_API.some((p) => pathname === p)) {
      return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
    }
    return secure(NextResponse.next(), csp, https);
  }

  const isPublicPage = PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (!hasSession && !isPublicPage) {
    const url = req.nextUrl.clone();
    // Khách vào trang chủ → trang giới thiệu; vào trang khác → đăng nhập rồi quay lại
    url.pathname = pathname === "/" ? "/welcome" : "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return secure(NextResponse.redirect(url), csp, https);
  }
  // Truyền CSP (kèm nonce) vào request để Next.js gắn nonce cho các thẻ script nó sinh ra
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  return secure(NextResponse.next({ request: { headers: requestHeaders } }), csp, https);
}

export const config = {
  // Bỏ qua file tĩnh và tài nguyên build
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)"],
};
