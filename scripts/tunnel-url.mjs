// In địa chỉ HTTPS công khai của tunnel tạm thời (docker compose --profile tunnel).
import { execSync } from "node:child_process";

const logs = execSync("docker compose --profile tunnel logs tunnel", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const urls = [...logs.matchAll(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g)].map((m) => m[0]);
if (!urls.length) {
  console.error("Chưa thấy địa chỉ. Tunnel đã chạy chưa? → docker compose --profile tunnel up -d (đợi ~10 giây rồi thử lại)");
  process.exit(1);
}
console.log(urls.at(-1));
