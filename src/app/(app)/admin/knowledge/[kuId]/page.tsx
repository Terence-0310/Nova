import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/features/user";
import { PERMISSIONS, can } from "@/lib/auth/permissions";
import { getUnitDetail } from "@/features/knowledge";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ReviewStatusBadge, TestBadge } from "../status-badge";
import { ReviewActions } from "./review-actions";
import type { KnowledgeUnit as KU, Assessment } from "../../../../../../knowledge/lib/schema";
import { formatDateTime } from "@/lib/dates";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ kuId: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: `Tri thức ${(await params).kuId}` };
}

export default async function UnitDetail({ params }: Props) {
  const me = await requirePermission("knowledge.read");
  const canReview = can(me.role, "knowledge.review");
  const { kuId } = await params;
  const d = await getUnitDetail(decodeURIComponent(kuId));
  if (!d) notFound();
  const { unit } = d;
  const data = unit.data as unknown as KU;
  const crumbs: string[] = [];
  for (let n: { titleVi: string; parent?: unknown } | null | undefined = unit.topic; n; n = n.parent as typeof n) crumbs.unshift(n.titleVi);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={crumbs.join(" › ")} title={unit.titleVi}
        description={<>{unit.termEn} · {unit.difficulty} · ~{unit.estMinutes} phút · <span className="font-mono text-xs">{unit.kuId}</span> v{unit.contentVersion}</>}
        actions={<Link href="/admin/knowledge" className="text-sm font-semibold text-headline underline">← Kho tri thức</Link>} />

      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2"><ReviewStatusBadge status={unit.reviewStatus} /><Badge tone="outline">Văn bản: NOVA tự biên soạn</Badge><Badge tone="outline">{data.applicable_version ?? "—"}</Badge></div>
        <p className="text-paragraph">{unit.definitionVi}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <div><h3 className="mb-1 text-sm font-bold text-headline">Mục tiêu học</h3><ul className="list-disc pl-5 text-sm">{data.learning_objectives.map((l) => <li key={l.lo_id}>{l.text_vi} <span className="font-mono text-[10px] text-muted">{l.lo_id}</span></li>)}</ul></div>
          <div><h3 className="mb-1 text-sm font-bold text-headline">Hiểu lầm thường gặp</h3><ul className="list-disc pl-5 text-sm">{data.misconceptions.map((m, i) => <li key={i}><s className="text-muted">{m.wrong}</s> → {m.right}</li>)}</ul></div>
        </div>
      </Card>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold text-headline">Claims và bằng chứng ({unit.claims.length})</h2>
        <div className="space-y-3">
          {unit.claims.map((c) => (
            <Card key={c.claimId} className="p-4">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted">{c.claimId}</span>
                <Badge tone="outline">{c.scope}</Badge>
                {c.verification.map((v) => <Badge key={v} tone={v === "UNVERIFIED" || v === "DISPUTED" ? "danger" : "soft"}>{v}</Badge>)}
                {c.importance === "CRITICAL" && <Badge tone="navy">CRITICAL</Badge>}
              </div>
              <p className="font-semibold text-headline">{c.statementVi}</p>
              <ul className="mt-2 space-y-2">
                {c.evidence.map((e) => (
                  <li key={e.evidenceId} className="rounded-lg border border-line p-3 text-sm">
                    <blockquote className="border-l-2 border-brand pl-2 italic">“{e.excerpt}”</blockquote>
                    <p className="mt-1 text-xs text-muted">
                      {e.evidenceId} · <a className="underline" href={e.anchorUrl} target="_blank" rel="noreferrer">{e.source.title}</a>{e.heading ? ` — ${e.heading}` : ""}
                      {" · "}giấy phép: {e.source.licenseCategory}{e.source.attribution ? " (cần ghi nguồn)" : ""}
                      {" · "}snapshot {e.snapshotHash ? e.snapshotHash.slice(0, 10) + "…" : "CHƯA KHỚP"} · {e.result} · {e.reviewerType}
                    </p>
                  </li>
                ))}
              </ul>
              {c.testCaseIds.length > 0 && <p className="mt-2 text-xs text-muted">Test: {c.testCaseIds.map((t) => { const r = d.tests.find((x) => x.testCaseId === t); return `${t} ${r?.result ?? "NOT_TESTED"}`; }).join(" · ")}</p>}
              {c.testCaseIds.length === 0 && <p className="mt-2 text-xs text-muted">Chưa có test kỹ thuật cho claim này.</p>}
            </Card>
          ))}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-display text-lg font-bold text-headline">Lộ trình học tới KU này</h2>
          {d.pathError ? <p className="text-danger">{d.pathError}</p> : (
            <ol className="list-decimal space-y-1 pl-5 text-sm">{d.path.map((p) => <li key={p.id}>{p.id.startsWith("KU-") && p.id !== unit.kuId ? <Link className="underline" href={`/admin/knowledge/${p.id}`}>{p.label}</Link> : <span className={p.id === unit.kuId ? "font-bold" : ""}>{p.label}</span>} <span className="font-mono text-[10px] text-muted">{p.id}</span></li>)}</ol>
          )}
          <p className="mt-2 text-xs text-muted">Sắp xếp tô-pô trên các quan hệ REQUIRES (DAG).</p>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-display text-lg font-bold text-headline">Quan hệ</h2>
          <ul className="space-y-1 text-sm">
            {d.outgoing.map((r) => <li key={r.rel_id}><Badge tone="outline">{r.type}</Badge> → {r.label} <span className="text-xs text-muted">— {r.rationale_vi}</span></li>)}
            {d.incoming.map((r) => <li key={r.rel_id}>{r.label} → <Badge tone="outline">{r.type}</Badge> (KU này)</li>)}
          </ul>
          <p className="mt-2 text-xs text-muted">Bài học NOVA liên kết: {unit.lessonLinks.map((l) => l.lessonSlug).join(", ") || "—"}</p>
        </Card>
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold text-headline">Ví dụ & kiểm thử kỹ thuật</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {data.examples.map((e) => {
            const r = d.tests.find((x) => x.testCaseId === e.test_case_id);
            return (
              <Card key={e.example_id} className="p-4">
                <div className="mb-1 flex items-center gap-2"><span className="font-semibold text-headline">{e.title_vi}</span>{e.engine && <Badge tone="outline">{e.engine}</Badge>}{r ? <TestBadge result={r.result} /> : <TestBadge result="NOT_TESTED" />}</div>
                <pre tabIndex={0} className="overflow-x-auto rounded-lg bg-headline/5 p-3 text-xs"><code>{e.code}</code></pre>
                <p className="mt-2 text-sm">{e.explanation_vi}</p>
                {r && <p className="mt-1 text-xs text-muted">{r.testCaseId} · {r.engine} {r.engineVersion} · {formatDateTime(r.ranAt)}</p>}
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold text-headline">Câu hỏi ({d.questions.length}) và bài thực hành ({d.exercises.length})</h2>
        <Card className="divide-y divide-line p-0">
          {d.questions.map((q) => { const a = q.data as unknown as Assessment; return (
            <div key={q.questionId} className="p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-muted">{q.questionId}</span><Badge tone="outline">{q.questionType}</Badge><Badge tone="outline">{q.difficulty}</Badge><ReviewStatusBadge status={q.reviewStatus} /></div>
              <p className="mt-1">{a.prompt_vi}</p>
              {a.options.length > 0 && <ol className="mt-1 list-[upper-alpha] pl-6 text-xs">{a.options.map((o, i) => { const right = Array.isArray(a.correct_answer) ? (a.correct_answer as unknown[]).includes(i) : a.correct_answer === i; return <li key={i} className={right ? "font-bold text-headline" : ""}>{o}{right ? " ✓" : ""}</li>; })}</ol>}
              {a.options.length === 0 && <p className="mt-1 text-xs">Đáp án chấp nhận: {(a.correct_answer as string[]).join(" | ")}</p>}
            </div>
          ); })}
          {d.exercises.map((x) => <div key={x.exerciseId} className="p-3 text-sm"><span className="font-mono text-xs text-muted">{x.exerciseId}</span> · {(x.data as { title_vi: string }).title_vi} <ReviewStatusBadge status={x.reviewStatus} /></div>)}
        </Card>
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold text-headline">Kiểm duyệt</h2>
        <Card className="space-y-3 p-4">
          {canReview ? <ReviewActions kuId={unit.kuId} status={unit.reviewStatus} /> : <p className="text-sm text-muted">Bạn chỉ có quyền xem; việc kiểm duyệt cần quyền “{PERMISSIONS["knowledge.review"]}”.</p>}
          <ul className="text-sm">
            {d.reviews.map((r) => <li key={r.id}>{formatDateTime(r.createdAt)} · <b>{r.decision}</b> bởi {r.reviewer?.name ?? "(tài khoản đã xóa)"}{r.note ? ` — ${r.note}` : ""}{r.contentHash !== unit.contentHash ? " (đã hết hiệu lực do nội dung thay đổi)" : ""}</li>)}
            {d.reviews.length === 0 && <li className="text-muted">Chưa có quyết định kiểm duyệt nào của người.</li>}
          </ul>
        </Card>
      </section>
    </div>
  );
}
