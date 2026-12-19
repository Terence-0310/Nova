import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // E2E chạy song song với dev server chính → dùng thư mục build riêng
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@prisma/client"],
  poweredByHeader: false,
  // Chỉ báo dev của Next nằm góc trái-dưới, đè lên nút thu gọn sidebar → tắt khi chạy E2E (không ảnh hưởng production)
  ...(process.env.NEXT_DIST_DIR?.startsWith(".next-e2e") ? { devIndicators: false as const } : {}),
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
      { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    ];
    // CSP (có nonce) và HSTS (khi chạy qua HTTPS) được gắn theo từng request trong src/middleware.ts
    return [
      { source: "/:path*", headers: security },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
