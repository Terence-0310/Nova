"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/toast";
import { currentSubscription, registerServiceWorker } from "@/lib/push-client";

interface NewNotification {
  id: number;
  title: string;
  body: string;
  link: string | null;
}

/**
 * Phần nhắc nhở chạy trong trình duyệt khi app đang mở (máy chủ cũng tự xét lời nhắc mỗi phút và gửi thông báo đẩy/email):
 * - Mỗi 60 giây gọi POST /api/reminders/check
 * - Hiện toast cho mọi thông báo mới (kể cả do máy chủ tạo)
 * - Thiết bị chưa bật thông báo đẩy nhưng đã cho phép thông báo → hiện thông báo hệ điều hành ngay tại trang
 */
export function ReminderEngine({ browserNotifications, onNew }: { browserNotifications: boolean; onNew: (count: number) => void }) {
  const { toast } = useToast();
  const router = useRouter();
  const busy = useRef(false);
  const lastId = useRef<number | null>(null);

  useEffect(() => {
    let stopped = false;
    void registerServiceWorker();
    const tick = async () => {
      if (busy.current || stopped) return;
      busy.current = true;
      try {
        const res = await fetch("/api/reminders/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(lastId.current == null ? {} : { afterId: lastId.current }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { created: NewNotification[]; latestId: number };
        lastId.current = Math.max(lastId.current ?? 0, data.latestId);
        if (data.created.length) {
          onNew(data.created.length);
          const pushOn = !!(await currentSubscription().catch(() => null));
          for (const n of data.created) {
            toast({ title: n.title, body: n.body, tone: "info" });
            if (!pushOn && browserNotifications && typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
              const sys = new Notification(n.title, { body: n.body, tag: `nova-${n.id}` });
              sys.onclick = () => {
                window.focus();
                if (n.link) router.push(n.link);
              };
            }
          }
          router.refresh();
        }
      } catch {
        /* offline – bỏ qua lượt này */
      } finally {
        busy.current = false;
      }
    };
    const first = setTimeout(tick, 4000);
    const id = setInterval(tick, 60_000);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browserNotifications]);

  return null;
}
