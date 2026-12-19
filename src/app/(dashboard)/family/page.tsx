import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import { buildFamilyAiKeySummary } from "@/lib/ai/client";
import { normalizeDietaryPreferences } from "@/lib/ai/meal-plan-protein";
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
      openAiApiKeyEncrypted: true,
      openAiApiKeyLast4: true,
      openAiApiKeyUpdatedAt: true,
      defaultDiets: true,
      defaultServings: true,
      defaultMeatPercent: true,
      defaultMeatScope: true,
      defaultFishPreference: true,
      defaultMeatlessOrFishFriday: true,
      defaultAllowedMeatTypes: true,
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
  const aiKey = buildFamilyAiKeySummary({
    hasEncryptedCustomKey: Boolean(family.openAiApiKeyEncrypted),
    customKeyLast4: family.openAiApiKeyLast4,
    customKeyUpdatedAt: family.openAiApiKeyUpdatedAt,
    isOwner: session.role === "OWNER",
  });
  const initialData: FamilySettingsInitialData = {
    family: {
      id: family.id,
      name: family.name,
      inviteCode: session.role === "OWNER" ? family.inviteCode : null,
      aiModel: family.aiModel,
      defaultAiModel,
      effectiveAiModel: family.aiModel || defaultAiModel || null,
      aiKey,
      preferences: normalizeDietaryPreferences(family),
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
