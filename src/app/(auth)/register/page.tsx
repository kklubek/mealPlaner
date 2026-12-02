import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isRegistrationAccessCodeRequired } from "@/lib/env";
import { RegisterForm } from "@/components/auth/register-form";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await getSession();
  if (session) {
    redirect(session.familyId ? "/plan" : "/onboarding");
  }

  const requiresAccessCode = isRegistrationAccessCodeRequired();

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <RegisterForm requiresAccessCode={requiresAccessCode} />
    </main>
  );
}
