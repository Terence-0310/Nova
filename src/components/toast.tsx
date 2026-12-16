"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, Info, PartyPopper, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "success" | "info" | "celebrate" | "error";
interface Toast { id: number; title: string; body?: string; tone: Tone }

const ToastCtx = createContext<{ toast: (t: Omit<Toast, "id">) => void }>({ toast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-3), { ...t, id }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), t.tone === "error" ? 6000 : 4500);
  }, []);
  const icons = { success: CheckCircle2, info: Info, celebrate: PartyPopper, error: TriangleAlert };
  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2 md:bottom-6" aria-live="polite">
        {items.map((t) => {
          const I = icons[t.tone];
          return (
            <div
              key={t.id}
              data-toast
              className={cn(
                "animate-slide-up pointer-events-auto flex gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-pop)]",
                t.tone === "celebrate" && "bg-reward text-reward-ink",
              )}
            >
              <I className={cn("mt-0.5 h-5 w-5 shrink-0", t.tone === "error" ? "text-danger" : t.tone === "success" ? "text-success" : "text-headline")} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-bold", t.tone === "celebrate" ? "text-reward-ink" : "text-headline")}>{t.title}</p>
                {t.body && <p className={cn("mt-0.5 text-sm", t.tone === "celebrate" ? "text-reward-ink/80" : "text-paragraph")}>{t.body}</p>}
              </div>
              <button aria-label="Đóng" onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))} className="self-start opacity-60 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
