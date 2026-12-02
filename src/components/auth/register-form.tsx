"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UtensilsCrossed } from "lucide-react";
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

interface RegisterFormProps {
  requiresAccessCode: boolean;
}

interface RegisterResponse {
  user?: {
    familyId: string | null;
  };
  error?: string;
}

export function RegisterForm({ requiresAccessCode }: RegisterFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [accessOrInviteCode, setAccessOrInviteCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 10) {
      setError("Hasło musi mieć co najmniej 10 znaków.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Podane hasła nie są identyczne.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          accessOrInviteCode: accessOrInviteCode.trim() || undefined,
        }),
      });

      const data = (await response.json()) as RegisterResponse;
      if (!response.ok) {
        setError(data.error ?? "Nie udało się utworzyć konta.");
        return;
      }

      if (data.user?.familyId) {
        router.push("/plan");
      } else {
        router.push("/onboarding");
      }
      router.refresh();
    } catch {
      setError("Błąd połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="w-full max-w-md shadow-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm">
          <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
        </div>
        <CardTitle className="font-display text-2xl font-bold">Załóż konto</CardTitle>
        <CardDescription>Dołącz do Planera Posiłków swojej Rodziny</CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="register-name">Imię</Label>
            <Input
              id="register-name"
              type="text"
              autoComplete="given-name"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Np. Anna"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-email">Adres e-mail</Label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="anna@rodzina.pl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-password">Hasło</Label>
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 10 znaków"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-confirm-password">Powtórz hasło</Label>
            <Input
              id="register-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Wpisz hasło ponownie"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-code">
              {requiresAccessCode
                ? "Kod dostępu serwera lub kod zaproszenia Rodziny"
                : "Kod zaproszenia Rodziny (opcjonalnie)"}
            </Label>
            <Input
              id="register-code"
              type="text"
              required={requiresAccessCode}
              value={accessOrInviteCode}
              onChange={(event) => setAccessOrInviteCode(event.target.value)}
              placeholder={
                requiresAccessCode
                  ? "Wpisz kod od administratora lub od Rodziny"
                  : "Zostaw puste, jeśli zakładasz nową Rodzinę"
              }
            />
            <p className="text-xs text-[var(--muted-foreground)]">
              {requiresAccessCode
                ? "Jeśli dołączasz do istniejącej Rodziny, wpisz jej kod zaproszenia. Jeśli chcesz założyć nową Rodzinę, wpisz kod dostępu serwera."
                : "Wpisz kod zaproszenia, aby od razu dołączyć do istniejącej Rodziny."}
            </p>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Tworzenie konta..." : "Zarejestruj się"}
          </Button>
          <p className="text-center text-sm text-[var(--muted-foreground)]">
            Masz już konto?{" "}
            <Link href="/login" className="font-medium text-[var(--primary)] hover:underline">
              Zaloguj się
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
