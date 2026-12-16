export const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: "LayoutDashboard" },
  { href: "/roadmap", label: "Lộ trình", icon: "Map" },
  { href: "/path", label: "Lộ trình đồ án Nova", icon: "Rocket" },
  { href: "/method", label: "Phương pháp học", icon: "Compass" },
  { href: "/modules", label: "Module & bài học", icon: "LibraryBig" },
  { href: "/review", label: "Ôn flashcards", icon: "Layers", badge: "due" },
  { href: "/mistakes", label: "Sổ lỗi sai", icon: "NotebookPen", badge: "mistakes" },
  { href: "/vault", label: "Kho kiến thức", icon: "Archive" },
  { href: "/analytics", label: "Tiến độ & thành tích", icon: "ChartColumnBig" },
  { href: "/notifications", label: "Nhắc nhở", icon: "BellRing", badge: "unread" },
  { href: "/settings", label: "Cài đặt", icon: "Settings" },
] as const;

export const ADMIN_NAV = { href: "/admin", label: "Quản trị", icon: "Users" } as const;

export const MOBILE_NAV = [
  { href: "/", label: "Tổng quan", icon: "LayoutDashboard" },
  { href: "/roadmap", label: "Lộ trình", icon: "Map" },
  { href: "/review", label: "Ôn tập", icon: "Layers" },
  { href: "/vault", label: "Kho", icon: "Archive" },
  { href: "/analytics", label: "Tiến độ", icon: "ChartColumnBig" },
] as const;
