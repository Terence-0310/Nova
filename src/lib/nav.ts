/**
 * Kiến trúc điều hướng học viên theo thiết kế V8 (xem docs/design/sidebar-implementation.md).
 * Logic thuần, không phụ thuộc React → có unit test.
 *
 * - PRIMARY_NAV: danh sách chính trong sidebar. Mục có `children` là nhóm mở/đóng (accordion);
 *   bản thân nhóm không phải một trang, khi thu gọn sidebar nó dẫn tới mục con đầu tiên.
 * - RAIL_ACTIONS: nút icon trên thanh dọc bên phải sidebar — các chức năng thật còn lại.
 * - Trạng thái active tính từ URL (longest-prefix), không từ lần click.
 */

export type NavBadge = "due" | "unread" | "mistakes";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  badge?: NavBadge;
  /** Các tiền tố route thuộc về mục này (mặc định: chính href). */
  match?: string[];
  children?: NavItem[];
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Tổng quan", icon: "House" },
  { href: "/modules", label: "Khóa học", icon: "BookOpen" },
  {
    href: "/roadmap",
    label: "Hành trình",
    icon: "Map",
    children: [
      { href: "/roadmap", label: "Lộ trình nền tảng", icon: "Route", match: ["/roadmap", "/lessons", "/quiz", "/resume", "/quick-win"] },
      { href: "/path", label: "Đồ án Nova", icon: "Rocket" },
    ],
  },
  {
    href: "/review",
    label: "Ôn tập",
    icon: "Layers",
    children: [
      { href: "/review", label: "Flashcards", icon: "Layers", badge: "due" },
      { href: "/mistakes", label: "Sổ lỗi sai", icon: "NotebookPen", badge: "mistakes", match: ["/mistakes", "/quiz/mistakes"] },
    ],
  },
  { href: "/rewards", label: "Phần thưởng", icon: "Gift" },
  { href: "/analytics", label: "Thành tích", icon: "Trophy" },
  { href: "/focus", label: "Tập trung", icon: "Clock" },
  { href: "/settings", label: "Cài đặt", icon: "Settings", match: ["/settings", "/import"] },
];

export const RAIL_ACTIONS: NavItem[] = [
  { href: "/vault", label: "Kho kiến thức", icon: "FolderOpen", match: ["/vault", "/search"] },
  { href: "/notifications", label: "Lịch học & nhắc nhở", icon: "CalendarClock", badge: "unread" },
  { href: "/method", label: "Phương pháp học", icon: "Lightbulb" },
];

/** Chỉ hiển thị khi tài khoản có quyền ADMIN (quyền được kiểm lại ở server cho mọi route /admin). */
export const ADMIN_ACTION: NavItem = { href: "/admin", label: "Quản trị", icon: "ShieldCheck", match: ["/admin"] };

/** Các trang đích thật (lá): mục không có con, và các mục con. */
export function leaves(items: NavItem[]): NavItem[] {
  return items.flatMap((i) => (i.children ? i.children : [i]));
}

/** Tra lá theo href (không theo chỉ số mảng, để sắp xếp lại menu không làm sai thanh dưới). */
function leafByHref(href: string): NavItem {
  const it = leaves([...PRIMARY_NAV, ...RAIL_ACTIONS]).find((i) => i.href === href);
  if (!it) throw new Error(`Không có mục điều hướng ${href}`);
  return it;
}

/** 4 đích chính trên thanh dưới di động; mục thứ 5 là nút mở menu đầy đủ. */
export const MOBILE_NAV: NavItem[] = [
  leafByHref("/"),
  leafByHref("/modules"),
  { ...leafByHref("/roadmap"), label: "Hành trình", icon: "Map" },
  { ...leafByHref("/review"), label: "Ôn tập" },
];

function matches(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

/**
 * Lá đang active = lá có tiền tố khớp DÀI NHẤT với pathname.
 * Nhờ vậy /quiz/mistakes chọn "Sổ lỗi sai" (không phải "Lộ trình nền tảng"),
 * /admin/knowledge/X vẫn thuộc "Quản trị", và "/modulesX" không khớp "/modules".
 */
export function activeHref(pathname: string, items: NavItem[]): string | null {
  let best: { href: string; len: number } | null = null;
  for (const it of items) {
    for (const p of it.match ?? [it.href]) {
      if (matches(pathname, p) && (!best || p.length > best.len)) best = { href: it.href, len: p.length };
    }
  }
  return best?.href ?? null;
}

/** Mục chính chứa lá đang active (chính nó, hoặc nhóm cha của nó). */
export function isTopActive(item: NavItem, current: string | null): boolean {
  if (!current) return false;
  return item.children ? item.children.some((c) => c.href === current) : item.href === current;
}

export const SIDEBAR_COOKIE = "nova_sidebar";
