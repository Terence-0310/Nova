"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Khối code markdown có nút sao chép (nút luôn hiện trên cảm ứng, hiện khi hover/focus trên desktop). */
export function CodeBlock({ children, ...rest }: React.HTMLAttributes<HTMLPreElement>) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyText(ref.current?.innerText ?? "")) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <div className="group/code relative">
      <pre ref={ref} tabIndex={0} {...rest}>
        {children}
      </pre>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Đã sao chép" : "Sao chép code"}
        className="absolute right-2 top-2 flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2 text-xs font-semibold text-white/80 opacity-100 transition-opacity hover:bg-white/20 hover:text-white focus-visible:opacity-100 sm:opacity-0 sm:group-hover/code:opacity-100"
      >
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
        {copied ? "Đã chép" : "Chép"}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Đã sao chép code" : ""}
      </span>
    </div>
  );
}

/**
 * Thêm nút sao chép cho các <pre> trong nội dung HTML của bài (RichHtml) sau khi mount.
 * Chỉ thao tác DOM trình bày; không đổi nội dung bài.
 */
export function CodeCopyEnhancer({ targetId }: { targetId: string }) {
  useEffect(() => {
    const root = document.getElementById(targetId);
    if (!root) return;
    const added: HTMLElement[] = [];
    root.querySelectorAll("pre").forEach((pre) => {
      if (pre.dataset.copy) return;
      pre.dataset.copy = "1";
      pre.tabIndex = 0; // khối cuộn ngang phải nhận focus bàn phím (axe: scrollable-region-focusable)
      pre.style.position = "relative";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Chép";
      btn.setAttribute("aria-label", "Sao chép code");
      btn.className = "code-copy-btn";
      btn.addEventListener("click", async () => {
        const clone = pre.cloneNode(true) as HTMLElement;
        clone.querySelectorAll(".code-copy-btn").forEach((b) => b.remove());
        if (await copyText(clone.innerText)) {
          btn.textContent = "Đã chép";
          setTimeout(() => (btn.textContent = "Chép"), 1600);
        }
      });
      pre.appendChild(btn);
      added.push(btn);
    });
    return () => added.forEach((b) => b.remove());
  }, [targetId]);
  return null;
}
