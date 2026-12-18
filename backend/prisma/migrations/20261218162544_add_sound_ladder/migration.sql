-- CreateTable
CREATE TABLE "SoundLadder" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "language" "Lang" NOT NULL,
    "sound" TEXT NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SoundLadder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SoundLadder_childId_language_sound_key" ON "SoundLadder"("childId", "language", "sound");

-- AddForeignKey
ALTER TABLE "SoundLadder" ADD CONSTRAINT "SoundLadder_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Child"("id") ON DELETE CASCADE ON UPDATE CASCADE;
