-- CreateTable
CREATE TABLE "StreakShieldUse" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StreakShieldUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StreakShieldUse_userId_date_key" ON "StreakShieldUse"("userId", "date");

-- AddForeignKey
ALTER TABLE "StreakShieldUse" ADD CONSTRAINT "StreakShieldUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
