-- AlterTable
ALTER TABLE "MealPlanEntry" ALTER COLUMN "dishId" DROP NOT NULL;
ALTER TABLE "MealPlanEntry" ADD COLUMN "customTitle" TEXT;
