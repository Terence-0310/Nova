"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { api } from "@/lib/api-client";
import { canBuyShield, SHIELD_PRICE_STARS } from "@/lib/streak-shield";

/** 128 bit ngẫu nhiên dạng hex. Không dùng randomUUID vì hàm đó chỉ có trên HTTPS/localhost. */
const requestId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Mua Khiên chuỗi. Mỗi lần bấm tạo một requestId mới; server dùng nó để không trừ sao hai lần
 * nếu cùng yêu cầu bị gửi lại. Số sao/khiên chỉ đổi sau khi server xác nhận (router.refresh).
 */
export function BuyShieldButton({ stars, owned }: { stars: number; owned: number }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const check = canBuyShield(stars, owned);

  const buy = async () => {
    setBusy(true);
    try {
      const r = await api<{ owned: number; stars: number }>("/api/rewards/shield", "POST", { requestId: requestId() });
      toast({ title: `Đã mua Khiên chuỗi (−${SHIELD_PRICE_STARS} Nova Stars)`, body: `Bạn đang có ${r.owned} khiên · còn ${r.stars} Nova Stars.`, tone: "success" });
      router.refresh();
    } catch (e) {
      toast({ title: "Chưa mua được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <Button type="button" variant="reward" disabled={busy || !check.ok} aria-busy={busy} aria-describedby="shield-buy-note" onClick={buy} className="w-full sm:w-auto">
        <ShieldPlus aria-hidden /> {busy ? "Đang mua…" : `Mua với ${SHIELD_PRICE_STARS} Nova Stars`}
      </Button>
      <p id="shield-buy-note" className="text-xs text-muted">
        {check.ok ? "Sao chỉ bị trừ sau khi giao dịch được ghi nhận." : check.message}
      </p>
    </div>
  );
}
