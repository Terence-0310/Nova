/**
 * Phương pháp học của Nova Academy – nội dung + chấm "mức tuân thủ" từ dữ liệu học thật (logic thuần).
 */
export const METHOD_STEPS = [
  {
    key: "predict",
    title: "Đoán trước",
    icon: "Compass",
    what: "Trước mỗi bài, tự trả lời câu hỏi mở đầu hoặc đoán kết quả của đoạn code.",
    why: "Đoán sai rồi được sửa giúp não chú ý và nhớ lâu hơn là đọc thụ động (hiệu ứng pretesting).",
    where: "Bước “Đoán” trong bài đồ án Nova, phần Mục tiêu/WHY trong bài nền tảng.",
  },
  {
    key: "small",
    title: "Bước nhỏ 7–13 phút",
    icon: "Footprints",
    what: "Mỗi bài chia thành các phần ngắn, tiến độ lưu từng phần. Học dở chừng vẫn không mất gì.",
    why: "Bài ngắn giảm quá tải nhận thức và giúp duy trì thói quen kể cả ngày bận.",
    where: "Trình học bài: thanh tiến độ theo phần, nút “Tiếp tục nơi bạn đã dừng”.",
  },
  {
    key: "practice",
    title: "Thực hành chủ động",
    icon: "Wrench",
    what: "Đọc code, tự gõ lại, làm lab và checklist thay vì chỉ đọc lý thuyết.",
    why: "Kỹ năng lập trình hình thành khi tự tay làm, không phải khi đọc hiểu.",
    where: "Ví dụ trực quan/thực tế, checklist bài học, lab và boss của lộ trình đồ án Nova.",
  },
  {
    key: "test",
    title: "Tự kiểm tra có chấm điểm",
    icon: "ClipboardCheck",
    what: "Cuối mỗi bài là quiz thật. Đạt điểm qua bài mới tính là xong; thấp hơn thì bài chuyển sang “Cần ôn”.",
    why: "Gợi nhớ chủ động (retrieval practice) là cách ghi nhớ hiệu quả nhất đã được kiểm chứng.",
    where: "Quiz cuối bài, ôn lại câu sai trong Sổ lỗi sai.",
  },
  {
    key: "teach",
    title: "Dạy lại (Feynman)",
    icon: "NotebookPen",
    what: "Viết lại bằng lời của mình như đang giảng cho bạn cùng lớp, kèm phản tư cuối ngày.",
    why: "Chỗ nào không giải thích đơn giản được là chỗ chưa hiểu – lộ ra trước khi vào phòng bảo vệ.",
    where: "Bước “Dạy lại”, ghi chú bài học, phản tư trên trang Tổng quan, câu hỏi vấn đáp ở boss.",
  },
  {
    key: "space",
    title: "Ôn ngắt quãng",
    icon: "Layers",
    what: "Flashcards xuất hiện lại đúng lúc bạn sắp quên (SM-2). Mỗi ngày chỉ cần vài phút.",
    why: "Ôn giãn cách giữ kiến thức lâu gấp nhiều lần so với học dồn.",
    where: "Ôn flashcards; Smart Planner gợi ý giờ ôn thẻ đến hạn vào khoảng rảnh.",
  },
  {
    key: "mistakes",
    title: "Sổ lỗi sai",
    icon: "SearchX",
    what: "Mỗi câu sai được lưu lại kèm giải thích; làm đúng lại thì đánh dấu đã khắc phục.",
    why: "Lỗi sai là bản đồ chính xác nhất về chỗ còn hổng.",
    where: "Sổ lỗi sai, mục “Chủ đề còn yếu” trên trang Tổng quan.",
  },
  {
    key: "steady",
    title: "Đều đặn hơn cố gắng",
    icon: "Flame",
    what: "Mục tiêu nhỏ mỗi ngày, số ngày học cố định mỗi tuần, nhắc nhở đúng giờ bạn chọn.",
    why: "15 phút mỗi ngày trong 8 tuần hiệu quả hơn 3 buổi học dồn trước kỳ thi.",
    where: "Mục tiêu ngày, chuỗi ngày học, lịch & công việc, nhắc nhở.",
  },
] as const;

export type HabitLevel = "good" | "ok" | "low";

