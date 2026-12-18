/**
 * Hiển thị một địa chỉ email.
 *
 * Cloudflare (Email Address Obfuscation) quét HTML trả về và đổi mọi chuỗi dạng email thành
 * `<a class="__cf_email__">[email protected]</a>` kèm một script giải mã. Ở Nova điều đó gây hai lỗi trên production:
 * CSP chặn script đó, và React báo lệch hydration (#418) vì HTML không còn khớp.
 * Tách email thành ba nút văn bản: React chèn `<!-- -->` giữa chúng khi render ở server
 * (`ten<!-- -->@<!-- -->mien.vn`), nên HTML không còn chuỗi email liền mạch; trình duyệt vẫn hiển thị y nguyên.
 */
export function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf("@");
  if (at < 0) return <>{email}</>;
  return (
    <>
      {email.slice(0, at)}
      {"@"}
      {email.slice(at + 1)}
    </>
  );
}
