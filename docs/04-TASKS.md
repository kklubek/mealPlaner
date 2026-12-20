# 04-TASKS: Plan Wdrożenia i Checklista Zadań

Realizujemy projekt etapami – **po jednym etapie na raz**, weryfikując każdy etap przed przejściem do kolejnego.

---

## Faza 0: Dokumentacja i Baza Kontekstu (Spec-Driven Development)

- [x] Utworzenie `docs/01-PRD.md` (wymagania funkcjonalne, User Stories, ekrany desktop + mobile).
- [x] Utworzenie `docs/02-ARCHITECTURE.md` (architektura, schemat Prisma, endpointy, OpenAI Responses API, Docker/Proxmox).
- [x] Utworzenie `docs/03-SECURITY.md` (mapowanie OWASP Top 10 i checklista bezpieczeństwa).
- [x] Utworzenie `docs/04-TASKS.md` (podział na 7 etapów wdrożenia z Definition of Done).
- [x] Utworzenie `docs/05-CONTEXT.md` (Baza Kontekstu i rejestr decyzji ADR).

---

## Etap 1: Setup projektu, Baza danych (Prisma + PostgreSQL) i Docker

- [x] Inicjalizacja projektu Next.js (App Router, TypeScript `strict`, Tailwind CSS, ESLint).
- [x] Instalacja zależności produkcyjnych: `@prisma/client`, `prisma`, `zod`, `bcryptjs`, `jose`, `openai`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority` (+ `@types/bcryptjs`).
- [x] Konfiguracja `next.config.ts`: `output: 'standalone'`, `poweredByHeader: false`.
- [x] Utworzenie `src/lib/env.ts` (walidacja `DATABASE_URL`, `SESSION_SECRET` min. 32 znaki, `OPENAI_API_KEY`, `OPENAI_DEFAULT_MODEL`, opcjonalne `REGISTRATION_ACCESS_CODE` z ostrzeżeniem gdy puste w produkcji).
- [x] Utworzenie `prisma/schema.prisma` zgodnie z `docs/02-ARCHITECTURE.md` oraz wygenerowanie klienta Prisma i migracji początkowej.
- [x] Utworzenie `src/lib/prisma.ts` (singleton PrismaClient) oraz `src/lib/labels.ts` (polskie etykiety enumów).
- [x] Utworzenie endpointu `GET /api/health` sprawdzającego połączenie z bazą (`SELECT 1`).
- [x] Utworzenie wielostopniowego `Dockerfile` (Node 22 Alpine, non-root `nextjs`), `.dockerignore`, `docker-compose.yml` (wyłącznie `app` i `db`, bez portu 5432, bez `cloudflared`) i `.env.example` (z udokumentowanym `REGISTRATION_ACCESS_CODE`).
- [x] Utworzenie bazowych komponentów UI (`src/components/ui/*` w stylu shadcn/ui).

### Definition of Done (Etap 1)
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] `npx prisma validate` i generacja klienta Prisma kończą się sukcesem.
- [x] Odhaczono zadania w `docs/04-TASKS.md` oraz zaktualizowano `docs/05-CONTEXT.md` (i `docs/02-ARCHITECTURE.md` przy zmianach).

---

## Etap 2: Bezpieczeństwo, Autoryzacja, Rodzina i Ustawienia AI

- [x] Utworzenie `src/lib/security.ts` (`isSafeHttpUrl`, sanityzacja błędów, weryfikacja `Origin`/`Host`).
- [x] Utworzenie `src/lib/rate-limit.ts` (sliding window z obsługą `CF-Connecting-IP` i `X-Forwarded-For`).
- [x] Utworzenie `src/lib/auth.ts` (`hashPassword` bcrypt >= 12, `verifyPassword`, JWT HS256 w `jose`, ciasteczko `httpOnly` uwzględniające `X-Forwarded-Proto`, `requireSession`, `requireFamilySession`, `requireOwnerSession`).
- [x] Utworzenie `src/middleware.ts` (nagłówki bezpieczeństwa OWASP, CSP, ochrona tras prywatnych i weryfikacja `Origin` dla metod mutujących).
- [x] Implementacja endpointów auth: `POST /api/auth/register` (z obsługą `REGISTRATION_ACCESS_CODE` lub bezpośredniego `inviteCode` Rodziny przez `crypto.timingSafeEqual`), `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- [x] Implementacja endpointów Rodziny: `POST /api/family/create` (weryfikacja `accessCode` gdy aktywne `REGISTRATION_ACCESS_CODE`, `inviteCode` z `crypto.randomBytes`, rola `OWNER`), `POST /api/family/join` (z rate-limit, rola `MEMBER`), `GET/PATCH /api/family`, `POST /api/family/invite/rotate`, `DELETE /api/family/members/[userId]`.
- [x] Implementacja warstwy OpenAI (`src/lib/ai/client.ts`, `src/lib/ai/models.ts`) z fabryką `getOpenAiClient(familyId)` oraz `resolveAiModel(familyId)` i filtrowaniem/sortowaniem modeli.
- [x] Implementacja endpointów ustawień AI: `GET /api/ai/models` (`openai.models.list()` + filtr + sort `created` DESC) oraz `POST /api/ai/test`.
- [x] Budowa ekranów UI po polsku: `/login`, `/register` (z polem kodu dostępu serwera / kodu zaproszenia Rodziny), `/onboarding` (z polem kodu dostępu przy tworzeniu Rodziny), `/family` (zarządzanie rodziną + sekcja „Ustawienia AI” z pobieraniem modeli, polem własnego ID i testem połączenia).

### Definition of Done (Etap 2)
- [ ] Pełna ścieżka rejestracji, logowania, tworzenia/dołączania do rodziny, rotacji kodu i testu połączenia AI działa bez błędów *(zaimplementowana i zweryfikowana statycznie; test runtime wymaga uruchomionej bazy PostgreSQL i klucza OpenAI)*.
- [ ] Weryfikacja IDOR: użytkownik bez `OWNER` nie może zmieniać ustawień AI ani rotować kodu; użytkownik z rodziny A nie ma dostępu do rodziny B *(zweryfikowano w kodzie przez strażniki `requireOwnerSession` i filtrowanie `session.familyId`; test runtime po uruchomieniu DB)*.
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] Odhaczono zadania w `docs/04-TASKS.md` oraz zaktualizowano `docs/05-CONTEXT.md`.

---

## Etap 3: Baza Potraw (Książka kucharska) + AI Uzupełnianie

- [x] Implementacja schematów `zod` dla potraw, składników i AI enrich (`src/lib/ai/schemas.ts`).
- [x] Implementacja API potraw: `GET /api/dishes` (szukanie po nazwie, filtr kategorii i tagów), `POST /api/dishes`, `GET/PATCH/DELETE /api/dishes/[id]` z pełnym filtrowaniem po `session.familyId`.
- [x] Implementacja `POST /api/ai/dishes/enrich` (OpenAI Responses API + Structured Output na modelu Rodziny z `resolveAiModel`, bez zapisu automatycznego).
- [x] Budowa ekranu `/dishes` (lista potraw, wyszukiwarka, filtry kategorii i tagów, karty z czasem, porcjami i tagami).
- [x] Budowa formularza dodawania/edycji potrawy (`/dishes/[id]` oraz tworzenie nowej potrawy) z dynamiczną listą ustrukturyzowanych składników (ilość, jednostka, kategoria zakupowa), tagami i walidowanym `sourceUrl` (`rel="noopener noreferrer"`).
- [x] Integracja przycisku **„Uzupełnij składniki i przepis”** z oknem podglądu propozycji AI przed zastosowaniem/zapisem.

### Definition of Done (Etap 3)
- [ ] Pełny CRUD potraw ze składnikami i walidacją URL działa end-to-end z izolacją po `familyId` *(zaimplementowane i zweryfikowane statycznie; test runtime wymaga uruchomionej bazy PostgreSQL)*.
- [ ] Funkcja AI „Uzupełnij składniki i przepis” generuje ustrukturyzowane dane i pozwala na podgląd przed zapisem *(zaimplementowane i zweryfikowane statycznie; test runtime wymaga klucza OpenAI)*.
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] Odhaczono zadania w `docs/04-TASKS.md` oraz zaktualizowano `docs/05-CONTEXT.md`.

---

## Etap 4: Generator Pomysłów AI („Nie wiem co ugotować”)

- [x] Implementacja `src/lib/ai/links.ts` (deterministyczne linki wyszukiwania Google, Kwestia Smaku, AniaGotuje z `encodeURIComponent`).
- [x] Rozszerzenie `src/lib/ai/schemas.ts` o schemat wejścia (tryby `INGREDIENTS` i `TASTE_DISCOVERY` z enumami `difficulty`, `cookingMethod`, `mealType`, `useFamilyTasteProfile`, `excludeTitles` max 30) oraz schemat wyjścia 5 propozycji (z opcjonalnym `matchReason`).
- [x] Implementacja `POST /api/ai/ideas`:
  - obsługa trybu 1 (`INGREDIENTS`: kuchnia, diety, typ posiłku, maks. czas, składniki w lodówce),
  - obsługa trybu 2 (`TASTE_DISCOVERY` – „Zaproponuj coś, co mi posmakuje”: poziom skomplikowania, czas, sposób przyrządzania, typ potrawy, kuchnia/diety),
  - obsługa opcji „Bazuj na moich smakach” (`useFamilyTasteProfile`: pobieranie maks. 80 potraw Rodziny po `session.familyId`, unikanie duplikatów z bazy, zwracanie `matchReason`),
  - obsługa wykluczeń `excludeTitles` dla akcji „Wyszukaj inne”,
  - obsługa przełącznika `useWebSearch` (`tools: [{ type: 'web_search_preview' }]`) z bezpiecznym fallbackiem gdy model nie wspiera narzędzia,
  - walidacja `isSafeHttpUrl` wszystkich linków z `web_search_preview` oraz doklejenie linków deterministycznych.
- [x] Budowa ekranu `/ideas` (przełącznik trybu „Mam składniki / ochotę” vs „Zaproponuj coś, co mi posmakuje”, panel filtrów z opcją „Bazuj na moich smakach” i domyślnie wyłączonym Web Search, banner informacyjny przy fallbacku).
- [x] Karty 5 propozycji ze składnikami, skróconym przepisem, opcjonalnym uzasadnieniem dopasowania smaków, linkami hybrydowymi (`rel="noopener noreferrer"`), akcjami **„Zapisz do bazy potraw”** / **„Dodaj do kalendarza”** oraz przyciskiem **„Wyszukaj inne”** (kolejne 5 unikalnych pomysłów).

### Definition of Done (Etap 4)
- [ ] Oba tryby generatora (`INGREDIENTS` oraz `TASTE_DISCOVERY` z poziomem skomplikowania, czasem, sposobem przyrządzania, typem potrawy i opcją „Bazuj na moich smakach”) zwracają 5 propozycji po polsku z pewnymi linkami wyszukiwania oraz opcjonalnym Web Search i fallbackiem *(zaimplementowane i zweryfikowane statycznie; test runtime wymaga klucza OpenAI)*.
- [ ] Przycisk „Wyszukaj inne” generuje kolejne 5 niepowtarzających się propozycji z poszanowaniem `excludeTitles` *(zaimplementowane w API i UI; test runtime wymaga klucza OpenAI)*.
- [ ] Akcje „Zapisz do bazy potraw” oraz „Dodaj do kalendarza” poprawnie zapisują rekordy w bazie Rodziny *(zaimplementowane przez `/api/dishes` i `/api/meal-plans`; test runtime wymaga uruchomionej bazy PostgreSQL)*.
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] Odhaczono zadania w `docs/04-TASKS.md` oraz zaktualizowano `docs/05-CONTEXT.md`.

---

## Etap 5: Planer Posiłków (Kalendarz) + Automatyczny Planer Tygodniowy AI

- [x] Implementacja API kalendarza: `GET/POST /api/meal-plans`, `PATCH/DELETE /api/meal-plans/[id]`, `POST /api/meal-plans/copy` (kopiowanie na kolejny dzień z obsługą `isLeftover`).
- [x] Implementacja `POST /api/ai/meal-plan`:
  - pobranie kompaktowej listy potraw Rodziny (`id`, `name`, `category`, `tags`, `defaultServings`, `prepTimeMinutes`, `lastUsedDate`),
  - wywołanie Responses API (Structured Output) z obsługą konfiguracji (zakres dni, wybrane sloty, `DB_ONLY` / `MIXED` / `AI_ONLY`, kuchnia/dieta, reguły: gotowanie na 2 dni, piątek bezmięsny/rybny, unikanie dań z ostatnich 14 dni, uwagi),
  - walidacja istnienia zwróconych `dishId` w bazie tej Rodziny.
- [x] Implementacja `POST /api/meal-plans/commit-draft` (transakcyjne zapisanie opcjonalnych nowych potraw AI oraz wpisów `MealPlanEntry`).
- [x] Budowa ekranu `/plan`:
  - na desktopie siatka 7-dniowa (Pon–Nd) z nawigacją po tygodniach,
  - na mobile poziomy selektor 7 dni + widok dzienny,
  - elastyczne sloty, szybka zmiana liczby porcji, akcja „Kopiuj na następny dzień (na 2 dni)”, odznaka `Dzień 2 (z wczoraj)` dla `isLeftover`.
- [x] Budowa modalu/kreatora **„Zaplanuj automatycznie z AI”** + okna podglądu **Draft** (oznaczenia `Z bazy` vs `Nowość AI`, ręczna podmiana/usunięcie slotu, opcja zapisania nowości w bazie, przycisk „Zatwierdź i wpisz do kalendarza”).

### Definition of Done (Etap 5)
- [ ] Widok tygodniowy (desktop) i dzienny (mobile), elastyczne sloty, zmiana porcji oraz kopiowanie na 2 dni z `isLeftover` działają poprawnie *(zaimplementowane i zweryfikowane statycznie; test runtime wymaga uruchomionej bazy PostgreSQL)*.
- [ ] Auto-Planer AI generuje Draft, pozwala go edytować i zapisuje plan w jednej transakcji bez naruszenia izolacji Rodziny *(zaimplementowane i zweryfikowane statycznie; test runtime wymaga bazy PostgreSQL i klucza OpenAI)*.
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] Odhaczono zadania w `docs/04-TASKS.md` oraz zaktualizowano `docs/05-CONTEXT.md`.

---

## Etap 6: Inteligentna Lista Zakupów

- [x] Implementacja `src/lib/shopping-aggregator.ts` (skalowanie po porcjach, pomijanie `isLeftover === true`, normalizacja nazw, sumowanie jednostek, automatyczna konwersja `g`→`kg` i `ml`→`l` od 1000).
- [x] Dodanie testów jednostkowych dla `shopping-aggregator.ts` (np. Node `node --test` lub dedykowany skrypt weryfikacyjny).
- [x] Implementacja API list zakupów: `GET/POST /api/shopping-lists`, `GET/DELETE /api/shopping-lists/[id]`, `POST /api/shopping-lists/[id]/items`, `PATCH/DELETE /api/shopping-lists/[id]/items/[itemId]`.
- [x] Budowa ekranu `/shopping`:
  - generator listy na 3 dni, 7 dni lub własny zakres dat,
  - grupowanie pozycji po działach sklepowych,
  - formularz ręcznego dopisywania produktów spoza planu,
  - **„Tryb Sklepu”** z dużymi checkboxami dotykowymi oraz synchronizacją stanu z bazą dla całej Rodziny (polling + odświeżanie przy powrocie focusu).

### Definition of Done (Etap 6)
- [x] Agregacja poprawnie skaluje składniki, pomija `isLeftover`, sumuje zgodne jednostki i przelicza `g->kg` oraz `ml->l`.
- [ ] Tryb Sklepu i ręczne pozycje synchronizują się z bazą danych dla całej Rodziny *(zaimplementowane i zweryfikowane statycznie; test runtime wymaga uruchomionej bazy PostgreSQL)*.
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] Odhaczono zadania w `docs/04-TASKS.md` oraz zaktualizowano `docs/05-CONTEXT.md`.

---

## Etap 7: RWD, PWA, Audyt Bezpieczeństwa OWASP i README wdrożeniowe

- [x] Dopracowanie wspólnego layoutu nawigacji: sidebar na desktopie + dolny pasek nawigacji na mobile (`Plan`, `Potrawy`, `Pomysły AI`, `Zakupy`, `Rodzina`) z obsługą `safe-area-inset-bottom`.
- [x] Konfiguracja PWA: `public/manifest.json`, wygenerowane ikony `192x192`, `512x512`, `apple-touch-icon.png` oraz meta tagi PWA w `src/app/layout.tsx`.
- [x] Pełny audyt bezpieczeństwa według checklisty z `docs/03-SECURITY.md` (weryfikacja IDOR, nagłówków CSP/HTTP, rate-limitingu, walidacji URL, braku sekretów w logach, uruchomienie `npm audit --omit=dev`).
- [x] Weryfikacja konfiguracji `Dockerfile` i `docker-compose.yml` (non-root user `nextjs`, brak otwartego portu 5432, brak kontenera `cloudflared`; *uwaga: na maszynie roboczej brak `docker` CLI, budowanie obrazu `docker compose up -d --build` do wykonania na docelowym hoście Proxmox*).
- [x] Utworzenie `README.md` po polsku z instrukcją uruchomienia lokalnego oraz wdrożenia na Proxmoxie za zewnętrznym tunelem Cloudflare.

### Definition of Done (Etap 7)
- [x] Wszystkie pozycje checklisty w `docs/03-SECURITY.md` odhaczone i zweryfikowane.
- [x] `npx tsc --noEmit` oraz `npm run build` przechodzą bez błędów.
- [x] Dokumentacja (`docs/04-TASKS.md`, `docs/05-CONTEXT.md`, `docs/02-ARCHITECTURE.md`) w pełni odzwierciedla stan finalny aplikacji.

---

## Usprawnienia po v1: Szczegółowe przepisy w Auto-Planerze AI

- [x] **Opcja 1 (`POST /api/ai/meal-plan`):** Deduplikacja nowych potraw w schemacie `aiWeeklyPlanOutputSchema` (`newDishes` + `newDishKey`), wymaganie szczegółowych wielokrokowych instrukcji przygotowania oraz dynamiczne skalowanie `max_output_tokens` i detekcja obcięcia odpowiedzi.
- [x] **Opcja 3 (`src/lib/ai/recipe-instructions.ts`, `POST /api/meal-plans/commit-draft`, `AutoPlannerDialog`):** Opcjonalny przełącznik „Wygeneruj szczegółowe przepisy AI dla nowych potraw” (domyślnie wyłączony) z rate-limitingiem AI, równoległym rozwijaniem opisów krok po kroku wyłącznie z istniejących składników (bez ich zmiany) oraz bezpiecznym fallbackiem.
- [x] Aktualizacja dokumentacji (`docs/01-PRD.md`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`).
- [x] Weryfikacja: `npx tsc --noEmit`, `npm test` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Redesign UI/UX „Warm Culinary Modern” (Desktop + Mobile)

- [x] **Etap A (Fundament wizualny, nawigacja i Auth):** Typografia `Fraunces` + `Plus Jakarta Sans` (`next/font/google` z `latin-ext`), odświeżone tokeny CSS w `globals.css`, centralna mapa kolorów i ikon `src/lib/ui-theme.ts`, ulepszone komponenty bazowe (`Button` z wariantem `ai`, `Card`, `Badge`, `Input`/`Select`/`Textarea` przyjazne mobile, animowany `Dialog`/bottom sheet z blokadą tła, `Skeleton`), przeprojektowany `AppShell` (desktop sidebar + mobile header + przeszklony dolny pasek) oraz `AuthShell` dla ekranów `/login`, `/register` i `/onboarding`.
- [x] **Etap B (Planer Posiłków i Lista Zakupów):** Kompaktowy pasek tygodnia z szybkim linkiem do listy zakupów (`/shopping?create=1&from=...&to=...`), 3-progowy układ kalendarza (szeroki desktop `xl:grid-cols-7`, tabletowy scroll-snap `md–xl`, mobile z wielokolorowymi kropkami slotów), karty z paskami kategorii i `Skeleton`ami; w `/shopping` przeniesienie generatora do modalu, pasek postępu zakupów, kompaktowe dodawanie ręczne, kolorowe ikony działów i dopracowany Tryb Sklepu.
- [x] **Etap C (Baza Potraw, Pomysły AI i Rodzina):** W `/dishes` poziome pigułki kategorii z ikonami i kolorowe karty; w `/dishes/[id]` hero kategorii, lokalny przelicznik porcji na żywo oraz interaktywne odhaczanie składników w trakcie gotowania; w `/ideas` zwijane kryteria po wygenerowaniu wyników, skeletony ładowania i karty z kolorowym akcentem kategorii; w `/family` avatary inicjałowe członków i wyeksponowany kod zaproszenia.
- [x] Aktualizacja dokumentacji (`docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md` + ADR-013) oraz weryfikacja (`npx tsc --noEmit`, `npm test`, `npm run build`).

---

## Usprawnienia po v1: Asynchroniczne generowanie planu AI w tle (odporność na blokadę ekranu iOS i timeout Cloudflare)

- [x] **Baza danych (`prisma/schema.prisma` + migracja):** Dodanie enum `AiJobStatus` (`PENDING`, `COMPLETED`, `FAILED`) oraz modelu `AiMealPlanJob` powiązanego z `Family` (z indeksami po `familyId`, `createdAt` i `status`).
- [x] **Moduł wykonania w tle (`src/lib/ai/meal-plan-runner.ts`):** Przeniesienie logiki generowania planu do funkcji `executeMealPlanJob`, obsługa wygaszania przeterminowanych zadań (`expireStaleMealPlanJobs`), bezpieczna walidacja zapisanego szkicu `parseStoredDraft` oraz czyszczenie starych zadań.
- [x] **Endpointy API (`GET/POST /api/ai/meal-plan` oraz `GET /api/ai/meal-plan/[jobId]`):** Tworzenie zadania w bazie i uruchomienie w tle przez `after()`, zwrot `202 Accepted` z `jobId`, wykrywanie aktywnego zadania Rodziny (`409` / `GET`), ścisła izolacja `familyId` i nagłówki `Cache-Control: no-store`.
- [x] **UI i odporny polling (`AutoPlannerDialog`, `PlanClient`):** Zapisywanie `jobId` w `sessionStorage`, odporny polling co 2,5 s z natychmiastowym odświeżaniem przy `visibilitychange` / `focus` / `online` (po odblokowaniu iPhone'a), licznik czasu generowania, opcjonalny `navigator.wakeLock` oraz baner statusu w `PlanClient` po zamknięciu modalu.
- [x] Aktualizacja dokumentacji (`docs/01-PRD.md`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md` + ADR-014) oraz weryfikacja (`npx prisma validate`, `npx prisma generate`, `npx tsc --noEmit`, `npm test`, `npm run build`).

---

## Usprawnienia po v1: Wersjonowanie SemVer i Changelog w aplikacji

- [x] **Źródło prawdy wersji i rejestr zmian (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`):** Ustawienie wersji `1.3.0`, utworzenie pliku `CHANGELOG.md` oraz modułu `src/lib/changelog.ts` pobierającego `APP_VERSION` bezpośrednio z `package.json`.
- [x] **Ekran `/changelog` i nawigacja (`src/app/(dashboard)/changelog/page.tsx`, `src/middleware.ts`, `AppShell`, `FamilySettingsClient`):** Chroniona trasa `/changelog`, link z numerem wersji w stopce panelu bocznego oraz karta „O aplikacji” w zakładce `Rodzina`.
- [x] Aktualizacja dokumentacji (`docs/01-PRD.md`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`) oraz weryfikacja (`npx tsc --noEmit`, `npm test`, `npm run build`).

---

## Usprawnienia po v1: Różnorodność Auto-Planera AI oraz podmiana wariantów w Drafcie

- [x] **Moduł logiki różnorodności i testy jednostkowe (`src/lib/ai/meal-plan-diversity.ts`, `src/lib/ai/meal-plan-diversity.test.ts`):** Ekstrakcja kluczowych składników, budowa historii `recentMeals` (z `Dish` i `customTitle`), adaptacyjne wyliczanie proporcji `MIXED` przy małej puli nieużywanych potraw, deduplikacja tytułów i normalizacja nowych potraw AI.
- [x] **Kontekst historii i reguły różnorodności (`src/lib/ai/meal-plan-runner.ts`, `src/lib/ai/schemas.ts`):** Przekazywanie `recentMeals` we wszystkich trybach (w tym `AI_ONLY`), obsługa `excludeTitles`, rozbudowane reguły rotacji białek, baz węglowodanowych, stylów zup i profili smakowych oraz adaptacyjne `mixingGuidance`.
- [x] **Podmiana pojedynczego slotu (`POST /api/ai/meal-plan/swap-slot`):** Nowy endpoint AI z pełną weryfikacją sesji, rate-limitingiem i izolacją `familyId`, generujący alternatywę dla jednego slotu w Drafcie.
- [x] **Akcje w podglądzie Draftu (`src/components/plan/auto-planner-dialog.tsx`):** Przyciski **„Wylosuj inny wariant”** (z akumulacją `excludeTitles`) oraz **„Inna propozycja AI”** na pojedynczym slocie (z obsługą par 2-dniowych `isLeftover`).
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`, `README.md`):** Podbicie wersji do `1.4.0`, aktualizacja architektury, kontekstu (ADR-015) i README.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Domyślna data początkowa Auto-Planera AI od pierwszego wolnego dnia

- [x] **Logika wyznaczania pierwszego wolnego dnia (`src/lib/meal-plan-schedule.ts`, `src/lib/meal-plan-schedule.test.ts`):** Funkcje `resolveAutoPlanSearchStartDate` i `findFirstUnplannedDate` wraz z testami jednostkowymi w `npm test`.
- [x] **Integracja w Planerze i Auto-Planerze (`src/components/plan/plan-client.tsx`, `src/components/plan/auto-planner-dialog.tsx`):** Pobieranie nadchodzących wpisów przez `GET /api/meal-plans?from=...`, automatyczne wyliczanie daty początkowej dla wybranych slotów (z aktualizacją po zmianie slotów do czasu ręcznej edycji daty) oraz czytelna podpowiedź w UI.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`):** Podbicie wersji do `1.4.1`, aktualizacja PRD, architektury i kontekstu.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Import przepisu ze strony internetowej (URL)

- [x] **Moduł bezpiecznego pobierania stron (`src/lib/safe-fetch.ts`, `src/lib/safe-fetch.test.ts`):** Walidacja URL (`http:`/`https:`, porty 80/443, brak danych logowania, blokada `localhost`/`.local`/`.internal`), blokada zakresów prywatnych/LAN/CGNAT/link-local/ULA/IPv4-mapped IPv6, DNS pinning przeciwko DNS rebinding, ponowna walidacja przekierowań (maks. 5), timeout 12 s, limit 2 MB na strumieniu wejściowym i zdekompresowanym oraz testy jednostkowe.
- [x] **Parser przepisów HTML i `schema.org/Recipe` (`src/lib/recipe-parser.ts`, `src/lib/recipe-parser.test.ts`):** Ekstrakcja danych JSON-LD (`@graph`, `HowToStep`, `HowToSection`, czasy ISO 8601, dekodowanie encji HTML) oraz fallback do oczyszczonego tekstu strony wraz z testami jednostkowymi.
- [x] **Schematy Zod i endpoint `POST /api/ai/dishes/import-url` (`src/lib/ai/schemas.ts`, `src/app/api/ai/dishes/import-url/route.ts`):** Strukturyzacja i tłumaczenie przepisu na język polski przez OpenAI Responses API na modelu Rodziny, z pełną weryfikacją sesji, rate-limitingiem AI i ochroną przed Prompt Injection.
- [x] **Integracja w formularzu potrawy (`src/components/dishes/types.ts`, `src/components/dishes/dish-form-client.tsx`):** Przycisk „Pobierz przepis z linku” przy polu `sourceUrl`, bezpośrednie wypełnienie pól formularza (nazwa, kategoria, porcje, czas, tagi, składniki, przepis) oraz okno potwierdzenia przed nadpisaniem istniejących danych.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`, `README.md`):** Podbicie wersji do `1.5.0`, aktualizacja PRD, architektury, bezpieczeństwa (A10 SSRF), kontekstu (ADR-016) i README.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Obsługa Microdata (`schema.org/Recipe`) i limit wejścia AI (`LLM10`)

- [x] **Parser Microdata i limity `LLM10` (`src/lib/recipe-parser.ts`, `src/lib/recipe-parser.test.ts`):** Ekstrakcja `itemtype="...schema.org/Recipe"` / `itemprop` z izolacją kontenera przepisu od menu i komentarzy, limity długości pól strukturalnych, `serializeAiInputPayload(..., 16_000)` oraz testy jednostkowe.
- [x] **Aktualizacja endpointu (`src/app/api/ai/dishes/import-url/route.ts`):** Użycie `structuredRecipe` i `serializeAiInputPayload(source, 16_000)`.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`):** Podbicie wersji do `1.5.1`, aktualizacja architektury, bezpieczeństwa (`LLM01`/`LLM10`) i kontekstu (ADR-016).
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` oraz test na żywo dla linku `kwestiasmaku.com` przechodzą bez błędów.

---

## Usprawnienia po v1: Naprawa limitu długości odpowiedzi AI dla planów 7-dniowych

- [x] **Budżet tokenów i testy (`src/lib/ai/meal-plan-diversity.ts`, `src/lib/ai/meal-plan-diversity.test.ts`):** Funkcja `computeMealPlanOutputBudget` (`8000–16000` w 1. próbie, tryb `COMPACT` dla większych planów, `retryMaxOutputTokens` do `32000`) wraz z testami jednostkowymi.
- [x] **Adaptacyjna zwięzłość i automatyczne ponowienie (`src/lib/ai/meal-plan-runner.ts`):** `buildSystemInstructions("DETAILED" | "COMPACT" | "ULTRA_COMPACT")`, pomocnik `requestWeeklyPlanResponse` z fallbackiem `400`, automatyczny retry przy `max_output_tokens` z obsługą `reasoning_tokens` (`reasoning.effort = "low"`) oraz wydłużenie `STALE_MEAL_PLAN_JOB_MS` do 4 min.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`):** Podbicie wersji do `1.5.2` oraz aktualizacja architektury, kontekstu i checklisty zadań.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Wspólna obsługa limitu `max_output_tokens`, `reasoning_tokens` i ponowień we wszystkich funkcjach AI

- [x] **Wspólny moduł wywołań Responses API (`src/lib/ai/responses.ts`, `src/lib/ai/responses.test.ts`):** Funkcja `createStructuredResponseWithRetry()` z automatycznym ponowieniem przy `incomplete_details.reason === "max_output_tokens"`, obniżaniem `reasoning.effort` do `"low"` przy wykryciu `reasoning_tokens` oraz fallbackami `400`/`404` (zdjęcie `reasoning`, ograniczenie `max_output_tokens` do `16000`, wyłączenie `tools`), wraz z 7 testami jednostkowymi.
- [x] **Generator Pomysłów i Auto-Planer (`src/lib/ai/ideas-runner.ts`, `src/lib/ai/meal-plan-runner.ts`):** Podniesienie limitu w pomysłach do `10000`/`12000` (retry do `24000` w trybie `COMPACT`), wyrównanie `STALE_IDEAS_JOB_MS` do 4 min (`timeoutMs: 110_000`) oraz refaktoryzacja Auto-Planera na wspólny moduł `src/lib/ai/responses.ts`.
- [x] **Pozostałe endpointy AI (`swap-slot`, `dishes/enrich`, `dishes/import-url`, `recipe-instructions`):** Podniesienie limitów `max_output_tokens`, dodanie zwięzłych wariantów instrukcji przy ponowieniu oraz jawna detekcja obcięcia odpowiedzi przez `isMaxOutputTokensIncomplete()`.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`):** Podbicie wersji do `1.5.3` oraz aktualizacja architektury, kontekstu i checklisty zadań.
- [x] **Weryfikacja końcowa:** `npm test` (40/40), `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Udział mięsa i ryb w Auto-Planerze AI oraz domyślne preferencje żywieniowe Rodziny

- [x] **Baza danych (`prisma/schema.prisma` + migracja):** Dodanie pól domyślnych preferencji żywieniowych na modelu `Family` (`defaultDiets`, `defaultServings`, `defaultMeatPercent`, `defaultMeatScope`, `defaultFishPreference`, `defaultMeatlessOrFishFriday`) z bezpiecznymi wartościami domyślnymi i migracją SQL.
- [x] **Schematy Zod i API preferencji Rodziny (`src/lib/ai/schemas.ts`, `src/app/api/family/route.ts`, `src/app/api/family/preferences/route.ts`):** Zwracanie preferencji w `GET /api/family` oraz nowy endpoint `PATCH /api/family/preferences` (dostępny dla `requireFamilySession()`, filtrowany po `session.familyId`, z pełną walidacją `zod` i normalizacją spójności przy diecie wegetariańskiej/wegańskiej).
- [x] **Deterministyczny moduł bilansu białek i testy (`src/lib/ai/meal-plan-protein.ts`, `src/lib/ai/meal-plan-protein.test.ts`):** Automatyczna klasyfikacja potraw `classifyDishProteinType()` (`MEAT` / `FISH` / `VEGETARIAN`), deterministyczny kalkulator celów `computeProteinGuidance()` (obsługujący `MAIN_ONLY` vs `ALL_SLOTS`, `fishPreference`, `meatlessOrFishFriday`, diety wege/wegańskie i analizę bazy Rodziny) wraz z testami jednostkowymi w `npm test`.
- [x] **Auto-Planer AI i podmiana slotu (`src/lib/ai/schemas.ts`, `src/lib/ai/meal-plan-runner.ts`, `src/app/api/ai/meal-plan/swap-slot/route.ts`):** Obsługa parametrów `meatPercent`, `meatScope`, `fishPreference`, klasyfikacja `familyDishes`, warunkowe reguły rotacji białek w `buildSystemInstructions()`, pole `proteinType` w schemacie wyjściowym i zapisanym Drafcie oraz opcjonalny parametr `desiredProteinType` w `swap-slot`.
- [x] **Interfejs użytkownika (`src/app/(dashboard)/family/page.tsx`, `src/components/family/family-settings-client.tsx`, `src/app/(dashboard)/plan/page.tsx`, `src/components/plan/plan-client.tsx`, `src/components/plan/auto-planner-dialog.tsx`, `src/app/(dashboard)/ideas/page.tsx`, `src/components/ideas/ideas-client.tsx`):** Karta „Preferencje żywieniowe Rodziny” w `/family`, wstępne wypełnianie Auto-Planera i filtrów diet w `/ideas`, kontrolka udziału mięsa (presety + suwak + podgląd przeliczenia), przełącznik zakresu (`Dotyczy obiadów` / `Wszystkich posiłków`), wybór ryb, blokada spójności dla diet wege/wegańskich, pasek bilansu (`Mięsne · Rybne · Bezmięsne`) w podglądzie Draftu oraz szybki wybór typu białka przy podmianie slotu AI.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`, `README.md`):** Podbicie wersji do `1.6.0`, wpis nowego ADR oraz aktualizacja opisu schematu Prisma i API.
- [x] **Weryfikacja końcowa:** `npx prisma validate`, `npx prisma generate`, `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Różnorodność ponownych generacji w Auto-Planerze AI

- [x] **Moduł różnorodności i profili inspiracji (`src/lib/ai/meal-plan-diversity.ts`):** Dodanie `shuffleArray`, `buildRejectedDraftDishesContext`, `pickMealPlanDiversityProfile` oraz `pickSlotDiversityCue` bez zależności serwerowych (bezpieczne dla klienta i `node --test`).
- [x] **Obsługa `temperature` z automatycznym fallbackiem (`src/lib/ai/responses.ts`):** Opcjonalny parametr `temperature`, dynamiczne wykrywanie i pamięć runtime modeli nieobsługujących `temperature` po błędzie `400` (bez wpisywania modeli na sztywno).
- [x] **Pamięć ostatnich draftów, anty-klonowe reguły i `familyDishes` (`src/lib/ai/meal-plan-runner.ts`, `src/app/api/ai/meal-plan/swap-slot/route.ts`):** Wczytywanie `rejectedDraftDishes` z ostatnich ukończonych zadań `AiMealPlanJob` Rodziny (6 h), poprawka `lastUsedDate` dla bieżącego zakresu dat, tasowanie i filtrowanie `familyDishes`, przekazanie `diversityProfile`/`diversityCue` oraz `temperature: 1.05` przy regeneracji i podmianie slotów.
- [x] **Zachowanie historii odrzuconych wariantów w UI (`src/components/plan/auto-planner-dialog.tsx`):** Utrzymanie `excludedVariantTitles` po powrocie do konfiguracji, ponownym otwarciu okna i podmianach slotów wraz z informacją i przyciskiem „Wyczyść historię”.
- [x] **Testy jednostkowe (`src/lib/ai/meal-plan-diversity.test.ts`, `src/lib/ai/responses.test.ts`):** Pokrycie `shuffleArray`, `buildRejectedDraftDishesContext`, `pickMealPlanDiversityProfile`, `pickSlotDiversityCue` oraz obsługi/fallbacku `temperature`.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`):** Podbicie wersji do `1.6.1`, wpis w changelogu oraz aktualizacja architektury i ADR-015.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Ograniczenie dozwolonych rodzajów mięsa

- [x] **Specyfikacja i baza danych (`docs/01-PRD.md`, `prisma/schema.prisma`, `prisma/migrations/20261214000000_family_allowed_meat_types/migration.sql`):** Dodanie `Family.defaultAllowedMeatTypes` (`String[]`, domyślnie `[]` = Dowolne) wraz z migracją SQL oraz walidacją/generacją klienta Prisma.
- [x] **Klasyfikacja gatunków mięsa i domena białek (`src/lib/ai/meal-plan-protein.ts`, `src/lib/ai/meal-plan-protein.test.ts`):** Typy `MeatType` (8 gatunków), preset `COMMON_MEAT_TYPES`, `normalizeAllowedMeatTypes`, `classifyDishMeatTypes`, `isDishAllowedByMeatTypes`, `buildMeatTypesPromptContext`, rozszerzenie `computeProteinGuidance` i `formatProteinPreviewSummary` oraz testy jednostkowe.
- [x] **Etykiety, schematy Zod, API i strony serwerowe (`src/lib/labels.ts`, `src/lib/ai/schemas.ts`, `src/app/api/family/route.ts`, `src/app/api/family/preferences/route.ts`, `src/app/(dashboard)/family/page.tsx`, `src/app/(dashboard)/plan/page.tsx`, `src/app/(dashboard)/ideas/page.tsx`):** Walidacja i zapis `defaultAllowedMeatTypes` oraz przekazywanie `allowedMeatTypes` w żądaniach AI.
- [x] **Warstwa AI (`src/lib/ai/meal-plan-runner.ts`, `src/app/api/ai/meal-plan/swap-slot/route.ts`, `src/lib/ai/ideas-runner.ts`):** Filtrowanie potraw z bazy Rodziny oraz twarde reguły wykluczeń gatunków mięsa (w tym wędlin i wywarów) w Auto-Planerze, podmianie pojedynczego slotu i Generatorze Pomysłów AI.
- [x] **Wspólny komponent UI i integracja (`src/components/shared/meat-types-selector.tsx`, `src/components/family/family-settings-client.tsx`, `src/components/plan/auto-planner-dialog.tsx`, `src/components/ideas/ideas-client.tsx`):** Pigułki wyboru gatunków z presetem „Podstawowe”, trybem „Dowolne”, spójnością dla diet wege/wegańskich oraz `0%` mięsa.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`, `README.md`):** Podbicie wersji do `1.7.0` i aktualizacja dokumentacji.
- [x] **Weryfikacja końcowa:** `npx prisma validate`, `npx prisma generate`, `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Utrzymanie warunków planu przy podmianie pojedynczego przepisu (`swap-slot`)

- [x] **Kalkulator ograniczeń slotu, walidator kandydatów i doprecyzowane reguły mięs (`src/lib/ai/meal-plan-protein.ts`, `src/lib/ai/meal-plan-protein.test.ts`):** Dodanie `resolveSlotProteinConstraint()`, `validateDishAgainstSlotConstraint()`, `hasOtherDisallowedMeatSpecies()` (dziczyzna), rozdzielenie ogólnych części drobiu od kurczaka, poprawka odmiany „boczek” i żeberek oraz nowe testy jednostkowe.
- [x] **Schematy Zod i persystencja konfiguracji Draftu (`src/lib/ai/schemas.ts`, `src/lib/ai/meal-plan-runner.ts`, `src/components/plan/types.ts`):** Rozszerzenie `swapDraftSlotRequestSchema` o `meatPercent`, `meatScope`, `planSlots` i `currentProteinType` oraz zapisywanie `generationConfig` w `AiMealPlanJob.resultJson` (wstecznie kompatybilne).
- [x] **Utwardzony endpoint podmiany (`src/app/api/ai/meal-plan/swap-slot/route.ts`):** Walidacja sprzeczności wejściowych, spójne filtrowanie `familyDishes` dla `DB_ONLY` i `MIXED`, hierarchia reguł bez sprzeczności w prompcie oraz deterministyczna post-walidacja wyniku z 1 korekcyjnym ponowieniem.
- [x] **Integracja w podglądzie Draftu (`src/components/plan/auto-planner-dialog.tsx`):** Przekazywanie pełnych warunków planu do `swap-slot`, synchronizacja stanu z `generationConfig` po odzyskaniu Draftu z tła, kontekstowe opcje typu białka per slot oraz podgląd aktywnych gatunków mięsa przy pasku bilansu.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`):** Podbicie wersji do `1.7.1` i aktualizacja dokumentacji.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Indywidualny klucz `OPENAI_API_KEY` per Rodzina

- [x] **Baza danych (`prisma/schema.prisma`, `prisma/migrations/20261217000000_family_openai_api_key/migration.sql`):** Dodanie opcjonalnych pól `openAiApiKeyEncrypted`, `openAiApiKeyLast4` i `openAiApiKeyUpdatedAt` na modelu `Family`, dzięki czemu wszystkie istniejące i nowe Rodziny domyślnie korzystają z ukrytego klucza serwera.
- [x] **Konfiguracja środowiska i szyfrowanie AES-256-GCM (`src/lib/env.ts`, `src/lib/crypto.ts`, `src/lib/crypto.test.ts`, `docker-compose.yml`, `.env.example`):** Walidacja opcjonalnej zmiennej `ENCRYPTION_KEY`, moduł `encryptFamilyOpenAiKey` / `decryptFamilyOpenAiKey` z HKDF-SHA256 i AAD=`familyId`, zgodność wsteczna dla klucza pochodnego z `SESSION_SECRET` oraz testy jednostkowe w `npm test`.
- [x] **Fabryka klienta OpenAI i zarządzanie kluczem (`src/lib/ai/client.ts`, `src/lib/rate-limit.ts`, `src/app/api/family/ai-key/route.ts`, `src/app/api/family/route.ts`, `src/app/(dashboard)/family/page.tsx`):** Rozwiązywanie klucza Rodziny z fallbackiem do klucza serwerowego (bez ujawniania klucza serwera i szyfrogramu), endpoint `PUT`/`DELETE /api/family/ai-key` dla roli `OWNER` z rate-limitingiem i `Cache-Control: no-store`.
- [x] **Integracja we wszystkich trasach i runnerach AI (`src/app/api/ai/*`, `src/app/api/meal-plans/commit-draft/route.ts`, `src/lib/ai/meal-plan-runner.ts`, `src/lib/ai/ideas-runner.ts`):** Przełączenie na asynchroniczny `getOpenAiClient` / `getOpenAiClientWithSource`, wczesne sprawdzanie konfiguracji przed zleceniem zadań w tle oraz czytelna obsługa błędów `401`.
- [x] **Interfejs użytkownika (`src/components/family/family-settings-client.tsx`):** Wyświetlanie źródła klucza (bez pokazywania klucza serwerowego), formularz zapisu/podmiany własnego klucza oraz okno potwierdzenia powrotu do domyślnego klucza serwera.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/`, `README.md`):** Podbicie wersji do `1.8.0`, aktualizacja ADR-010 / ADR-018, dokumentacji bezpieczeństwa i README.
- [x] **Weryfikacja końcowa:** `npx prisma validate`, `npx prisma generate`, `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` oraz sprawdzenie braku wycieku klucza serwerowego / szyfrogramu.

---

## Usprawnienia po v1: Ocenianie potraw przez członków Rodziny

- [x] **Baza danych (`prisma/schema.prisma`, `prisma/migrations/20261219000000_dish_ratings/migration.sql`):** Dodanie modelu `DishRating` (1–5 gwiazdek, bez komentarzy, `@@unique([dishId, userId])`, `CHECK (score >= 1 AND score <= 5)`, indeksy po `familyId`, zachowanie ocen historycznych po odejściu członka z Rodziny) oraz walidacja i generacja klienta Prisma.
- [x] **Logika domenowa ocen i testy (`src/lib/dish-ratings.ts`, `src/lib/dish-ratings.test.ts`, `package.json`):** Obliczanie podsumowania ocen (`averageScore`, `ratingsCount`, `myScore`), filtr progu `isDishAllowedByMinRating`, sortowanie, polskie etykiety i odmiana oraz testy jednostkowe w `npm test`.
- [x] **Schematy Zod i endpointy API (`src/lib/ai/schemas.ts`, `src/app/api/dishes/[id]/rating/route.ts`, `src/app/api/dishes/*`, `src/app/api/meal-plans/*`, strony SSR):** Nowe endpointy `PUT`/`DELETE /api/dishes/[id]/rating` oraz dołączenie `ratingSummary` (i listy ocen domowników w `/dishes/[id]`) z pełną izolacją po `session.familyId`.
- [x] **Integracja ocen z AI (`src/lib/ai/meal-plan-runner.ts`, `src/app/api/ai/meal-plan/swap-slot/route.ts`, `src/lib/ai/ideas-runner.ts`):** Przekazywanie `averageRating` i `ratingsCount` do AI, obsługa twardego filtra `minRatingThreshold` w Auto-Planerze i `swap-slot` (z zachowaniem potraw nieocenionych) oraz zapisywanie progu w `generationConfig`.
- [x] **Interfejs użytkownika (`src/components/shared/star-rating.tsx`, `src/components/dishes/dish-rating-dialog.tsx`, `src/components/dishes/dish-detail-client.tsx`, `src/components/dishes/dishes-list-client.tsx`, `src/components/plan/plan-client.tsx`, `src/components/plan/auto-planner-dialog.tsx`):** Gwiazdki 1–5 (bez komentarzy), karta „Oceny Rodziny” w `/dishes/[id]`, oceny, sortowanie i filtry w `/dishes`, szybkie ocenianie z kart posiłków w `/plan` oraz przełącznik progu minimalnej oceny w Auto-Planerze AI.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`, `README.md`):** Podbicie wersji do `1.9.0`, wpis ADR-019 oraz aktualizacja architektury i README.
- [x] **Weryfikacja końcowa:** `npx prisma validate`, `npx prisma generate`, `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Przenoszenie potraw, zamiana z bazy i regeneracja pojedynczego wpisu AI w kalendarzu

- [x] **Specyfikacja (`docs/01-PRD.md`, `docs/04-TASKS.md`):** Dodanie User Stories (US-D3, US-D4, US-D5) i wymagań funkcjonalnych dla operacji na pojedynczych wpisach kalendarza.
- [x] **Logika domenowa i testy jednostkowe (`src/lib/meal-plan-operations.ts`, `src/lib/meal-plan-operations.test.ts`, `package.json`):** Wykrywanie par 2-dniowych (`findPairedLeftoverEntry`), daty docelowej Dnia 2, kolizji/Swap (`findSwapCandidateInSlot`), filtrowania/sortowania potraw do zamiany (`filterAndSortDishesForSwap`) oraz testy `node --test`.
- [x] **Wspólny silnik podmiany AI (`src/lib/ai/meal-plan-slot-swap.ts`, `src/app/api/ai/meal-plan/swap-slot/route.ts`):** Refaktoryzacja logiki podmiany pojedynczego slotu AI bez zmiany kontraktu API `swap-slot`.
- [x] **Schematy Zod i endpointy API (`src/lib/ai/schemas.ts`, `src/lib/meal-plan-entry-dto.ts`, `PATCH /api/meal-plans/[id]`, `POST /api/meal-plans/[id]/move`, `POST /api/ai/meal-plan/regenerate-entry`, `POST /api/meal-plans/[id]/apply-proposal`):** Transakcyjne przenoszenie/Swap, zamiana z bazy z opcją Dnia 2, generacja pojedynczej propozycji AI (z rate-limitingiem i pełnym kontekstem tygodnia) oraz atomowy zapis propozycji z opcjonalnym utworzeniem `Dish`.
- [x] **Interfejs użytkownika (`/plan`):** Menu akcji `EntryActionsMenu`, Drag & Drop na desktopie, `MoveEntryDialog`, `SwapDishFromDbDialog`, `RegenerateEntryDialog` oraz integracja w `PlanClient`, `PlanPage` i `types.ts`.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`, `docs/05-CONTEXT.md`, `README.md`):** Podbicie wersji do `1.10.0`, wpis ADR-020 i aktualizacja architektury.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.

---

## Usprawnienia po v1: Poprawka sumowania porcji obu dni dla dań na 2 dni na Liście Zakupów

- [x] **Specyfikacja (`docs/01-PRD.md`, `docs/02-ARCHITECTURE.md`, `docs/04-TASKS.md`):** Zaktualizowanie opisu `isLeftover` i algorytmu agregacji (sumowanie porcji Dzień 1 + Dzień 2, gdy Dzień 1 mieści się w zakresie dat, oraz pomijanie samego Dnia 2 spoza zakresu).
- [x] **Silnik agregacji (`src/lib/shopping-aggregator.ts`):** Dodanie `MAX_LEFTOVER_LOOKAHEAD_DAYS`, `ShoppingRangeOptions`, `selectEntriesForShoppingRange` oraz aktualizacja `aggregateShoppingIngredients` z zachowaniem czystości modułu pod `node --test`.
- [x] **Endpoint listy zakupów (`src/app/api/shopping-lists/route.ts`):** Pobranie wpisów w oknie `[dateFrom, dateTo + 3 dni]` (w tym `isLeftover`) i przekazanie zakresu `{ dateFrom, dateTo }` do `aggregateShoppingIngredients`.
- [x] **Prompt Auto-Planera AI (`src/lib/ai/meal-plan-runner.ts`):** Doprecyzowanie, że `servings` to porcje dzienne (w oba dni dla dań 2-dniowych), a składniki w `newDishes` odpowiadają `defaultServings`.
- [x] **Komunikaty UI (`plan-client.tsx`, `move-entry-dialog.tsx`, `shopping-client.tsx`, `auth-shell.tsx`):** Ujednolicenie opisów i podpowiedzi po polsku do nowej semantyki `Dzień 2`.
- [x] **Testy jednostkowe (`src/lib/shopping-aggregator.test.ts`):** Pokrycie par 2-dniowych (`4+4=8`, `defaultServings=8`, różne porcje), granicy tygodnia (`dateTo + 1`), osieroconego `isLeftover`, odstępu dni i tego samego dnia.
- [x] **Wersjonowanie, Changelog i dokumentacja (`package.json`, `CHANGELOG.md`, `src/lib/changelog.ts`, `README.md`, `docs/05-CONTEXT.md`):** Podbicie wersji do `1.10.1`, dodanie `ADR-021` (rewizja `ADR-006`) i aktualizacja README.
- [x] **Weryfikacja końcowa:** `npm test`, `npx tsc --noEmit`, `npm run lint` oraz `npm run build` przechodzą bez błędów.
