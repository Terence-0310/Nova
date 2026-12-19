"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";

type Counts = { UNIT: number; ASSESSMENT: number; EXERCISE: number; total: number };
export type BulkPreview = {
  verification: { report: string; verifiedAt: string; datasetVersion: string; reviewerType: string } | null;
  toApprove: Counts;
  toPublish: Counts;
  changedOrUnverified: Counts;
  published: Counts;
};

const describe = (c: Counts) => `${c.UNIT} đơn vị kiến thức · ${c.ASSESSMENT} câu hỏi · ${c.EXERCISE} bài thực hành`;

/** Duyệt / xuất bản hàng loạt các mục đã được AI kiểm chứng (chỉ mục có nội dung trùng biên bản). */
export function BulkReview({ preview }: { preview: BulkPreview }) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const v = preview.verification;

  async function run(decision: "APPROVED" | "PUBLISHED") {
    const label = decision === "APPROVED" ? "phê duyệt" : "xuất bản cho người học";
    const n = decision === "APPROVED" ? preview.toApprove.total : preview.toPublish.total;
    if (!window.confirm(`Xác nhận ${label} ${n} mục? Mỗi mục được ghi một quyết định mang tên bạn.`)) return;
    setBusy(true);
    try {
      const r = await api<{ count: number; quiz: { published: number } }>("/api/admin/knowledge/bulk-review", "POST", { decision, confirm: true });
      toast({
        title: decision === "APPROVED" ? `Đã phê duyệt ${r.count} mục` : `Đã xuất bản ${r.count} mục`,
        body: decision === "PUBLISHED" ? `${r.quiz.published} câu kiểm chứng đang hiển thị trong bài học.` : "Bước tiếp theo: xuất bản cho người học.",
        tone: "success",
      });
      setConfirmed(false);
      router.refresh();
    } catch (e) {
      toast({ title: "Không thực hiện được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (!v) return null;
  return (
    <Card className="mb-5 p-5" data-testid="bulk-review">
      <h2 className="font-display text-lg font-bold text-headline">Duyệt hàng loạt theo báo cáo kiểm chứng</h2>
      <p className="mt-1 text-sm text-paragraph">
        Báo cáo <code>{v.report}</code> (dataset {v.datasetVersion}, {formatDateTime(v.verifiedAt)}) do <b>AI agent</b> kiểm chứng:
        đối chiếu trích đoạn tài liệu gốc, test chạy thật và đáp án. Đây không phải duyệt chuyên môn của con người — quyết định bạn bấm ở đây được ghi tên bạn.
        Chỉ những mục có nội dung <b>đúng y như lúc kiểm chứng</b> mới được duyệt hàng loạt.
      </p>
      <ul className="mt-3 space-y-1 text-sm text-paragraph">
        <li>Đã kiểm chứng, đang chờ duyệt: <b>{preview.toApprove.total}</b> — {describe(preview.toApprove)}</li>
        <li>Đã duyệt, chờ xuất bản: <b>{preview.toPublish.total}</b> — {describe(preview.toPublish)}</li>
        <li>Đã xuất bản: <b>{preview.published.total}</b></li>
        {preview.changedOrUnverified.total > 0 && (
          <li className="text-warning">Chờ duyệt nhưng nội dung đã đổi hoặc chưa được kiểm chứng: <b>{preview.changedOrUnverified.total}</b> — phải duyệt từng mục.</li>
        )}
      </ul>
      <label className="mt-3 flex items-start gap-2 text-sm text-paragraph">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>Tôi đã đọc báo cáo kiểm chứng và chịu trách nhiệm cho quyết định duyệt này.</span>
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={!confirmed || busy || preview.toApprove.total === 0} onClick={() => run("APPROVED")}>
          Phê duyệt {preview.toApprove.total} mục đã kiểm chứng
        </Button>
        <Button size="sm" variant="outline" disabled={!confirmed || busy || preview.toPublish.total === 0} onClick={() => run("PUBLISHED")}>
          Xuất bản {preview.toPublish.total} mục đã duyệt cho người học
        </Button>
      </div>
    </Card>
  );
}
