/**
 * Định dạng nội dung bài học. Xem docs/FEATURES.md → "Cách thêm bài học mới".
 *
 * Quy ước markdown: dùng ~~~ cho khối code (để không phải escape backtick trong template string),
 * code inline dùng \`x\`.
 */

export type QType = "MCQ" | "TRUE_FALSE" | "FILL_BLANK" | "PREDICT_OUTPUT" | "CODE_READING" | "SCENARIO";

export interface QuestionContent {
  type: QType;
  prompt: string;
  code?: string;
  /** Không cần với TRUE_FALSE (tự sinh ["Đúng","Sai"]) và FILL_BLANK. */
  options?: string[];
  /** Index đáp án đúng (MCQ/TF/PREDICT/CODE/SCENARIO), hoặc danh sách đáp án chấp nhận (FILL_BLANK). */
  answer: number | string[];
  explanation: string;
  topic?: string;
}

export interface LessonContent {
  slug: string;
  title: string;
  estMinutes: number;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  objectives: string[];
  keyPoints: string[];
  why: string;
  what: string;
  how: string;
  visualExample: string;
  realExample: string;
  summary: string;
  checklist: string[];
  tags: string[];
  prerequisites?: string[]; // slug bài tiên quyết
  flashcards: [front: string, back: string][];
  quiz: QuestionContent[];
  /** CORE (mặc định) | PROJECT (đồ án Nova) | DEEP (database chuyên sâu) – đổi tên các bước của trình học bài. */
  kind?: "CORE" | "PROJECT" | "DEEP";
  /** md (mặc định) hoặc html (nội dung giữ nguyên từ trang HTML cũ). */
  format?: "md" | "html";
  /** File tham khảo trong repo đồ án. */
  source?: string;
}

export interface ChapterContent {
  slug: string;
  title: string;
  lessons: LessonContent[];
}

export interface ModuleContent {
  slug: string;
  title: string;
  description: string;
  icon: string;
  level: string;
  /** FOUNDATION (mặc định) | NOVA */
  track?: "FOUNDATION" | "NOVA";
  chapters: ChapterContent[];
}
