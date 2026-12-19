"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BookMarked, Bookmark, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, ExternalLink, Focus, Lightbulb, ListChecks, Target, Timer, CalendarPlus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RichHtml } from "@/components/rich-html";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { useFocusMode } from "@/components/layout/app-shell";
import { STATUS_META, type LessonStatus } from "@/lib/progress-logic";
import { LESSON_SECTIONS } from "@/lib/lesson-steps";
import { FlipCard } from "./flip-card";
import { QuizRunner, type ClientQuestion } from "./quiz-runner";
import { NotesPanel, type NoteItem } from "./notes-panel";
import { TryIt } from "./try-it";
import type { TryIt as TryItData } from "../../../prisma/content/try-it";
import type { LessonReference } from "@/features/knowledge";
import { useClockSeconds, useStudyTimer, type StudyClock } from "./use-study-timer";

const SECTIONS = LESSON_SECTIONS;

type SectionKey = (typeof SECTIONS)[number]["key"];
type SectionMeta = { label: string; hint: string; title: string };

/** Bài đồ án Nova đi theo nhịp cũ: Đoán → Học → Thực hành → Kiểm tra → Dạy lại. */
const KIND_LABELS: Record<string, Partial<Record<SectionKey, SectionMeta>>> = {
  PROJECT: {
    why: { label: "Đoán", hint: "Dự đoán trước khi học", title: "Khởi động: đoán trước" },
    what: { label: "Học", hint: "Các khái niệm cốt lõi", title: "Học: khái niệm cốt lõi" },
    how: { label: "Đọc code", hint: "Ví dụ và cơ chế", title: "Đọc ví dụ và hiểu cơ chế" },
    visual: { label: "Thực hành", hint: "Tự làm trước, xem gợi ý sau", title: "Thử thách thực hành" },
    real: { label: "Dạy lại", hint: "Giải thích bằng lời của bạn", title: "Dạy lại cho người khác" },
  },
  DEEP: {
    why: { label: "Đoán", hint: "Bài này nói về gì", title: "Khởi động" },
    what: { label: "Học", hint: "Đọc kèm file thật trong repo", title: "Học trên repo Nova" },
    how: { label: "Thực hành", hint: "Gõ lệnh trên máy", title: "Thực hành" },
    real: { label: "Dạy lại", hint: "Giải thích thành tiếng", title: "Dạy lại cho người khác" },
    summary: { label: "Ghi nhớ", hint: "Điều cần nhớ + tự kiểm tra", title: "Điều cần nhớ" },
  },
};
const DEFAULT_TITLES: Partial<Record<SectionKey, string>> = {
  why: "Học cái này để làm gì?",
  what: "Nó là gì?",
  how: "Làm thế nào?",
  visual: "Nhìn bằng hình",
  real: "Gặp ở đâu ngoài đời?",
  summary: "Chốt lại",
  flashcards: "Tự gợi nhớ",
  quiz: "Kiểm tra",
};

const CHEERS = ["Tốt lắm! Một bước nữa thôi.", "Bạn đang làm rất ổn.", "Từng bước nhỏ — đúng nhịp rồi.", "Hiểu được phần này là tiến bộ thật sự.", "Cứ đều thế này nhé!"];

export interface LessonData {
  id: number;
  slug: string;
  title: string;
  moduleTitle: string;
  moduleSlug: string;
  estMinutes: number;
  difficulty: string;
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
  kind: string;
  format: string;
  source: string;
  prerequisites: { slug: string; title: string; done: boolean }[];
  flashcards: { id: number; front: string; back: string }[];
  questions: ClientQuestion[];
  quizId: number | null;
  /** Chỉ KU đã PUBLISHED (admin duyệt); rỗng thì không hiển thị khối nguồn. */
  references: LessonReference[];
  /** Câu hỏi kiểm chứng (tri thức đã PUBLISHED). Rỗng thì không hiện mục này. */
  knowledgeQuestions: ClientQuestion[];
  /** "Thử sức" sau bước giải thích cơ chế (chỉ một số bài có). Không tính điểm, không cộng XP. */
  tryIt?: TryItData | null;
}

