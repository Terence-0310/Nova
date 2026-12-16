import nodemailer, { type Transporter } from "nodemailer";

/**
 * Gửi email qua SMTP (ví dụ Gmail + mật khẩu ứng dụng). Chưa cấu hình SMTP_USER/SMTP_PASS → tắt, không lỗi.
 */
let transporter: Transporter | null = null;

export const mailEnabled = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);

function transport() {
  if (!mailEnabled()) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Khung email đơn giản, hiển thị tốt trên Gmail/Outlook/điện thoại. */
export function emailLayout(opts: { title: string; body: string; button?: { label: string; url: string }; footer?: string }) {
  const btn = opts.button
    ? `<p style="margin:24px 0"><a href="${esc(opts.button.url)}" style="background:#28243d;color:#ffffff;border-radius:12px;padding:12px 20px;font-weight:700;text-decoration:none;display:inline-block">${esc(opts.button.label)}</a></p>`
    : "";
  const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#f8f7fb;font-family:Segoe UI,Arial,sans-serif;color:#3d3955">
<div style="max-width:520px;margin:0 auto;padding:24px">
<p style="font-weight:700;color:#28243d;font-size:16px"><span style="display:inline-block;background:#d1c3f6;color:#4f3fa3;border-radius:8px;padding:2px 8px;margin-right:6px">✦</span>Nova Academy</p>
<div style="background:#ffffff;border:1px solid #e6e2f0;border-top:4px solid #d1c3f6;border-radius:16px;padding:24px">
<h1 style="font-size:20px;color:#28243d;margin:0 0 12px">${esc(opts.title)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0">${esc(opts.body).replace(/\n/g, "<br>")}</p>${btn}
</div>
<p style="font-size:12px;color:#6b6780;margin-top:16px">${esc(opts.footer ?? "Bạn nhận email này vì đã bật nhắc học qua email trong Nova Academy. Tắt trong Cài đặt → Thông báo.")}</p>
</div></body></html>`;
  const text = `${opts.title}\n\n${opts.body}${opts.button ? `\n\n${opts.button.label}: ${opts.button.url}` : ""}`;
  return { html, text };
}

export async function sendMail(to: string, subject: string, content: { html: string; text: string }) {
  const t = transport();
  if (!t) return false;
  await t.sendMail({ from: process.env.MAIL_FROM || `Nova Academy <${process.env.SMTP_USER}>`, to, subject, ...content });
  return true;
}
