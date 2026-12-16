import Link from "next/link";
import { BookOpen, Layers, Link2, NotebookText, Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { normalizeText, snippetAround } from "@/lib/utils";

export const metadata = { title: "Tìm kiếm" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const user = await getUser();
  const nq = normalizeText(q);
  const has = (...s: (string | null | undefined)[]) => s.some((x) => x && normalizeText(x).includes(nq));

  let lessons: { slug: string; title: string; module: string; text: string }[] = [];
  let notes: { id: number; title: string; content: string }[] = [];
  let cards: { id: number; front: string; back: string; lesson: string | null }[] = [];
  let resources: { id: number; title: string; url: string | null; description: string }[] = [];

  if (q) {
    // Dữ liệu nhỏ → lọc trong bộ nhớ để hỗ trợ tìm không dấu ("bien" khớp "biến")
    const [L, N, C, R] = await Promise.all([
      prisma.lesson.findMany({ include: { chapter: { include: { module: true } } } }),
      prisma.note.findMany({ where: { userId: user.id } }),
      prisma.flashcard.findMany({ where: { OR: [{ userCreated: false }, { ownerId: user.id }] }, include: { lesson: { select: { title: true } } } }),
      prisma.resource.findMany({ where: { userId: user.id } }),
    ]);
    lessons = L.filter((l) => has(l.title, l.tags, l.keyPoints, l.summary, l.why, l.what, l.how, l.chapter.module.title)).map((l) => ({
      slug: l.slug,
      title: l.title,
      module: l.chapter.module.title,
      text: snippetAround([l.summary, l.what, l.how, l.why].find((t) => normalizeText(t).includes(nq)) ?? l.summary, q),
    }));
    notes = N.filter((n) => has(n.title, n.content));
    cards = C.filter((c) => has(c.front, c.back)).map((c) => ({ id: c.id, front: c.front, back: c.back, lesson: c.lesson?.title ?? null }));
    resources = R.filter((r) => has(r.title, r.description, r.tags, r.url));
    await prisma.searchHistory.create({ data: { userId: user.id, query: q } });
  }
  const recent = await prisma.searchHistory.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 });
  const recentUnique = [...new Set(recent.map((r) => r.query))].slice(0, 8);
  const total = lessons.length + notes.length + cards.length + resources.length;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Tìm kiếm" title={q ? `Kết quả cho “${q}”` : "Tìm trong Nova"} description={q ? `${total} kết quả trong bài học, ghi chú, flashcards và tài nguyên.` : "Gõ không dấu cũng được — ví dụ “vong lap”."} />
      <form className="relative mb-6" action="/search">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={q} autoFocus placeholder="Tìm bài học, từ khóa, ghi chú…" aria-label="Từ khóa" className="h-14 w-full rounded-2xl border-2 border-stroke bg-surface pl-12 pr-4 text-lg text-headline focus:outline-none focus:ring-4 focus:ring-accent/50" />
      </form>
      {recentUnique.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Tìm gần đây:</span>
          {recentUnique.map((r) => <Link key={r} href={`/search?q=${encodeURIComponent(r)}`} className="rounded-full bg-secondary px-3 py-1 text-headline hover:bg-tertiary">{r}</Link>)}
        </div>
      )}
      {q && total === 0 && <EmptyState icon="SearchX" title="Chưa tìm thấy gì" description="Thử từ khóa ngắn hơn, hoặc kiểm tra chính tả. Bạn cũng có thể lưu ghi chú mới về chủ đề này." />}

      {lessons.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><BookOpen className="h-4 w-4" /> Bài học ({lessons.length})</h2>
          <div className="space-y-2">
            {lessons.map((l) => (
              <Link key={l.slug} href={`/lessons/${l.slug}`}><Card className="mb-2 p-4 hover:border-stroke"><p className="font-semibold text-headline">{l.title}</p><p className="text-xs text-muted">{l.module}</p><p className="mt-1 text-sm text-paragraph">{l.text}</p></Card></Link>
            ))}
          </div>
        </section>
      )}
      {notes.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><NotebookText className="h-4 w-4" /> Ghi chú ({notes.length})</h2>
          {notes.map((n) => <Link key={n.id} href={`/vault?tab=notes&note=${n.id}`}><Card className="mb-2 p-4 hover:border-stroke"><p className="font-semibold text-headline">{n.title}</p><p className="mt-1 text-sm text-paragraph">{snippetAround(n.content, q)}</p></Card></Link>)}
        </section>
      )}
      {cards.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><Layers className="h-4 w-4" /> Flashcards ({cards.length})</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {cards.map((c) => <Card key={c.id} className="p-4"><p className="font-semibold text-headline">{c.front}</p><p className="mt-1 text-sm text-paragraph">{c.back}</p>{c.lesson && <Badge tone="outline" className="mt-2">{c.lesson}</Badge>}</Card>)}
          </div>
        </section>
      )}
      {resources.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><Link2 className="h-4 w-4" /> Tài nguyên ({resources.length})</h2>
          {resources.map((r) => <Card key={r.id} className="mb-2 p-4"><p className="font-semibold text-headline">{r.title}</p><p className="text-sm text-paragraph">{r.description}</p>{r.url && <a href={r.url} target="_blank" rel="noreferrer" className="text-xs underline">{r.url}</a>}</Card>)}
        </section>
      )}
    </div>
  );
}
