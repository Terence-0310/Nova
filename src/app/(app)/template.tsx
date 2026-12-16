"use client";

import { useEffect, useState } from "react";

/**
 * Chuyển trang trong app: nội dung mới trồi 8px + hiện dần (240ms, chỉ transform/opacity).
 * Template được mount lại mỗi lần đổi route. Lần tải trang đầu tiên KHÔNG animate:
 * HTML từ server phải hiện ngay (không trì hoãn LCP), và render lúc hydrate phải khớp server.
 */
let navigated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const [animate] = useState(() => navigated);
  useEffect(() => {
    navigated = true;
  }, []);
  return <div className={animate ? "page-enter" : undefined}>{children}</div>;
}
