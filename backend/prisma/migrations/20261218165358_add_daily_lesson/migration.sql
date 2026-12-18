-- CreateTable
CREATE TABLE "DailyLesson" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "language" "Lang" NOT NULL,
    "sound" TEXT NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyLesson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailyLesson_childId_language_createdAt_idx" ON "DailyLesson"("childId", "language", "createdAt");

-- AddForeignKey
ALTER TABLE "DailyLesson" ADD CONSTRAINT "DailyLesson_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
