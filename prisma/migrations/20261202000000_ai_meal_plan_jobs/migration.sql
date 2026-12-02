-- CreateEnum
CREATE TYPE "AiJobStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "AiMealPlanJob" (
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

    CONSTRAINT "AiMealPlanJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiMealPlanJob_familyId_createdAt_idx" ON "AiMealPlanJob"("familyId", "createdAt");

-- CreateIndex
CREATE INDEX "AiMealPlanJob_familyId_status_idx" ON "AiMealPlanJob"("familyId", "status");

-- AddForeignKey
ALTER TABLE "AiMealPlanJob" ADD CONSTRAINT "AiMealPlanJob_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;
