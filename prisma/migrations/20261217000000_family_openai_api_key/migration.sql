-- AlterTable
ALTER TABLE "Family"
ADD COLUMN "openAiApiKeyEncrypted" TEXT,
ADD COLUMN "openAiApiKeyLast4" TEXT,
ADD COLUMN "openAiApiKeyUpdatedAt" TIMESTAMP(3);
