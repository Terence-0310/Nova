/**
 * Minh họa hero của dashboard: lối đi từ bước đã xong → bước đang học → đích (ngôi sao).
 * Vector tự vẽ, chỉ dùng token màu nên tự đổi theo dark mode. Thuần trang trí (aria-hidden):
 * nằm ở cột riêng của grid hero nên không thể chồng lên chữ; ẩn dưới `sm` qua className.
 */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 170" className={className} aria-hidden focusable="false" data-testid="hero-illustration">
      <circle cx="110" cy="85" r="78" fill="var(--surface)" opacity="0.5" />
      <ellipse cx="48" cy="46" rx="18" ry="7" fill="var(--surface)" opacity="0.9" />
      <ellipse cx="68" cy="40" rx="11" ry="6" fill="var(--surface)" opacity="0.9" />
      <path d="M10 150 Q70 112 130 135 T200 120 V170 H10Z" fill="var(--brand-strong)" opacity="0.7" />
      <path d="M30 140 C60 122 70 102 95 95 S140 72 160 44" fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 8" />
      {/* Bước đã xong */}
      <circle cx="30" cy="140" r="10" fill="var(--state-completed)" />
      <path d="M25 140 l3.5 3.5 L35 137" fill="none" stroke="var(--surface)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {/* Bước đang học */}
      <circle cx="95" cy="95" r="13" fill="var(--surface)" stroke="var(--primary)" strokeWidth="4" />
      <circle cx="95" cy="95" r="5" fill="var(--primary)" />
      {/* Đích */}
      <polygon
        points="160,24 164.1,34.3 175.2,35.1 166.7,42.2 169.4,52.9 160,47 150.6,52.9 153.3,42.2 144.8,35.1 155.9,34.3"
        fill="var(--reward)"
        stroke="var(--reward-text)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
