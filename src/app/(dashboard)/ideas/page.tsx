import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import { normalizeDietaryPreferences } from "@/lib/ai/meal-plan-protein";
import { prisma } from "@/lib/prisma";
import { IdeasClient } from "@/components/ideas/ideas-client";

export const dynamic = "force-dynamic";

export default async function IdeasPage() {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

  const [familyDishCount, family] = await Promise.all([
    prisma.dish.count({
      where: { familyId: session.familyId },
    }),
    prisma.family.findUnique({
      where: { id: session.familyId },
      select: {
        defaultDiets: true,
        defaultServings: true,
        defaultAllowedMeatTypes: true,
      },
    }),
  ]);

  const preferences = normalizeDietaryPreferences(family);

  return (
    <IdeasClient
      familyDishCount={familyDishCount}
      defaultDiets={preferences.defaultDiets}
      defaultServings={preferences.defaultServings}
      defaultAllowedMeatTypes={preferences.defaultAllowedMeatTypes}
    />
  );
}
