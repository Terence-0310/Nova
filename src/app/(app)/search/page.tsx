import Link from "next/link";
import { LISTED_MODULE } from "@/lib/tracks";
import { BookMarked, BookOpen, Layers, LibraryBig, Link2, NotebookText, Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { htmlToText, normalizeText, snippetAround } from "@/lib/utils";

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
  let modules: { slug: string; title: string; description: string }[] = [];
  let units: { kuId: string; title: string; term: string; definition: string; lessonSlug: string | null }[] = [];

  if (q) {
    // Dữ liệu nhỏ → lọc trong bộ nhớ để hỗ trợ tìm không dấu ("bien" khớp "biến")
    const [L, N, C, R, M, K] = await Promise.all([
      prisma.lesson.findMany({ where: { chapter: { module: LISTED_MODULE } }, include: { chapter: { include: { module: true } } } }),
      prisma.note.findMany({ where: { userId: user.id } }),
      prisma.flashcard.findMany({ where: { OR: [{ userCreated: false }, { ownerId: user.id }] }, include: { lesson: { select: { title: true } } } }),
      prisma.resource.findMany({ where: { userId: user.id } }),
      prisma.module.findMany({ where: LISTED_MODULE, orderBy: { order: "asc" }, select: { slug: true, title: true, description: true } }),
      // Chỉ đơn vị tri thức đã được admin XUẤT BẢN; mọi trạng thái khác không bao giờ hiện cho học viên
      prisma.knowledgeUnit.findMany({ where: { reviewStatus: "PUBLISHED", retiredAt: null }, select: { kuId: true, titleVi: true, termEn: true, definitionVi: true, lessonLinks: { select: { lessonSlug: true }, take: 1 } } }),
    ]);
    modules = M.filter((m) => has(m.title, m.description));
    units = K.filter((k) => has(k.titleVi, k.termEn, k.definitionVi)).map((k) => ({ kuId: k.kuId, title: k.titleVi, term: k.termEn, definition: k.definitionVi, lessonSlug: k.lessonLinks[0]?.lessonSlug ?? null }));
    // Bài dạng HTML (Database Nova): tìm và trích trên chữ thuần, không khớp nhầm vào thẻ/thuộc tính, không lộ mã HTML
    lessons = L.map((l) => {
      const txt = (s: string) => (l.format === "html" ? htmlToText(s) : s);
      return { l, body: [l.summary, l.what, l.how, l.why].map(txt) };
    })
      .filter(({ l, body }) => has(l.title, l.tags, l.keyPoints, ...body, l.chapter.module.title))
      .map(({ l, body }) => ({
        slug: l.slug,
        title: l.title,
        module: l.chapter.module.title,
        text: snippetAround(body.find((t) => normalizeText(t).includes(nq)) ?? body[0], q),
      }));
    notes = N.filter((n) => has(n.title, n.content));
    cards = C.filter((c) => has(c.front, c.back)).map((c) => ({ id: c.id, front: c.front, back: c.back, lesson: c.lesson?.title ?? null }));
    resources = R.filter((r) => has(r.title, r.description, r.tags, r.url));
    await prisma.searchHistory.create({ data: { userId: user.id, query: q } });
  }
  const recent = await prisma.searchHistory.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 });
  const recentUnique = [...new Set(recent.map((r) => r.query))].slice(0, 8);
  const total = modules.length + lessons.length + units.length + notes.length + cards.length + resources.length;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={q ? `Kết quả cho “${q}”` : "Tìm trong Nova"} description={q ? `${total} kết quả` : undefined} />
      <form className="relative mb-6" action="/search">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={q} autoFocus placeholder="Tìm bài học, từ khóa, ghi chú…" aria-label="Từ khóa" className="h-14 w-full rounded-2xl border border-line bg-surface pl-12 pr-4 text-lg text-headline focus:border-brand-ink focus:outline-none focus:ring-4 focus:ring-brand" />
      </form>
      {recentUnique.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Tìm gần đây:</span>
          {recentUnique.map((r) => <Link key={r} href={`/search?q=${encodeURIComponent(r)}`} className="rounded-full bg-brand-soft px-3 py-1 text-brand-ink hover:bg-brand">{r}</Link>)}
        </div>
      )}
      {q && total === 0 && <EmptyState icon="SearchX" title="Chưa tìm thấy gì" description="Thử từ khóa ngắn hơn." />}

      {modules.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><LibraryBig className="h-4 w-4" aria-hidden /> Khóa học ({modules.length})</h2>
          {modules.map((m) => <Link key={m.slug} href={`/modules/${m.slug}`}><Card className="mb-2 p-4 hover:border-brand"><p className="font-semibold text-headline">{m.title}</p><p className="mt-1 line-clamp-2 text-sm text-paragraph">{m.description}</p></Card></Link>)}
        </section>
      )}
      {lessons.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><BookOpen className="h-4 w-4" /> Bài học ({lessons.length})</h2>
          <div className="space-y-2">
            {lessons.map((l) => (
              <Link key={l.slug} href={`/lessons/${l.slug}`}><Card className="mb-2 p-4 hover:border-brand"><p className="font-semibold text-headline">{l.title}</p><p className="text-xs text-muted">{l.module}</p><p className="mt-1 text-sm text-paragraph">{l.text}</p></Card></Link>
            ))}
          </div>
        </section>
      )}
      {units.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><BookMarked className="h-4 w-4" aria-hidden /> Kiến thức đã kiểm duyệt ({units.length})</h2>
          {units.map((u) => {
            const body = <Card className="mb-2 p-4 hover:border-brand"><p className="font-semibold text-headline">{u.title} <span className="font-normal text-muted">· {u.term}</span></p><p className="mt-1 text-sm text-paragraph">{snippetAround(u.definition, q)}</p></Card>;
            return u.lessonSlug ? <Link key={u.kuId} href={`/lessons/${u.lessonSlug}`}>{body}</Link> : <div key={u.kuId}>{body}</div>;
          })}
        </section>
      )}
      {notes.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><NotebookText className="h-4 w-4" /> Ghi chú ({notes.length})</h2>
          {notes.map((n) => <Link key={n.id} href={`/vault?tab=notes&note=${n.id}`}><Card className="mb-2 p-4 hover:border-brand"><p className="font-semibold text-headline">{n.title}</p><p className="mt-1 text-sm text-paragraph">{snippetAround(n.content, q)}</p></Card></Link>)}
        </section>
      )}
      {cards.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><Layers className="h-4 w-4" /> Flashcards ({cards.length})</h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 [&>*]:min-w-0">
            {cards.map((c) => <Card key={c.id} className="p-4 [overflow-wrap:anywhere]"><p className="font-semibold text-headline">{c.front}</p><p className="mt-1 text-sm text-paragraph">{c.back}</p>{c.lesson && <Badge tone="outline" className="mt-2">{c.lesson}</Badge>}</Card>)}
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
