"use client";

import { ErrorState } from "@/components/ui/error-state";

/** Lỗi của một trang trong app: hiện ngay trong vùng nội dung, sidebar và thanh trên vẫn dùng được. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState digest={error.digest} reset={reset} />;
}
