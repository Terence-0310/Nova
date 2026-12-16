import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

const base = () => process.env.PUBLIC_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/welcome", "/login", "/register"], disallow: ["/api/", "/admin", "/settings"] }],
    sitemap: `${base()}/sitemap.xml`,
  };
}
