import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { VaultClient } from "./vault-client";

export const metadata = { title: "Kho kiến thức" };

export default async function VaultPage({ searchParams }: { searchParams: Promise<{ tab?: string; note?: string }> }) {
  const sp = await searchParams;
  const user = await getUser();
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const [notes, resources, bookmarks, cards, lessons, newNotes, newRes] = await Promise.all([
    prisma.note.findMany({ where: { userId: user.id }, orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }], include: { lesson: { select: { title: true, slug: true } } } }),
    prisma.resource.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, include: { lesson: { select: { title: true, slug: true } } } }),
    prisma.bookmark.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, include: { lesson: { select: { title: true, slug: true, estMinutes: true, chapter: { select: { module: { select: { title: true } } } } } } } }),
    prisma.flashcardState.findMany({ where: { userId: user.id }, orderBy: { flashcard: { createdAt: "desc" } }, include: { flashcard: { include: { lesson: { select: { title: true } } } } } }),
    prisma.lesson.findMany({ select: { id: true, title: true }, orderBy: [{ chapter: { module: { order: "asc" } } }, { chapter: { order: "asc" } }, { order: "asc" }] }),
    prisma.note.count({ where: { userId: user.id, createdAt: { gte: weekAgo } } }),
    prisma.resource.count({ where: { userId: user.id, createdAt: { gte: weekAgo } } }),
  ]);
  const total = notes.length + resources.length + cards.length + bookmarks.length;
  const stats = [
    { label: "Ghi chú & tóm tắt", value: notes.filter((n) => n.type !== "SNIPPET").length, icon: "NotebookText" },
    { label: "Đoạn code", value: notes.filter((n) => n.type === "SNIPPET").length, icon: "Code2" },
    { label: "Tài nguyên", value: resources.length, icon: "Link2" },
    { label: "Flashcards", value: cards.length, icon: "Layers" },
    { label: "Bài đánh dấu", value: bookmarks.length, icon: "Bookmark" },
  ];

  return (
    <div>
      <PageHeader eyebrow="Resource Vault" title="Kho kiến thức cá nhân" description="Học xong không mất: mọi ghi chú, code, tài nguyên và thẻ nhớ của bạn đều tích lũy tại đây." />
      <Card className="mb-6 overflow-hidden border-2 border-stroke">
        <div className="grid gap-4 bg-accent-soft p-5 md:grid-cols-[220px_1fr] md:items-center">
          <div>
            <p className="text-sm text-muted">Tổng tài sản kiến thức</p>
            <p className="font-display text-4xl font-bold text-headline">{total}</p>
            <p className="text-sm font-semibold text-success">+{newNotes + newRes} mục mới trong 7 ngày</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl bg-surface p-3">
                <Icon name={s.icon} className="h-4 w-4 text-headline" />
                <p className="mt-1 font-display text-xl font-bold text-headline">{s.value}</p>
                <p className="text-xs text-paragraph">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>
      <VaultClient
        initialTab={sp.tab ?? "notes"}
        highlightNote={sp.note ? Number(sp.note) : null}
        notes={notes.map((n) => ({ ...n, updatedAt: n.updatedAt.toISOString(), createdAt: n.createdAt.toISOString() }))}
        resources={resources.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))}
        bookmarks={bookmarks.map((b) => ({ id: b.id, lessonId: b.lessonId, lesson: { title: b.lesson.title, slug: b.lesson.slug, estMinutes: b.lesson.estMinutes, module: b.lesson.chapter.module.title }, createdAt: b.createdAt.toISOString() }))}
        cards={cards.map((s) => ({ id: s.flashcard.id, front: s.flashcard.front, back: s.flashcard.back, userCreated: s.flashcard.userCreated, lesson: s.flashcard.lesson?.title ?? null, dueAt: s.dueAt.toISOString(), intervalDays: s.intervalDays, repetitions: s.repetitions }))}
        lessons={lessons}
      />
    </div>
  );
}
