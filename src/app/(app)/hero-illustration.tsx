/**
 * Minh họa hero của dashboard: ba bậc thang — bước đã xong → bước đang học → đích (ngôi sao).
 * Vector tự vẽ, chỉ dùng token màu nên tự đổi theo dark mode. Thuần trang trí (aria-hidden):
 * nằm ở cột riêng của grid hero nên không thể chồng lên chữ; ẩn dưới `sm` qua className.
 * Chân các bậc vượt khỏi viewBox (bị cắt) nên chỉ thấy góc bo phía trên.
 */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden focusable="false" data-testid="hero-illustration">
      <circle cx="112" cy="86" r="72" fill="var(--surface)" opacity="0.4" />

      {/* Ba bậc */}
      <rect x="22" y="112" width="48" height="60" rx="12" className="fill-[var(--surface)] dark:fill-white/10" />
      <rect x="78" y="86" width="48" height="86" rx="12" className="fill-[var(--surface)] dark:fill-white/10" />
      <rect x="134" y="60" width="48" height="112" rx="12" className="fill-[var(--surface)] dark:fill-white/10" />

      {/* Đường đi: đoạn đã qua liền nét, đoạn còn lại chấm */}
      <path d="M46 98 L102 72" stroke="var(--state-completed)" strokeWidth="3" strokeLinecap="round" />
      <path d="M102 72 L158 38" stroke="var(--primary)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="0 8" />

      {/* Bước đã xong */}
      <circle cx="46" cy="98" r="10" fill="var(--state-completed)" />
      <path d="M41.5 98 l3 3 L50.5 95" fill="none" stroke="var(--surface)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* Bước đang học */}
      <circle cx="102" cy="72" r="20" fill="var(--primary)" opacity="0.12" />
      <circle cx="102" cy="72" r="12" fill="var(--surface)" stroke="var(--primary)" strokeWidth="4" />
      <circle cx="102" cy="72" r="4.5" fill="var(--primary)" />

      {/* Đích */}
      <polygon
        points="158,22 161.5,31.1 171.3,31.7 163.7,37.9 166.2,47.3 158,42 149.8,47.3 152.3,37.9 144.7,31.7 154.5,31.1"
        fill="var(--reward)"
        stroke="var(--reward-text)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="183" cy="22" r="2.5" fill="var(--reward)" />
      <circle cx="137" cy="18" r="1.8" fill="var(--reward)" opacity="0.8" />
    </svg>
  );
}
