"use client";

import { LifeBuoy, RefreshCw } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "./button";
import { cn } from "@/lib/utils";

/**
 * Trạng thái lỗi chuẩn của Nova: nói rõ đây không phải lỗi của người học, dữ liệu không mất,
 * và luôn có đường đi tiếp (thử lại / về tổng quan). Mã lỗi (digest) giúp tra log máy chủ, không lộ chi tiết.
 */
export function ErrorState({ digest, reset, className }: { digest?: string; reset?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex min-h-[60vh] flex-col items-center justify-center px-6 text-center", className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
        <LifeBuoy className="h-7 w-7" aria-hidden />
      </div>
      <h1 className="font-display text-2xl font-bold text-headline">Ối, trang này chưa tải được</h1>
      <p className="mt-2 max-w-md text-paragraph">Lỗi nằm ở hệ thống, không phải ở bạn. Tiến độ học đã lưu vẫn còn nguyên.</p>
      {digest && <p className="mt-2 font-mono text-xs text-muted">Mã lỗi: {digest}</p>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {reset && (
          <button type="button" onClick={reset} className={buttonVariants({})}>
            <RefreshCw aria-hidden /> Thử lại
          </button>
        )}
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Về tổng quan
        </Link>
      </div>
    </div>
  );
}
