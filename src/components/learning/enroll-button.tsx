"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LogOut, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface Props {
  slug: string;
  title: string;
  enrolled: boolean;
  /** Cho phép rời khóa (trang chi tiết). Danh mục chỉ ghi danh. */
  allowLeave?: boolean;
  size?: "sm" | "md";
  /** Kiểu nút khi chưa ghi danh (danh mục: secondary; trang chi tiết đã có CTA chính: outline). */
  variant?: "primary" | "secondary" | "outline";
  className?: string;
  /** Báo cho danh sách cha SAU KHI server đã xác nhận. */
  onChange?: (enrolled: boolean) => void;
}

/**
 * Ghi danh / rời khóa qua /api/enrollments.
 * Không cập nhật lạc quan: trạng thái chỉ đổi khi server trả về thành công, lỗi thì giữ nguyên.
 * Rời khóa cần bấm xác nhận lần hai; tiến độ, điểm và phần thưởng luôn được giữ (server không xóa).
 */
export function EnrollButton({ slug, title, enrolled: initial, allowLeave = false, size = "md", variant = "secondary", className, onChange }: Props) {
  const [enrolled, setEnrolled] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const run = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) await api("/api/enrollments", "POST", { module: slug });
      else await api(`/api/enrollments?module=${encodeURIComponent(slug)}`, "DELETE");
      setEnrolled(next);
      setConfirming(false);
      onChange?.(next);
      toast(
        next
          ? { title: `Đã ghi danh “${title}”`, body: "Khóa học xuất hiện trong mục Tiến độ của bạn ở trang Tổng quan.", tone: "success" }
          : { title: `Đã rời khóa “${title}”`, body: "Tiến độ, điểm và phần thưởng của bạn vẫn được giữ nguyên.", tone: "info" },
      );
      router.refresh();
    } catch (e) {
      toast({ title: next ? "Chưa ghi danh được" : "Chưa rời khóa được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  if (!enrolled)
    return (
      <Button type="button" size={size} variant={variant} disabled={busy} aria-busy={busy} aria-label={busy ? undefined : `Ghi danh khóa ${title}`} onClick={() => run(true)} className={className}>
        <Plus aria-hidden /> {busy ? "Đang ghi danh…" : "Ghi danh"}
      </Button>
    );

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <span className={cn("animate-pop inline-flex items-center gap-1.5 rounded-xl bg-mint-soft font-semibold text-mint-ink", size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-sm")}>
        <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> Đã ghi danh
      </span>
      {allowLeave &&
        (confirming ? (
          <span role="group" aria-label="Xác nhận rời khóa" className="animate-fade-up inline-flex flex-wrap items-center gap-2 text-sm text-paragraph">
            Rời khóa? Tiến độ vẫn được giữ.
            <Button type="button" size="sm" variant="danger" disabled={busy} aria-busy={busy} onClick={() => run(false)}>
              {busy ? "Đang rời…" : "Rời khóa"}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
              Hủy
            </Button>
          </span>
        ) : (
          <Button type="button" size="sm" variant="ghost" aria-label={`Rời khóa ${title}`} onClick={() => setConfirming(true)}>
            <LogOut aria-hidden /> Rời khóa
          </Button>
        ))}
    </div>
  );
}
