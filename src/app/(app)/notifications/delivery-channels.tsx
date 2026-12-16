"use client";

import { useEffect, useState } from "react";
import { Mail, Send, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { currentSubscription, disablePush, enablePush, pushSupported, secureContextOk } from "@/lib/push-client";

/** Chọn kênh nhận lời nhắc ngoài app: thông báo đẩy trên từng thiết bị và email. */
export function DeliveryChannels({ devices: initDevices, mail, emailReminders: initEmail }: { devices: number; mail: boolean; emailReminders: boolean }) {
  const [devices, setDevices] = useState(initDevices);
  const [here, setHere] = useState<"checking" | "on" | "off" | "unsupported" | "insecure">("checking");
  const [emailOn, setEmailOn] = useState(initEmail);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!pushSupported()) return setHere("unsupported");
    if (!secureContextOk()) return setHere("insecure");
    currentSubscription()
      .then((s) => setHere(s ? "on" : "off"))
      .catch(() => setHere("off"));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast({ title: "Chưa thực hiện được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    run(async () => {
      const r = await enablePush();
      setDevices(r.devices);
      setHere("on");
      toast({ title: "Đã bật thông báo trên thiết bị này", tone: "success" });
    });
  const turnOff = () =>
    run(async () => {
      await disablePush();
      setDevices((d) => Math.max(0, d - 1));
      setHere("off");
      toast({ title: "Đã tắt thông báo trên thiết bị này", tone: "success" });
    });
  const toggleEmail = () =>
    run(async () => {
      await api("/api/settings", "PATCH", { emailReminders: !emailOn });
      setEmailOn(!emailOn);
    });
  const test = () =>
    run(async () => {
      const r = await api<{ push: number; email: boolean }>("/api/notifications/test", "POST");
      const parts = [`đẩy tới ${r.push} thiết bị`, r.email ? "đã gửi email" : mail ? "email: chưa gửi (đang tắt)" : "email: máy chủ chưa cấu hình"];
      toast({ title: "Đã gửi thông báo thử", body: parts.join(" · "), tone: "success" });
    });

  const hereText = {
    checking: "Đang kiểm tra…",
    on: "Đang bật trên thiết bị này",
    off: "Chưa bật trên thiết bị này",
    unsupported: "Trình duyệt này không hỗ trợ. Trên iPhone/iPad: Chia sẻ → Thêm vào MH chính, rồi mở từ biểu tượng.",
    insecure: "Cần mở trang qua HTTPS (địa chỉ công khai) để bật.",
  }[here];

  return (
    <Card data-testid="delivery-channels">
      <CardHeader>
        <div>
          <CardTitle>Kênh nhận nhắc</CardTitle>
          <CardDescription>Máy chủ xét lời nhắc mỗi phút, kể cả khi bạn không mở app.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-2">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-headline" />
            <div>
              <p className="text-sm font-semibold text-headline">Thông báo đẩy</p>
              <p className="text-xs text-muted">{hereText}</p>
              <p className="text-xs text-muted">{devices} thiết bị đang nhận</p>
            </div>
          </div>
          {here === "on" ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={turnOff}>Tắt</Button>
          ) : (
            <Button size="sm" disabled={busy || here !== "off"} onClick={turnOn}>Bật</Button>
          )}
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-2">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-headline" />
            <div>
              <p className="text-sm font-semibold text-headline">Email nhắc học</p>
              <p className="text-xs text-muted">{mail ? (emailOn ? "Gửi kèm email mỗi khi có lời nhắc" : "Đang tắt") : "Máy chủ chưa cấu hình gửi email (SMTP)"}</p>
            </div>
          </div>
          <Button size="sm" variant={emailOn ? "outline" : "primary"} disabled={busy || !mail} onClick={toggleEmail}>
            {emailOn ? "Tắt" : "Bật"}
          </Button>
        </div>
        <Button variant="secondary" size="sm" className="w-full" disabled={busy} onClick={test}>
          <Send /> Gửi thông báo thử
        </Button>
      </CardContent>
    </Card>
  );
}
