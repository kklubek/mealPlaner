-- CreateTable
CREATE TABLE "AiIdeasJob" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "createdById" TEXT,
    "status" "AiJobStatus" NOT NULL DEFAULT 'PENDING',
    "model" TEXT,
    "resultJson" JSONB,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AiIdeasJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiIdeasJob_familyId_createdAt_idx" ON "AiIdeasJob"("familyId", "createdAt");

-- CreateIndex
CREATE INDEX "AiIdeasJob_familyId_status_idx" ON "AiIdeasJob"("familyId", "status");

-- AddForeignKey
ALTER TABLE "AiIdeasJob" ADD CONSTRAINT "AiIdeasJob_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;
