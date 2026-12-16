import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { CodeBlock, CodeCopyEnhancer } from "./code-copy";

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

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("lesson-prose prose prose-neutral dark:prose-invert", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target={href?.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
              {children}
            </a>
          ),
          pre: ({ children, node: _node, ...rest }) => <CodeBlock {...rest}>{children}</CodeBlock>,
          table: ({ children }) => (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
