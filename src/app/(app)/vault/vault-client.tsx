"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Code2, ExternalLink, FileText, Layers, Link2, NotebookText, Pencil, Pin, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Markdown } from "@/components/markdown";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { formatRelative } from "@/lib/dates";
import { cn, normalizeText } from "@/lib/utils";

interface Note { id: number; title: string; content: string; type: string; language: string | null; pinned: boolean; lessonId: number | null; lesson: { title: string; slug: string } | null; updatedAt: string; createdAt: string }
interface Resource { id: number; title: string; url: string | null; description: string; type: string; tags: string; lesson: { title: string; slug: string } | null; createdAt: string }
interface BookmarkItem { id: number; lessonId: number; lesson: { title: string; slug: string; estMinutes: number; module: string }; createdAt: string }
interface CardItem { id: number; front: string; back: string; userCreated: boolean; lesson: string | null; dueAt: string; intervalDays: number; repetitions: number }

const NOTE_TYPES: Record<string, { label: string; icon: React.ElementType }> = {
  NOTE: { label: "Ghi chú", icon: NotebookText },
  SNIPPET: { label: "Code snippet", icon: Code2 },
  SUMMARY: { label: "Tóm tắt", icon: FileText },
  CHEATSHEET: { label: "Cheatsheet", icon: Sparkles },
  REFLECTION: { label: "Nhìn lại", icon: Pencil },
};
const RES_TYPES: Record<string, string> = { LINK: "Link", DOC: "Tài liệu", VIDEO: "Video", CHEATSHEET: "Cheatsheet", FILE: "File trên máy" };

const TABS = [
  { key: "notes", label: "Ghi chú", icon: NotebookText },
  { key: "resources", label: "Tài nguyên", icon: Link2 },
  { key: "flashcards", label: "Flashcards", icon: Layers },
  { key: "bookmarks", label: "Đã đánh dấu", icon: Bookmark },
];

