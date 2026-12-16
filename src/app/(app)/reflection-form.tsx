"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";

export function ReflectionForm({ existing }: { existing: { id: number; content: string } | null }) {
  const [text, setText] = useState(existing?.content ?? "");
  const [editing, setEditing] = useState(!existing);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const save = async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      if (existing) await api(`/api/notes/${existing.id}`, "PATCH", { content: text });
      else
        await api("/api/notes", "POST", {
          type: "REFLECTION",
          title: `Nhìn lại ngày ${new Date().toLocaleDateString("vi-VN")}`,
          content: text,
        });
      toast({ title: "Đã lưu vào kho kiến thức", body: "Mỗi dòng nhìn lại là một viên gạch cho trí nhớ.", tone: "success" });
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
      <div className="rounded-xl bg-secondary p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
          <Check className="h-3.5 w-3.5" /> Đã ghi lại hôm nay
        </p>
        <p className="mt-1.5 text-sm text-headline">{text}</p>
        <button onClick={() => setEditing(true)} className="mt-2 flex items-center gap-1 text-xs font-semibold text-muted hover:text-headline">
          <Pencil className="h-3 w-3" /> Sửa
        </button>
      </div>
    );

  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Ví dụ: Hôm nay mình hiểu filter trả về mảng mới…" rows={3} maxLength={600} aria-label="Điều bạn học được hôm nay" />
      <Button onClick={save} disabled={saving || !text.trim()} size="sm" className="w-full">
        {saving ? "Đang lưu…" : "Lưu lại"}
      </Button>
    </div>
  );
}
