-- CreateTable
CREATE TABLE "RewardEvent" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "stars" INTEGER NOT NULL DEFAULT 0,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "moduleId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RewardEvent_userId_createdAt_idx" ON "RewardEvent"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RewardEvent_userId_sourceKey_key" ON "RewardEvent"("userId", "sourceKey");

-- CreateIndex
CREATE INDEX "Enrollment_moduleId_idx" ON "Enrollment"("moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_userId_moduleId_key" ON "Enrollment"("userId", "moduleId");

-- AddForeignKey
ALTER TABLE "RewardEvent" ADD CONSTRAINT "RewardEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill (chỉ chèn thêm): ai đã có tiến độ ở một module thì coi như đã ghi danh module đó.
-- Ngày ghi danh = lần đầu bắt đầu học module (nếu có), không thì thời điểm migration.
INSERT INTO "Enrollment" ("userId", "moduleId", "createdAt")
SELECT lp."userId", c."moduleId", COALESCE(MIN(lp."startedAt"), CURRENT_TIMESTAMP)
FROM "LessonProgress" lp
JOIN "Lesson" l ON l."id" = lp."lessonId"
JOIN "Chapter" c ON c."id" = l."chapterId"
GROUP BY lp."userId", c."moduleId"
ON CONFLICT ("userId", "moduleId") DO NOTHING;
