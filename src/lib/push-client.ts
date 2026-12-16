"use client";

/** Tiện ích phía trình duyệt cho thông báo đẩy (Web Push). */
export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Web Push chỉ chạy trên HTTPS (hoặc localhost). */
export const secureContextOk = () => typeof window !== "undefined" && window.isSecureContext;

export async function registerServiceWorker() {
  if (!pushSupported() || !secureContextOk()) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

export async function currentSubscription() {
  const reg = await registerServiceWorker();
  return reg ? reg.pushManager.getSubscription() : null;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Xin quyền, đăng ký nhận đẩy và lưu lên máy chủ. Ném lỗi kèm lời giải thích dễ hiểu khi không được. */
export async function enablePush() {
  if (!pushSupported()) throw new Error("Trình duyệt này không hỗ trợ thông báo đẩy. Trên iPhone: thêm trang vào Màn hình chính rồi mở từ biểu tượng đó.");
  if (!secureContextOk()) throw new Error("Thông báo đẩy cần mở trang qua HTTPS.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Bạn chưa cho phép thông báo. Mở cài đặt trang web của trình duyệt để cho phép rồi thử lại.");
  const reg = await registerServiceWorker();
  if (!reg) throw new Error("Không đăng ký được service worker.");
  await navigator.serviceWorker.ready;
  const keyRes = await fetch("/api/push/key");
  if (!keyRes.ok) throw new Error("Không lấy được khóa thông báo từ máy chủ.");
  const { publicKey } = (await keyRes.json()) as { publicKey: string };
  let sub = await reg.pushManager.getSubscription();
  // Khóa máy chủ đã đổi → đăng ký lại
  if (sub && sub.options.applicationServerKey) {
    const cur = btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    if (cur !== publicKey) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Không lưu được đăng ký.");
  return (await res.json()) as { devices: number };
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (sub) {
    await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    await sub.unsubscribe();
  }
}
