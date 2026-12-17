// Sinh favicon/app icon từ src/app/icon.svg (chạy lại khi đổi logo): node scripts/brand-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

// Bản raster không có media query: dấu chân luôn màu tối trên nền trắng.
const svg = readFileSync("src/app/icon.svg", "utf8").replace(/<style>.*?<\/style>/, "").replace('class="p"', 'fill="#0F2137"');
const mark = (px) => sharp(Buffer.from(svg), { density: Math.max(72, Math.ceil((72 * px) / 456)) }).resize(px, px).png().toBuffer();

/** Logo chiếm `ratio` cạnh, căn giữa trên nền `bg` (null = trong suốt). */
async function icon(size, ratio, bg) {
  const inner = Math.round(size * ratio);
  const off = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await mark(inner), left: off, top: off }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const WHITE = "#ffffff";
// Apple: nền đặc (iOS tự bo góc, không hỗ trợ trong suốt), logo ~72%.
writeFileSync("src/app/apple-icon.png", await icon(180, 0.72, WHITE));
// PWA "any": trong suốt, logo gần sát cạnh.
writeFileSync("public/icons/icon-192.png", await icon(192, 0.9, null));
writeFileSync("public/icons/icon-512.png", await icon(512, 0.9, null));
// PWA "maskable": vùng an toàn là hình tròn đường kính 80% → logo 60%.
writeFileSync("public/icons/icon-maskable-512.png", await icon(512, 0.6, WHITE));

// favicon.ico (16/32/48, PNG nhúng trong ICO) cho trình duyệt/công cụ chỉ đọc /favicon.ico.
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((s) => icon(s, 1, null)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(pngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
writeFileSync("src/app/favicon.ico", Buffer.concat([header, ...pngs]));
console.log("ok");