export interface HabitInput {
  activeDays28: number;
  weeklyGoalDays: number;
  minutes28: number;
  dailyGoalMinutes: number;
  quizzes7: number;
  overdueCards: number;
  totalCards: number;
  mistakesTotal: number;
  mistakesResolved: number;
  teachNotes14: number;
}

export interface Habit {
  key: (typeof METHOD_STEPS)[number]["key"];
  label: string;
  value: string;
  level: HabitLevel;
  tip: string;
}

const lvl = (ratio: number, good: number, ok: number): HabitLevel => (ratio >= good ? "good" : ratio >= ok ? "ok" : "low");
/** Thời lượng buổi học so với mục tiêu: quá ít hoặc học dồn quá nhiều đều không tốt. */
const sessionLevel = (r: number): HabitLevel => (r >= 0.7 && r <= 1.8 ? "good" : r >= 0.4 && r <= 2.5 ? "ok" : "low");

/** Đánh giá 5 thói quen cốt lõi từ dữ liệu 7–28 ngày gần nhất. */
export function evaluateHabits(x: HabitInput): { habits: Habit[]; score: number } {
  const targetDays = Math.max(1, x.weeklyGoalDays) * 4;
  const avg = x.activeDays28 ? Math.round(x.minutes28 / x.activeDays28) : 0;
  const mistakeRatio = x.mistakesTotal ? x.mistakesResolved / x.mistakesTotal : 1;
  const overdueRatio = x.totalCards ? x.overdueCards / x.totalCards : 0;

  const habits: Habit[] = [
    {
      key: "steady",
      label: "Học đều",
      value: `${x.activeDays28}/${targetDays} ngày (4 tuần)`,
      level: lvl(x.activeDays28 / targetDays, 0.8, 0.5),
      tip: "Giữ mục tiêu nhỏ đến mức ngày mệt vẫn làm được; một bước nhỏ cũng tính là đã học.",
    },
    {
      key: "small",
      label: "Buổi học vừa sức",
      value: x.activeDays28 ? `~${avg} phút/ngày học (mục tiêu ${x.dailyGoalMinutes})` : "chưa có dữ liệu",
      level: sessionLevel(x.activeDays28 ? avg / Math.max(1, x.dailyGoalMinutes) : 0),
      tip: "Nếu thường học quá ít so với mục tiêu, hạ mục tiêu xuống; học dồn quá nhiều thì chia ra nhiều ngày.",
    },
    {
      key: "test",
      label: "Tự kiểm tra",
      value: `${x.quizzes7} lượt quiz trong 7 ngày`,
      level: lvl(x.quizzes7 / 3, 1, 0.34),
      tip: "Làm quiz ngay sau bài và làm lại câu sai sau 1–2 ngày.",
    },
    {
      key: "space",
      label: "Ôn đúng hạn",
      value: x.totalCards ? `${x.overdueCards} thẻ quá hạn / ${x.totalCards}` : "chưa có thẻ",
      level: !x.totalCards ? "ok" : overdueRatio <= 0.05 ? "good" : overdueRatio <= 0.2 ? "ok" : "low",
      tip: "Ôn 5 thẻ mỗi ngày (khoảng 2 phút) để thẻ không dồn lại.",
    },
    {
      key: "mistakes",
      label: "Sửa lỗi sai",
      value: x.mistakesTotal ? `${x.mistakesResolved}/${x.mistakesTotal} lỗi đã khắc phục` : "chưa có lỗi nào được ghi",
      level: lvl(mistakeRatio, 0.7, 0.4),
      tip: "Mỗi tuần dành một buổi làm lại các câu trong Sổ lỗi sai.",
    },
    {
      key: "teach",
      label: "Dạy lại & phản tư",
      value: `${x.teachNotes14} ghi chú/phản tư trong 14 ngày`,
      level: lvl(x.teachNotes14 / 4, 1, 0.5),
      tip: "Sau mỗi bài viết 3–5 câu giải thích lại bằng lời của bạn.",
    },
  ];
  const pts = { good: 2, ok: 1, low: 0 } as const;
  const score = Math.round((habits.reduce((s, h) => s + pts[h.level], 0) / (habits.length * 2)) * 100);
  return { habits, score };
}
