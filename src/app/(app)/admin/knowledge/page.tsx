import Link from "next/link";
import { requirePermission } from "@/features/user";
import { getKnowledgeStats, listUnits } from "@/features/knowledge";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ReviewStatusBadge } from "./status-badge";
import { can } from "@/lib/auth/permissions";
import { bulkReviewPreview } from "@/features/knowledge-bulk";
import { BulkReview } from "./bulk-review";

export const metadata = { title: "Kho tri thức" };
export const dynamic = "force-dynamic";

/** Data Quality Dashboard (§19): mọi số liệu đếm trực tiếp từ các bảng Knowledge* — không hardcode. */
export default async function KnowledgeDashboard() {
  const me = await requirePermission("knowledge.read");
  const canReview = can(me.role, "knowledge.review");
  const [s, units, bulk] = await Promise.all([getKnowledgeStats(), listUnits(), canReview ? bulkReviewPreview() : null]);
  const empty = s.records.units === 0 && s.sources.total === 0;

  const groups: { title: string; items: { l: string; v: number | string; hint?: string }[] }[] = [
    { title: "Nguồn", items: [
      { l: "Nguồn đã đăng ký", v: s.sources.total },
      { l: "Đã xác minh metadata", v: s.sources.metadataVerified },
      { l: "Đã thực sự đọc", v: s.sources.read, hint: "CONTENT_INSPECTED hoặc EVIDENCE_EXTRACTED" },
      { l: "Cho phép dùng thương mại", v: s.sources.commercial },
      { l: "Bị hạn chế / chưa rõ giấy phép", v: s.sources.restricted },
    ] },
    { title: "Tri thức", items: [
      { l: "Domain", v: s.taxonomy.domains },
      { l: "Topic (có dữ liệu / tổng)", v: `${s.taxonomy.topicsActive}/${s.taxonomy.topics}` },
      { l: "Atomic knowledge unit", v: s.records.units },
      { l: "Knowledge claim", v: s.records.claims },
      { l: "Evidence record", v: s.records.evidence },
      { l: "Quan hệ trong graph", v: s.records.relations, hint: `${s.records.prereqEdges} quan hệ tiên quyết (REQUIRES)` },
    ] },
    { title: "Đánh giá & kiểm thử", items: [
      { l: "Câu hỏi", v: s.records.questions },
      { l: "Bài thực hành", v: s.records.exercises },
      { l: "Claim có test kỹ thuật", v: s.records.claimsWithTests },
      { l: "Test đã chạy", v: s.tests.total },
      { l: "Tỷ lệ test PASS", v: s.tests.passRate === null ? "—" : `${s.tests.passRate}%` },
    ] },
    { title: "Kiểm duyệt", items: [
      { l: "Chưa qua gate tự động", v: s.review.draft },
      { l: "Chờ chuyên gia duyệt", v: s.review.pending },
      { l: "Cần chỉnh sửa", v: s.review.needsRevision },
      { l: "Đã duyệt", v: s.review.approved },
      { l: "Đã xuất bản", v: s.review.published },
    ] },
  ];

  return (
    <div>
      <PageHeader eyebrow="Admin · NOVA Knowledge Repository" title="Kho tri thức"
        description="Nguồn, bằng chứng, kiểm thử và trạng thái kiểm duyệt của dữ liệu tri thức. Nội dung chưa được người duyệt chỉ hiển thị ở đây (chế độ preview), không đến tay người học."
        actions={<Link href="/admin" className="text-sm font-semibold text-headline underline">← Quản trị</Link>} />

      {empty ? (
        <Card className="p-6 text-paragraph">Chưa có dữ liệu tri thức trong database. Chạy <code>npm run kb:all</code> (hoặc <code>npm run kb:import</code>) để nạp dataset từ thư mục <code>knowledge/</code>.</Card>
      ) : (
        <>
          <div className="mb-4 rounded-xl border border-line bg-brand-soft/40 p-4 text-sm text-paragraph">
            <b>PREVIEW — chưa có chuyên gia phê duyệt.</b> Mức xác minh hiện có: {Object.entries(s.claimLevels).map(([k, v]) => `${k} ${v}`).join(" · ") || "—"}.
            {" "}Bằng chứng do AI agent đối chiếu và máy kiểm tra trích đoạn khớp tài liệu gốc; trạng thái &quot;Đã duyệt&quot; chỉ xuất hiện khi admin ghi quyết định.
          </div>
          {bulk && <BulkReview preview={bulk} />}
          {groups.map((g) => (
            <section key={g.title} className="mb-5">
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">{g.title}</h2>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                {g.items.map((i) => (
                  <Card key={i.l} className="p-4" title={i.hint}>
                    <p className="text-xs text-muted">{i.l}</p>
                    <p className="font-display text-2xl font-bold text-headline">{i.v}</p>
                  </Card>
                ))}
              </div>
            </section>
          ))}

          <section className="mb-6">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Đơn vị kiến thức</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="p-3">Mã</th><th className="p-3">Tên</th><th className="p-3">Topic</th><th className="p-3">Cấp độ</th>
                    <th className="p-3">Claim có nguồn chính thống</th><th className="p-3">Test PASS</th><th className="p-3">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => (
                    <tr key={u.kuId} className="border-b border-line/60 last:border-0">
                      <td className="p-3 font-mono text-xs"><Link className="underline" href={`/admin/knowledge/${u.kuId}`}>{u.kuId}</Link></td>
                      <td className="p-3"><span className="font-semibold text-headline">{u.titleVi}</span><br /><span className="text-xs text-muted">{u.termEn}</span></td>
                      <td className="p-3">{u.topic.titleVi}</td>
                      <td className="p-3">{u.difficulty}</td>
                      <td className="p-3">{u.primarySupported}/{u.claimCount}</td>
                      <td className="p-3">{u.testsPass}/{u.testsTotal}</td>
                      <td className="p-3"><ReviewStatusBadge status={u.reviewStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Lịch sử nạp dữ liệu</h2>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted"><tr className="border-b border-line"><th className="p-3">#</th><th className="p-3">Bắt đầu</th><th className="p-3">Trạng thái</th><th className="p-3">Phiên bản dataset</th><th className="p-3">Checksum</th></tr></thead>
                <tbody>
                  {s.runs.map((r) => (
                    <tr key={r.id} className="border-b border-line/60 last:border-0">
                      <td className="p-3">{r.id}</td><td className="p-3">{r.startedAt.toLocaleString("vi-VN")}</td><td className="p-3">{r.status}</td>
                      <td className="p-3">{r.datasetVersion}</td><td className="p-3 font-mono text-xs">{r.checksum.slice(0, 12)}…</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
