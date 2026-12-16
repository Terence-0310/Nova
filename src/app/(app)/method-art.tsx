/** Minh họa nhỏ (SVG tự vẽ, màu theo token) cho thẻ "Khám phá cách học tốt hơn". */
export function MethodArt({ kind, className }: { kind: "space" | "teach" | "test"; className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden focusable="false">
      {kind === "space" && (
        <>
          {/* chồng thẻ ôn ngắt quãng */}
          <rect x="14" y="14" width="34" height="24" rx="5" fill="var(--brand)" transform="rotate(-8 31 26)" />
          <rect x="16" y="12" width="34" height="24" rx="5" fill="var(--surface)" stroke="var(--brand-strong)" strokeWidth="1.5" />
          <path d="M22 21h16M22 27h10" stroke="var(--brand-ink)" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="47" cy="12" r="6" fill="var(--mint)" stroke="var(--state-completed)" strokeWidth="1.5" />
          <path d="M44.5 12l1.8 1.8 3.2-3.4" fill="none" stroke="var(--state-completed)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {kind === "teach" && (
        <>
          {/* bong bóng lời giải thích */}
          <path d="M10 10h36a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H24l-8 7v-7h-6a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z" fill="var(--peach)" />
          <path d="M14 19h26M14 25h18" stroke="var(--peach-ink)" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M52 6l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="var(--reward)" />
        </>
      )}
      {kind === "test" && (
        <>
          {/* bảng câu hỏi tự kiểm tra */}
          <rect x="14" y="6" width="32" height="38" rx="5" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <rect x="22" y="3" width="16" height="7" rx="3" fill="var(--brand-strong)" />
          <circle cx="21" cy="20" r="3" fill="var(--mint)" stroke="var(--state-completed)" strokeWidth="1.2" />
          <path d="M27 20h12" stroke="var(--brand-ink)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="21" cy="30" r="3" fill="var(--peach)" stroke="var(--peach-ink)" strokeWidth="1.2" />
          <path d="M27 30h9" stroke="var(--brand-ink)" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
