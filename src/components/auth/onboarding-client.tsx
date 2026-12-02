"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Home, KeyRound, LogOut, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface OnboardingClientProps {
  userName: string;
  requiresAccessCode: boolean;
}

export function OnboardingClient({
  userName,
  requiresAccessCode,
}: OnboardingClientProps) {
  const router = useRouter();
  const [familyName, setFamilyName] = React.useState("");
  const [accessCode, setAccessCode] = React.useState("");
  const [inviteCode, setInviteCode] = React.useState("");
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [joinError, setJoinError] = React.useState<string | null>(null);
  const [isCreating, setIsCreating] = React.useState(false);
  const [isJoining, setIsJoining] = React.useState(false);

  async function handleCreateFamily(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setIsCreating(true);

    try {
      const response = await fetch("/api/family/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: familyName,
          accessCode: accessCode.trim() || undefined,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setCreateError(data.error ?? "Nie udało się utworzyć Rodziny.");
        return;
      }

      router.push("/plan");
      router.refresh();
    } catch {
      setCreateError("Błąd połączenia z serwerem.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleJoinFamily(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);
    setIsJoining(true);

    try {
      const response = await fetch("/api/family/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setJoinError(data.error ?? "Nie udało się dołączyć do Rodziny.");
        return;
      }

      router.push("/plan");
      router.refresh();
    } catch {
      setJoinError("Błąd połączenia z serwerem.");
    } finally {
      setIsJoining(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--foreground)] sm:text-3xl">
            Witaj, {userName}!
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Aby korzystać ze wspólnych potraw, kalendarza i listy zakupów, utwórz nową Rodzinę
            lub dołącz do istniejącej.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Wyloguj się
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--primary)] ring-1 ring-emerald-200/70">
              <Home className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="font-display text-xl">Utwórz nową Rodzinę</CardTitle>
            <CardDescription>
              Zostaniesz właścicielem Rodziny i otrzymasz kod zaproszenia dla domowników.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleCreateFamily} className="flex flex-1 flex-col justify-between">
            <CardContent className="space-y-4">
              {createError ? (
                <Alert variant="destructive">
                  <AlertDescription>{createError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="create-family-name">Nazwa Rodziny</Label>
                <Input
                  id="create-family-name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  placeholder="Np. Rodzina Kowalskich"
                />
              </div>

              {requiresAccessCode ? (
                <div className="space-y-1.5">
                  <Label htmlFor="create-access-code">Kod dostępu serwera</Label>
                  <Input
                    id="create-access-code"
                    required
                    value={accessCode}
                    onChange={(event) => setAccessCode(event.target.value)}
                    placeholder="Kod od administratora serwera"
                  />
                </div>
              ) : null}
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full" disabled={isCreating}>
                {isCreating ? "Tworzenie..." : "Utwórz Rodzinę"}
              </Button>
            </CardFooter>
          </form>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="font-display text-xl">Dołącz do Rodziny</CardTitle>
            <CardDescription>
              Wpisz kod zaproszenia otrzymany od osoby, która założyła Waszą Rodzinę.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleJoinFamily} className="flex flex-1 flex-col justify-between">
            <CardContent className="space-y-4">
              {joinError ? (
                <Alert variant="destructive">
                  <AlertDescription>{joinError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="join-invite-code">Kod zaproszenia</Label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted-foreground)]"
                    aria-hidden="true"
                  />
                  <Input
                    id="join-invite-code"
                    required
                    minLength={4}
                    maxLength={64}
                    className="pl-9 uppercase"
                    value={inviteCode}
                    onChange={(event) => setInviteCode(event.target.value)}
                    placeholder="Np. A1B2C3D4E5F67890"
                  />
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" variant="secondary" className="w-full" disabled={isJoining}>
                {isJoining ? "Dołączanie..." : "Dołącz do Rodziny"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
