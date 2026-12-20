"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, RotateCcw, Sparkles, X, XCircle, Trophy } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { QUESTION_TYPE_LABEL, scoreMessage, type QuestionType } from "@/lib/grading";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { useStudyTimer } from "./use-study-timer";

export interface ClientQuestion {
  id: number;
  type: string;
  prompt: string;
  code: string | null;
  options: string[];
  topic: string;
  lessonTitle?: string;
  /** Có thì câu làm sai hiện liên kết "Xem lại bài" (trang Ôn tập, Sổ lỗi sai). */
  lessonSlug?: string;
  /** Câu hỏi kiểm chứng: tài liệu gốc làm bằng chứng (hiện sau khi chấm). */
  sources?: { url: string; title: string }[];
}

interface Result {
  score: number;
  correctCount: number;
  total: number;
  fixed: number;
  lesson: { status: string; becameDone: boolean; bestScore: number | null } | null;
  unlocked: string[];
  results: { questionId: number; correct: boolean; given: string; correctAnswer: string; correctDisplay: string; explanation: string }[];
}

type QuizMode = "LESSON" | "MISTAKE_REVIEW" | "KNOWLEDGE_PRACTICE" | "REVIEW_PRACTICE";

export function QuizRunner({
  questions: initialQuestions,
  quizId,
  mode = "LESSON",
  lessonId,
  passScore = 70,
  nextLessonSlug,
  onFinished,
  reviewStepLabel = "Cách làm",
  refreshOnFinish = true,
  finishActions,
}: {
  questions: ClientQuestion[];
  quizId?: number;
  mode?: QuizMode;
  lessonId?: number;
  passScore?: number;
  nextLessonSlug?: string | null;
  onFinished?: (r: Result) => void;
  /** Tên bước giải thích cơ chế của bài (bài đồ án gọi là “Đọc code”) — lời nhắn khi điểm thấp dẫn về đúng bước đó. */
  reviewStepLabel?: string;
  /** Tắt khi trang tự chọn bộ câu mới mỗi lần render (Ôn tập): làm mới sẽ đổi đề ngay trên màn kết quả. */
  refreshOnFinish?: boolean;
  /** Nút thêm ở màn kết quả (vd. "Lượt mới", "Bước tiếp"). */
  finishActions?: ReactNode;
}) {
  // Giữ nguyên bộ câu đã làm: trang cha làm mới (lỗi sai vừa khắc phục biến mất) không được làm lệch màn kết quả.
  const [questions] = useState(initialQuestions);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const started = useRef(Date.now());
  const router = useRouter();
  const { toast } = useToast();
  useStudyTimer("QUIZ", lessonId, !result);

  const q = questions[idx];
  const answeredCount = useMemo(() => questions.filter((x) => (answers[x.id] ?? "").trim() !== "").length, [answers, questions]);

  const submit = async () => {
    setSubmitting(true);
    try {
      const r = await api<Result>("/api/quiz/submit", "POST", {
        quizId,
        mode,
        answers: questions.map((x) => ({ questionId: x.id, given: answers[x.id] ?? "" })),
        durationSec: Math.round((Date.now() - started.current) / 1000),
      });
      setResult(r);
      onFinished?.(r);
      if (r.lesson?.becameDone) toast({ title: "Hoàn thành bài học! 🎉", body: "Flashcards của bài đã được thêm vào lịch ôn tập.", tone: "celebrate" });
      r.unlocked.forEach((t) => toast({ title: `Huy hiệu mới: ${t}`, body: "Đã lưu vào thành tích của bạn.", tone: "celebrate" }));
      if (refreshOnFinish) router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast({ title: "Chưa nộp được bài", body: (e as Error).message, tone: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  const retry = () => {
    setAnswers({});
    setResult(null);
    setIdx(0);
    started.current = Date.now();
  };

  if (result) {
    const msg = scoreMessage(result.score, passScore, reviewStepLabel);
    const passed = result.score >= passScore;
    return (
      <div className="space-y-5">
        <div className={cn("animate-pop rounded-2xl p-6 text-center", passed ? "bg-mint text-mint-ink" : "bg-brand-soft text-brand-ink")}>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-surface">
            {passed ? <Trophy className="h-6 w-6" aria-hidden /> : <Sparkles className="h-6 w-6" aria-hidden />}
          </div>
          <p className="font-display text-5xl font-bold">{result.score}%</p>
          <p className="mt-1 text-sm font-semibold">
            {result.correctCount}/{result.total} câu đúng
            {result.lesson?.bestScore != null && ` · cao nhất ${result.lesson.bestScore}%`}
          </p>
          <h3 className="mt-3 font-display text-xl font-bold">{msg.title}</h3>
          <p className="mx-auto mt-1 max-w-md text-sm">{msg.body}</p>
          {mode === "MISTAKE_REVIEW" && result.fixed > 0 && <p className="mt-2 text-sm font-semibold">Đã khắc phục {result.fixed} lỗi sai</p>}
          {mode === "KNOWLEDGE_PRACTICE" && <p className="mt-2 text-xs">Luyện tập thêm — không tính vào điểm bài và trạng thái “Đã vững”.</p>}
          {mode === "REVIEW_PRACTICE" && <p className="mt-2 text-xs">Lượt ôn không đổi điểm bài. Câu sai đã vào Sổ lỗi sai — bước “Sửa sai” sẽ hỏi lại.</p>}
        </div>

        <div className="space-y-3">
          {questions.map((x, i) => {
            const r = result.results.find((y) => y.questionId === x.id)!;
            // Câu bỏ trống gửi given = "" → không được hiểu thành lựa chọn A (Number("") === 0)
            const blank = (r.given ?? "").trim() === "";
            const givenText = blank ? "(bỏ trống)" : x.options.length ? (x.options[Number(r.given)] ?? "(bỏ trống)") : r.given;
            return (
              <div key={x.id} className={cn("rounded-2xl border p-4", r.correct ? "border-tertiary bg-secondary/50" : "border-danger/30 bg-danger-soft/50")}>
                <div className="flex items-start gap-3">
                  {r.correct ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-headline">
                      Câu {i + 1}. {x.prompt}
                    </p>
                    {x.code && (
                      <pre tabIndex={0} className="mt-2 max-w-full overflow-x-auto rounded-xl bg-code-bg p-3 font-mono text-[13px] leading-relaxed text-code-ink">
                        <code>{x.code}</code>
                      </pre>
                    )}
                    <p className="mt-1 text-sm text-paragraph">
                      {blank ? "Bạn đã bỏ trống câu này." : <>Bạn chọn: <span className={cn("font-medium", !r.correct && "line-through decoration-danger/60")}>{givenText}</span></>}
                    </p>
                    <p className="mt-1 text-sm text-paragraph">
                      Đáp án đúng: <b className="text-headline">{r.correctDisplay}</b>
                    </p>
                    <p className="mt-2 rounded-xl bg-surface/80 p-2.5 text-sm text-paragraph">💡 {r.explanation}</p>
                    {!r.correct && x.lessonSlug && (
                      <p className="mt-2 text-xs text-muted">
                        Chưa rõ vì sao?{" "}
                        <Link href={`/lessons/${x.lessonSlug}`} className="font-semibold text-brand-ink hover:underline">
                          Xem lại bài “{x.lessonTitle}”
                        </Link>
                      </p>
                    )}
                    {!!x.sources?.length && (
                      <p className="mt-2 text-xs text-muted">
                        Nguồn:{" "}
                        {x.sources.map((s, si) => (
                          <span key={s.url}>
                            {si > 0 && " · "}
                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand-ink hover:underline">{s.title}</a>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={retry}>
            <RotateCcw /> Làm lại
          </Button>
          {result.results.some((r) => !r.correct) && (
            <Link href="/mistakes" className={buttonVariants({ variant: "secondary" })}>
              Câu sai đã lưu vào Sổ lỗi sai
            </Link>
          )}
          {passed && nextLessonSlug && (
            <Link href={`/lessons/${nextLessonSlug}`} className={buttonVariants({})}>
              Bài tiếp theo <ArrowRight />
            </Link>
          )}
          {passed && !nextLessonSlug && mode === "LESSON" && (
            <Link href="/roadmap" className={buttonVariants({})}>
              Về lộ trình <ArrowRight />
            </Link>
          )}
          {mode === "MISTAKE_REVIEW" && !finishActions && (
            <Link href="/mistakes" className={buttonVariants({})}>
              Về Sổ lỗi sai
            </Link>
          )}
          {finishActions}
        </div>
      </div>
    );
  }

  if (!q) return null;
  const value = answers[q.id] ?? "";
  const setValue = (v: string) => setAnswers((s) => ({ ...s, [q.id]: v }));
  const isLast = idx === questions.length - 1;

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-semibold text-headline">
            Câu {idx + 1}/{questions.length}
          </span>
          <span className="text-muted">Đã trả lời {answeredCount}/{questions.length}</span>
        </div>
        <Progress value={((idx + 1) / questions.length) * 100} size="sm" />
        <div className="mt-2 flex gap-1.5" role="group" aria-label="Chọn câu hỏi">
          {questions.map((x, i) => (
            <button
              key={x.id}
              onClick={() => setIdx(i)}
              aria-label={`Câu ${i + 1}`}
              aria-current={i === idx ? "step" : undefined}
              className={cn(
                "h-7 w-7 rounded-lg border text-xs font-bold transition-colors",
                i === idx ? "border-stroke bg-brand text-brand-ink" : answers[x.id] ? "border-tertiary bg-secondary text-headline" : "border-line text-muted",
              )}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>

      <div key={q.id} className="animate-slide-up rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap gap-2">
          <Badge tone="mint">{QUESTION_TYPE_LABEL[q.type as QuestionType] ?? q.type}</Badge>
          {q.lessonTitle && <Badge tone="outline">{q.lessonTitle}</Badge>}
        </div>
        <p className="font-display text-lg font-semibold leading-snug text-headline">{q.prompt}</p>
        {q.code && (
          <pre tabIndex={0} className="mt-4 overflow-x-auto rounded-xl bg-code-bg p-4 font-mono text-[13px] leading-relaxed text-code-ink">
            <code>{q.code}</code>
          </pre>
        )}

        <div className="mt-5">
          {q.type === "FILL_BLANK" ? (
            <Input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (isLast ? submit() : setIdx(idx + 1))}
              placeholder="Gõ câu trả lời của bạn…"
              aria-label="Câu trả lời"
              className="h-12 text-base"
            />
          ) : (
            <div className={cn("grid gap-2.5", q.type === "TRUE_FALSE" && "grid-cols-2")}>
              {q.options.map((opt, i) => {
                const selected = value === String(i);
                return (
                  <button
                    key={i}
                    onClick={() => setValue(String(i))}
                    aria-pressed={selected}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm font-medium transition-all",
                      selected ? "border-brand-ink bg-brand-soft text-headline" : "border-line text-paragraph hover:border-brand",
                    )}
                  >
                    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold", selected ? "border-brand-ink bg-brand-ink text-primary-ink" : "border-line")}>
                      {q.type === "TRUE_FALSE" ? (i === 0 ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />) : String.fromCharCode(65 + i)}
                    </span>
                    <span className={cn(/[<>{}();=]/.test(opt) && "font-mono text-[13px]")}>{opt}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx === 0}>
          <ArrowLeft /> Câu trước
        </Button>
        {isLast ? (
          <Button onClick={submit} disabled={submitting || answeredCount === 0} size="lg">
            {submitting ? "Đang chấm…" : answeredCount < questions.length ? `Nộp bài (${questions.length - answeredCount} câu trống)` : "Nộp bài & xem kết quả"}
          </Button>
        ) : (
          <Button onClick={() => setIdx(idx + 1)} variant={value ? "primary" : "outline"}>
            {value ? "Câu tiếp" : "Bỏ qua"} <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  );
}
