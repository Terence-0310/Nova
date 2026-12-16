"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ACTIVE_TRACKS, type ActiveTrack } from "@/lib/tracks";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";

/** Chọn lộ trình đang học (lưu vào UserSettings.activeTrack). */
export function TrackSwitcher({ value, className }: { value: ActiveTrack; className?: string }) {
  const [current, setCurrent] = useState(value);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const pick = async (id: ActiveTrack) => {
    if (id === current || busy) return;
    setBusy(true);
    const prev = current;
    setCurrent(id);
    try {
      await api("/api/settings", "PATCH", { activeTrack: id });
      router.refresh();
    } catch (e) {
      setCurrent(prev);
      toast({ title: "Chưa đổi được lộ trình", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="radiogroup" aria-label="Lộ trình đang học" className={cn("inline-flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1", className)}>
      {ACTIVE_TRACKS.map((t) => (
        <button
          key={t.id}
          role="radio"
          aria-checked={current === t.id}
          disabled={busy}
          onClick={() => pick(t.id)}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
            current === t.id ? "bg-accent text-accent-ink ring-2 ring-stroke" : "text-paragraph hover:bg-secondary",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
