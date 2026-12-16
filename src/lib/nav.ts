/**
 * Kiến trúc điều hướng học viên (xem docs/design/navigation-architecture.md).
 * Logic thuần, không phụ thuộc React → có unit test.
 */

export type NavBadge = "due" | "unread" | "mistakes";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  badge?: NavBadge;
  /** Các tiền tố route thuộc về mục này (mặc định: chính href). */
  match?: string[];
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "learn",
    label: "Học tập",
    items: [
      { href: "/", label: "Tổng quan", icon: "LayoutDashboard" },
      { href: "/modules", label: "Khám phá khóa học", icon: "LibraryBig" },
      { href: "/roadmap", label: "Hành trình của tôi", icon: "Map", match: ["/roadmap", "/lessons", "/quiz", "/resume", "/quick-win"] },
      { href: "/path", label: "Lộ trình đồ án Nova", icon: "Rocket" },
      { href: "/method", label: "Phương pháp học", icon: "Compass" },
    ],
  },
  {
    id: "practice",
    label: "Luyện tập",
    items: [
      { href: "/review", label: "Ôn flashcards", icon: "Layers", badge: "due" },
      { href: "/mistakes", label: "Sổ lỗi sai", icon: "NotebookPen", badge: "mistakes", match: ["/mistakes", "/quiz/mistakes"] },
      { href: "/vault", label: "Kho kiến thức", icon: "Archive", match: ["/vault", "/search"] },
      { href: "/focus", label: "Phòng tập trung", icon: "Hourglass" },
    ],
  },
  {
    id: "me",
    label: "Cá nhân",
    items: [
      { href: "/analytics", label: "Tiến độ & thành tích", icon: "Trophy" },
      { href: "/notifications", label: "Nhắc nhở & lịch học", icon: "CalendarCheck", badge: "unread" },
      { href: "/settings", label: "Cài đặt", icon: "Settings", match: ["/settings", "/import"] },
    ],
  },
];

/** Chỉ hiển thị khi tài khoản có quyền ADMIN (quyền được kiểm lại ở server cho mọi route /admin). */
export const ADMIN_GROUP: NavGroup = {
  id: "admin",
  label: "Quản trị",
  items: [
    { href: "/admin", label: "Admin Portal", icon: "ShieldCheck", match: ["/admin"] },
    { href: "/admin/knowledge", label: "Kho tri thức", icon: "Database" },
  ],
};

/** 4 đích chính trên thanh dưới di động; mục thứ 5 là nút mở menu đầy đủ. */
export const MOBILE_NAV: NavItem[] = [
  NAV_GROUPS[0].items[0],
  { ...NAV_GROUPS[0].items[1], label: "Khóa học" },
  { ...NAV_GROUPS[0].items[2], label: "Hành trình" },
  { ...NAV_GROUPS[1].items[0], label: "Ôn tập" },
];

function matches(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

/**
 * Mục đang active = mục có tiền tố khớp DÀI NHẤT với pathname.
 * Nhờ vậy /admin/knowledge/X chọn "Kho tri thức" (không phải "Admin Portal"),
 * /quiz/mistakes chọn "Sổ lỗi sai" (không phải "Hành trình"), và "/modulesX" không khớp "/modules".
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

export const SIDEBAR_COOKIE = "nova_sidebar";