/** Các phần nội dung bài học. Bài dạng markdown được render sẵn ở server (react-markdown + tô màu code không tải về trình duyệt). */
export type LessonBodyKey = "why" | "what" | "how" | "visualExample" | "realExample" | "summary";

export function LessonPlayer({
  lesson,
  bodies,
  progress,
  bookmarked: initBookmarked,
  notes,
  nextLesson,
  prevLesson,
  passScore,
}: {
  lesson: LessonData;
  /** Bắt buộc khi lesson.format khác "html". */
  bodies: Partial<Record<LessonBodyKey, ReactNode>>;
  progress: { status: LessonStatus; currentSection: number; maxSection: number; checklistState: boolean[]; bestScore: number | null; lastScore: number | null; attempts: number; timeSpentSec: number };
  bookmarked: boolean;
  notes: NoteItem[];
  nextLesson: { slug: string; title: string } | null;
  prevLesson: { slug: string; title: string } | null;
  passScore: number;
}) {
  // Bước có nội dung (bài đồ án Nova có thể thiếu vài phần → bỏ qua). Bước 0 luôn gộp vào bước đầu tiên.
  const sectionText: Partial<Record<SectionKey, string>> = { why: lesson.why, what: lesson.what, how: lesson.how, visual: lesson.visualExample, real: lesson.realExample, summary: lesson.summary };
  const visible = SECTIONS.map((s, i) => ({ ...s, i, ...(KIND_LABELS[lesson.kind]?.[s.key] ?? {}) })).filter((s) =>
    s.key === "intro" ? false : s.key in sectionText ? !!sectionText[s.key]?.trim() || (s.key === "summary" && lesson.checklist.length > 0) : s.key !== "flashcards" || lesson.flashcards.length > 0,
  );
  const firstStep = visible[0]?.i ?? 1;
  const [section, setSection] = useState(Math.max(firstStep, progress.currentSection));
  const [maxSection, setMaxSection] = useState(progress.maxSection);
  const [checklist, setChecklist] = useState<boolean[]>(lesson.checklist.map((_, i) => !!progress.checklistState[i]));
  const [bookmarked, setBookmarked] = useState(initBookmarked);
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [status, setStatus] = useState(progress.status);
  const { toast } = useToast();
  const { focus, setFocus } = useFocusMode();
  const router = useRouter();
  const topRef = useRef<HTMLDivElement>(null);
  const clock = useStudyTimer("LESSON", lesson.id, section !== 8);

  useEffect(() => {
    api(`/api/lessons/${lesson.id}/progress`, "POST", { action: "visit" }).catch(() => undefined);
  }, [lesson.id]);

  const meta = (i: number) => visible.find((v) => v.i === i) ?? { ...SECTIONS[i], i };
  const nextVisible = (from: number, dir: 1 | -1) => {
    const list = dir > 0 ? visible.filter((v) => v.i > from) : visible.filter((v) => v.i < from).reverse();
    return list[0]?.i ?? from;
  };
  const position = visible.findIndex((v) => v.i === section);

  const go = async (s: number) => {
    let target = Math.max(firstStep, Math.min(SECTIONS.length - 1, s));
    if (!visible.some((v) => v.i === target)) target = nextVisible(target, target >= section ? 1 : -1);
    const forward = target > maxSection;
    setSection(target);
    if (forward) setMaxSection(target);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const r = await api<{ newSection: boolean }>(`/api/lessons/${lesson.id}/progress`, "POST", { action: "section", section: target });
      if (r.newSection && target > firstStep && target < 8) toast({ title: `✓ Xong phần “${meta(section).label}”`, body: CHEERS[target % CHEERS.length], tone: "success" });
      if (target >= 7 && lesson.flashcards.length) await api("/api/flashcards/enroll", "POST", { lessonId: lesson.id });
    } catch {
      /* lưu lại lần sau */
    }
  };

  const toggleCheck = async (i: number) => {
    const next = checklist.map((v, j) => (j === i ? !v : v));
    setChecklist(next);
    await api(`/api/lessons/${lesson.id}/progress`, "POST", { action: "checklist", checklistState: next }).catch(() => undefined);
    if (next.every(Boolean)) toast({ title: "Checklist hoàn tất!", body: "Bạn đã tự xác nhận hiểu bài. Giờ thử kiểm tra nhé.", tone: "success" });
  };

  const toggleBookmark = async () => {
    const r = await api<{ bookmarked: boolean }>("/api/bookmarks", "POST", { lessonId: lesson.id });
    setBookmarked(r.bookmarked);
    toast({ title: r.bookmarked ? "Đã đánh dấu bài quan trọng" : "Đã bỏ đánh dấu", tone: "info" });
  };

  const cur = meta(section);
  const passed = status === "PASSED" || status === "MASTERED";
  // Bước đã qua = các bước đứng trước bước xa nhất từng mở; bước Kiểm tra chỉ tính khi đã đạt
  const stepsDone = visible.filter((v) => v.i < maxSection).length + (passed ? 1 : 0);
  const pct = Math.min(100, Math.round((stepsDone / Math.max(1, visible.length)) * 100));

  const body = () => {
    switch (cur.key) {
      case "why":
        return <LessonBody format={lesson.format} text={lesson.why} node={bodies.why} />;
      case "what":
        return <LessonBody format={lesson.format} text={lesson.what} node={bodies.what} />;
      case "how":
        return (
          <>
            <LessonBody format={lesson.format} text={lesson.how} node={bodies.how} />
            {lesson.tryIt && <TryIt data={lesson.tryIt} />}
          </>
        );
      case "visual":
        return <LessonBody format={lesson.format} text={lesson.visualExample} node={bodies.visualExample} />;
      case "real":
        return <LessonBody format={lesson.format} text={lesson.realExample} node={bodies.realExample} />;
      case "summary":
        return (
          <div className="space-y-6">
            {lesson.summary.trim() && (
              <div className="rounded-2xl bg-secondary p-5">
                <LessonBody format={lesson.format} text={lesson.summary} node={bodies.summary} />
              </div>
            )}
            <div>
              <p className="mb-3 flex items-center gap-2 font-display font-semibold text-headline">
                <ListChecks className="h-5 w-5" /> Checklist hiểu bài
                <span className="text-sm font-normal text-muted">
                  ({checklist.filter(Boolean).length}/{checklist.length})
                </span>
              </p>
              <div className="space-y-2">
                {lesson.checklist.map((c, i) => (
                  <button
                    key={c}
                    onClick={() => toggleCheck(i)}
                    aria-pressed={checklist[i]}
                    className={cn("flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm transition-colors", checklist[i] ? "border-stroke bg-brand-soft" : "border-line hover:border-stroke/50")}
                  >
                    <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2", checklist[i] ? "border-stroke bg-brand text-brand-ink" : "border-line")}>
                      {checklist[i] && <Check className="h-4 w-4" strokeWidth={3} />}
                    </span>
                    <span className={cn("font-medium", checklist[i] ? "text-headline" : "text-paragraph")}>{c}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Tick đủ checklist + đạt ≥ 90% bài kiểm tra → bài được đánh dấu “Đã vững”.</p>
            </div>
            {lesson.references.length > 0 && (
              <div className="rounded-2xl border border-line p-5">
                <p className="mb-3 flex items-center gap-2 font-display font-semibold text-headline">
                  <BookMarked className="h-5 w-5" aria-hidden /> Nguồn tham chiếu
                </p>
                <ul className="space-y-4 text-sm">
                  {lesson.references.map((u) => (
                    <li key={u.kuId}>
                      <p className="font-semibold text-headline">
                        {u.title} <span className="font-normal text-muted">({u.termEn})</span>
                      </p>
                      <ul className="mt-1 space-y-1">
                        {u.refs.map((r) => (
                          <li key={r.url}>
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 text-brand-ink hover:underline">
                              {r.title}{r.heading ? ` — ${r.heading}` : ""} <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                            </a>
                            {r.publisher && <span className="ml-1 text-xs text-muted">· {r.publisher}</span>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted">Nội dung do NOVA viết; liên kết là tài liệu gốc đã duyệt.</p>
              </div>
            )}
          </div>
        );
      case "flashcards": {
        const c = lesson.flashcards[cardIdx];
        return (
          <div className="space-y-4">
            <p className="text-paragraph">
              Hãy <b className="text-headline">tự trả lời trong đầu</b> trước khi lật. {lesson.flashcards.length} thẻ này đã được thêm vào <Link href="/review" className="underline">lịch ôn tập</Link> của bạn.
            </p>
            {c && (
              <>
                <FlipCard key={c.id} front={c.front} back={c.back} flipped={cardFlipped} onFlip={() => setCardFlipped((f) => !f)} />
                <div className="flex items-center justify-between">
                  <Button variant="ghost" size="sm" disabled={cardIdx === 0} onClick={() => (setCardIdx(cardIdx - 1), setCardFlipped(false))}>
                    <ChevronLeft /> Trước
                  </Button>
                  <span className="text-sm font-semibold text-headline">
                    {cardIdx + 1}/{lesson.flashcards.length}
                  </span>
                  <Button variant="ghost" size="sm" disabled={cardIdx >= lesson.flashcards.length - 1} onClick={() => (setCardIdx(cardIdx + 1), setCardFlipped(false))}>
                    Sau <ChevronRight />
                  </Button>
                </div>
              </>
            )}
          </div>
        );
      }
      case "quiz":
        return lesson.quizId ? (
          <div>
            {progress.attempts > 0 && (
              <p className="mb-4 text-sm text-muted">
                Đã làm {progress.attempts} lần · cao nhất {progress.bestScore}% · gần nhất {progress.lastScore}% — làm lại bao nhiêu lần cũng được.
              </p>
            )}
            <QuizRunner
              questions={lesson.questions}
              quizId={lesson.quizId}
              lessonId={lesson.id}
              passScore={passScore}
              nextLessonSlug={nextLesson?.slug}
              reviewStepLabel={meta(3).label}
              onFinished={(r) => r.lesson && setStatus(r.lesson.status as LessonStatus)}
            />
            {lesson.knowledgeQuestions.length > 0 && <KnowledgePractice lesson={lesson} />}
          </div>
        ) : (
          <p>Bài này chưa có bài kiểm tra.</p>
        );
    }
  };

  const nextStep = nextVisible(section, 1);
  const title = "title" in cur && cur.title ? cur.title : (DEFAULT_TITLES[cur.key] ?? cur.label);

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* Đầu bài: đường dẫn, tên bài, công cụ — gọn để nội dung lên sát màn hình */}
      <header className="mb-4">
        <div data-chrome className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <Link href={`/modules/${lesson.moduleSlug}`} className="truncate hover:text-headline hover:underline">
            {lesson.moduleTitle}
          </Link>
          <span aria-hidden>·</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden /> ~{lesson.estMinutes} phút
          </span>
          {status !== "NOT_STARTED" && <Badge tone={STATUS_META[status].tone as never}>{STATUS_META[status].label}</Badge>}
        </div>
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 font-display text-2xl font-bold leading-tight text-headline sm:text-3xl">{lesson.title}</h1>
          <div className="flex shrink-0 items-center gap-1">
            <span className="hidden items-center gap-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-semibold text-headline sm:flex" title="Thời gian học thật trong phiên này">
              <Timer className="h-3.5 w-3.5" aria-hidden /> <ElapsedTime clock={clock} />
            </span>
            <Button variant="ghost" size="icon" onClick={toggleBookmark} aria-label={bookmarked ? "Bỏ đánh dấu" : "Đánh dấu bài quan trọng"} title="Đánh dấu bài quan trọng">
              <Bookmark className={cn(bookmarked && "fill-reward")} />
            </Button>
            <Button variant={focus ? "primary" : "ghost"} size="icon" onClick={() => setFocus(!focus)} aria-label="Chế độ tập trung" title="Chế độ tập trung">
              <Focus />
            </Button>
          </div>
        </div>
      </header>

      {/* Thanh bước: mỗi đoạn là một bước, vừa là tiến độ vừa để nhảy tới bước đó */}
      <nav aria-label="Các bước của bài học" className="mb-5">
        <ol className="flex gap-1">
          {visible.map((s, n) => {
            const i = s.i;
            const done = i < maxSection || (i === 8 && passed);
            const current = i === section;
            return (
              <li key={s.key} className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={current ? "step" : undefined}
                  aria-label={`Bước ${n + 1}: ${s.label}${done ? " (đã xong)" : ""}`}
                  title={s.label}
                  className="group flex w-full flex-col gap-1.5 rounded-md py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span aria-hidden className={cn("h-1.5 w-full rounded-full transition-colors", current ? "bg-brand-ink" : done ? "bg-state-completed" : i <= maxSection ? "bg-brand-strong" : "bg-surface-2 group-hover:bg-brand-soft")} />
                  <span aria-hidden className={cn("hidden truncate text-[11px] font-semibold md:block", current ? "text-headline" : done ? "text-paragraph" : "text-muted")}>
                    {done && !current && <Check className="mr-0.5 inline h-3 w-3" strokeWidth={3} />}
                    {s.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="sr-only" aria-live="polite">
          Đã xong {pct}% bài học
        </p>
      </nav>

      <div className={cn("grid gap-6", !focus && "xl:grid-cols-[minmax(0,1fr)_300px]")}>
        <div className="min-w-0">
          <article key={cur.key} className="animate-slide-up rounded-2xl border border-line bg-surface p-5 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">
              Bước {position + 1}/{visible.length} · {cur.label}
            </p>
            <h2 className="mb-5 mt-1 font-display text-xl font-bold text-headline sm:text-2xl">{title}</h2>
            {section === firstStep && <LessonGoals lesson={lesson} />}
            <div className="max-w-[72ch]">{body()}</div>
          </article>

          {cur.key !== "quiz" && (
            <div className="mt-4 flex min-w-0 items-center justify-between gap-2 sm:gap-3">
              {/* Bước đầu không có gì để lùi: ẩn hẳn để nút chính rộng ra (màn 320px không bị tràn) */}
              {section !== firstStep ? (
                <Button variant="ghost" onClick={() => go(nextVisible(section, -1))} aria-label="Quay lại bước trước" className="shrink-0 px-3 sm:px-4">
                  <ArrowLeft /> <span className="hidden min-[380px]:inline">Quay lại</span>
                </Button>
              ) : (
                <span />
              )}
              <Button size="lg" onClick={() => go(nextStep)} className="min-w-0 flex-1 whitespace-normal text-center sm:flex-none">
                {nextStep === 8 ? "Làm bài kiểm tra" : "Hiểu rồi, tiếp tục"} <ArrowRight className="shrink-0" />
              </Button>
            </div>
          )}

          <div data-chrome className="mt-8 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
            {prevLesson ? (
              <Link href={`/lessons/${prevLesson.slug}`} className="group flex min-w-0 flex-col rounded-xl p-2 -m-2 hover:bg-surface-2">
                <span className="flex items-center gap-1 text-xs text-muted">
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Bài trước
                </span>
                <span className="truncate font-medium text-paragraph group-hover:text-headline">{prevLesson.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {nextLesson && (
              <Link href={`/lessons/${nextLesson.slug}`} className="group flex min-w-0 flex-col rounded-xl p-2 -m-2 text-right hover:bg-surface-2 sm:col-start-2">
                <span className="flex items-center justify-end gap-1 text-xs text-muted">
                  Bài sau <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span className="truncate font-medium text-paragraph group-hover:text-headline">{nextLesson.title}</span>
              </Link>
            )}
          </div>
        </div>

        {/* Ẩn bằng CSS khi tập trung (không gỡ khỏi trang) để ghi chú đang gõ dở không mất */}
        {(
          <aside data-chrome hidden={focus} className="space-y-4 xl:sticky xl:top-24 xl:self-start">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <NotesPanel lessonId={lesson.id} initial={notes} />
            </div>
            <div className="flex flex-wrap gap-2 xl:flex-col">
              <Link href={`/focus?lesson=${lesson.slug}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "xl:justify-start")} onClick={() => router.prefetch("/focus")}>
                <Timer /> Học tập trung 25 phút
              </Link>
              <Link href={`/planner?view=day&lesson=${lesson.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "xl:justify-start")}>
                <CalendarPlus /> Xếp lịch học bài này
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/** Mục tiêu bài, gọn trong một khối ở đầu bước đầu tiên (thay cho màn "Mục tiêu" riêng trước đây). */
function LessonGoals({ lesson }: { lesson: LessonData }) {
  const missing = lesson.prerequisites.filter((p) => !p.done);
  if (!lesson.objectives.length && !lesson.keyPoints.length && !missing.length && !lesson.source) return null;
  return (
    <div className="mb-6 max-w-[72ch] rounded-2xl bg-brand-soft/60 p-4 text-sm">
      {lesson.objectives.length > 0 && (
        <>
          <p className="mb-2 flex items-center gap-1.5 font-semibold text-headline">
            <Target className="h-4 w-4" aria-hidden /> Học xong bài này, bạn sẽ
          </p>
          <ul className="space-y-1">
            {lesson.objectives.map((o) => (
              <li key={o} className="flex gap-2 text-paragraph">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-state-completed" aria-hidden /> {o}
              </li>
            ))}
          </ul>
        </>
      )}
      {lesson.keyPoints.length > 0 && (
        <details className="mt-3 group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-brand-ink hover:underline">
            <Lightbulb className="h-4 w-4" aria-hidden /> {lesson.keyPoints.length} ý chính cần nhớ
            <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden />
          </summary>
          <ol className="mt-2 space-y-1.5">
            {lesson.keyPoints.map((k, i) => (
              <li key={k} className="flex gap-2.5 text-headline">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface text-[11px] font-bold text-brand-ink">{i + 1}</span>
                <span>{k}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      {missing.length > 0 && (
        <p className="mt-3 text-paragraph">
          <span className="font-semibold text-headline">Nên xem trước (không bắt buộc): </span>
          {missing.map((p, i) => (
            <span key={p.slug}>
              {i > 0 && ", "}
              <Link href={`/lessons/${p.slug}`} className="underline underline-offset-2 hover:text-headline">
                {p.title}
              </Link>
            </span>
          ))}
        </p>
      )}
      {lesson.source && (
        <p className="mt-3 text-paragraph">
          File tham khảo trong repo đồ án: <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs">{lesson.source}</code>
        </p>
      )}
    </div>
  );
}

/**
 * Nội dung một bước bài học. Khai báo NGOÀI LessonPlayer và memo: phân tích markdown + tô màu code chỉ chạy lại
 * khi nội dung đổi — không bị gỡ/dựng lại mỗi lần trang render (trước đây mỗi giây, làm mất cả vùng chữ đang bôi đen).
 */
const LessonBody = memo(function LessonBody({ format, text, node }: { format: string; text: string; node: ReactNode }) {
  return format === "html" ? <RichHtml html={text} /> : <>{node}</>;
});

/** Chỉ ô này render lại mỗi giây. */
function ElapsedTime({ clock }: { clock: StudyClock }) {
  const seconds = useClockSeconds(clock);
  return (
    <span className="tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

/** Câu hỏi kiểm chứng: đã được quản trị viên duyệt và xuất bản, mỗi câu có nguồn và test thật. Không tính vào điểm bài. */
function KnowledgePractice({ lesson }: { lesson: LessonData }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-8 rounded-2xl border border-line p-5" aria-labelledby="kb-practice-title">
      <h3 id="kb-practice-title" className="flex items-center gap-2 font-display font-semibold text-headline">
        <BookMarked className="h-5 w-5" aria-hidden /> Câu hỏi kiểm chứng
        <Badge tone="mint">{lesson.knowledgeQuestions.length} câu</Badge>
      </h3>
      <p className="mt-1 text-sm text-paragraph">
        Câu hỏi từ kho tri thức đã được quản trị viên duyệt và xuất bản: mỗi câu gắn với tài liệu gốc, câu dự đoán output đã chạy thử trên PostgreSQL/SQLite thật.
        Phần này để luyện thêm — <b>không tính vào điểm bài và trạng thái “Đã vững”</b>; câu sai vẫn được lưu vào Sổ lỗi sai.
      </p>
      {open ? (
        <div className="mt-4">
          <QuizRunner questions={lesson.knowledgeQuestions} quizId={lesson.quizId ?? undefined} lessonId={lesson.id} mode="KNOWLEDGE_PRACTICE" />
        </div>
      ) : (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}>
          Bắt đầu luyện tập
        </Button>
      )}
    </section>
  );
}
