export type Shape = "dashboard" | "grid" | "reading" | "planner" | "list";

/** Hình dạng skeleton theo trang đích — đủ gần bố cục thật để chuyển sang nội dung không bị "giật". */
export function shapeFor(pathname: string): Shape {
  if (pathname === "/" || pathname === "/analytics") return "dashboard";
  if (pathname.startsWith("/planner")) return "planner";
  if (/^\/(lessons|quiz|focus)\//.test(pathname) || /^\/modules\/[^/]+/.test(pathname)) return "reading";
  if (/^\/(modules|path|roadmap|vault|rewards)\/?$/.test(pathname)) return "grid";
  return "list";
}
