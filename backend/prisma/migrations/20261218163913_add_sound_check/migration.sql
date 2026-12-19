-- CreateTable
CREATE TABLE "SoundCheck" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "language" "Lang" NOT NULL,
    "results" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SoundCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SoundCheck_childId_language_createdAt_idx" ON "SoundCheck"("childId", "language", "createdAt");

-- AddForeignKey
ALTER TABLE "SoundCheck" ADD CONSTRAINT "SoundCheck_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
