-- Phương án B (docs/knowledge/14-quiz-publishing-proposal.md): câu hỏi tri thức đã xuất bản nằm trong QuizQuestion
-- nhưng tách khỏi điểm bài học. Chỉ THÊM cột/index; mọi câu hiện có nhận source = 'LESSON'. Không đổi dữ liệu người học.
ALTER TABLE "QuizQuestion" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'LESSON';
ALTER TABLE "QuizQuestion" ADD COLUMN "kbQuestionId" TEXT;
ALTER TABLE "QuizQuestion" ADD COLUMN "retiredAt" TIMESTAMP(3);
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_source_check" CHECK ("source" IN ('LESSON', 'KNOWLEDGE'));

CREATE UNIQUE INDEX "QuizQuestion_kbQuestionId_key" ON "QuizQuestion"("kbQuestionId");
CREATE INDEX "QuizQuestion_quizId_source_idx" ON "QuizQuestion"("quizId", "source");
