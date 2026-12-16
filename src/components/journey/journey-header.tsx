"use client";

import { LocateFixed, List, Route } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { JourneyModuleData } from "./types";

export type JourneyView = "map" | "list";

interface Props {
  modules: JourneyModuleData[];
  module: JourneyModuleData;
  onModule?: (slug: string) => void;
  view: JourneyView;
  onView: (v: JourneyView) => void;
  onLocate: () => void;
  canLocate: boolean;
}

export function JourneyHeader({ modules, module, onModule, view, onView, onLocate, canLocate }: Props) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-lavender-soft text-lavender-ink">
          <Icon name={module.icon} className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          {onModule && modules.length > 1 ? (
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Khóa học</span>
              <select
                value={module.slug}
                onChange={(e) => onModule(e.target.value)}
                className="mt-0.5 block w-full max-w-full truncate rounded-lg border-0 bg-transparent p-0 pr-6 font-display text-lg font-bold text-headline focus:ring-2 focus:ring-lavender"
              >
                {modules.map((m, i) => (
                  <option key={m.slug} value={m.slug}>
                    {i + 1}. {m.title} ({m.done}/{m.total})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="truncate font-display text-lg font-bold text-headline">{module.title}</p>
          )}
          <div className="mt-1.5 flex items-center gap-3">
            <Progress value={module.percent} size="sm" className="max-w-56 flex-1" label={`Tiến độ ${module.title}`} />
            <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">
              {module.done}/{module.total} bài · {module.percent}%
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onLocate}
          disabled={!canLocate}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-headline transition-colors hover:border-lavender hover:bg-lavender-soft disabled:opacity-50"
        >
          <LocateFixed className="h-[18px] w-[18px]" aria-hidden /> Về vị trí đang học
        </button>
        <div className="inline-flex rounded-xl bg-surface-2 p-1" role="group" aria-label="Kiểu hiển thị">
          {(
            [
              ["map", "Bản đồ", Route],
              ["list", "Danh sách", List],
            ] as const
          ).map(([v, label, I]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => onView(v)}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors", view === v ? "bg-surface text-lavender-ink shadow-[var(--shadow-card)]" : "text-muted hover:text-headline")}
            >
              <I className="h-4 w-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
