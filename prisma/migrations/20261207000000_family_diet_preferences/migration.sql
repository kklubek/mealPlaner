-- CreateEnum
CREATE TYPE "MeatPreferenceScope" AS ENUM ('MAIN_ONLY', 'ALL_SLOTS');

-- CreateEnum
CREATE TYPE "FishPreference" AS ENUM ('NONE', 'OCCASIONAL', 'ANY');

-- AlterTable
ALTER TABLE "Family"
ADD COLUMN "defaultDiets" TEXT[] NOT NULL DEFAULT ARRAY['STANDARD']::TEXT[],
ADD COLUMN "defaultServings" INTEGER NOT NULL DEFAULT 4,
ADD COLUMN "defaultMeatPercent" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN "defaultMeatScope" "MeatPreferenceScope" NOT NULL DEFAULT 'MAIN_ONLY',
ADD COLUMN "defaultFishPreference" "FishPreference" NOT NULL DEFAULT 'OCCASIONAL',
ADD COLUMN "defaultMeatlessOrFishFriday" BOOLEAN NOT NULL DEFAULT false;
