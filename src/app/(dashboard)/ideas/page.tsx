import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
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

  const familyDishCount = await prisma.dish.count({
    where: { familyId: session.familyId },
  });

  return <IdeasClient familyDishCount={familyDishCount} />;
}
