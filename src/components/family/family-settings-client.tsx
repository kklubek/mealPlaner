"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FamilyRole } from "@prisma/client";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  LogOut,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
} from "lucide-react";
import {
  computeProteinGuidance,
  formatProteinPreviewSummary,
  isVegetarianOrVeganDiets,
  normalizeDietaryPreferences,
  type DietValue,
  type FamilyDietaryPreferences,
  type FishPreference,
  type MeatScope,
  type MeatType,
} from "@/lib/ai/meal-plan-protein";
import { MeatTypesSelector } from "@/components/shared/meat-types-selector";
import { APP_VERSION } from "@/lib/changelog";
import {
  DIET_OPTIONS,
  FAMILY_ROLE_LABELS,
  FISH_PREFERENCE_OPTIONS,
  MEAT_PERCENT_PRESETS,
  MEAT_SCOPE_OPTIONS,
} from "@/lib/labels";
import { getUserInitials } from "@/lib/ui-theme";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";

export interface FamilyMemberDto {
  id: string;
  name: string;
  email: string;
  role: FamilyRole | null;
  createdAt: string;
}

export type FamilyAiKeySourceDto = "family" | "server" | "none";

export interface FamilyAiKeySummaryDto {
  source: FamilyAiKeySourceDto;
  hasCustomKey: boolean;
  hasServerKey: boolean;
  customKeyLast4: string | null;
  customKeyUpdatedAt: string | null;
}

export interface FamilySettingsInitialData {
  family: {
    id: string;
    name: string;
    inviteCode: string | null;
    aiModel: string | null;
    defaultAiModel: string | null;
    effectiveAiModel: string | null;
    aiKey: FamilyAiKeySummaryDto;
    preferences: FamilyDietaryPreferences;
    members: FamilyMemberDto[];
  };
  currentUser: {
    id: string;
    name: string;
    email: string;
    role: FamilyRole;
  };
}

interface OpenAiModelOption {
  id: string;
  created: number;
  ownedBy: string;
}

