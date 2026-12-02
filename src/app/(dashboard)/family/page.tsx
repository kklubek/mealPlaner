import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import { getDefaultOpenAiModel } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import {
  FamilySettingsClient,
  type FamilySettingsInitialData,
} from "@/components/family/family-settings-client";

export const dynamic = "force-dynamic";

export default async function FamilyPage() {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

  const family = await prisma.family.findUnique({
    where: { id: session.familyId },
    select: {
      id: true,
      name: true,
      inviteCode: true,
      aiModel: true,
      members: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      },
    },
  });

  if (!family) {
    redirect("/onboarding");
  }

  const defaultAiModel = getDefaultOpenAiModel();
  const initialData: FamilySettingsInitialData = {
    family: {
      id: family.id,
      name: family.name,
      inviteCode: session.role === "OWNER" ? family.inviteCode : null,
      aiModel: family.aiModel,
      defaultAiModel,
      effectiveAiModel: family.aiModel || defaultAiModel || null,
      members: family.members.map((member) => ({
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        createdAt: member.createdAt.toISOString(),
      })),
    },
    currentUser: {
      id: session.userId,
      name: session.name,
      email: session.email,
      role: session.role,
    },
  };

  return <FamilySettingsClient initialData={initialData} />;
}
