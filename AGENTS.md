# Zasady projektu: Planer Posiłków

## 1. Baza Kontekstu (obowiązkowo na starcie sesji)
- Zanim zaproponujesz zmiany lub napiszesz kod w nowej sesji, **zawsze przeczytaj**:
  - `docs/05-CONTEXT.md` (aktualny stan i decyzje architektoniczne),
  - `docs/02-ARCHITECTURE.md` (struktura, baza Prisma, API),
  - `docs/03-SECURITY.md` (wymagania OWASP),
  - `docs/04-TASKS.md` (lista zadań).
- Przy dodawaniu nowych funkcji najpierw zaktualizuj dokumentację (`docs/01-PRD.md`, `docs/04-TASKS.md`), a dopiero po akceptacji przejdź do implementacji.

## 2. Utrzymanie dokumentacji po zmianach
- Po zakończeniu każdego etapu lub zadania:
  1. Odhacz wykonane punkty (`- [x]`) w `docs/04-TASKS.md`.
  2. Zaktualizuj `docs/05-CONTEXT.md` o bieżący status i ewentualne nowe decyzje (ADR).
  3. Zaktualizuj `docs/02-ARCHITECTURE.md`, jeśli zmienił się schemat `schema.prisma`, endpointy API lub konfiguracja Dockera.
  4. Zaktualizuj `README.md`, jeśli zmieniły się funkcje aplikacji, zmienne środowiskowe lub sposób uruchomienia/wdrożenia.
  5. Podbij wersję SemVer w `package.json` oraz dopisz zmiany do `CHANGELOG.md` i `src/lib/changelog.ts` (przy nowych funkcjach, poprawkach lub zmianach przełomowych).

## 3. Standardy kodu i architektury
- **Język:** Interfejs użytkownika, komunikaty błędów/walidacji oraz dokumentacja w `docs/` muszą być w **języku polskim**. Kod, nazwy zmiennych i komentarze techniczne – po angielsku.
- **TypeScript:** Tryb `strict`, unikaj typu `any`.
- **AI (OpenAI):** Nigdy nie wpisuj ID modelu na sztywno w kodzie. Zawsze pobieraj model z ustawień Rodziny (`Family.aiModel`) z fallbackiem do `OPENAI_DEFAULT_MODEL`. Korzystaj z **OpenAI Responses API** i walidacji `zod`.
- **Infrastruktura:** Nie dodawaj kontenera `cloudflared` (tunel działa zewnętrznie). Nie wystawiaj portu bazy PostgreSQL na hosta w `docker-compose.yml`.

## 4. Bezpieczeństwo (OWASP – bez wyjątków)
- **Brak IDOR:** Każdy endpoint API i Server Action musi weryfikować sesję po stronie serwera i filtrować zapytania Prisma po `session.familyId`. Nigdy nie ufaj `familyId`/`userId` z żądania klienta.
- **Walidacja:** Waliduj wszystkie dane wejściowe po stronie serwera schematami `zod`.
- **XSS / Injection:** Zakaz używania `dangerouslySetInnerHTML` oraz `$queryRawUnsafe`. Zewnętrzne URL-e (od użytkownika i z AI `web_search`) waliduj pod kątem protokołu (`http://` lub `https://`) i renderuj z `rel="noopener noreferrer"`.
- **Sekrety:** Nigdy nie loguj haseł, tokenów sesyjnych ani `OPENAI_API_KEY` i nie zwracaj surowych błędów SQL/stack trace'ów do klienta.

## 5. Weryfikacja przed zakończeniem zadania
- Zanim oznaczysz etap jako ukończony, uruchom sprawdzenie typów i kompilacji (`npx tsc --noEmit` oraz `npm run build`) i napraw wszystkie błędy.
