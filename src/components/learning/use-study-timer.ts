"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Đo thời gian học THẬT:
 * - chỉ đếm khi tab đang hiển thị
 * - và có tương tác (chuột/phím/cuộn/chạm) trong 2 phút gần nhất
 * Mỗi 30s gửi nhịp lên /api/sessions/heartbeat → lưu StudySession + StreakRecord.
 */
export function useStudyTimer(type: "LESSON" | "QUIZ" | "FLASHCARD" | "FOCUS", lessonId?: number, enabled = true) {
  const [seconds, setSeconds] = useState(0);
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
        setSeconds((x) => x + 1);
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
  }, [type, lessonId, enabled]);

  return seconds;
}
