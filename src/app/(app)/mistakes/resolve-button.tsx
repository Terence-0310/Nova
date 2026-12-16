"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

export function ResolveButton({ id, resolved }: { id: number; resolved: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button
      size="sm"
      variant={resolved ? "ghost" : "outline"}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api(`/api/mistakes/${id}`, "PATCH", { resolved: !resolved }).catch(() => undefined);
        router.refresh();
        setBusy(false);
      }}
    >
      {resolved ? <Undo2 /> : <Check />} {resolved ? "Mở lại" : "Đã hiểu"}
    </Button>
  );
}
