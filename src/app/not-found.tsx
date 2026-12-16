import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-stroke bg-accent text-accent-ink">
        <Compass className="h-7 w-7" />
      </div>
      <h1 className="font-display text-2xl font-bold">Trang này không tồn tại</h1>
      <p className="mt-2 max-w-md text-paragraph">Có thể đường dẫn đã thay đổi. Không sao — quay lại tổng quan để tiếp tục bài đang học nhé.</p>
      <Link href="/" className="mt-5 rounded-xl border-2 border-stroke bg-accent px-5 py-2.5 font-semibold text-accent-ink shadow-[3px_3px_0_0_var(--stroke)]">
        Về trang tổng quan
      </Link>
    </div>
  );
}
