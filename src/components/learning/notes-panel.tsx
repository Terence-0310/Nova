"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Code2, NotebookPen, Pin, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { formatRelative } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface NoteItem {
  id: number;
  title: string;
  content: string;
  type: string;
  language: string | null;
  pinned: boolean;
  updatedAt: string | Date;
}

/** Ghi chú cá nhân gắn với một bài học (lưu SQLite). */
export function NotesPanel({ lessonId, initial }: { lessonId: number; initial: NoteItem[] }) {
  const [notes, setNotes] = useState(initial);
  // Thu gọn mặc định: ghi chú là công cụ phụ, không chen vào việc đọc bài
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  // Bản nháp chưa lưu giữ theo bài trong phiên (bật/tắt tập trung, tải lại trang không mất chữ đang gõ)
  const draftKey = `nova:note-draft:${lessonId}`;
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(draftKey) ?? "null") as { title: string; content: string } | null;
      if (d && (d.title || d.content)) {
        setTitle(d.title);
        setContent(d.content);
        setOpen(true);
      }
    } catch {}
  }, [draftKey]);
  useEffect(() => {
    try {
      if (title || content) sessionStorage.setItem(draftKey, JSON.stringify({ title, content }));
      else sessionStorage.removeItem(draftKey);
    } catch {}
  }, [draftKey, title, content]);
  const [type, setType] = useState("NOTE");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const add = async () => {
    if (!content.trim()) return;
    setSaving(true);
    try {
      const r = await api<{ note: NoteItem; unlocked: string[] }>("/api/notes", "POST", { title, content, type, lessonId, language: type === "SNIPPET" ? "js" : null });
      setNotes((s) => [r.note, ...s]);
      setTitle("");
      setContent("");
      setOpen(false);
      toast({ title: "Đã lưu vào kho kiến thức", tone: "success" });
      r.unlocked.forEach((t) => toast({ title: `Huy hiệu mới: ${t}`, tone: "celebrate" }));
      router.refresh();
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    if (!confirm("Xóa ghi chú này?")) return;
    await api(`/api/notes/${id}`, "DELETE");
    setNotes((s) => s.filter((n) => n.id !== id));
  };

  const togglePin = async (n: NoteItem) => {
    await api(`/api/notes/${n.id}`, "PATCH", { pinned: !n.pinned });
    setNotes((s) => s.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x)));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 font-display font-semibold text-headline">
          <NotebookPen className="h-4 w-4" /> Ghi chú của bạn
        </p>
        {!open && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            <Plus /> Thêm
          </Button>
        )}
      </div>

      {open && (
        <div className="space-y-2 rounded-xl border border-line bg-secondary/40 p-3">
          <div className="flex gap-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tiêu đề (tùy chọn)" aria-label="Tiêu đề ghi chú" />
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Loại ghi chú" className="w-32">
              <option value="NOTE">Ghi chú</option>
              <option value="SNIPPET">Code</option>
              <option value="SUMMARY">Tóm tắt</option>
            </Select>
          </div>
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={type === "SNIPPET" ? "Dán đoạn code…" : "Viết bằng lời của bạn – hỗ trợ markdown"}
            rows={4}
            className={cn(type === "SNIPPET" && "font-mono text-[13px]")}
            aria-label="Nội dung ghi chú"
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" onClick={add} disabled={saving || !content.trim()}>
              {saving ? "Đang lưu…" : "Lưu ghi chú"}
            </Button>
          </div>
        </div>
      )}

      {notes.length === 0 && !open && <p className="text-sm text-muted">Chưa có ghi chú.</p>}
      <div className="space-y-2">
        {notes.map((n) => (
          <div key={n.id} className="group rounded-xl border border-line bg-surface p-3">
            <div className="flex items-start gap-2">
              {n.type === "SNIPPET" ? <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" /> : <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-muted" />}
              <p className="flex-1 text-sm font-semibold text-headline">{n.title}</p>
              <button onClick={() => togglePin(n)} aria-label="Ghim" className={cn("opacity-50 hover:opacity-100", n.pinned && "text-headline opacity-100")}>
                <Pin className={cn("h-3.5 w-3.5", n.pinned && "fill-reward")} />
              </button>
              <button onClick={() => remove(n.id)} aria-label="Xóa" className="opacity-60 transition-opacity hover:text-danger focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-60">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            {n.type === "SNIPPET" ? (
              <pre tabIndex={0} className="mt-2 overflow-x-auto rounded-lg bg-code-bg p-2.5 font-mono text-xs text-code-ink">{n.content}</pre>
            ) : (
              <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-paragraph">{n.content}</p>
            )}
            <p className="mt-1.5 text-[11px] text-muted" suppressHydrationWarning>{formatRelative(new Date(n.updatedAt))}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
