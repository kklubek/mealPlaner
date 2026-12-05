import Link from "next/link";
import { ArrowLeft, CheckCircle2, History, Sparkles, Wrench } from "lucide-react";
import { APP_VERSION, CHANGELOG_RELEASES } from "@/lib/changelog";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ChangelogPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/family"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Wróć do zakładki Rodzina
          </Link>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Historia zmian
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Dziennik wydań i nowych funkcji aplikacji Planer Posiłków.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-2xl border border-emerald-200/80 bg-[var(--accent)]/50 px-4 py-2">
          <History className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
          <span className="text-xs font-medium text-[var(--muted-foreground)]">
            Aktualna wersja:
          </span>
          <span className="font-mono text-sm font-bold text-[var(--accent-foreground)]">
            v{APP_VERSION}
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {CHANGELOG_RELEASES.map((release, index) => {
          const isCurrent = release.version === APP_VERSION || index === 0;
          return (
            <Card
              key={release.version}
              className={
                isCurrent ? "border-emerald-200/80 ring-1 ring-emerald-500/10" : undefined
              }
            >
              <CardHeader className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-lg bg-[var(--secondary)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--foreground)]">
                      v{release.version}
                    </span>
                    {isCurrent ? <Badge variant="success">Aktualna</Badge> : null}
                  </div>
                  <time
                    dateTime={release.date}
                    className="text-xs font-medium text-[var(--muted-foreground)]"
                  >
                    {release.date}
                  </time>
                </div>
                <div>
                  <CardTitle className="font-display text-xl">{release.title}</CardTitle>
                  <CardDescription className="mt-1">{release.summary}</CardDescription>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {release.added && release.added.length > 0 ? (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Nowości
                    </p>
                    <ul className="space-y-1.5 text-sm text-[var(--foreground)]">
                      {release.added.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {release.improved && release.improved.length > 0 ? (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      Ulepszenia
                    </p>
                    <ul className="space-y-1.5 text-sm text-[var(--foreground)]">
                      {release.improved.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {release.fixed && release.fixed.length > 0 ? (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-sky-800">
                      <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                      Poprawki
                    </p>
                    <ul className="space-y-1.5 text-sm text-[var(--foreground)]">
                      {release.fixed.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
