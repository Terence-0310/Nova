import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { encryptField } from "@/lib/crypto/field";
import { TOTP_AAD } from "@/lib/auth/login-flow";
import { newTotpSecret, otpauthUri } from "@/lib/auth/totp";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok } from "@/lib/api-server";

/**
 * Bắt đầu bật 2FA: sinh bí mật mới (lưu mã hóa, CHƯA có hiệu lực tới khi nhập đúng một mã ở /enable).
 * Trả về mã QR (SVG sinh tại máy chủ – bí mật không đi qua dịch vụ bên ngoài) và khóa dạng chữ để nhập tay.
 */
export const POST = handle(async () => {
  const user = await getUser();
  if (user.totpEnabledAt) return fail("Xác thực hai lớp đang bật. Tắt trước nếu muốn đổi thiết bị.", 409);
  if (!rateLimit(`mfa-setup:${user.id}`, 10, 15 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const secret = newTotpSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpSecret: encryptField(secret, TOTP_AAD), totpLastStep: null } });
  const uri = otpauthUri(secret, user.email);
  const qrSvg = await QRCode.toString(uri, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
  return ok({ secret, uri, qrSvg });
});
