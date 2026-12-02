import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isRegistrationAccessCodeRequired } from "@/lib/env";
import { OnboardingClient } from "@/components/auth/onboarding-client";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.familyId) {
    redirect("/plan");
  }

  const requiresAccessCode = isRegistrationAccessCodeRequired();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,_#ecfdf5_0%,_#faf8f4_55%,_#f4efe6_100%)] px-4 py-10">
      <OnboardingClient
        userName={session.name}
        requiresAccessCode={requiresAccessCode}
      />
    </main>
  );
}
