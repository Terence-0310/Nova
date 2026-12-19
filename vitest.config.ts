import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // Máy chạy test cố ý ở múi giờ KHÁC Việt Nam: mọi tính toán ngày giờ của Nova phải theo Asia/Ho_Chi_Minh
  // (src/lib/dates.ts), nên test nào lỡ phụ thuộc múi giờ máy sẽ lộ ra ngay.
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node", env: { TZ: "America/New_York" } },
});
