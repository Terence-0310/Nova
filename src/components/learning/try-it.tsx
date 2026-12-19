"use client";

import { useState } from "react";
import { CheckCircle2, Dumbbell, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TryIt as TryItData } from "../../../prisma/content/try-it";

/**
 * "Thử sức": luyện tập ngay trong bài. Chọn sai → phản hồi riêng cho đúng lựa chọn đó, chọn lại bao nhiêu lần cũng được.
 * Hoàn toàn ở trình duyệt: không gọi API, không cộng XP, không ghi điểm quiz hay Sổ lỗi sai.
 */
export function TryIt({ data }: { data: TryItData }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const choice = picked === null ? null : data.options[picked];
  const solved = !!choice?.correct;

  return (
    <section data-testid="try-it" aria-labelledby="try-it-title" className="mt-8 rounded-2xl border border-brand-strong/60 bg-brand-soft/40 p-4 sm:p-5">
      <h3 id="try-it-title" className="flex items-center gap-2 font-display text-base font-bold text-headline">
        <Dumbbell className="h-5 w-5 text-brand-ink" aria-hidden /> Thử sức
        <span className="text-xs font-medium text-muted">· luyện tập, không tính điểm</span>
      </h3>
      <p className="mt-2 font-medium text-headline">{data.prompt}</p>
      {data.code && (
        <pre tabIndex={0} className="mt-3 max-w-full overflow-x-auto rounded-xl bg-code-bg p-3 font-mono text-[13px] leading-relaxed text-code-ink">
          <code>{data.code}</code>
        </pre>
      )}
      <div className="mt-3 grid gap-2" role="group" aria-label="Các lựa chọn">
        {data.options.map((o, i) => {
          const on = picked === i;
          return (
            <button
              key={o.text}
              type="button"
              data-correct={o.correct}
              aria-pressed={on}
              disabled={solved && !on}
              onClick={() => {
                setPicked(i);
                setTries((t) => t + 1);
              }}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl border-2 bg-surface px-3 py-2 text-left text-sm font-medium transition-colors disabled:opacity-60",
                on && o.correct ? "border-state-completed bg-mint-soft text-headline" : on ? "border-danger/60 bg-danger-soft/60 text-headline" : "border-line text-paragraph hover:border-brand-ink",
              )}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line text-xs font-bold">{String.fromCharCode(65 + i)}</span>
              <span className={cn("min-w-0 break-words", /[<>{}();=*]/.test(o.text) && "font-mono text-[13px]")}>{o.text}</span>
            </button>
          );
        })}
      </div>
      <div role="status" aria-live="polite" className="mt-3 min-h-0 text-sm">
        {choice && (
          <p className={cn("flex items-start gap-2 rounded-xl px-3 py-2.5", solved ? "bg-mint-soft text-mint-ink" : "bg-surface text-paragraph")}>
            {solved ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />}
            <span>{choice.feedback}</span>
          </p>
        )}
      </div>
      {solved && tries > 1 && (
        <p className="mt-2 text-xs text-muted">Bạn đã sửa được sau {tries - 1} lần chọn sai. Đó chính là cách học: sai, hiểu vì sao, rồi làm đúng.</p>
      )}
      {choice && (
        <button type="button" onClick={() => setPicked(null)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Làm lại câu này
        </button>
      )}
    </section>
  );
}
