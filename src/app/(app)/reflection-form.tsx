"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { QUEST_XP, TEACH_BACK_MIN_CHARS, teachBackLength, type RewardGrant } from "@/lib/rewards";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";

export function ReflectionForm({ existing }: { existing: { id: number; content: string } | null }) {
  const [text, setText] = useState(existing?.content ?? "");
  const [editing, setEditing] = useState(!existing);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const count = teachBackLength(text);
  const enough = count >= TEACH_BACK_MIN_CHARS;

  const save = async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      const res = existing
        ? await api<{ rewards?: RewardGrant[] }>(`/api/notes/${existing.id}`, "PATCH", { content: text })
        : await api<{ rewards?: RewardGrant[] }>("/api/notes", "POST", {
            type: "REFLECTION",
            title: `Nhìn lại ngày ${formatDate(new Date())}`,
            content: text,
          });
      // Chỉ báo XP mà server thực sự vừa ghi vào sổ cái (không tự cộng ở client)
      const granted = res.rewards ?? [];
      const xp = granted.reduce((s, g) => s + g.xp, 0);
      const stars = granted.reduce((s, g) => s + g.stars, 0);
      toast(
        xp || stars
          ? { title: [xp ? `+${xp} XP` : "", stars ? `+${stars} Nova Star` : ""].filter(Boolean).join(" · "), body: granted.map((g) => g.label).join(" · "), tone: "success" }
          : { title: "Đã lưu vào kho kiến thức", body: enough ? "Mỗi dòng nhìn lại là một viên gạch cho trí nhớ." : `Viết đủ ${TEACH_BACK_MIN_CHARS} ký tự để tính nhiệm vụ “Tự giải thích”.`, tone: "success" },
      );
      setEditing(false);
      router.refresh();
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (!editing)
    return (
      <div className="animate-fade-up rounded-xl bg-secondary p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
          <Check className="h-3.5 w-3.5" aria-hidden /> Đã ghi lại hôm nay
        </p>
        <p className="mt-1.5 text-sm text-headline">{text}</p>
        <button type="button" onClick={() => setEditing(true)} className="mt-2 flex items-center gap-1 text-xs font-semibold text-muted hover:text-headline">
          <Pencil className="h-3 w-3" aria-hidden /> Sửa
        </button>
      </div>
    );

  return (
    <div className="space-y-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ví dụ: Hôm nay mình hiểu filter trả về mảng mới, không sửa mảng cũ…"
        rows={3}
        maxLength={600}
        aria-label="Điều bạn học được hôm nay"
        aria-describedby="teach-back-hint"
      />
      <p id="teach-back-hint" className={cn("text-xs tabular-nums transition-colors duration-[var(--dur-fast)]", enough ? "font-semibold text-success" : "text-muted")}>
        {enough ? `Đủ để tính nhiệm vụ Tự giải thích (+${QUEST_XP.teach} XP, mỗi ngày một lần)` : `${count}/${TEACH_BACK_MIN_CHARS} ký tự để tính nhiệm vụ`}
      </p>
      <Button onClick={save} disabled={saving || !text.trim()} size="sm" className="w-full">
        {saving ? "Đang lưu…" : "Lưu lại"}
      </Button>
    </div>
  );
}
