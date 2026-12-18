-- Lịch & công việc (tích hợp Cetee vào Nova). Chỉ THÊM bảng/kiểu mới: không đổi bảng học tập, tài khoản hay bảo mật hiện có.
-- Chưa áp dụng ở môi trường nào trước bản này (đã kiểm _prisma_migrations ngày 2026-12-18).
-- CreateEnum
CREATE TYPE "PlannerStatus" AS ENUM ('TODO', 'DOING', 'DONE');

-- CreateEnum
CREATE TYPE "PlannerPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "PlannerKind" AS ENUM ('STUDY', 'WORK', 'PERSONAL');

-- CreateEnum
CREATE TYPE "PlannerStudyType" AS ENUM ('LESSON', 'FLASHCARDS', 'MISTAKES', 'FOCUS');

-- CreateEnum
CREATE TYPE "PlannerOrigin" AS ENUM ('MANUAL', 'SMART');

-- CreateEnum
CREATE TYPE "PlannerRecurrence" AS ENUM ('NONE', 'DAILY', 'WEEKDAYS', 'WEEKLY');

-- CreateTable
CREATE TABLE "PlannerProject" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlannerProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlannerTask" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "projectId" INTEGER,
    "lessonId" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(2000) NOT NULL DEFAULT '',
    "status" "PlannerStatus" NOT NULL DEFAULT 'TODO',
    "priority" "PlannerPriority" NOT NULL DEFAULT 'MEDIUM',
    "kind" "PlannerKind" NOT NULL DEFAULT 'PERSONAL',
    "studyType" "PlannerStudyType",
    "origin" "PlannerOrigin" NOT NULL DEFAULT 'MANUAL',
    "scheduledStart" TIMESTAMPTZ(3),
    "scheduledEnd" TIMESTAMPTZ(3),
    "dueAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "estimateMinutes" INTEGER,
    "reminderMinutes" INTEGER,
    "reminderSentAt" TIMESTAMPTZ(3),
    "recurrence" "PlannerRecurrence" NOT NULL DEFAULT 'NONE',
    "seriesId" VARCHAR(36),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlannerTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlannerChecklistItem" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER NOT NULL,
    "text" VARCHAR(200) NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlannerChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlannerProject_userId_idx" ON "PlannerProject"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PlannerProject_id_userId_key" ON "PlannerProject"("id", "userId");

-- CreateIndex
CREATE INDEX "PlannerTask_userId_scheduledStart_scheduledEnd_idx" ON "PlannerTask"("userId", "scheduledStart", "scheduledEnd");

-- CreateIndex
CREATE INDEX "PlannerTask_userId_status_dueAt_idx" ON "PlannerTask"("userId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "PlannerTask_projectId_userId_idx" ON "PlannerTask"("projectId", "userId");

-- CreateIndex
CREATE INDEX "PlannerTask_lessonId_idx" ON "PlannerTask"("lessonId");

-- CreateIndex
CREATE INDEX "PlannerTask_userId_seriesId_idx" ON "PlannerTask"("userId", "seriesId");

-- CreateIndex
CREATE INDEX "PlannerTask_reminderSentAt_scheduledStart_idx" ON "PlannerTask"("reminderSentAt", "scheduledStart");

-- CreateIndex
CREATE INDEX "PlannerChecklistItem_taskId_position_idx" ON "PlannerChecklistItem"("taskId", "position");

-- AddForeignKey
ALTER TABLE "PlannerProject" ADD CONSTRAINT "PlannerProject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannerTask" ADD CONSTRAINT "PlannerTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannerTask" ADD CONSTRAINT "PlannerTask_projectId_userId_fkey" FOREIGN KEY ("projectId", "userId") REFERENCES "PlannerProject"("id", "userId") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PlannerTask" ADD CONSTRAINT "PlannerTask_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannerChecklistItem" ADD CONSTRAINT "PlannerChecklistItem_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "PlannerTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Ràng buộc nghiệp vụ ở tầng DB (phòng hờ khi có lỗi ở tầng ứng dụng)
ALTER TABLE "PlannerTask" ADD CONSTRAINT "PlannerTask_schedule_check" CHECK (
  ("scheduledStart" IS NULL AND "scheduledEnd" IS NULL)
  OR ("scheduledStart" IS NOT NULL AND "scheduledEnd" IS NOT NULL AND "scheduledEnd" > "scheduledStart"
      AND "scheduledEnd" <= "scheduledStart" + INTERVAL '7 days')
);
ALTER TABLE "PlannerTask" ADD CONSTRAINT "PlannerTask_study_link_check" CHECK (
  "kind" = 'STUDY' OR ("lessonId" IS NULL AND "studyType" IS NULL)
);
ALTER TABLE "PlannerTask" ADD CONSTRAINT "PlannerTask_minutes_check" CHECK (
  ("estimateMinutes" IS NULL OR "estimateMinutes" BETWEEN 1 AND 1440)
  AND ("reminderMinutes" IS NULL OR "reminderMinutes" BETWEEN 0 AND 10080)
  AND "version" >= 1
);
