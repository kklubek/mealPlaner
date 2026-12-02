import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

interface DashboardLayoutProps {
  children: ReactNode;
}

export default async function DashboardLayout({ children }: DashboardLayoutProps) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!session.familyId) {
    redirect("/onboarding");
  }

  const family = await prisma.family.findUnique({
    where: { id: session.familyId },
    select: { name: true },
  });

  if (!family) {
    redirect("/onboarding");
  }

  return (
    <AppShell familyName={family.name} userName={session.name}>
      {children}
    </AppShell>
  );
}
