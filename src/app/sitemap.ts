import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

/** Chỉ các trang công khai – trang học cần đăng nhập. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.PUBLIC_URL ?? "http://localhost:3000";
  return ["/welcome", "/register", "/login"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly", priority: p === "/welcome" ? 1 : 0.5 }));
}
