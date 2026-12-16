"use client";

import { RefreshCw, LifeBuoy } from "lucide-react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-stroke bg-tertiary text-[#272343]">
        <LifeBuoy className="h-7 w-7" />
      </div>
      <h1 className="font-display text-2xl font-bold">Ối, có gì đó trục trặc</h1>
      <p className="mt-2 max-w-md text-paragraph">
        Đây là lỗi của ứng dụng, không phải của bạn. Dữ liệu học vẫn được lưu an toàn trong database local.
      </p>
      <p className="mt-2 max-w-md font-mono text-xs text-muted">{error.message}</p>
      <button onClick={reset} className="mt-5 inline-flex items-center gap-2 rounded-xl border-2 border-stroke bg-accent px-5 py-2.5 font-semibold text-accent-ink shadow-[3px_3px_0_0_var(--stroke)]">
        <RefreshCw className="h-4 w-4" /> Thử lại
      </button>
    </div>
  );
}