export function FamilySettingsClient({
  initialData,
}: {
  initialData: FamilySettingsInitialData;
}) {
  const router = useRouter();
  const isOwner = initialData.currentUser.role === "OWNER";

  const [familyName, setFamilyName] = React.useState(initialData.family.name);
  const [inviteCode, setInviteCode] = React.useState(initialData.family.inviteCode);
  const [members, setMembers] = React.useState(initialData.family.members);
  const [savedAiModel, setSavedAiModel] = React.useState(initialData.family.aiModel ?? "");
  const [effectiveAiModel, setEffectiveAiModel] = React.useState(
    initialData.family.effectiveAiModel,
  );
  const [aiKey, setAiKey] = React.useState<FamilyAiKeySummaryDto>(initialData.family.aiKey);
  const [newApiKey, setNewApiKey] = React.useState("");
  const [showApiKey, setShowApiKey] = React.useState(false);

  const [availableModels, setAvailableModels] = React.useState<OpenAiModelOption[]>([]);
  const [selectedListModel, setSelectedListModel] = React.useState(
    initialData.family.aiModel ?? "",
  );
  const [customModelId, setCustomModelId] = React.useState(initialData.family.aiModel ?? "");

  const [copiedCode, setCopiedCode] = React.useState(false);
  const [rotateDialogOpen, setRotateDialogOpen] = React.useState(false);
  const [resetAiKeyDialogOpen, setResetAiKeyDialogOpen] = React.useState(false);

  const [familyStatus, setFamilyStatus] = React.useState<{
    type: "success" | "destructive";
    message: string;
  } | null>(null);
  const [aiStatus, setAiStatus] = React.useState<{
    type: "success" | "destructive";
    message: string;
  } | null>(null);
  const [aiKeyStatus, setAiKeyStatus] = React.useState<{
    type: "success" | "destructive";
    message: string;
  } | null>(null);

  const [isSavingName, setIsSavingName] = React.useState(false);
  const [isRotatingCode, setIsRotatingCode] = React.useState(false);
  const [isLoadingModels, setIsLoadingModels] = React.useState(false);
  const [isSavingAi, setIsSavingAi] = React.useState(false);
  const [isSavingAiKey, setIsSavingAiKey] = React.useState(false);
  const [isDeletingAiKey, setIsDeletingAiKey] = React.useState(false);
  const [isTestingAi, setIsTestingAi] = React.useState(false);
  const [removingUserId, setRemovingUserId] = React.useState<string | null>(null);

  const [prefDiets, setPrefDiets] = React.useState<DietValue[]>(
    initialData.family.preferences.defaultDiets,
  );
  const [prefServings, setPrefServings] = React.useState(
    String(initialData.family.preferences.defaultServings),
  );
  const [prefMeatPercent, setPrefMeatPercent] = React.useState(
    initialData.family.preferences.defaultMeatPercent,
  );
  const [prefMeatScope, setPrefMeatScope] = React.useState<MeatScope>(
    initialData.family.preferences.defaultMeatScope,
  );
  const [prefFishPreference, setPrefFishPreference] = React.useState<FishPreference>(
    initialData.family.preferences.defaultFishPreference,
  );
  const [prefMeatlessFriday, setPrefMeatlessFriday] = React.useState(
    initialData.family.preferences.defaultMeatlessOrFishFriday,
  );
  const [prefAllowedMeatTypes, setPrefAllowedMeatTypes] = React.useState<
    MeatType[]
  >(initialData.family.preferences.defaultAllowedMeatTypes);
  const [isSavingPreferences, setIsSavingPreferences] = React.useState(false);
  const [preferencesStatus, setPreferencesStatus] = React.useState<{
    type: "success" | "destructive";
    message: string;
  } | null>(null);

  const isPrefStrictVege = isVegetarianOrVeganDiets(prefDiets);

  const prefPreviewSummary = React.useMemo(() => {
    const previewDates = [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ];
    const guidance = computeProteinGuidance({
      targetDates: previewDates,
      slots: ["SOUP", "MAIN"],
      meatPercent: prefMeatPercent,
      meatScope: prefMeatScope,
      fishPreference: prefFishPreference,
      diets: prefDiets,
      meatlessOrFishFriday: prefMeatlessFriday,
      allowedMeatTypes: prefAllowedMeatTypes,
    });
    return formatProteinPreviewSummary(guidance);
  }, [
    prefMeatPercent,
    prefMeatScope,
    prefFishPreference,
    prefDiets,
    prefMeatlessFriday,
    prefAllowedMeatTypes,
  ]);

  async function handleCopyInviteCode() {
    if (!inviteCode) {
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setFamilyStatus({
        type: "destructive",
        message: "Nie udało się skopiować kodu do schowka.",
      });
    }
  }

  async function handleSaveFamilyName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFamilyStatus(null);
    setIsSavingName(true);

    try {
      const response = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: familyName }),
      });
      const data = (await response.json()) as {
        family?: { name: string };
        error?: string;
      };
      if (!response.ok) {
        setFamilyStatus({
          type: "destructive",
          message: data.error ?? "Nie udało się zapisać nazwy Rodziny.",
        });
        return;
      }

      if (data.family) {
        setFamilyName(data.family.name);
      }
      setFamilyStatus({
        type: "success",
        message: "Nazwa Rodziny została zaktualizowana.",
      });
      router.refresh();
    } catch {
      setFamilyStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem.",
      });
    } finally {
      setIsSavingName(false);
    }
  }

  async function handleRotateInviteCode() {
    setFamilyStatus(null);
    setIsRotatingCode(true);

    try {
      const response = await fetch("/api/family/invite/rotate", {
        method: "POST",
      });
      const data = (await response.json()) as { inviteCode?: string; error?: string };
      if (!response.ok || !data.inviteCode) {
        setFamilyStatus({
          type: "destructive",
          message: data.error ?? "Nie udało się wygenerować nowego kodu zaproszenia.",
        });
        return;
      }

      setInviteCode(data.inviteCode);
      setRotateDialogOpen(false);
      setFamilyStatus({
        type: "success",
        message: "Wygenerowano nowy kod zaproszenia. Poprzedni kod jest już nieaktywny.",
      });
    } catch {
      setFamilyStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem.",
      });
    } finally {
      setIsRotatingCode(false);
    }
  }

  async function handleRemoveOrLeave(memberId: string, isSelf: boolean) {
    setFamilyStatus(null);
    setRemovingUserId(memberId);

    try {
      const response = await fetch(`/api/family/members/${encodeURIComponent(memberId)}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFamilyStatus({
          type: "destructive",
          message: data.error ?? "Operacja nie powiodła się.",
        });
        return;
      }

      if (isSelf) {
        router.push("/onboarding");
        router.refresh();
        return;
      }

      setMembers((prev) => prev.filter((item) => item.id !== memberId));
      setFamilyStatus({
        type: "success",
        message: "Członek został usunięty z Rodziny.",
      });
    } catch {
      setFamilyStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem.",
      });
    } finally {
      setRemovingUserId(null);
    }
  }

  async function handleFetchModels() {
    setAiStatus(null);
    setIsLoadingModels(true);

    try {
      const response = await fetch("/api/ai/models");
      const data = (await response.json()) as {
        models?: OpenAiModelOption[];
        error?: string;
      };
      if (!response.ok || !data.models) {
        setAiStatus({
          type: "destructive",
          message: data.error ?? "Nie udało się pobrać modeli z OpenAI.",
        });
        return;
      }

      setAvailableModels(data.models);
      setAiStatus({
        type: "success",
        message: `Pobrano ${data.models.length} dostępnych modeli tekstowych z OpenAI.`,
      });
    } catch {
      setAiStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem podczas pobierania modeli.",
      });
    } finally {
      setIsLoadingModels(false);
    }
  }

  function resolveCandidateModelInput(): string {
    const custom = customModelId.trim();
    if (custom.length > 0) {
      return custom;
    }
    return selectedListModel.trim();
  }

  async function handleSaveAiModel() {
    setAiStatus(null);
    setIsSavingAi(true);

    const candidate = resolveCandidateModelInput();

    try {
      const response = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiModel: candidate === "" ? null : candidate }),
      });
      const data = (await response.json()) as {
        family?: {
          aiModel: string | null;
          effectiveAiModel: string | null;
        };
        error?: string;
      };
      if (!response.ok || !data.family) {
        setAiStatus({
          type: "destructive",
          message: data.error ?? "Nie udało się zapisać ustawień modelu AI.",
        });
        return;
      }

      setSavedAiModel(data.family.aiModel ?? "");
      setEffectiveAiModel(data.family.effectiveAiModel);
      setAiStatus({
        type: "success",
        message: data.family.aiModel
          ? `Zapisano model AI Rodziny: ${data.family.aiModel}.`
          : "Wyczyszczono własny model — używany będzie domyślny model serwera.",
      });
    } catch {
      setAiStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem.",
      });
    } finally {
      setIsSavingAi(false);
    }
  }

  async function handleTestAiConnection() {
    setAiStatus(null);
    setIsTestingAi(true);

    const candidate = resolveCandidateModelInput();

    try {
      const response = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(candidate ? { model: candidate } : {}),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        model?: string;
        keySource?: "family" | "server";
        latencyMs?: number;
        message?: string;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setAiStatus({
          type: "destructive",
          message: data.error ?? "Test połączenia z AI nie powiódł się.",
        });
        return;
      }

      const keyLabel =
        data.keySource === "family"
          ? "własny klucz Rodziny"
          : data.keySource === "server"
            ? "domyślny klucz serwera"
            : null;

      setAiStatus({
        type: "success",
        message: `${data.message ?? "Połączenie działa."} Model: ${data.model} (${data.latencyMs} ms)${keyLabel ? ` · ${keyLabel}` : ""}.`,
      });
    } catch {
      setAiStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem podczas testu AI.",
      });
    } finally {
      setIsTestingAi(false);
    }
  }

  async function handleSaveFamilyAiKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAiKeyStatus(null);
    const trimmed = newApiKey.trim();
    if (!trimmed) {
      setAiKeyStatus({
        type: "destructive",
        message: "Podaj klucz API OpenAI.",
      });
      return;
    }

    setIsSavingAiKey(true);
    try {
      const response = await fetch("/api/family/ai-key", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: trimmed }),
      });
      const data = (await response.json().catch(() => null)) as {
        aiKey?: FamilyAiKeySummaryDto;
        error?: string;
      } | null;

      if (!response.ok || !data?.aiKey) {
        setAiKeyStatus({
          type: "destructive",
          message: data?.error ?? "Nie udało się zapisać klucza API OpenAI Rodziny.",
        });
        return;
      }

      setAiKey(data.aiKey);
      setNewApiKey("");
      setShowApiKey(false);
      setAvailableModels([]);
      setAiKeyStatus({
        type: "success",
        message: "Zapisano zaszyfrowany klucz API OpenAI Rodziny.",
      });
      router.refresh();
    } catch {
      setAiKeyStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem podczas zapisywania klucza.",
      });
    } finally {
      setIsSavingAiKey(false);
    }
  }

  async function handleResetFamilyAiKey() {
    setAiKeyStatus(null);
    setIsDeletingAiKey(true);

    try {
      const response = await fetch("/api/family/ai-key", {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as {
        aiKey?: FamilyAiKeySummaryDto;
        error?: string;
      } | null;

      if (!response.ok || !data?.aiKey) {
        setAiKeyStatus({
          type: "destructive",
          message: data?.error ?? "Nie udało się usunąć własnego klucza Rodziny.",
        });
        return;
      }

      setAiKey(data.aiKey);
      setNewApiKey("");
      setShowApiKey(false);
      setAvailableModels([]);
      setResetAiKeyDialogOpen(false);
      setAiKeyStatus({
        type: "success",
        message: data.aiKey.hasServerKey
          ? "Usunięto własny klucz Rodziny — przywrócono domyślny klucz serwera."
          : "Usunięto własny klucz API OpenAI Rodziny.",
      });
      router.refresh();
    } catch {
      setAiKeyStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem podczas usuwania klucza.",
      });
    } finally {
      setIsDeletingAiKey(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function togglePrefDiet(value: DietValue) {
    setPrefDiets((prev) => {
      if (value === "STANDARD") {
        return ["STANDARD"];
      }
      const withoutStandard = prev.filter((item) => item !== "STANDARD");
      const next: DietValue[] = withoutStandard.includes(value)
        ? withoutStandard.filter((item) => item !== value)
        : [...withoutStandard, value];
      const finalDiets: DietValue[] = next.length === 0 ? ["STANDARD"] : next;
      if (isVegetarianOrVeganDiets(finalDiets)) {
        setPrefMeatPercent(0);
        setPrefFishPreference("NONE");
        setPrefMeatlessFriday(false);
      }
      return finalDiets;
    });
  }

  async function handleSavePreferences(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPreferencesStatus(null);
    setIsSavingPreferences(true);

    const parsedServings = Number.parseInt(prefServings, 10);
    const normalizedPayload = normalizeDietaryPreferences({
      defaultDiets: prefDiets,
      defaultServings: Number.isFinite(parsedServings) ? parsedServings : 4,
      defaultMeatPercent: prefMeatPercent,
      defaultMeatScope: prefMeatScope,
      defaultFishPreference: prefFishPreference,
      defaultMeatlessOrFishFriday: prefMeatlessFriday,
      defaultAllowedMeatTypes: prefAllowedMeatTypes,
    });

    try {
      const response = await fetch("/api/family/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizedPayload),
      });
      const data = (await response.json().catch(() => null)) as {
        preferences?: FamilyDietaryPreferences;
        error?: string;
      } | null;

      if (!response.ok || !data?.preferences) {
        setPreferencesStatus({
          type: "destructive",
          message:
            data?.error ??
            "Nie udało się zapisać preferencji żywieniowych Rodziny.",
        });
        return;
      }

      setPrefDiets(data.preferences.defaultDiets);
      setPrefServings(String(data.preferences.defaultServings));
      setPrefMeatPercent(data.preferences.defaultMeatPercent);
      setPrefMeatScope(data.preferences.defaultMeatScope);
      setPrefFishPreference(data.preferences.defaultFishPreference);
      setPrefMeatlessFriday(data.preferences.defaultMeatlessOrFishFriday);
      setPrefAllowedMeatTypes(data.preferences.defaultAllowedMeatTypes);

      setPreferencesStatus({
        type: "success",
        message:
          "Zapisano domyślne preferencje żywieniowe Rodziny. Auto-Planer i Generator Pomysłów będą z nich korzystać przy starcie.",
      });
      router.refresh();
    } catch {
      setPreferencesStatus({
        type: "destructive",
        message: "Błąd połączenia z serwerem podczas zapisywania preferencji.",
      });
    } finally {
      setIsSavingPreferences(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
          Rodzina i Ustawienia AI
        </h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Zarządzaj domownikami, kodem zaproszenia oraz modelem AI używanym przez Waszą Rodzinę.
        </p>
      </div>

      {/* Sekcja Rodziny */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--primary)] ring-1 ring-emerald-200/70">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="font-display text-xl">Informacje o Rodzinie</CardTitle>
              <CardDescription>
                Wspólna przestrzeń do planowania posiłków, przechowywania przepisów i listy zakupów.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {familyStatus ? (
            <Alert variant={familyStatus.type}>
              <AlertDescription>{familyStatus.message}</AlertDescription>
            </Alert>
          ) : null}

          {isOwner ? (
            <form onSubmit={handleSaveFamilyName} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="family-name-input">Nazwa Rodziny</Label>
                <Input
                  id="family-name-input"
                  required
                  minLength={2}
                  maxLength={80}
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                />
              </div>
              <Button type="submit" disabled={isSavingName}>
                {isSavingName ? "Zapisywanie..." : "Zapisz nazwę"}
              </Button>
            </form>
          ) : (
            <div>
              <p className="text-xs font-medium text-[var(--muted-foreground)]">Nazwa Rodziny</p>
              <p className="text-base font-semibold text-[var(--foreground)]">{familyName}</p>
            </div>
          )}

          {isOwner && inviteCode ? (
            <div className="space-y-2 rounded-2xl border border-emerald-200/70 bg-[var(--accent)]/40 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[var(--foreground)]">
                    Kod zaproszenia dla domowników
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Przekaż ten kod bliskim, aby dołączyli podczas rejestracji lub w kroku
                    onboardingu.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2 font-mono text-base font-bold tracking-widest text-[var(--foreground)] shadow-2xs">
                    {inviteCode}
                  </code>
                  <Button variant="outline" size="sm" onClick={handleCopyInviteCode}>
                    {copiedCode ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                        Skopiowano
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        Kopiuj
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setRotateDialogOpen(true)}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Zmień kod
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Lista członków */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Członkowie Rodziny ({members.length})
            </h3>
            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)]">
              {members.map((member) => {
                const isSelf = member.id === initialData.currentUser.id;
                const roleLabel = member.role ? FAMILY_ROLE_LABELS[member.role] : "Członek";
                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200/80"
                      >
                        {getUserInitials(member.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--foreground)]">
                            {member.name}
                          </span>
                          <Badge variant={member.role === "OWNER" ? "default" : "secondary"}>
                            {roleLabel}
                          </Badge>
                          {isSelf ? <Badge variant="outline">Ty</Badge> : null}
                        </div>
                        <p className="truncate text-xs text-[var(--muted-foreground)]">
                          {member.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOwner && !isSelf ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={removingUserId === member.id}
                          onClick={() => handleRemoveOrLeave(member.id, false)}
                        >
                          <UserMinus className="h-4 w-4" aria-hidden="true" />
                          Usuń
                        </Button>
                      ) : null}
                      {isSelf && (!isOwner || members.length === 1) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={removingUserId === member.id}
                          onClick={() => handleRemoveOrLeave(member.id, true)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          {isOwner ? "Usuń Rodzinę" : "Opuść Rodzinę"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sekcja Preferencje żywieniowe Rodziny */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70">
              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="font-display text-xl">
                Preferencje żywieniowe Rodziny
              </CardTitle>
              <CardDescription>
                Domyślne ustawienia diet, udziału mięsa, ryb i porcji ładowane automatycznie w
                Auto-Planerze oraz Generatorze Pomysłów AI.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePreferences} className="space-y-5">
            {preferencesStatus ? (
              <Alert variant={preferencesStatus.type}>
                <AlertDescription>{preferencesStatus.message}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="family-pref-servings">Domyślna liczba porcji</Label>
                <Input
                  id="family-pref-servings"
                  type="number"
                  min={1}
                  max={30}
                  required
                  disabled={isSavingPreferences}
                  value={prefServings}
                  onChange={(event) => setPrefServings(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Domyślne diety / ograniczenia</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DIET_OPTIONS.map((diet) => {
                    const active = prefDiets.includes(diet.value);
                    return (
                      <button
                        key={diet.value}
                        type="button"
                        disabled={isSavingPreferences}
                        onClick={() => togglePrefDiet(diet.value)}
                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          active
                            ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                            : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
                        }`}
                      >
                        {diet.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--secondary)]/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label htmlFor="family-pref-meat-slider" className="text-sm font-semibold">
                    Domyślny udział mięsa w planie
                  </Label>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Ustal, jaka część posiłków ma zawierać mięso (0% dla wegetarian, 100% dla
                    mięsożerców).
                  </p>
                </div>
                <Badge variant="outline" className="font-mono text-sm font-bold">
                  {isPrefStrictVege ? 0 : prefMeatPercent}%
                </Badge>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {MEAT_PERCENT_PRESETS.map((preset) => {
                  const active = (isPrefStrictVege ? 0 : prefMeatPercent) === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      disabled={isSavingPreferences || isPrefStrictVege}
                      onClick={() => setPrefMeatPercent(preset.value)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                        active
                          ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                          : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)]"
                      }`}
                    >
                      {preset.value}% · {preset.label}
                    </button>
                  );
                })}
              </div>

              <input
                id="family-pref-meat-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={isSavingPreferences || isPrefStrictVege}
                value={isPrefStrictVege ? 0 : prefMeatPercent}
                onChange={(event) =>
                  setPrefMeatPercent(Number.parseInt(event.target.value, 10) || 0)
                }
                className="h-2 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-55"
              />

              <p className="text-xs font-medium text-[var(--foreground)]">
                Podgląd dla 7 dni: <span className="font-normal text-[var(--muted-foreground)]">{prefPreviewSummary}</span>
              </p>

              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Zakres udziału mięsa</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MEAT_SCOPE_OPTIONS.map((option) => {
                      const active = prefMeatScope === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={isSavingPreferences}
                          onClick={() => setPrefMeatScope(option.value)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                            active
                              ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                              : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Preferencja ryb (w dniach bezmięsnych)</Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FISH_PREFERENCE_OPTIONS.map((option) => {
                      const effectiveFish = isPrefStrictVege ? "NONE" : prefFishPreference;
                      const active = effectiveFish === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={isSavingPreferences || isPrefStrictVege}
                          onClick={() => setPrefFishPreference(option.value)}
                          className={`cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                            active
                              ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                              : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)]"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <MeatTypesSelector
                  value={prefAllowedMeatTypes}
                  onChange={setPrefAllowedMeatTypes}
                  disabled={
                    isSavingPreferences ||
                    isPrefStrictVege ||
                    prefMeatPercent === 0
                  }
                  disabledReason={
                    isPrefStrictVege
                      ? "Wybór mięs nieaktywny przy diecie wegetariańskiej lub wegańskiej (zapisane preferencje pozostają zachowane)."
                      : prefMeatPercent === 0
                        ? "Wybór mięs nieaktywny przy udziale mięsa 0% (zapisane preferencje pozostają zachowane)."
                        : undefined
                  }
                />
              </div>

              {isPrefStrictVege ? (
                <p className="text-xs text-emerald-800">
                  Aktywna dieta wegetariańska lub wegańska blokuje mięso i ryby (0%) oraz wyłącza
                  regułę piątkową.
                </p>
              ) : (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <Label htmlFor="family-pref-friday" className="text-xs sm:text-sm">
                    Domyślnie piątek bezmięsny / rybny
                  </Label>
                  <Switch
                    id="family-pref-friday"
                    disabled={isSavingPreferences}
                    checked={prefMeatlessFriday}
                    onCheckedChange={setPrefMeatlessFriday}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={isSavingPreferences}>
                {isSavingPreferences ? "Zapisywanie..." : "Zapisz preferencje żywieniowe"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Sekcja Ustawienia AI */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 text-[var(--primary)] ring-1 ring-emerald-200/70">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="font-display text-xl">Ustawienia AI</CardTitle>
              <CardDescription>
                Klucz API OpenAI oraz dynamiczny wybór modelu (Responses API) używanego do
                przepisów, pomysłów i automatycznego planera tygodnia.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {aiStatus ? (
            <Alert variant={aiStatus.type}>
              <AlertDescription>{aiStatus.message}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/50 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--muted-foreground)]">Aktywny model Rodziny:</span>
              {effectiveAiModel ? (
                <>
                  <code className="rounded bg-[var(--card)] px-2 py-0.5 font-mono font-semibold text-[var(--foreground)]">
                    {effectiveAiModel}
                  </code>
                  <Badge variant={savedAiModel ? "success" : "secondary"}>
                    {savedAiModel ? "Ustawienie Rodziny" : "Domyślny serwera"}
                  </Badge>
                </>
              ) : (
                <Badge variant="warning">Nie skonfigurowano modelu</Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--muted-foreground)]">Klucz API OpenAI:</span>
              {aiKey.source === "family" ? (
                <>
                  <Badge variant="success">Własny klucz Rodziny</Badge>
                  {isOwner && aiKey.customKeyLast4 ? (
                    <code className="rounded bg-[var(--card)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--foreground)]">
                      sk-••••{aiKey.customKeyLast4}
                    </code>
                  ) : null}
                </>
              ) : aiKey.source === "server" ? (
                <Badge variant="secondary">Domyślny klucz serwera</Badge>
              ) : (
                <Badge variant="warning">Nie skonfigurowano klucza</Badge>
              )}
            </div>
          </div>

          {isOwner ? (
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--secondary)]/30 p-4">
                <div className="flex items-start gap-2.5">
                  <KeyRound
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      Klucz API OpenAI Rodziny
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Domyślnie wszystkie Rodziny korzystają z ukrytego klucza serwerowego (nigdy
                      nie jest on prezentowany w aplikacji). Jako właściciel możesz zapisać własny
                      klucz OpenAI (szyfrowany AES-256-GCM) lub w każdej chwili wrócić do klucza
                      serwerowego.
                    </p>
                  </div>
                </div>

                {aiKeyStatus ? (
                  <Alert variant={aiKeyStatus.type}>
                    <AlertDescription>{aiKeyStatus.message}</AlertDescription>
                  </Alert>
                ) : null}

                <form
                  onSubmit={handleSaveFamilyAiKey}
                  className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="family-openai-api-key">
                      {aiKey.hasCustomKey
                        ? "Nowy własny klucz OpenAI (zastąpi obecny)"
                        : "Własny klucz API OpenAI"}
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="family-openai-api-key"
                        type={showApiKey ? "text" : "password"}
                        autoComplete="off"
                        spellCheck={false}
                        disabled={isSavingAiKey || isDeletingAiKey}
                        value={newApiKey}
                        onChange={(event) => setNewApiKey(event.target.value)}
                        placeholder="sk-proj-..."
                        className="font-mono text-xs sm:text-sm"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={isSavingAiKey || isDeletingAiKey}
                        onClick={() => setShowApiKey((prev) => !prev)}
                        aria-label={showApiKey ? "Ukryj klucz" : "Pokaż klucz"}
                      >
                        {showApiKey ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={isSavingAiKey || isDeletingAiKey}>
                      {isSavingAiKey
                        ? "Zapisywanie..."
                        : aiKey.hasCustomKey
                          ? "Podmień klucz"
                          : "Zapisz własny klucz"}
                    </Button>
                    {aiKey.hasCustomKey ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSavingAiKey || isDeletingAiKey}
                        onClick={() => setResetAiKeyDialogOpen(true)}
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        {aiKey.hasServerKey ? "Przywróć klucz serwera" : "Usuń własny klucz"}
                      </Button>
                    ) : null}
                  </div>
                </form>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isLoadingModels}
                  onClick={handleFetchModels}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isLoadingModels ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  {isLoadingModels
                    ? "Pobieranie modeli..."
                    : "Pobierz dostępne modele z OpenAI"}
                </Button>
              </div>

              {availableModels.length > 0 ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ai-model-select">Lista pobranych modeli (od najnowszych)</Label>
                  <Select
                    id="ai-model-select"
                    value={selectedListModel}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setSelectedListModel(nextValue);
                      setCustomModelId(nextValue);
                    }}
                  >
                    <option value="">-- Wybierz model z listy --</option>
                    {availableModels.map((model) => {
                      const createdDate = new Date(model.created * 1000).toLocaleDateString(
                        "pl-PL",
                      );
                      return (
                        <option key={model.id} value={model.id}>
                          {model.id} ({createdDate})
                        </option>
                      );
                    })}
                  </Select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="custom-ai-model">Własne ID modelu (nadpisuje listę)</Label>
                <Input
                  id="custom-ai-model"
                  value={customModelId}
                  onChange={(event) => setCustomModelId(event.target.value)}
                  placeholder={
                    initialData.family.defaultAiModel
                      ? `Np. ${initialData.family.defaultAiModel} (zostaw puste, aby użyć domyślnego)`
                      : "Np. gpt-4.1-mini lub gpt-5-mini"
                  }
                />
                <p className="text-xs text-[var(--muted-foreground)]">
                  Gdy pole jest niepuste, ma pierwszeństwo przed wyborem z listy. Wyczyszczenie
                  pola i zapis przywraca domyślny model serwera (`OPENAI_DEFAULT_MODEL`).
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button type="button" disabled={isSavingAi} onClick={handleSaveAiModel}>
                  {isSavingAi ? "Zapisywanie..." : "Zapisz model AI"}
                </Button>
                <Button
                  type="button"
                  variant="ai"
                  disabled={isTestingAi}
                  onClick={handleTestAiConnection}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {isTestingAi ? "Testowanie..." : "Testuj połączenie z AI"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--muted-foreground)]">
              Konfigurację klucza API i modelu AI może zmieniać wyłącznie właściciel Rodziny.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Konto użytkownika (przydatne na mobile) */}
      <Card>
        <CardHeader>
          <CardTitle>Twoje konto</CardTitle>
          <CardDescription>
            {initialData.currentUser.name} ({initialData.currentUser.email})
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Wyloguj się
          </Button>
        </CardContent>
      </Card>

      {/* Wersja aplikacji i historia zmian */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>O aplikacji</CardTitle>
              <CardDescription>
                Aktualna wersja Planera Posiłków oraz dziennik wprowadzonych zmian.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono">
              v{APP_VERSION}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <Link href="/changelog" className={buttonVariants({ variant: "outline" })}>
            <History className="h-4 w-4" aria-hidden="true" />
            Zobacz historię zmian
          </Link>
        </CardContent>
      </Card>

      <Dialog
        open={rotateDialogOpen}
        onOpenChange={setRotateDialogOpen}
        title="Zmienić kod zaproszenia?"
        description="Poprzedni kod zaproszenia przestanie działać. Osoby, które już należą do Rodziny, zachowają dostęp."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setRotateDialogOpen(false)}>
            Anuluj
          </Button>
          <Button disabled={isRotatingCode} onClick={handleRotateInviteCode}>
            {isRotatingCode ? "Generowanie..." : "Wygeneruj nowy kod"}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={resetAiKeyDialogOpen}
        onOpenChange={setResetAiKeyDialogOpen}
        title={
          aiKey.hasServerKey
            ? "Przywrócić domyślny klucz serwera?"
            : "Usunąć własny klucz API OpenAI?"
        }
        description={
          aiKey.hasServerKey
            ? "Indywidualny klucz OpenAI Rodziny zostanie trwale usunięty z bazy, a aplikacja automatycznie wróci do ukrytego klucza serwerowego."
            : "Indywidualny klucz OpenAI Rodziny zostanie trwale usunięty z bazy. Bez klucza serwerowego funkcje AI przestaną działać do czasu zapisania nowego klucza."
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            variant="outline"
            disabled={isDeletingAiKey}
            onClick={() => setResetAiKeyDialogOpen(false)}
          >
            Anuluj
          </Button>
          <Button
            variant="destructive"
            disabled={isDeletingAiKey}
            onClick={handleResetFamilyAiKey}
          >
            {isDeletingAiKey
              ? "Usuwanie..."
              : aiKey.hasServerKey
                ? "Przywróć klucz serwera"
                : "Usuń własny klucz"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
