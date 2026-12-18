import { useId } from "react";
import { cn } from "@/lib/utils";
import { CodeCopyEnhancer } from "./code-copy";

/**
 * Nội dung HTML của bài học (chuyển nguyên từ các trang HTML cũ). Chỉ dùng cho nội dung do seed ghi vào DB,
 * không bao giờ cho dữ liệu người dùng nhập.
 */
export function RichHtml({ html, className }: { html: string; className?: string }) {
  const id = `rich-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <div id={id} className={cn("lesson-prose prose prose-neutral dark:prose-invert rich", className)} dangerouslySetInnerHTML={{ __html: html }} />
      <CodeCopyEnhancer targetId={id} />
    </>
  );
}
