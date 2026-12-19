-- CreateTable
CREATE TABLE "DishRating" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DishRating_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DishRating_score_check" CHECK ("score" >= 1 AND "score" <= 5)
);

-- CreateIndex
CREATE UNIQUE INDEX "DishRating_dishId_userId_key" ON "DishRating"("dishId", "userId");

-- CreateIndex
CREATE INDEX "DishRating_familyId_dishId_idx" ON "DishRating"("familyId", "dishId");

-- CreateIndex
CREATE INDEX "DishRating_familyId_userId_idx" ON "DishRating"("familyId", "userId");

-- AddForeignKey
ALTER TABLE "DishRating" ADD CONSTRAINT "DishRating_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishRating" ADD CONSTRAINT "DishRating_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishRating" ADD CONSTRAINT "DishRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
