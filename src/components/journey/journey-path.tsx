"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { computeJourneyLayout } from "@/lib/journey-layout";
import { isWalked, type JourneyNode as Node } from "@/lib/journey";
import { JourneyNode } from "./journey-node";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface Props {
  nodes: Node[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  registerNode: (key: string, el: HTMLButtonElement | null) => void;
  /** Bản xem trước gọn hơn (trang chi tiết khóa học). */
  maxColumns?: number;
}

/** Vẽ đường đi (SVG trang trí, pointer-events: none) + các nút (button thật, theo thứ tự DOM = thứ tự học). */
export function JourneyPath({ nodes, selectedKey, onSelect, registerNode, maxColumns }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => (width > 0 ? computeJourneyLayout({ count: nodes.length, width, nodeSize: width < 640 ? 60 : 64, maxColumns }) : null),
    [nodes.length, width, maxColumns],
  );

  const numbers = useMemo(() => {
    let n = 0;
    return nodes.map((x) => (x.kind === "lesson" ? ++n : undefined));
  }, [nodes]);

  const move = (i: number, delta: number) => {
    const j = Math.max(0, Math.min(nodes.length - 1, i + delta));
    box.current?.querySelector<HTMLButtonElement>(`[data-node="${nodes[j].key}"]`)?.focus();
  };

  return (
    <div ref={box} className="relative w-full" style={{ height: layout?.height ?? 320 }}>
      {layout && (
        <>
          <svg data-journey-path width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0" aria-hidden focusable="false">
            {layout.segments.map((d, i) => (
              <path key={`bg-${i}`} d={d} fill="none" strokeWidth={20} strokeLinecap="round" className="stroke-brand-soft" />
            ))}
            {layout.segments.map((d, i) => {
              const walked = isWalked(nodes[i].state) && (isWalked(nodes[i + 1].state) || nodes[i + 1].state === "CURRENT" || nodes[i + 1].state === "REVIEW_DUE");
              return walked ? (
                // Đoạn đã đi: vẽ dần theo thứ tự (pathLength=1 → dash chuẩn hoá, không phải đo độ dài path)
                <path key={`fg-${i}`} d={d} pathLength={1} fill="none" strokeWidth={10} strokeLinecap="round" className="animate-path-draw stroke-state-completed" style={{ "--i": i } as React.CSSProperties} />
              ) : (
                <path key={`fg-${i}`} d={d} fill="none" strokeWidth={3} strokeLinecap="round" strokeDasharray="2 10" className="stroke-stroke" />
              );
            })}
          </svg>
          {nodes.map((n, i) => (
            <JourneyNode
              key={n.key}
              ref={(el) => registerNode(n.key, el)}
              node={n}
              index={i}
              number={numbers[i]}
              size={layout.nodeSize}
              x={layout.points[i].x}
              y={layout.points[i].y}
              labelWidth={layout.labelWidth}
              selected={selectedKey === n.key}
              onSelect={() => onSelect(n.key)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowDown") (e.preventDefault(), move(i, 1));
                else if (e.key === "ArrowLeft" || e.key === "ArrowUp") (e.preventDefault(), move(i, -1));
                else if (e.key === "Home") (e.preventDefault(), move(i, -nodes.length));
                else if (e.key === "End") (e.preventDefault(), move(i, nodes.length));
              }}
            />
          ))}
        </>
      )}
    </div>
  );
}
