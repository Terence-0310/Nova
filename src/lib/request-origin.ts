import { headers } from "next/headers";

/** Có đang được truy cập qua HTTPS không (trực tiếp hoặc sau proxy/tunnel như Cloudflare). */
export async function isHttpsRequest() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return proto === "https" || (h.get("cf-visitor") ?? "").includes("https");
}

/** Địa chỉ gốc mà người dùng đang dùng để vào trang (ưu tiên PUBLIC_URL nếu đã cấu hình). */
export async function requestOrigin() {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${(await isHttpsRequest()) ? "https" : "http"}://${host}`;
}
