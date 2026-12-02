import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isRegistrationAccessCodeRequired } from "@/lib/env";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await getSession();
  if (session) {
    redirect(session.familyId ? "/plan" : "/onboarding");
  }

  const requiresAccessCode = isRegistrationAccessCodeRequired();

  return (
    <AuthShell>
      <RegisterForm requiresAccessCode={requiresAccessCode} />
    </AuthShell>
  );
}
