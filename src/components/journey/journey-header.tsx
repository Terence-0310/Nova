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
  const mastered = module.chapters.reduce((s, c) => s + c.lessons.filter((l) => l.status === "MASTERED").length, 0);
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
          <Icon name={module.icon} className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          {onModule && modules.length > 1 ? (
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Khóa học</span>
              <select
                value={module.slug}
                onChange={(e) => onModule(e.target.value)}
                className="mt-0.5 block w-full max-w-full truncate rounded-lg border-0 bg-transparent p-0 pr-6 font-display text-lg font-bold text-headline focus:ring-2 focus:ring-brand"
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
            <Progress key={module.slug} value={module.percent} size="sm" className="max-w-56 flex-1" barClassName="animate-bar-fill" label={`Tiến độ ${module.title}`} />
            <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">
              {module.done}/{module.total} bài · {module.percent}%{mastered > 0 ? ` · ${mastered} thành thạo` : ""}
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onLocate}
          disabled={!canLocate}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-headline transition-colors hover:border-brand hover:bg-brand-soft disabled:opacity-50"
        >
          <LocateFixed className="h-[18px] w-[18px]" aria-hidden /> Về vị trí đang học
        </button>
        {/* Nút chọn kiểu hiển thị: nền trắng trượt giữa hai lựa chọn (chỉ transform) */}
        <div className="relative grid grid-cols-2 rounded-xl bg-surface-2 p-1" role="group" aria-label="Kiểu hiển thị">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-surface shadow-[var(--shadow-card)] transition-transform duration-[var(--dur-interaction)] ease-[var(--ease-soft)]"
            style={{ transform: view === "list" ? "translateX(100%)" : "none" }}
          />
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
              className={cn("relative inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors duration-[var(--dur-fast)]", view === v ? "text-brand-ink" : "text-muted hover:text-headline")}
            >
              <I className="h-4 w-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