export function VaultClient(props: { initialTab: string; highlightNote: number | null; notes: Note[]; resources: Resource[]; bookmarks: BookmarkItem[]; cards: CardItem[]; lessons: { id: number; title: string }[] }) {
  const [tab, setTab] = useState(TABS.some((t) => t.key === props.initialTab) ? props.initialTab : "notes");
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [editing, setEditing] = useState<Partial<Note> | null>(null);
  const [resForm, setResForm] = useState<Partial<Resource> & { lessonId?: number | null } | null>(null);
  const [cardForm, setCardForm] = useState<{ front: string; back: string; lessonId: string } | null>(null);
  const [openNote, setOpenNote] = useState<number | null>(props.highlightNote);
  const { toast } = useToast();
  const router = useRouter();
  const nq = normalizeText(q);
  const match = (...s: (string | null | undefined)[]) => !nq || s.some((x) => x && normalizeText(x).includes(nq));

  // Bản sao cục bộ: cập nhật ngay từ response API, đồng bộ lại khi server refresh
  const [allNotes, setAllNotes] = useState(props.notes);
  useEffect(() => setAllNotes(props.notes), [props.notes]);
  const notes = useMemo(() => allNotes.filter((n) => (typeFilter === "ALL" || n.type === typeFilter) && match(n.title, n.content, n.lesson?.title)), [allNotes, typeFilter, nq]); // eslint-disable-line react-hooks/exhaustive-deps
  const resources = props.resources.filter((r) => match(r.title, r.description, r.tags, r.url));
  const cards = props.cards.filter((c) => match(c.front, c.back, c.lesson));
  const bookmarks = props.bookmarks.filter((b) => match(b.lesson.title, b.lesson.module));

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    try {
      const r = (await fn()) as { unlocked?: string[]; note?: Note } | undefined;
      if (r?.note) {
        const n = r.note;
        const lesson = props.lessons.find((l) => l.id === n.lessonId);
        const full = { ...n, updatedAt: String(n.updatedAt), createdAt: String(n.createdAt), lesson: lesson ? { title: lesson.title, slug: "" } : null };
        setAllNotes((xs) => (xs.some((x) => x.id === n.id) ? xs.map((x) => (x.id === n.id ? { ...x, ...full, lesson: x.lesson } : x)) : [full, ...xs]));
      }
      toast({ title: okMsg, tone: "success" });
      r?.unlocked?.forEach((t) => toast({ title: `Huy hiệu mới: ${t}`, tone: "celebrate" }));
      router.refresh();
      return true;
    } catch (e) {
      toast({ title: "Có lỗi nhỏ", body: (e as Error).message, tone: "error" });
      return false;
    }
  };

  const saveNote = async () => {
    if (!editing?.content?.trim()) return;
    const body = { title: editing.title ?? "", content: editing.content, type: editing.type ?? "NOTE", lessonId: editing.lessonId ?? null, language: editing.language ?? null };
    const ok = await run(() => (editing.id ? api(`/api/notes/${editing.id}`, "PATCH", body) : api("/api/notes", "POST", body)), editing.id ? "Đã cập nhật ghi chú" : "Đã thêm vào kho");
    if (ok) setEditing(null);
  };

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn("flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold", tab === t.key ? "bg-accent text-accent-ink" : "text-paragraph hover:bg-secondary")}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lọc trong kho…" className="pl-9" aria-label="Lọc trong kho" />
          </div>
          {tab === "notes" && <Button onClick={() => setEditing({ type: "NOTE", title: "", content: "" })}><Plus /> Ghi chú</Button>}
          {tab === "resources" && <Button onClick={() => setResForm({ type: "LINK", title: "", url: "", description: "", tags: "" })}><Plus /> Tài nguyên</Button>}
          {tab === "flashcards" && <Button onClick={() => setCardForm({ front: "", back: "", lessonId: "" })}><Plus /> Thẻ mới</Button>}
        </div>
      </div>

      {/* NOTE EDITOR */}
      {editing && (
        <Card className="animate-pop mb-5 border border-line p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-display font-semibold text-headline">{editing.id ? "Sửa ghi chú" : "Ghi chú mới"}</p>
            <button onClick={() => setEditing(null)} aria-label="Đóng"><X className="h-5 w-5 text-muted" /></button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-1">
              <Label htmlFor="n-title">Tiêu đề</Label>
              <Input id="n-title" value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="VD: Khi nào dùng let" />
            </div>
            <div>
              <Label htmlFor="n-type">Loại</Label>
              <Select id="n-type" value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })}>
                {Object.entries(NOTE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="n-lesson">Gắn với bài học</Label>
              <Select id="n-lesson" value={editing.lessonId ?? ""} onChange={(e) => setEditing({ ...editing, lessonId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">— Không gắn —</option>
                {props.lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </Select>
            </div>
          </div>
          {editing.type === "SNIPPET" && (
            <div className="mt-3 w-40">
              <Label htmlFor="n-lang">Ngôn ngữ</Label>
              <Select id="n-lang" value={editing.language ?? "js"} onChange={(e) => setEditing({ ...editing, language: e.target.value })}>
                {["js", "ts", "tsx", "html", "css", "sql", "bash", "json", "python"].map((x) => <option key={x}>{x}</option>)}
              </Select>
            </div>
          )}
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div>
              <Label htmlFor="n-content">{editing.type === "SNIPPET" ? "Code" : "Nội dung (Markdown)"}</Label>
              <Textarea id="n-content" value={editing.content ?? ""} onChange={(e) => setEditing({ ...editing, content: e.target.value })} rows={10} className={cn(editing.type === "SNIPPET" && "font-mono text-[13px]")} spellCheck={editing.type !== "SNIPPET"} />
            </div>
            <div>
              <Label>Xem trước</Label>
              <div className="h-[calc(100%-1.75rem)] min-h-40 overflow-auto rounded-xl border border-line bg-bg p-3">
                {editing.content ? <Markdown className="text-sm">{editing.type === "SNIPPET" ? "~~~" + (editing.language ?? "js") + "\n" + editing.content + "\n~~~" : editing.content}</Markdown> : <p className="text-sm text-muted">Nội dung sẽ hiển thị ở đây…</p>}
              </div>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)}>Hủy</Button>
            <Button onClick={saveNote} disabled={!editing.content?.trim()}>Lưu vào kho</Button>
          </div>
        </Card>
      )}

      {/* RESOURCE FORM */}
      {resForm && (
        <Card className="animate-pop mb-5 border border-line p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-display font-semibold text-headline">Lưu tài nguyên mới</p>
            <button onClick={() => setResForm(null)} aria-label="Đóng"><X className="h-5 w-5 text-muted" /></button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div><Label htmlFor="r-title">Tên *</Label><Input id="r-title" value={resForm.title ?? ""} onChange={(e) => setResForm({ ...resForm, title: e.target.value })} /></div>
            <div><Label htmlFor="r-url">Link hoặc đường dẫn file</Label><Input id="r-url" value={resForm.url ?? ""} onChange={(e) => setResForm({ ...resForm, url: e.target.value })} placeholder="https://… hoặc D:\tai-lieu\sql.pdf" /></div>
            <div><Label htmlFor="r-type">Loại</Label><Select id="r-type" value={resForm.type} onChange={(e) => setResForm({ ...resForm, type: e.target.value })}>{Object.entries(RES_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
            <div><Label htmlFor="r-tags">Tags (cách nhau dấu phẩy)</Label><Input id="r-tags" value={resForm.tags ?? ""} onChange={(e) => setResForm({ ...resForm, tags: e.target.value })} placeholder="javascript, mảng" /></div>
            <div className="md:col-span-2"><Label htmlFor="r-desc">Mô tả ngắn</Label><Textarea id="r-desc" rows={2} value={resForm.description ?? ""} onChange={(e) => setResForm({ ...resForm, description: e.target.value })} /></div>
            <div><Label htmlFor="r-lesson">Gắn với bài</Label><Select id="r-lesson" value={resForm.lessonId ?? ""} onChange={(e) => setResForm({ ...resForm, lessonId: e.target.value ? Number(e.target.value) : null })}><option value="">— Không gắn —</option>{props.lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</Select></div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setResForm(null)}>Hủy</Button>
            <Button disabled={!resForm.title?.trim()} onClick={async () => (await run(() => api("/api/resources", "POST", resForm), "Đã lưu tài nguyên")) && setResForm(null)}>Lưu</Button>
          </div>
        </Card>
      )}

      {/* CARD FORM */}
      {cardForm && (
        <Card className="animate-pop mb-5 border border-line p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-display font-semibold text-headline">Flashcard của riêng bạn</p>
            <button onClick={() => setCardForm(null)} aria-label="Đóng"><X className="h-5 w-5 text-muted" /></button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div><Label htmlFor="c-front">Mặt trước (câu hỏi)</Label><Textarea id="c-front" rows={3} value={cardForm.front} onChange={(e) => setCardForm({ ...cardForm, front: e.target.value })} /></div>
            <div><Label htmlFor="c-back">Mặt sau (đáp án)</Label><Textarea id="c-back" rows={3} value={cardForm.back} onChange={(e) => setCardForm({ ...cardForm, back: e.target.value })} /></div>
            <div><Label htmlFor="c-lesson">Gắn với bài</Label><Select id="c-lesson" value={cardForm.lessonId} onChange={(e) => setCardForm({ ...cardForm, lessonId: e.target.value })}><option value="">— Không gắn —</option>{props.lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</Select></div>
          </div>
          <p className="mt-2 text-xs text-muted">Thẻ mới sẽ vào lịch ôn ngay hôm nay.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCardForm(null)}>Hủy</Button>
            <Button disabled={!cardForm.front.trim() || !cardForm.back.trim()} onClick={async () => (await run(() => api("/api/flashcards", "POST", { ...cardForm, lessonId: cardForm.lessonId ? Number(cardForm.lessonId) : null }), "Đã tạo flashcard")) && setCardForm(null)}>Tạo thẻ</Button>
          </div>
        </Card>
      )}

      {/* TAB CONTENT */}
      {tab === "notes" && (
        <>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {["ALL", ...Object.keys(NOTE_TYPES)].map((k) => (
              <button key={k} onClick={() => setTypeFilter(k)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", typeFilter === k ? "border-stroke bg-accent text-accent-ink" : "border-line text-paragraph hover:border-stroke/50")}>
                {k === "ALL" ? `Tất cả (${allNotes.length})` : `${NOTE_TYPES[k].label} (${allNotes.filter((n) => n.type === k).length})`}
              </button>
            ))}
          </div>
          {notes.length === 0 ? (
            <EmptyState icon="NotebookText" title={q ? "Không tìm thấy ghi chú phù hợp" : "Kho ghi chú đang chờ bạn"} description="Mỗi ghi chú bằng lời của bạn là một viên gạch kiến thức. Bắt đầu bằng 1 dòng thôi." action={<Button onClick={() => setEditing({ type: "NOTE", title: "", content: "" })}><Plus /> Viết ghi chú đầu tiên</Button>} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {notes.map((n) => {
                const T = NOTE_TYPES[n.type] ?? NOTE_TYPES.NOTE;
                const expanded = openNote === n.id;
                return (
                  <Card key={n.id} className={cn("group flex flex-col p-4", expanded && "md:col-span-2 xl:col-span-3 border-stroke")}>
                    <div className="flex items-start gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-headline"><T.icon className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1">
                        <button onClick={() => setOpenNote(expanded ? null : n.id)} className="text-left font-semibold text-headline hover:underline">{n.title}</button>
                        <p className="text-xs text-muted">{T.label}{n.lesson && <> · <Link href={`/lessons/${n.lesson.slug}`} className="underline">{n.lesson.title}</Link></>}</p>
                      </div>
                      <button onClick={() => run(() => api(`/api/notes/${n.id}`, "PATCH", { pinned: !n.pinned }), n.pinned ? "Đã bỏ ghim" : "Đã ghim")} aria-label="Ghim" className={cn("opacity-40 hover:opacity-100", n.pinned && "opacity-100")}><Pin className={cn("h-4 w-4", n.pinned && "fill-accent")} /></button>
                    </div>
                    <div className={cn("mt-3 flex-1 overflow-hidden", !expanded && "max-h-40")}>
                      <Markdown className="text-sm">{n.type === "SNIPPET" ? "~~~" + (n.language ?? "js") + "\n" + n.content + "\n~~~" : n.content}</Markdown>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
                      <span suppressHydrationWarning>{formatRelative(new Date(n.updatedAt))}</span>
                      <span className="flex gap-3">
                        <button onClick={() => setOpenNote(expanded ? null : n.id)} className="hover:text-headline">{expanded ? "Thu gọn" : "Mở"}</button>
                        <button onClick={() => { setEditing(n); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="hover:text-headline">Sửa</button>
                        <button onClick={() => confirm("Xóa ghi chú này?") && run(() => api(`/api/notes/${n.id}`, "DELETE"), "Đã xóa").then((ok) => ok && setAllNotes((xs) => xs.filter((x) => x.id !== n.id)))} aria-label="Xóa ghi chú" className="hover:text-danger"><Trash2 className="h-3.5 w-3.5" /></button>
                      </span>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === "resources" && (
        resources.length === 0 ? (
          <EmptyState icon="Link2" title="Chưa có tài nguyên nào" description="Lưu link bài viết, video, tài liệu PDF trên máy… để không phải tìm lại." action={<Button onClick={() => setResForm({ type: "LINK", title: "", url: "", description: "", tags: "" })}><Plus /> Thêm tài nguyên</Button>} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {resources.map((r) => (
              <Card key={r.id} className="group flex gap-3 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lavender text-lavender-ink"><Link2 className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-headline">{r.title}</p>
                    <Badge tone="mint">{RES_TYPES[r.type] ?? r.type}</Badge>
                  </div>
                  {r.description && <p className="mt-0.5 text-sm text-paragraph">{r.description}</p>}
                  {r.url && (
                    <a href={r.url.startsWith("http") ? r.url : undefined} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 truncate text-xs font-medium text-headline underline-offset-2 hover:underline" title={r.url}>
                      <ExternalLink className="h-3 w-3 shrink-0" /> <span className="truncate">{r.url}</span>
                    </a>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {r.tags.split(",").filter(Boolean).map((t) => <Badge key={t} tone="outline">#{t}</Badge>)}
                    {r.lesson && <Link href={`/lessons/${r.lesson.slug}`} className="text-xs text-muted underline">{r.lesson.title}</Link>}
                    <button onClick={() => confirm("Xóa tài nguyên?") && run(() => api(`/api/resources/${r.id}`, "DELETE"), "Đã xóa")} className="ml-auto text-muted opacity-0 hover:text-danger group-hover:opacity-100" aria-label="Xóa"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === "flashcards" && (
        cards.length === 0 ? (
          <EmptyState icon="Layers" title="Chưa có flashcard nào trong lịch ôn" description="Học tới bước Flashcards của một bài, hoặc tự tạo thẻ của riêng bạn." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((c) => (
              <Card key={c.id} className="group p-4">
                <p className="font-semibold text-headline">{c.front}</p>
                <p className="mt-1.5 text-sm text-paragraph">{c.back}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  {c.userCreated ? <Badge tone="yellow">Thẻ của bạn</Badge> : c.lesson && <Badge tone="outline">{c.lesson}</Badge>}
                  <span>{c.repetitions === 0 ? "Thẻ mới" : `Nhắc lại sau ${c.intervalDays} ngày`}</span>
                  <span>· ôn {new Date(c.dueAt) <= new Date() ? "hôm nay" : new Date(c.dueAt).toLocaleDateString("vi-VN")}</span>
                  {c.userCreated && <button onClick={() => confirm("Xóa thẻ?") && run(() => api(`/api/flashcards/${c.id}`, "DELETE"), "Đã xóa thẻ")} className="ml-auto opacity-0 hover:text-danger group-hover:opacity-100" aria-label="Xóa thẻ"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === "bookmarks" && (
        bookmarks.length === 0 ? (
          <EmptyState icon="Bookmark" title="Chưa đánh dấu bài nào" description="Bấm biểu tượng 🔖 trong bài học để lưu bài quan trọng vào đây." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {bookmarks.map((b) => (
              <Link key={b.id} href={`/lessons/${b.lesson.slug}`}>
                <Card className="flex items-center gap-3 p-4 hover:border-stroke">
                  <Bookmark className="h-5 w-5 fill-accent text-headline" />
                  <div className="flex-1">
                    <p className="font-semibold text-headline">{b.lesson.title}</p>
                    <p className="text-xs text-muted" suppressHydrationWarning>{b.lesson.module} · {b.lesson.estMinutes} phút · lưu {formatRelative(new Date(b.createdAt))}</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )
      )}
    </div>
  );
}
