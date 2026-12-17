/* Nova Academy service worker – nhận thông báo đẩy và mở đúng trang khi bấm vào. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Nova Academy", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Nova Academy";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // App đang mở và đang được xem → trong app đã hiện toast, không cần thông báo hệ điều hành
      if (list.some((c) => c.focused && c.visibilityState === "visible")) return;
      return self.registration.showNotification(title, {
        body: data.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: data.tag || undefined,
        data: { link: data.link || "/" },
        lang: "vi",
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && "focus" in c) {
          c.navigate(url).catch(() => undefined);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  // Trình duyệt tự làm mới đăng ký → báo lại máy chủ (cookie phiên được gửi kèm)
  event.waitUntil(
    self.registration.pushManager.getSubscription().then((sub) =>
      sub ? fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) }) : undefined,
    ),
  );
});
