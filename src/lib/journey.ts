/**
 * Mô hình dữ liệu của NOVA Journey Map: suy trạng thái nút từ tiến độ THẬT (LessonProgress).
 * Thuần, không phụ thuộc DB/React → có unit test.
 *
 * Lưu ý trung thực: "LOCKED" ở Nova là khóa MỀM. Bài chưa đủ điều kiện tiên quyết vẫn mở để xem trước
 * (giữ nguyên hành vi hiện có), giao diện chỉ khuyến nghị học bài tiên quyết trước.
 * Việc mở khóa/hoàn thành không bao giờ xảy ra chỉ vì bấm vào nút trên bản đồ.
 */
import type { LessonStatus } from "./progress-logic";

export type JourneyNodeState = "COMPLETED" | "MASTERED" | "CURRENT" | "AVAILABLE" | "LOCKED" | "REVIEW_DUE" | "BOSS";

/** Nút đã đi qua (đã qua bài hoặc đã thành thạo). */
export const isWalked = (s: JourneyNodeState) => s === "COMPLETED" || s === "MASTERED";

export interface JourneyLessonInput {
  id: number;
  slug: string;
  title: string;
  status: LessonStatus;
  ready: boolean;
  estMinutes: number;
  difficulty: string;
  bestScore: number | null;
  currentSection: number;
  maxSection: number;
  objectives: string[];
  hasQuiz: boolean;
  prerequisites: { slug: string; title: string; done: boolean }[];
}

export interface JourneyChapterInput {
  id: number;
  title: string;
  lessons: JourneyLessonInput[];
}

export interface JourneyNode {
  key: string;
  kind: "lesson" | "milestone";
  state: JourneyNodeState;
  /** Trạng thái gốc của bài (để badge/nhãn). Cột mốc: undefined. */
  status?: LessonStatus;
  /** 0–100: tiến độ hiển thị trên vòng tròn. */
  progress: number;
  title: string;
  chapterId: number;
  chapterIndex: number;
  lesson?: JourneyLessonInput;
  /** Cột mốc: số bài đã xong / tổng số bài của chương. */
  done?: number;
  total?: number;
  /** Cột mốc cuối cùng của module. */
  final?: boolean;
}

export interface JourneyChapterSummary {
  id: number;
  title: string;
  index: number;
  done: number;
  total: number;
  firstNodeIndex: number;
}

export const STATE_LABEL: Record<JourneyNodeState, string> = {
  COMPLETED: "Đã hoàn thành",
  MASTERED: "Đã thành thạo",
  CURRENT: "Đang học",
  AVAILABLE: "Sẵn sàng",
  LOCKED: "Chưa đủ điều kiện",
  REVIEW_DUE: "Cần ôn lại",
  BOSS: "Cột mốc cuối module",
};

const DONE: LessonStatus[] = ["PASSED", "MASTERED"];

/**
 * Trạng thái nút. MASTERED chỉ khi server đã ghi trạng thái MASTERED (có bằng chứng: điểm cao + checklist),
 * không bao giờ suy từ việc bấm vào nút.
 */
export function lessonState(l: Pick<JourneyLessonInput, "id" | "status" | "ready">, currentId: number | null): JourneyNodeState {
  if (l.status === "MASTERED") return "MASTERED";
  if (l.status === "PASSED") return "COMPLETED";
  if (l.id === currentId) return "CURRENT";
  if (l.status === "NEEDS_REVIEW") return "REVIEW_DUE";
  if (l.status === "IN_PROGRESS") return "CURRENT";
  return l.ready ? "AVAILABLE" : "LOCKED";
}

/** Vòng tiến độ: hoàn thành = 100; đang học = tỉ lệ phần đã đi qua trên tổng số phần. */
export function lessonProgress(l: Pick<JourneyLessonInput, "status" | "maxSection">, sectionCount: number): number {
  if (DONE.includes(l.status)) return 100;
  if (l.status === "NOT_STARTED") return 0;
  return Math.max(0, Math.min(99, Math.round(((l.maxSection + 1) / Math.max(1, sectionCount)) * 100)));
}

/**
 * Dựng chuỗi nút cho một module: các bài theo thứ tự + một cột mốc cuối mỗi chương.
 * Cột mốc chương cuối cùng mang trạng thái BOSS (cột mốc module) cho đến khi hoàn thành.
 */
export function buildJourney(chapters: JourneyChapterInput[], currentId: number | null, sectionCount: number): { nodes: JourneyNode[]; chapters: JourneyChapterSummary[] } {
  const nodes: JourneyNode[] = [];
  const summaries: JourneyChapterSummary[] = [];
  const nonEmpty = chapters.filter((c) => c.lessons.length > 0);
  nonEmpty.forEach((c, ci) => {
    const first = nodes.length;
    for (const l of c.lessons) {
      nodes.push({
        key: `l-${l.id}`,
        kind: "lesson",
        state: lessonState(l, currentId),
        status: l.status,
        progress: lessonProgress(l, sectionCount),
        title: l.title,
        chapterId: c.id,
        chapterIndex: ci,
        lesson: l,
      });
    }
    const done = c.lessons.filter((l) => DONE.includes(l.status)).length;
    const total = c.lessons.length;
    const final = ci === nonEmpty.length - 1;
    const complete = done === total;
    nodes.push({
      key: `m-${c.id}`,
      kind: "milestone",
      state: complete ? "COMPLETED" : final ? "BOSS" : "LOCKED",
      progress: Math.round((done / total) * 100),
      title: final ? "Hoàn thành module" : `Cột mốc: ${c.title}`,
      chapterId: c.id,
      chapterIndex: ci,
      done,
      total,
      final,
    });
    summaries.push({ id: c.id, title: c.title, index: ci, done, total, firstNodeIndex: first });
  });
  return { nodes, chapters: summaries };
}

/** Chỉ số nút "đang học" (để cuộn về). Không có → nút đầu tiên chưa hoàn thành → 0. */
export function currentNodeIndex(nodes: JourneyNode[]): number {
  const cur = nodes.findIndex((n) => n.state === "CURRENT");
  if (cur >= 0) return cur;
  const firstOpen = nodes.findIndex((n) => n.kind === "lesson" && !isWalked(n.state));
  return firstOpen >= 0 ? firstOpen : 0;
}
