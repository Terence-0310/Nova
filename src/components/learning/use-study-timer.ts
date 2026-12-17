"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Số giây đã học, KHÔNG nằm trong state của component dùng hook: nếu setState mỗi giây thì cả trang
 * (bài học, quiz, flashcard) render lại mỗi giây. Chỉ nơi hiển thị số giây mới đăng ký theo dõi (useClockSeconds).
 */
export interface StudyClock {
  get: () => number;
  subscribe: (fn: () => void) => () => void;
}

function createClock() {
  let seconds = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => seconds,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    inc: () => {
      seconds += 1;
      listeners.forEach((l) => l());
    },
  };
}

/** Giá trị giây hiện tại của đồng hồ; chỉ component gọi hook này render lại mỗi giây. */
export function useClockSeconds(clock: StudyClock) {
  return useSyncExternalStore(clock.subscribe, clock.get, () => 0);
}

/**
 * Đo thời gian học THẬT:
 * - chỉ đếm khi tab đang hiển thị
 * - và có tương tác (chuột/phím/cuộn/chạm) trong 2 phút gần nhất
 * Mỗi 30s gửi nhịp lên /api/sessions/heartbeat → lưu StudySession + StreakRecord.
 */
export function useStudyTimer(type: "LESSON" | "QUIZ" | "FLASHCARD" | "FOCUS", lessonId?: number, enabled = true): StudyClock {
  const clockRef = useRef<ReturnType<typeof createClock> | null>(null);
  if (!clockRef.current) clockRef.current = createClock();
  const clock = clockRef.current;
  const sessionId = useRef<number | undefined>(undefined);
  const lastActive = useRef(Date.now());
  const pending = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const mark = () => (lastActive.current = Date.now());
    const evts = ["mousemove", "keydown", "scroll", "touchstart", "click"];
    evts.forEach((e) => window.addEventListener(e, mark, { passive: true }));

    const flush = async (final = false) => {
      const s = pending.current;
      if (s <= 0 && !final) return;
      pending.current = 0;
      const body = JSON.stringify({ sessionId: sessionId.current, lessonId, type, seconds: s });
      if (final && navigator.sendBeacon) {
        navigator.sendBeacon("/api/sessions/heartbeat", new Blob([body], { type: "application/json" }));
        return;
      }
      try {
        const res = await fetch("/api/sessions/heartbeat", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        const data = await res.json();
        if (data.sessionId) sessionId.current = data.sessionId;
      } catch {
        pending.current += s; // gửi lại lần sau
      }
    };

    const tick = setInterval(() => {
      const visible = document.visibilityState === "visible";
      const active = Date.now() - lastActive.current < (type === "FOCUS" ? 30 * 60_000 : 120_000);
      if (visible && active) {
        pending.current += 1;
        clock.inc();
      }
    }, 1000);
    const send = setInterval(() => flush(), 30_000);
    const onHide = () => document.visibilityState === "hidden" && flush(true);
    document.addEventListener("visibilitychange", onHide);

    return () => {
      clearInterval(tick);
      clearInterval(send);
      evts.forEach((e) => window.removeEventListener(e, mark));
      document.removeEventListener("visibilitychange", onHide);
      flush(true);
    };
  }, [type, lessonId, enabled, clock]);

  return clock;
}
