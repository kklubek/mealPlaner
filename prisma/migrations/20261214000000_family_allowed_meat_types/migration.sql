-- AlterTable
ALTER TABLE "Family"
ADD COLUMN "defaultAllowedMeatTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
