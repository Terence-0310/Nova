"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";

/** Nút kiểm duyệt của admin. Quyết định được ghi kèm hash nội dung — sửa nội dung sau đó sẽ làm quyết định hết hiệu lực. */
export function ReviewActions({ kuId, status }: { kuId: string; status: string }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const reviewable = ["PENDING_REVIEW", "APPROVED", "PUBLISHED", "NEEDS_REVISION", "REJECTED"].includes(status);

  async function decide(decision: string) {
    setBusy(true);
    try {
      await api("/api/admin/knowledge/review", "POST", { recordType: "UNIT", recordId: kuId, decision, note });
      toast({ title: "Đã ghi quyết định kiểm duyệt", tone: "success" });
      setNote("");
      router.refresh();
    } catch (e) {
      toast({ title: "Không ghi được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (!reviewable) return <p className="text-sm text-muted">Bản ghi chưa qua đủ quality gate tự động — chưa thể kiểm duyệt.</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm text-paragraph">Chỉ người có chuyên môn mới nên phê duyệt. Hãy đọc từng claim và mở nguồn gốc trước khi quyết định.</p>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Ghi chú / lý do (bắt buộc khi yêu cầu sửa hoặc từ chối)" className="w-full rounded-lg border border-line bg-bg p-2 text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => decide("APPROVED")}>Phê duyệt</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("NEEDS_REVISION")}>Yêu cầu sửa</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("REJECTED")}>Từ chối</Button>
        {status === "APPROVED" && <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("PUBLISHED")}>Xuất bản cho người học</Button>}
        {status === "PUBLISHED" && <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("UNPUBLISHED")}>Gỡ xuất bản (quarantine)</Button>}
      </div>
    </div>
  );
}
