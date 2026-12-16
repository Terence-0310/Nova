/** Định nghĩa huy hiệu/mốc. Trạng thái mở khóa được TÍNH từ dữ liệu thật trong DB (xem features/achievements.ts). */
export type AchievementMetric =
  | "sectionsDone"
  | "lessonsPassed"
  | "modulesCompleted"
  | "streak"
  | "perfectQuizzes"
  | "quizAttempts"
  | "cardsReviewed"
  | "vaultItems"
  | "totalMinutes"
  | "mistakesFixed";

export interface AchievementDef {
  code: string;
  title: string;
  description: string;
  icon: string; // lucide icon
  category: string;
  metric: AchievementMetric;
  threshold: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { code: "FIRST_STEP", title: "Bước đầu tiên", description: "Hoàn thành phần học đầu tiên", icon: "Footprints", category: "LESSON", metric: "sectionsDone", threshold: 1 },
  { code: "FIRST_LESSON", title: "Qua bài đầu tiên", description: "Vượt qua bài kiểm tra của 1 bài học", icon: "Flag", category: "LESSON", metric: "lessonsPassed", threshold: 1 },
  { code: "LESSONS_5", title: "Đà tiến bộ", description: "Hoàn thành 5 bài học", icon: "TrendingUp", category: "LESSON", metric: "lessonsPassed", threshold: 5 },
  { code: "LESSONS_12", title: "Nửa chặng đường", description: "Hoàn thành 12 bài học", icon: "Mountain", category: "LESSON", metric: "lessonsPassed", threshold: 12 },
  { code: "MODULE_1", title: "Trọn một module", description: "Hoàn thành toàn bộ một module", icon: "Package", category: "LESSON", metric: "modulesCompleted", threshold: 1 },
  { code: "STREAK_3", title: "Giữ nhịp 3 ngày", description: "Học 3 ngày liên tiếp", icon: "Flame", category: "STREAK", metric: "streak", threshold: 3 },
  { code: "STREAK_7", title: "Một tuần bền bỉ", description: "Học 7 ngày liên tiếp", icon: "Flame", category: "STREAK", metric: "streak", threshold: 7 },
  { code: "STREAK_30", title: "Thói quen thật sự", description: "Học 30 ngày liên tiếp", icon: "Crown", category: "STREAK", metric: "streak", threshold: 30 },
  { code: "QUIZ_PERFECT", title: "Điểm tuyệt đối", description: "Đạt 100% một bài kiểm tra", icon: "Target", category: "QUIZ", metric: "perfectQuizzes", threshold: 1 },
  { code: "QUIZ_10", title: "Không ngại kiểm tra", description: "Làm 10 lượt kiểm tra", icon: "ClipboardCheck", category: "QUIZ", metric: "quizAttempts", threshold: 10 },
  { code: "CARDS_50", title: "Trí nhớ đang lớn", description: "Ôn 50 lượt flashcard", icon: "Layers", category: "REVIEW", metric: "cardsReviewed", threshold: 50 },
  { code: "CARDS_200", title: "Bậc thầy ôn tập", description: "Ôn 200 lượt flashcard", icon: "Brain", category: "REVIEW", metric: "cardsReviewed", threshold: 200 },
  { code: "VAULT_5", title: "Kho kiến thức", description: "Lưu 5 ghi chú/tài nguyên", icon: "Archive", category: "STORAGE", metric: "vaultItems", threshold: 5 },
  { code: "VAULT_20", title: "Thư viện cá nhân", description: "Lưu 20 ghi chú/tài nguyên", icon: "Library", category: "STORAGE", metric: "vaultItems", threshold: 20 },
  { code: "MINUTES_60", title: "Giờ học đầu tiên", description: "Tích lũy 60 phút học", icon: "Clock", category: "TIME", metric: "totalMinutes", threshold: 60 },
  { code: "MINUTES_600", title: "10 giờ đầu tư", description: "Tích lũy 600 phút học", icon: "Hourglass", category: "TIME", metric: "totalMinutes", threshold: 600 },
  { code: "MISTAKES_5", title: "Biến lỗi thành bài học", description: "Khắc phục 5 lỗi sai", icon: "Wrench", category: "QUIZ", metric: "mistakesFixed", threshold: 5 },
];
