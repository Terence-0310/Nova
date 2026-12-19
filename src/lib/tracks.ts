/** Hai lộ trình (track) của Nova Academy. */
export type TrackId = "FOUNDATION" | "NOVA";
export type ActiveTrack = TrackId | "ALL";

/** Track của module đã gỡ khỏi lộ trình (dữ liệu cũ vẫn giữ trong DB, không hiển thị). */
export const ARCHIVED_TRACK = "ARCHIVED";
/** Điều kiện Prisma: chỉ module còn trong lộ trình. */
export const LISTED_MODULE = { track: { not: ARCHIVED_TRACK } };

export const TRACKS: Record<TrackId, { title: string; short: string; icon: string; audience: string; outcome: string; description: string }> = {
  FOUNDATION: {
    title: "Nền tảng lập trình",
    short: "Nền tảng",
    icon: "Sprout",
    audience: "Mất gốc, mới bắt đầu, hoặc muốn hệ thống lại kiến thức.",
    outcome: "Lập trình căn bản, JavaScript/TypeScript, web, React/Next.js, backend, SQL, Git, OOP và giải quyết vấn đề.",
    description: "11 module đi từ chương trình đầu tiên đến tự làm được một ứng dụng web nhỏ.",
  },
  NOVA: {
    title: "Đồ án Nova",
    short: "Đồ án Nova",
    icon: "Rocket",
    audience: "Đang làm hoặc chuẩn bị bảo vệ đồ án marketplace Nova.",
    outcome: "Nghiệp vụ marketplace, PostgreSQL 73 bảng, Docker, Flyway, giao dịch, bảo mật, Spring Boot, Flutter và vấn đáp bảo vệ.",
    description: "8 module + lộ trình 11 chặng có lab, boss và câu hỏi vấn đáp.",
  },
};

export const ACTIVE_TRACKS: { id: ActiveTrack; label: string }[] = [
  { id: "FOUNDATION", label: TRACKS.FOUNDATION.title },
  { id: "NOVA", label: TRACKS.NOVA.title },
  { id: "ALL", label: "Cả hai lộ trình" },
];

export const normalizeTrack = (v: unknown): ActiveTrack => (v === "NOVA" || v === "ALL" ? v : "FOUNDATION");
export const inTrack = (moduleTrack: string, active: ActiveTrack) => active === "ALL" || moduleTrack === active;
