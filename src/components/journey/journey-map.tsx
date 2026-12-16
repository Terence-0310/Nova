"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildJourney, currentNodeIndex } from "@/lib/journey";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { ChapterSelector } from "./chapter-selector";
import { JourneyHeader, type JourneyView } from "./journey-header";
import { JourneyLegend } from "./journey-legend";
import { JourneyListView } from "./journey-list-view";
import { JourneyPath } from "./journey-path";
import { NodeDetailPanel } from "./node-detail-panel";
import type { JourneyModuleData } from "./types";

const VIEW_KEY = "nova:journey-view";

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desktop;
}

interface Props {
  modules: JourneyModuleData[];
  /** Bài "học tiếp" do getRoadmap chọn (pickNextLesson) — nút CURRENT. */
  currentLessonId: number | null;
  sectionCount: number;
  /** Cho phép đổi khóa học (trang Hành trình). Trang chi tiết khóa học: false. */
  selectable?: boolean;
  maxColumns?: number;
  /** "side": panel phải trên desktop (mặc định). "overlay": luôn mở dạng sheet/thẻ nổi để bản đồ dùng hết bề rộng. */
  detail?: "side" | "overlay";
}

/**
 * NOVA Journey Map — bản đồ hành trình học theo dữ liệu tiến độ THẬT.
 * Bố cục tính bởi computeJourneyLayout (src/lib/journey-layout.ts), không có toạ độ hard-code.
 */
export function JourneyMap({ modules, currentLessonId, sectionCount, selectable = true, maxColumns, detail = "side" }: Props) {
  const initial = useMemo(() => {
    const withCurrent = modules.find((m) => m.chapters.some((c) => c.lessons.some((l) => l.id === currentLessonId)));
    return (withCurrent ?? modules.find((m) => m.percent < 100) ?? modules[0])?.slug ?? null;
  }, [modules, currentLessonId]);

  const [slug, setSlug] = useState(initial);
  const [view, setView] = useState<JourneyView>("map");
  const [selected, setSelected] = useState<string | null>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const desktop = useIsDesktop();
  const nodeEls = useRef(new Map<string, HTMLButtonElement>());
  const root = useRef<HTMLDivElement>(null);
  const pendingLocate = useRef(false);

  useEffect(() => {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === "list" || v === "map") setView(v);
  }, []);
  const changeView = (v: JourneyView) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };

  const module = modules.find((m) => m.slug === slug) ?? modules[0];
  const journey = useMemo(() => (module ? buildJourney(module.chapters, currentLessonId, sectionCount) : { nodes: [], chapters: [] }), [module, currentLessonId, sectionCount]);
  const selectedNode = journey.nodes.find((n) => n.key === selected) ?? null;

  // Mặc định chương chứa vị trí hiện tại
  useEffect(() => {
    const i = currentNodeIndex(journey.nodes);
    setActiveChapter(journey.nodes[i]?.chapterIndex ?? 0);
  }, [journey]);

  const registerNode = useCallback((key: string, el: HTMLButtonElement | null) => {
    if (el) nodeEls.current.set(key, el);
    else nodeEls.current.delete(key);
  }, []);

  const scrollToNode = useCallback(
    (key: string, focus: boolean) => {
      const el = nodeEls.current.get(key);
      if (!el) return false;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      if (focus) el.focus({ preventScroll: true });
      return true;
    },
    [],
  );

  const locate = () => {
    const target = modules.find((m) => m.chapters.some((c) => c.lessons.some((l) => l.id === currentLessonId)));
    if (view !== "map") changeView("map");
    if (target && target.slug !== module?.slug) {
      pendingLocate.current = true;
      setSlug(target.slug);
      setSelected(null);
      return;
    }
    const n = journey.nodes[currentNodeIndex(journey.nodes)];
    if (!n) return;
    setSelected(n.key);
    requestAnimationFrame(() => scrollToNode(n.key, true));
  };

  // Sau khi đổi khóa học vì "Về vị trí đang học", đợi các nút được vẽ rồi cuộn tới
  useEffect(() => {
    if (!pendingLocate.current) return;
    const n = journey.nodes[currentNodeIndex(journey.nodes)];
    if (!n) return;
    let tries = 0;
    const tick = () => {
      if (scrollToNode(n.key, true) || ++tries > 20) {
        pendingLocate.current = false;
        setSelected(n.key);
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [journey, scrollToNode]);

  const selectChapter = (index: number) => {
    setActiveChapter(index);
    const c = journey.chapters[index];
    if (!c) return;
    if (view === "list") {
      root.current?.querySelector(`#chap-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    scrollToNode(journey.nodes[c.firstNodeIndex].key, false);
  };

  const close = useCallback(() => setSelected(null), []);

  if (!module) {
    return <EmptyState icon="Map" title="Chưa có khóa học trong lộ trình này" description="Khi có module được xuất bản, hành trình sẽ hiện ở đây." />;
  }

  return (
    <div ref={root} className="space-y-4">
      <JourneyHeader
        modules={modules}
        module={module}
        onModule={
          selectable
            ? (s) => {
                setSlug(s);
                setSelected(null);
              }
            : undefined
        }
        view={view}
        onView={changeView}
        onLocate={locate}
        canLocate={journey.nodes.length > 0}
      />
      <ChapterSelector chapters={journey.chapters} active={activeChapter} onSelect={selectChapter} />

      {journey.nodes.length === 0 ? (
        <EmptyState icon="BookOpen" title="Khóa học này chưa có bài" description="Nội dung sẽ xuất hiện khi bài học được thêm vào." />
      ) : view === "list" ? (
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5">
          <JourneyListView nodes={journey.nodes} chapters={journey.chapters} />
        </div>
      ) : (
        <div className={cn("grid gap-4", detail === "side" && "lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]")}>
          <div className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface p-3 pt-10 sm:p-5 sm:pt-12">
            <JourneyPath nodes={journey.nodes} selectedKey={selected} onSelect={setSelected} registerNode={registerNode} maxColumns={maxColumns} />
            <JourneyLegend className="mt-2 border-t border-line pt-4" />
          </div>
          <NodeDetailPanel node={selectedNode} onClose={close} desktop={desktop && detail === "side"} />
        </div>
      )}
    </div>
  );
}
