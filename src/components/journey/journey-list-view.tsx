import Link from "next/link";
import { Clock } from "lucide-react";
import { STATE_LABEL, type JourneyChapterSummary, type JourneyNode } from "@/lib/journey";
import { DIFFICULTY_LABEL } from "@/components/learning/status";
import { cn } from "@/lib/utils";
import { STATE_STYLE, nodeIcon } from "./node-visual";

/** Phương án thay thế dạng danh sách (đọc màn hình, màn hình nhỏ, người thích danh sách). */
export function JourneyListView({ nodes, chapters }: { nodes: JourneyNode[]; chapters: JourneyChapterSummary[] }) {
  let n = 0;
  return (
    <div className="space-y-6">
      {chapters.map((c) => {
        const items = nodes.filter((x) => x.chapterIndex === c.index);
        return (
          <section key={c.id} aria-labelledby={`chap-${c.id}`}>
            <h3 id={`chap-${c.id}`} className="mb-2 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-muted">
              <span className="min-w-0 truncate">
                Chương {c.index + 1} · {c.title}
              </span>
              <span className="shrink-0 tabular-nums">
                {c.done}/{c.total}
              </span>
            </h3>
            <ol className="space-y-1.5">
              {items.map((x) => {
                const I = nodeIcon(x);
                const s = STATE_STYLE[x.state];
                if (x.kind === "milestone")
                  return (
                    <li key={x.key} className="flex items-center gap-3 rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted">
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", s.disc)}>
                        <I className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{x.title}</span>
                      <span className="shrink-0 text-xs">{x.state === "COMPLETED" ? "Đã đạt" : `${x.done}/${x.total} bài`}</span>
                    </li>
                  );
                const l = x.lesson!;
                n += 1;
                return (
                  <li key={x.key}>
                    <Link
                      href={`/lessons/${l.slug}`}
                      className={cn("flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-lavender hover:bg-surface-2", x.state === "CURRENT" && "border-lavender-ink bg-lavender-soft")}
                    >
                      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", s.disc)}>
                        <I className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-headline">
                          {n}. {x.title}
                        </span>
                        <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" aria-hidden /> {l.estMinutes} phút
                          </span>
                          <span>{DIFFICULTY_LABEL[l.difficulty] ?? l.difficulty}</span>
                          {l.bestScore != null && <span>Điểm cao nhất {l.bestScore}%</span>}
                          {x.state === "LOCKED" && <span>Nên học trước: {l.prerequisites.filter((p) => !p.done).map((p) => p.title).join(", ")}</span>}
                        </span>
                      </span>
                      <span className={cn("hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold sm:inline", s.chip)}>{STATE_LABEL[x.state]}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
