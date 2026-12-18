# Nova Academy – image production (Next.js + Prisma). Database PostgreSQL chạy riêng (xem docker-compose.yml).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
RUN npx prisma generate && npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=3000 TZ=Asia/Ho_Chi_Minh NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Áp migration + cập nhật nội dung bài học (an toàn khi chạy lại) + nạp dataset tri thức (giữ quyết định duyệt
# còn hiệu lực, đồng bộ câu kiểm chứng đã xuất bản vào quiz) rồi mới mở web. Nạp tri thức lỗi thì vẫn mở web.
# encrypt-at-rest mã hóa dữ liệu nhạy cảm còn ở dạng rõ; thiếu DATA_ENCRYPTION_KEY thì DỪNG (không mở web khi chưa mã hóa được).
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && npx tsx scripts/encrypt-at-rest.ts && (npx tsx knowledge/scripts/import-db.ts || echo 'Bỏ qua nạp tri thức do lỗi') && npx next start"]
