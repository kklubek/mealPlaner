import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect(session.familyId ? "/plan" : "/onboarding");
  }

  return (
    <AuthShell>
      <LoginForm />
    </AuthShell>
  );
}
