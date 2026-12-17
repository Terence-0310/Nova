"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Chuyển trang nhanh hơn ngưỡng này thì không hiện gì (tránh nhấp nháy). */
const SHOW_AFTER_MS = 150;
/** An toàn: không bao giờ treo thanh quá lâu nếu điều hướng bị hủy. */
const GIVE_UP_MS = 8_000;

/**
 * Thanh tiến trình mảnh ở mép trên khi chuyển trang trong app.
 *
 * Thay cho skeleton loading.tsx toàn cục: khi đã hiện fallback, React 19 giữ nó tối thiểu ~300ms (throttle
 * Suspense) dù dữ liệu về sau vài chục ms — mọi lần chuyển trang chậm thêm 300ms. Không có fallback, trang mới
 * hiện ngay khi dữ liệu về; thanh này chỉ hiện khi mạng thật sự chậm, để người dùng biết cú bấm đã được nhận.
 * Chỉ dùng transform/opacity (chạy trên compositor), không gây layout.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);

  const clear = () => {
    if (showTimer.current) clearTimeout(showTimer.current);
    if (giveUp.current) clearTimeout(giveUp.current);
  };

  // Bắt đầu: bấm một link nội bộ dẫn tới trang khác
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // cùng trang / chỉ đổi #hash
      pending.current = true;
      clear();
      showTimer.current = setTimeout(() => pending.current && setState("loading"), SHOW_AFTER_MS);
      giveUp.current = setTimeout(() => {
        pending.current = false;
        setState("idle");
      }, GIVE_UP_MS);
    };
    // Pha capture: <Link> của Next gọi preventDefault() (tự điều hướng phía client) trước khi sự kiện bubble lên document
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, []);

  // Kết thúc: URL đã đổi (trang mới đã render)
  useEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    clear();
    setState((s) => (s === "loading" ? "done" : "idle"));
  }, [pathname, search]);

  useEffect(() => {
    if (state !== "done") return;
    const t = setTimeout(() => setState("idle"), 320);
    return () => clearTimeout(t);
  }, [state]);

  if (state === "idle") return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] overflow-hidden">
      <div data-nav-progress={state} className={state === "loading" ? "nav-progress-run" : "nav-progress-done"} />
    </div>
  );
}
