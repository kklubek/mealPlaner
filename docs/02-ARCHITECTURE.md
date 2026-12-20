# 02-ARCHITECTURE: Architektura Systemu Planer Posiłków

## 1. Stos technologiczny

- **Framework aplikacyjny:** Next.js (App Router, TypeScript w trybie `strict`, `output: 'standalone'` w `next.config.ts`).
- **Warstwa UI:** Tailwind CSS + komponenty w stylu shadcn/ui (Radix primitives + `class-variance-authority` + `clsx` + `tailwind-merge`) + ikony `lucide-react`.
- **Baza danych i ORM:** PostgreSQL 16 + Prisma ORM (`@prisma/client`, `prisma`).
- **Walidacja:** `zod` (współdzielone schematy walidacji wejścia API, formularzy oraz OpenAI Structured Outputs).
- **Autoryzacja i kryptografia:** `bcryptjs` (koszt >= 12 rund), `jose` (podpisane JWT HS256 w ciasteczku `httpOnly`), natywny moduł Node `crypto` (`randomBytes` dla kodów zaproszeń, `AES-256-GCM` + `HKDF-SHA256` dla szyfrowania indywidualnych kluczy OpenAI Rodzin).
- **Warstwa AI:** Oficjalne SDK `openai` korzystające wyłącznie z **OpenAI Responses API** (`openai.responses.create`) oraz listowania modeli (`openai.models.list()`).
- **Wdrożenie:** Wielostopniowy `Dockerfile` (Node 22 Alpine, użytkownik non-root) + `docker-compose.yml` z dwiema usługami (`app`, `db`).

---

## 2. Docelowa struktura katalogów

```text
mealPlaner/
├── docs/
│   ├── 01-PRD.md
│   ├── 02-ARCHITECTURE.md
│   ├── 03-SECURITY.md
│   ├── 04-TASKS.md
│   └── 05-CONTEXT.md
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│       ├── migration_lock.toml
│       ├── 20261130000000_init/
│       │   └── migration.sql
│       ├── 20261130000001_meal_plan_custom_title/
│       │   └── migration.sql
│       ├── 20261202000000_ai_meal_plan_jobs/
│       │   └── migration.sql
│       ├── 20261203000000_ai_ideas_jobs/
│       │   └── migration.sql
│       ├── 20261207000000_family_diet_preferences/
│       │   └── migration.sql
│       ├── 20261214000000_family_allowed_meat_types/
│       │   └── migration.sql
│       ├── 20261217000000_family_openai_api_key/
│       │   └── migration.sql
│       └── 20261219000000_dish_ratings/
│           └── migration.sql
├── public/
│   ├── manifest.json
│   └── icons/
│       ├── icon.svg
│       ├── icon-192x192.png
│       ├── icon-512x512.png
│       └── apple-touch-icon.png
├── src/
│   ├── middleware.ts                  # Nagłówki bezpieczeństwa, ochrona tras, CSRF/Origin check
│   ├── app/
│   │   ├── icon.svg
│   │   ├── layout.tsx                 # Root layout (lang="pl", PWA meta)
│   │   ├── page.tsx                   # Przekierowanie do /plan lub /login
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   └── onboarding/page.tsx
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx             # Nawigacja desktop (sidebar) + mobile (bottom bar)
│   │   │   ├── plan/page.tsx
│   │   │   ├── dishes/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── new/page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── ideas/page.tsx
│   │   │   ├── shopping/page.tsx
│   │   │   ├── family/page.tsx
│   │   │   └── changelog/page.tsx
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── auth/
│   │       │   ├── register/route.ts
│   │       │   ├── login/route.ts
│   │       │   ├── logout/route.ts
│   │       │   └── me/route.ts
│   │       ├── family/
│   │       │   ├── route.ts           # GET dane rodziny, PATCH nazwa / ustawienia AI
│   │       │   ├── ai-key/route.ts    # PUT/DELETE szyfrowany indywidualny klucz OpenAI Rodziny (OWNER)
│   │       │   ├── preferences/route.ts # PATCH domyślne preferencje żywieniowe Rodziny
│   │       │   ├── create/route.ts    # POST utworzenie nowej rodziny
│   │       │   ├── join/route.ts      # POST dołączenie po kodzie zaproszenia
│   │       │   ├── invite/rotate/route.ts
│   │       │   └── members/[userId]/route.ts
│   │       ├── ai/
│   │       │   ├── models/route.ts    # GET pobranie i filtrowanie modeli OpenAI
│   │       │   ├── test/route.ts      # POST test połączenia z wybranym modelem
│   │       │   ├── dishes/
│   │       │   │   ├── enrich/route.ts
│   │       │   │   └── import-url/route.ts # POST bezpieczny import przepisu z linku URL
│   │       │   ├── ideas/
│   │       │   │   ├── route.ts       # GET aktywne zadanie, POST zlecenie pomysłów w tle (202)
│   │       │   │   └── [jobId]/route.ts # GET status zadania i wygenerowane pomysły AI
│   │       │   └── meal-plan/
│   │       │       ├── route.ts       # GET aktywne zadanie, POST zlecenie planu w tle (202)
│   │       │       ├── [jobId]/route.ts # GET status zadania i wynik Draftu AI
│   │       │       ├── swap-slot/route.ts # POST podmiana pojedynczego slotu Draftu przez AI
│   │       │       └── regenerate-entry/route.ts # POST ponowna generacja pojedynczego wpisu z kalendarza (podgląd AI)
│   │       ├── dishes/
│   │       │   ├── route.ts           # GET lista z filtrami i ocenami, POST nowa potrawa
│   │       │   └── [id]/
│   │       │       ├── route.ts       # GET, PATCH, DELETE potrawa (+ ratingSummary i oceny domowników)
│   │       │       └── rating/route.ts # PUT/DELETE ocena potrawy (1–5 gwiazdek) bieżącego użytkownika
│   │       ├── meal-plans/
│   │       │   ├── route.ts           # GET zakres dat, POST wpis
│   │       │   ├── [id]/
│   │       │   │   ├── route.ts       # PATCH (+ opcja updatePairedLeftover), DELETE wpis
│   │       │   │   ├── move/route.ts  # POST przenoszenie / zamiana miejscami (Swap) + Dzień 2
│   │       │   │   └── apply-proposal/route.ts # POST atomowe zastosowanie propozycji AI (+ opcjonalny zapis Dish)
│   │       │   ├── copy/route.ts      # POST kopiowanie posiłku na kolejny dzień
│   │       │   └── commit-draft/route.ts # POST transakcyjne zatwierdzenie planu AI
│   │       └── shopping-lists/
│   │           ├── route.ts           # GET listy, POST generuj z zakresu dat
│   │           ├── [id]/route.ts      # GET szczegóły, DELETE lista
│   │           ├── [id]/clear-checked/route.ts # POST usunięcie odhaczonych pozycji
│   │           └── [id]/items/
│   │               ├── route.ts       # POST dodaj produkt ręcznie
│   │               └── [itemId]/route.ts # PATCH zaznacz/odznacz, DELETE pozycja
│   ├── components/
│   │   ├── ui/                        # Komponenty bazowe (Button, Input, Dialog, Card, Badge, Skeleton...)
│   │   ├── auth/                      # AuthShell, formularze logowania, rejestracji i onboardingu
│   │   ├── layout/                    # AppShell (sidebar desktop + dolna nawigacja mobile)
│   │   ├── dishes/                    # m.in. DishRatingDialog (szybka ocena z kalendarza)
│   │   ├── ideas/
│   │   ├── plan/
│   │   ├── shopping/
│   │   ├── family/
│   │   └── shared/                    # Współdzielone kontrolki domenowe (MeatTypesSelector, StarRating)
│   └── lib/
│       ├── prisma.ts                  # Singleton PrismaClient
│       ├── env.ts                     # Walidacja zmiennych środowiskowych przez zod
│       ├── crypto.ts                  # Szyfrowanie AES-256-GCM + HKDF-SHA256 dla kluczy OpenAI Rodzin
│       ├── crypto.test.ts             # Testy jednostkowe szyfrowania AES-256-GCM (node --test)
│       ├── auth.ts                    # Haszowanie bcryptjs, JWT jose, requireSession/requireFamilySession
│       ├── session-token.ts           # Edge-safe podpisywanie i weryfikacja JWT (jose/jwt/*)
│       ├── rate-limit.ts              # In-memory sliding window rate-limiter + ekstrakcja IP za Cloudflare
│       ├── recipe-parser.ts           # Ekstraktor schema.org/Recipe (JSON-LD i Microdata) + oczyszczanie HTML + limity LLM10
│       ├── recipe-parser.test.ts      # Testy jednostkowe parsera przepisów (node --test)
│       ├── safe-fetch.ts              # Kontrolowany fetcher HTTP/HTTPS z ochroną SSRF i DNS pinning
│       ├── safe-fetch.test.ts         # Testy jednostkowe walidacji URL i blokad IP/SSRF (node --test)
│       ├── security.ts                # Walidacja URL (http/https), sanityzacja błędów, sprawdzenie Origin
│       ├── url.ts                     # Czysty helper isSafeHttpUrl(url) dla serwera i klienta
│       ├── ai/
│       │   ├── client.ts              # Fabryka getOpenAiClient(familyId) + resolveAiModel(familyId)
│       │   ├── models.ts              # Filtrowanie i sortowanie modeli OpenAI
│       │   ├── links.ts               # Deterministyczne linki wyszukiwania (Google, Kwestia Smaku, AniaGotuje)
│       │   ├── ideas-runner.ts        # Wykonanie zadań Generatora Pomysłów w tle + wygaszanie + walidacja wyniku
│       │   ├── meal-plan-diversity.ts # Ekstrakcja składników, recentMeals, adaptacyjny MIXED, normalizacja nowości
│       │   ├── meal-plan-diversity.test.ts # Testy jednostkowe logiki różnorodności (node --test)
│       │   ├── meal-plan-protein.ts   # Klasyfikacja potraw (MEAT/FISH/VEGETARIAN + 8 gatunków mięsa), filtr mięs i kalkulator bilansu białek
│       │   ├── meal-plan-protein.test.ts # Testy jednostkowe modułu bilansu białek (node --test)
│       │   ├── meal-plan-runner.ts    # Wykonanie zadań Auto-Planera w tle + wygaszanie + parseStoredDraft
│       │   ├── meal-plan-slot-swap.ts # Wspólny silnik podmiany pojedynczego slotu AI (Draft + kalendarz)
│       │   ├── recipe-instructions.ts # Rozwijanie szczegółowych przepisów krok po kroku wyłącznie z istniejących składników
│       │   ├── responses.ts           # Wspólny wrapper OpenAI Responses API (retry przy max_output_tokens, reasoning.effort=low, fallbacki)
│       │   ├── responses.test.ts      # Testy jednostkowe wrappera Responses API (node --test)
│       │   └── schemas.ts             # Schematy zod dla Structured Outputs
│       ├── shopping-aggregator.ts     # Agregacja składników, skalowanie, konwersja g->kg i ml->l
│       ├── shopping-aggregator.test.ts # Testy jednostkowe silnika agregacji (node --test)
│       ├── dish-ratings.ts            # Podsumowania ocen (1–5 gwiazdek), próg min. oceny, sortowanie i etykiety
│       ├── dish-ratings.test.ts       # Testy jednostkowe modułu ocen (node --test)
│       ├── meal-plan-schedule.ts      # Wyznaczanie pierwszego wolnego dnia dla wybranych slotów
│       ├── meal-plan-schedule.test.ts # Testy jednostkowe planowania dat startowych (node --test)
│       ├── meal-plan-operations.ts    # Wykrywanie par 2-dniowych, kolizji Swap oraz filtrowanie/sortowanie zamiany potraw
│       ├── meal-plan-operations.test.ts # Testy jednostkowe operacji na kalendarzu (node --test)
│       ├── meal-plan-entry-dto.ts     # Wspólny serializer MealPlanEntry -> MealPlanEntryDto z ratingSummary
│       ├── date-utils.ts              # Czyste helpery dat UTC (YYYY-MM-DD) i polskie nazwy dni
│       ├── utils.ts                   # Helper cn() (clsx + tailwind-merge)
│       ├── ui-theme.ts                # Spójna mapa kolorów i ikon domenowych (sloty, kategorie, działy)
│       ├── changelog.ts               # Wersja aplikacji (z package.json) oraz strukturalny dziennik zmian
│       └── labels.ts                  # Polskie etykiety enumów i stałe UI
├── Dockerfile
├── docker-entrypoint.sh
├── docker-compose.yml
├── CHANGELOG.md
├── .env.example
├── README.md
├── next.config.ts
├── tsconfig.json
└── package.json
```

---

## 3. Projekt schematu bazy danych (`prisma/schema.prisma`)

Wszystkie zapytania na zasobach rodzinnych (`Dish`, `MealPlanEntry`, `ShoppingList`, `ShoppingListItem`, `AiMealPlanJob`) muszą być filtrowane po `familyId` pobranym z zweryfikowanej sesji serwera.

```prisma
generator client {
  provider      = "prisma-client-js"
  binaryTargets = ["native", "linux-musl-openssl-3.0.x"]
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum FamilyRole {
  OWNER
  MEMBER
}

enum DishCategory {
  BREAKFAST
  SOUP
  MAIN_COURSE
  ONE_POT
  DINNER
  SNACK_DESSERT
}

enum IngredientUnit {
  G
  KG
  ML
  L
  SZT
  LYZKA
  LYZECZKA
  SZKLANKA
  OPAKOWANIE
}

enum ShoppingCategory {
  PRODUCE
  MEAT_FISH
  DAIRY
  BAKERY
  DRY_GOODS
  SPICES
  OTHER
}

enum MealSlot {
  BREAKFAST
  SOUP
  MAIN
  DINNER
  SNACK
}

enum AiJobStatus {
  PENDING
  COMPLETED
  FAILED
}

enum MeatPreferenceScope {
  MAIN_ONLY
  ALL_SLOTS
}

enum FishPreference {
  NONE
  OCCASIONAL
  ANY
}

model Family {
  id                         String              @id @default(cuid())
  name                       String
  inviteCode                 String              @unique
  aiModel                    String?
  openAiApiKeyEncrypted      String?             @db.Text
  openAiApiKeyLast4          String?
  openAiApiKeyUpdatedAt      DateTime?
  defaultDiets               String[]            @default(["STANDARD"])
  defaultServings            Int                 @default(4)
  defaultMeatPercent         Int                 @default(50)
  defaultMeatScope           MeatPreferenceScope @default(MAIN_ONLY)
  defaultFishPreference      FishPreference      @default(OCCASIONAL)
  defaultMeatlessOrFishFriday Boolean            @default(false)
  defaultAllowedMeatTypes    String[]            @default([])
  createdAt                  DateTime            @default(now())
  updatedAt                  DateTime            @updatedAt

  members        User[]
  dishes         Dish[]
  mealPlan       MealPlanEntry[]
  shoppingLists  ShoppingList[]
  aiMealPlanJobs AiMealPlanJob[]
  aiIdeasJobs    AiIdeasJob[]
  dishRatings    DishRating[]
}

model User {
  id           String      @id @default(cuid())
  email        String      @unique
  passwordHash String
  name         String
  role         FamilyRole?
  familyId     String?
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt

  family       Family?     @relation(fields: [familyId], references: [id], onDelete: SetNull)
  dishRatings  DishRating[]

  @@index([familyId])
}

model Dish {
  id              String          @id @default(cuid())
  familyId        String
  name            String
  category        DishCategory
  defaultServings Int             @default(4)
  prepTimeMinutes Int?
  instructions    String?         @db.Text
  sourceUrl       String?
  tags            String[]        @default([])
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt

  family          Family          @relation(fields: [familyId], references: [id], onDelete: Cascade)
  ingredients     Ingredient[]
  mealPlanEntries MealPlanEntry[]
  ratings         DishRating[]

  @@index([familyId])
  @@index([familyId, category])
}

model Ingredient {
  id               String           @id @default(cuid())
  dishId           String
  name             String
  amount           Float
  unit             IngredientUnit
  shoppingCategory ShoppingCategory

  dish             Dish             @relation(fields: [dishId], references: [id], onDelete: Cascade)

  @@index([dishId])
}

model MealPlanEntry {
  id          String   @id @default(cuid())
  familyId    String
  dishId      String?
  customTitle String?
  date        DateTime @db.Date
  slot        MealSlot
  servings    Int      @default(4)
  isLeftover  Boolean  @default(false)
  notes       String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  family      Family   @relation(fields: [familyId], references: [id], onDelete: Cascade)
  dish        Dish?    @relation(fields: [dishId], references: [id], onDelete: Cascade)

  @@index([familyId, date])
  @@index([dishId])
}

model ShoppingList {
  id        String             @id @default(cuid())
  familyId  String
  title     String
  dateFrom  DateTime?          @db.Date
  dateTo    DateTime?          @db.Date
  createdAt DateTime           @default(now())
  updatedAt DateTime           @updatedAt

  family    Family             @relation(fields: [familyId], references: [id], onDelete: Cascade)
  items     ShoppingListItem[]

  @@index([familyId, createdAt])
}

model ShoppingListItem {
  id               String           @id @default(cuid())
  shoppingListId   String
  name             String
  amount           Float?
  unit             IngredientUnit?
  shoppingCategory ShoppingCategory @default(OTHER)
  checked          Boolean          @default(false)
  isManual         Boolean          @default(false)
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt

  shoppingList     ShoppingList     @relation(fields: [shoppingListId], references: [id], onDelete: Cascade)

  @@index([shoppingListId])
}

model AiMealPlanJob {
  id           String      @id @default(cuid())
  familyId     String
  createdById  String?
  status       AiJobStatus @default(PENDING)
  model        String?
  resultJson   Json?
  errorMessage String?
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt
  completedAt  DateTime?

  family       Family      @relation(fields: [familyId], references: [id], onDelete: Cascade)

  @@index([familyId, createdAt])
  @@index([familyId, status])
}

model AiIdeasJob {
  id           String      @id @default(cuid())
  familyId     String
  createdById  String?
  status       AiJobStatus @default(PENDING)
  model        String?
  resultJson   Json?
  errorMessage String?
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt
  completedAt  DateTime?

  family       Family      @relation(fields: [familyId], references: [id], onDelete: Cascade)

  @@index([familyId, createdAt])
  @@index([familyId, status])
}

model DishRating {
  id        String   @id @default(cuid())
  familyId  String
  dishId    String
  userId    String
  score     Int
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  family    Family   @relation(fields: [familyId], references: [id], onDelete: Cascade)
  dish      Dish     @relation(fields: [dishId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([dishId, userId])
  @@index([familyId, dishId])
  @@index([familyId, userId])
}
```

---

## 4. Kontrakt API (Route Handlers)

Wszystkie endpointy poza `/api/health`, `/api/auth/login`, `/api/auth/register` i `/api/auth/logout` wymagają ważnej sesji JWT. Wszystkie zasoby domenowe wymagają dodatkowo `session.familyId !== null`.

| Endpoint | Metody | Autoryzacja / Rola | Rate-Limit | Przeznaczenie |
| --- | --- | --- | --- | --- |
| `/api/health` | `GET` | Publiczny | Brak / lekki | Healthcheck kontenera (sprawdzenie połączenia z DB `SELECT 1`) |
| `/api/auth/register` | `POST` | Publiczny | Tak (IP) | Rejestracja konta (`email`, `name`, `password`, opcjonalnie `accessCode` lub `inviteCode` gdy ustawiono `REGISTRATION_ACCESS_CODE`) i wystawienie sesji |
| `/api/auth/login` | `POST` | Publiczny | Tak (IP) | Logowanie i wystawienie ciasteczka `httpOnly` |
| `/api/auth/logout` | `POST` | Sesja / Publiczny | Brak | Usunięcie ciasteczka sesyjnego |
| `/api/auth/me` | `GET` | Sesja | Brak | Dane zalogowanego użytkownika oraz aktualnej Rodziny |
| `/api/family/create` | `POST` | Sesja (`familyId == null`) | Tak (IP + User) | Utworzenie nowej Rodziny (wymaga `accessCode`, gdy ustawiono `REGISTRATION_ACCESS_CODE`) z losowym `inviteCode` i rolą `OWNER` |
| `/api/family/join` | `POST` | Sesja (`familyId == null`) | Tak (IP + User) | Dołączenie do Rodziny po `inviteCode` z rolą `MEMBER` |
| `/api/family` | `GET`, `PATCH` | Sesja + Rodzina (`PATCH`: `OWNER`) | Standardowy | Pobranie danych Rodziny/członków/preferencji/statusu klucza API; aktualizacja nazwy lub `aiModel` |
| `/api/family/ai-key` | `PUT`, `DELETE` | `OWNER` | Tak (`FAMILY_AI_KEY`) | Zapis zaszyfrowanego (AES-256-GCM) indywidualnego klucza OpenAI Rodziny lub usunięcie i powrót do klucza serwera |
| `/api/family/preferences` | `PATCH` | Sesja + Rodzina (`OWNER`/`MEMBER`) | Standardowy | Aktualizacja domyślnych preferencji żywieniowych Rodziny (`defaultDiets`, `defaultServings`, `defaultMeatPercent`, `defaultMeatScope`, `defaultAllowedMeatTypes`, `defaultFishPreference`, `defaultMeatlessOrFishFriday`) |
| `/api/family/invite/rotate` | `POST` | `OWNER` | Tak (User) | Wygenerowanie nowego kryptograficznie losowego `inviteCode` |
| `/api/family/members/[userId]` | `DELETE` | `OWNER` (lub `self` dla `MEMBER`) | Standardowy | Usunięcie członka z Rodziny lub opuszczenie Rodziny |
| `/api/ai/models` | `GET` | `OWNER` | Tak (Family) | Pobranie listy modeli przez `openai.models.list()`, filtracja i sortowanie |
| `/api/ai/test` | `POST` | `OWNER` | Tak (Family) | Testowe zapytanie do Responses API dla wskazanego/zapisanego modelu |
| `/api/dishes` | `GET`, `POST` | Sesja + Rodzina | Standardowy | Lista potraw (szukanie, kategoria, tagi) oraz tworzenie potrawy ze składnikami |
| `/api/dishes/[id]` | `GET`, `PATCH`, `DELETE` | Sesja + Rodzina | Standardowy | Szczegóły (wraz z `ratingSummary` i ocenami domowników), edycja i usuwanie potrawy (zawsze z `where: { id, familyId }`) |
| `/api/dishes/[id]/rating` | `PUT`, `DELETE` | Sesja + Rodzina | Standardowy | Zapis/aktualizacja lub usunięcie oceny (`1–5` gwiazdek) zalogowanego użytkownika dla potrawy Rodziny |
| `/api/ai/dishes/enrich` | `POST` | Sesja + Rodzina | Tak (Family) | Uzupełnienie składników i przepisu dla potrawy przez Responses API |
| `/api/ai/dishes/import-url` | `POST` | Sesja + Rodzina | Tak (Family) | Kontrolowane pobranie strony przepisu (SSRF-safe), ekstrakcja JSON-LD/HTML i strukturyzacja przez Responses API |
| `/api/ai/ideas` | `GET`, `POST` | Sesja + Rodzina | Tak (Family) | `GET`: sprawdzenie aktywnego zadania w tle; `POST`: zlecenie 5 pomysłów AI w tle (`202 Accepted` + `jobId`, `409` przy aktywnym zadaniu) |
| `/api/ai/ideas/[jobId]` | `GET` | Sesja + Rodzina | Brak (polling) | Pobranie statusu zadania (`PENDING` / `COMPLETED` / `FAILED`) i wygenerowanych pomysłów z `Cache-Control: no-store` |
| `/api/meal-plans` | `GET`, `POST` | Sesja + Rodzina | Standardowy | Pobranie kalendarza z zakresu dat; dodanie wpisu posiłku |
| `/api/meal-plans/[id]` | `PATCH`, `DELETE` | Sesja + Rodzina | Standardowy | Zmiana porcji, flagi `isLeftover`, daty/slotu, podmiana `dishId` (z opcją `updatePairedLeftover` dla Dnia 2) lub usunięcie wpisu |
| `/api/meal-plans/[id]/move` | `POST` | Sesja + Rodzina | Standardowy | Transakcyjne przeniesienie wpisu na inny dzień/slot, atomowa zamiana miejscami (`swapWithEntryId`) oraz opcjonalne przesunięcie powiązanego Dnia 2 |
| `/api/meal-plans/[id]/apply-proposal` | `POST` | Sesja + Rodzina | Standardowy | Transakcyjne zastosowanie wygenerowanej propozycji AI dla wpisu (z opcjonalnym utworzeniem nowej potrawy `Dish` w bazie i aktualizacją Dnia 2) |
| `/api/meal-plans/copy` | `POST` | Sesja + Rodzina | Standardowy | Skopiowanie wpisu na kolejny dzień (opcjonalnie z `isLeftover = true`) |
| `/api/ai/meal-plan` | `GET`, `POST` | Sesja + Rodzina | Tak (Family) | `GET`: sprawdzenie aktywnego zadania w tle; `POST`: zlecenie wygenerowania Draftu planu w tle (`202 Accepted` + `jobId`, `409` przy aktywnym zadaniu) |
| `/api/ai/meal-plan/[jobId]` | `GET` | Sesja + Rodzina | Brak (polling) | Pobranie statusu zadania (`PENDING` / `COMPLETED` / `FAILED`) i gotowego Draftu z `Cache-Control: no-store` |
| `/api/ai/meal-plan/swap-slot` | `POST` | Sesja + Rodzina | Tak (Family) | Wygenerowanie alternatywnej propozycji AI dla pojedynczego slotu w Drafcie z uwzględnieniem reszty planu i historii |
| `/api/ai/meal-plan/regenerate-entry` | `POST` | Sesja + Rodzina | Tak (Family) | Wygenerowanie podglądu alternatywnej propozycji AI dla istniejącego wpisu w kalendarzu (z kontekstem tygodnia i preferencji Rodziny) |
| `/api/meal-plans/commit-draft` | `POST` | Sesja + Rodzina | Standardowy (oraz AI przy `expandNewDishInstructions`) | Transakcyjne zapisanie nowości AI (opcjonalne, z opcją równoległego rozwinięcia szczegółowych przepisów przed transakcją bez zmiany składników) oraz wpisów w kalendarzu |
| `/api/shopping-lists` | `GET`, `POST` | Sesja + Rodzina | Standardowy | Lista zakupów Rodziny oraz wygenerowanie nowej listy z agregacją składników |
| `/api/shopping-lists/[id]` | `GET`, `DELETE` | Sesja + Rodzina | Standardowy | Pobranie pozycji listy (dla pollingu w Trybie Sklepu) oraz usunięcie listy |
| `/api/shopping-lists/[id]/items` | `POST` | Sesja + Rodzina | Standardowy | Dodanie produktu ręcznie spoza planu |
| `/api/shopping-lists/[id]/items/[itemId]` | `PATCH`, `DELETE` | Sesja + Rodzina | Standardowy | Przełączenie `checked`, edycja lub usunięcie pozycji z listy |
| `/api/shopping-lists/[id]/clear-checked` | `POST` | Sesja + Rodzina | Standardowy | Usunięcie wszystkich kupionych (`checked: true`) pozycji z listy |

---

## 5. Architektura integracji z OpenAI Responses API

### Fabryka klienta OpenAI (`getOpenAiClient` / `getOpenAiClientWithSource`)
- Endpointy AI nie korzystają bezpośrednio z globalnego singletona OpenAI, lecz wywołują `await getOpenAiClient(familyId)` (lub `await getOpenAiClientWithSource(familyId)`) z `src/lib/ai/client.ts`.
- Funkcja sprawdza w bazie pole `Family.openAiApiKeyEncrypted` dla `familyId`:
  - Jeśli Rodzina ma zapisany własny klucz, odszyfrowuje go w `src/lib/crypto.ts` (AES-256-GCM + HKDF-SHA256 z AAD = `family:<familyId>:openai-api-key`, z użyciem `ENCRYPTION_KEY` lub fallbacku opartego o `SESSION_SECRET`) i tworzy klienta OpenAI z tym kluczem (`keySource: "family"`).
  - W przeciwnym razie (w tym dla wszystkich dotychczasowych i nowych Rodzin bez własnego klucza) używa domyślnego serwerowego `process.env.OPENAI_API_KEY` (`keySource: "server"`).
  - Gdy ani Rodzina, ani serwer nie posiadają klucza, rzuca `AiConfigError` (`400`) z czytelnym komunikatem po polsku.
- Wartość serwerowego `OPENAI_API_KEY` nigdy nie jest przekazywana do komponentów klienckich ani zwracana w odpowiedziach API (`FamilyAiKeySummary` zawiera wyłącznie bezpieczne metadane: `source`, `hasCustomKey`, `hasServerKey`, `customKeyLast4` wyłącznie dla `OWNER` przy własnym kluczu oraz `customKeyUpdatedAt`).

### Zasada wyboru modelu (`resolveAiModel`)
1. Backend pobiera rekord `Family` po `session.familyId`.
2. Jeśli `family.aiModel` jest ustawione i niepuste – używa go.
3. W przeciwnym razie używa `process.env.OPENAI_DEFAULT_MODEL`.
4. Jeśli żadna wartość nie jest dostępna, zwraca czytelny błąd konfiguracyjny po polsku (`400 Bad Request`) z zachętą do ustawienia modelu w zakładce `Rodzina -> Ustawienia AI`.
5. ID modelu jest zawsze walidowane pod kątem bezpiecznych znaków (`/^[a-zA-Z0-9._:-]{2,100}$/`).

### Filtrowanie dostępnych modeli (`GET /api/ai/models`)
- Wywołanie `openai.models.list()`.
- Odrzucenie modeli, których `id` zawiera (case-insensitive) którykolwiek z ciągów wykluczonych:
  `embedding`, `whisper`, `tts`, `dall-e`, `moderation`, `audio`, `realtime`, `transcribe`, `sora`, `babbage`, `davinci`.
- Sortowanie malejąco po polu `created` (najnowsze modele na początku listy).

### Structured Outputs, budżety tokenów i `web_search`
- Wszystkie wywołania generujące dane domenowe korzystają z `openai.responses.create` ze schematem JSON wygenerowanym z `zod` (np. przez `zodTextFormat` z `openai/helpers/zod` lub jawnym JSON Schema walidowanym następnie przez `zod.parse()`).
- **Wspólny mechanizm limitów `max_output_tokens`, ponowień, `temperature` i `reasoning.effort = "low"` (`src/lib/ai/responses.ts`):** Wszystkie funkcje AI generujące strukturalny JSON (`ideas-runner.ts`, `meal-plan-runner.ts`, `swap-slot`, `dishes/enrich`, `dishes/import-url`, `recipe-instructions.ts`) wywołują `createStructuredResponseWithRetry()`. Gdy model przerwie generowanie z powodu `incomplete_details.reason === "max_output_tokens"`, moduł automatycznie ponawia zapytanie z wyższym budżetem tokenów wyjściowych, zwięzłym wariantem instrukcji (`COMPACT`/`ULTRA_COMPACT`) oraz `reasoning: { effort: "low" }` (jeśli zużyto `reasoning_tokens`), stosując przy błędach `400`/`404` bezpieczny fallback kompatybilności (zdjęcie `reasoning`, zdjęcie nieobsługiwanego `temperature` z zapamiętaniem modelu w pamięci runtime, ograniczenie `max_output_tokens` do `16000` lub wyłączenie `tools`).
- **Separacja instrukcji od danych użytkownika:** Rola systemowa i ścisłe reguły formatowania trafiają do parametru `instructions`, natomiast dane użytkownika (składniki w lodówce, uwagi do planu, nazwy potraw) są przekazywane wyłącznie w `input` jako strukturalne dane.
- **Tryb hybrydowy linków i fallback `web_search`:**
  - Linki wyszukiwania (*Google*, *Kwestia Smaku*, *AniaGotuje*) generowane są zawsze deterministycznie w kodzie po stronie serwera/klienta (`encodeURIComponent`).
  - Gdy użytkownik włączy przełącznik `Web Search`, zapytanie do `openai.responses.create` dołącza `tools: [{ type: 'web_search_preview', user_location: { type: 'approximate', country: 'PL' } }]` (typ narzędzia w SDK `openai@4.104.0`).
  - Jeśli wywołanie zakończy się błędem informującym o braku wsparcia narzędzia przez wybrany model (np. `400` / unsupported tool), backend loguje ostrzeżenie bez sekretów i natychmiast ponawia zapytanie bez `tools`, dołączając do odpowiedzi flagę `webSearchFallbackUsed: true`.
  - Każdy URL zwrócony w odpowiedzi lub cytowaniach jest walidowany przez `isSafeHttpUrl()` (wyłącznie `http:` / `https:`) przed zwróceniem do klienta.

### Profil smaków Rodziny i wykluczenia w Generatorze Pomysłów (`POST /api/ai/ideas`)
- W trybie `TASTE_DISCOVERY` przy włączonym `useFamilyTasteProfile: true` backend pobiera z bazy kompaktową listę zapisanych potraw tej Rodziny (`where: { familyId: session.familyId }`, limit maks. 80 rekordów: `name`, `category`, `tags`) i przekazuje ją w `input` do Responses API, instruując model w `instructions`, aby wydedukował profil smakowy i zaproponował **nowe** potrawy niebędące duplikatami tej listy (wraz z polem `matchReason`).
- Przy akcji **„Wyszukaj inne”** klient przesyła w żądaniu tablicę `excludeTitles` (maks. 30 tytułów z bieżącej sesji wyszukiwania, po maks. 120 znaków każdy). Backend przekazuje ją w `input`, aby model zwrócił 5 innych, niepowtarzających się propozycji.
- Generator obsługuje również opcjonalny filtr dozwolonych rodzajów mięsa (`allowedMeatTypes`, wstępnie ładowany z preferencji Rodziny i wyłączany przy dietach wegetariańskich/wegańskich), przekazując do `input` listy `allowedMeatTypes` i `disallowedMeatTypes` z `buildMeatTypesPromptContext()`.

### Deduplikacja `newDishes`, kontekst różnorodności, wykonanie w tle i podmiana slotów w Auto-Planerze
- `POST /api/ai/meal-plan` tworzy w PostgreSQL rekord `AiMealPlanJob` (`status: PENDING`, przypisany do `session.familyId`), zleca wykonanie `executeMealPlanJob()` w tle przez `after()` z `next/server` i natychmiast zwraca `202 Accepted` z `jobId` (lub `409` z `activeJobId`, jeśli dla Rodziny trwa już inne generowanie).
- `fetchFamilyPlanningContext()` i `fetchRecentDraftDishes()` w `src/lib/ai/meal-plan-runner.ts` oraz helpery z `src/lib/ai/meal-plan-diversity.ts` i `src/lib/ai/meal-plan-protein.ts` pobierają kompaktową listę potraw Rodziny (wraz z `keyIngredients` oraz automatycznie wyliczoną klasyfikacją `proteinType`: `MEAT` / `FISH` / `VEGETARIAN` oraz gatunków mięsa `meatTypes`), pełną historię posiłków z ostatnich 14 dni i sąsiednich dni (`recentMeals`, obejmującą zarówno `Dish`, jak i `customTitle`), a także kontekst ostatnich ukończonych szkiców z ostatnich 6 godzin (`rejectedDraftDishes` z głównymi składnikami i typem białka). Lista `familyDishes` jest filtrowana względem `allowedMeatTypes` (w `MIXED` zawsze, w `DB_ONLY` gdy wystarcza pasujących dań) oraz `excludeTitles` i tasowana, do `input` trafia losowy profil inspiracji `diversityProfile` (`pickMealPlanDiversityProfile`), dla trybu `MIXED` funkcja `computeMixingGuidance()` adaptacyjnie wylicza udział bazy i nowości AI względem liczby świeżych potraw w bazie, `computeProteinGuidance()` przelicza udział mięsa, zakres, dozwolone gatunki mięsa (`allowedMeatLabels` / `disallowedMeatLabels`), ryby i piątek na cele liczbowe, a przy regeneracji wywołanie przekazuje `temperature: 1.05` (z automatycznym fallbackiem kompatybilności w `responses.ts`).
- `executeMealPlanJob()` używa schematu ze zdeduplikowaną tablicą `newDishes` (każda unikalna nowa potrawa ma `tempKey`, a wpisy w `entries` wskazują `newDishKey`, dzięki czemu dania gotowane na 2 dni nie powielają składników i instrukcji w wyjściu JSON), wylicza budżet tokenów przez `computeMealPlanOutputBudget()` (`8000–16000` w 1. próbie z trybem `COMPACT` dla większych planów i automatycznym ponowieniem w trybie `ULTRA_COMPACT` do `32000` z `reasoning.effort = "low"` przy wykryciu `reasoning_tokens` oraz bezpiecznym fallbackiem dla `400`), zapisuje `generationConfig` w `AiMealPlanJob.resultJson` (zachowując warunki planu przy późniejszej podmianie slotów po odświeżeniu lub wznowieniu PWA), a wynik lub komunikat błędu zapisuje w bazie (z wygaszaniem przeterminowanych zadań po 4 minutach).
- `POST /api/ai/meal-plan/swap-slot` umożliwia wygenerowanie pojedynczej alternatywy AI dla wybranego slotu w Drafcie (`aiSwapSlotOutputSchema`) z uwzględnieniem pełnych warunków planu (`meatPercent`, `meatScope`, `planSlots`, `currentProteinType`, `desiredProteinType`, `fishPreference`, `meatlessOrFishFriday`, `allowedMeatTypes`), reszty Draftu (`otherDraftDishes`), `recentMeals`, `excludeTitles` i wskazówki `diversityCue`. Endpoint wylicza deterministycznie `resolveSlotProteinConstraint()`, filtruje `familyDishes` zarówno w `DB_ONLY`, jak i `MIXED`, weryfikuje wynik przez `validateDishAgainstSlotConstraint()` (z 1 korekcyjnym ponowieniem w razie naruszenia i odrzuceniem błędem `502` przy niespełnieniu reguł) oraz pilnuje przynależności `dishId` do `session.familyId`.
- Klient (`AutoPlannerDialog`) zapisuje `jobId` w `sessionStorage`, odpytuje `GET /api/ai/meal-plan/[jobId]` (`Cache-Control: no-store`) co 2,5 s oraz natychmiast po zdarzeniach `visibilitychange`, `focus` i `online`, synchronizuje stan konfiguracji z `draft.generationConfig`, zachowuje historię odrzuconych tytułów także po powrocie do konfiguracji i podmianach pojedynczych slotów (z opcją ręcznego wyczyszczenia przed wygenerowaniem) oraz udostępnia akcje **„Wylosuj inny wariant”** i kontekstową podmianę **„Inna propozycja AI”** (z kaskadową aktualizacją dnia 2 dla dań 2-dniowych).
- Gdy w oknie Draftu użytkownik włączy opcjonalny przełącznik `expandNewDishInstructions`, `POST /api/meal-plans/commit-draft` (przed uruchomieniem transakcji Prisma i po sprawdzeniu limitów `AI_BURST` / `AI_HOURLY`) równolegle wywołuje `expandUniqueDishInstructions()` z `src/lib/ai/recipe-instructions.ts` (pula max 4 współbieżnych zapytań, budżet czasu 75 s, limit 25 potraw) wyłącznie na bazie istniejących składników każdej nowej potrawy (bez modyfikacji składników, porcji czy czasu), z bezpiecznym fallbackiem do podstawowego opisu z Draftu w razie błędu lub przekroczenia budżetu.

### Import przepisu z adresu URL (`POST /api/ai/dishes/import-url`)
- Po weryfikacji sesji rodzinnej, rate-limitu (`AI_BURST` + `AI_HOURLY`), walidacji URL przez `dishImportUrlRequestSchema` oraz rozwiązaniu modelu Rodziny (`resolveAiModel`), backend uruchamia 3-etapowy potok:
  1. `safeFetchPublicWebPage()` w `src/lib/safe-fetch.ts` waliduje protokół (`http:`/`https:`), blokuje dane logowania w URL, niestandardowe porty (inne niż 80/443), lokalne domeny oraz wszystkie zakresy prywatne/zarezerwowane IPv4/IPv6 (w tym IPv4-mapped IPv6), wykonuje `dns.lookup(..., { all: true })` z weryfikacją każdego rekordu, stosuje **DNS pinning** w `http.request`/`https.request` (`autoSelectFamily: false`), ręcznie weryfikuje każde przekierowanie (maks. 5) i egzekwuje timeout `12 s` oraz limit `2 MB` zarówno przed, jak i po dekompresji (`gzip`/`deflate`/`br`).
  2. `extractRecipeSourceFromHtml()` w `src/lib/recipe-parser.ts` wyodrębnia dane `schema.org/Recipe` z bloków `application/ld+json` (łącznie z `@graph`, `HowToStep`, `HowToSection` i dekodowaniem encji HTML) lub ze znaczników **Microdata** (`itemtype="...schema.org/Recipe"` / `itemprop`, z ignorowaniem zagnieżdżonych obiektów `itemscope` i izolacją kontenera przepisu od menu/komentarzy), a przy ich braku lub niekompletności przygotowuje oczyszczony tekst (z kontenera Microdata albo strony) bez skryptów, stylów, nawigacji i stopek. Cały ładunek wejściowy do AI jest ograniczony przez `serializeAiInputPayload(..., 16_000)` (ochrona `LLM10`).
  3. `openai.responses.create` ze schematem `aiDishImportOutputSchema` (`zodTextFormat`) wiernie przekłada i strukturyzuje przepis na język polski (lub sygnalizuje `isRecipeFound: false`, gdy strona nie zawiera przepisu), po czym backend normalizuje pola i zwraca gotowy obiekt `dish` do bezpośredniego wypełnienia formularza `DishFormClient`.

---

## 6. Algorytm agregacji Listy Zakupów

1. Pobranie wszystkich `MealPlanEntry` należących do `familyId` z `dishId !== null` w zakresie `[dateFrom, dateTo + 3 dni]` (okno `MAX_LEFTOVER_LOOKAHEAD_DAYS = 3`), wraz z polami `date`, `slot`, `dishId`, `servings`, `isLeftover` oraz powiązanym `Dish` (`id`, `defaultServings`, `ingredients`). Kolumna `ShoppingList.dateTo` przechowuje nadal dokładne `dateTo` wybrane przez użytkownika.
2. Selekcja wpisów przez `selectEntriesForShoppingRange(entries, { dateFrom, dateTo })`:
   - Wpisy świeże (`isLeftover === false`) z zakresu `[dateFrom, dateTo]` są zawsze wliczane i tworzą kotwicę dla danego `dishId`.
   - Wpisy `isLeftover === true` z zakresu `[dateFrom, dateTo]` są wliczane tylko wtedy, gdy istnieje wliczona kotwica `isLeftover === false` tej samej potrawy w odległości `0–3` dni wstecz (np. para Dzień 1 + Dzień 2). Osierocony `Dzień 2` (np. Dzień 1 przed `dateFrom` lub resztki z zamrażarki) jest pomijany.
   - Wpisy `isLeftover === true` tuż po `dateTo` (do `3` dni) są wliczane tylko jako ciąg dzień po dniu (`date === prevDate + 1`, ten sam `dishId` i `slot`) po wliczonym wpisie powiązanym z kotwicą w `[dateFrom, dateTo]`. Świeże wpisy po `dateTo` nigdy nie są wliczane.
3. Dla każdego wybranego wpisu wyliczenie przeskalowanej ilości:
   `scaledAmount = ingredient.amount * (entry.servings / Math.max(entry.dish.defaultServings, 1))` (ponieważ `entry.servings` to porcje dzienne, para Dzień 1 `4p` + Dzień 2 `4p` daje łącznie `8` porcji).
4. Konwersja do jednostki kanonicznej przed grupowaniem:
   - `KG` → jednostka bazowa `G`, wartość `* 1000`,
   - `L` → jednostka bazowa `ML`, wartość `* 1000`,
   - pozostałe jednostki zachowują własną jednostkę bazową.
5. Klucz grupowania: `${normalizeName(ingredient.name)}::${baseUnit}`. Jeśli w koszyku dla tego samego składnika wystąpią różne niekompatybilne jednostki (np. `SZT` i `G`), tworzone są osobne pozycje.
6. Po zsumowaniu:
   - jeśli `baseUnit === 'G'` i `total >= 1000`: zamiana na `KG`, `total = round2(total / 1000)`,
   - jeśli `baseUnit === 'ML'` i `total >= 1000`: zamiana na `L`, `total = round2(total / 1000)`,
   - w przeciwnym razie zaokrąglenie do rozsądnej precyzji (maks. 2 miejsca po przecinku).
7. Zapis pozycji w ramach nowej `ShoppingList` z przypisaniem `shoppingCategory`.

---

## 7. Architektura wdrożenia (Proxmox + zewnętrzny Cloudflare Tunnel)

Aplikacja działa w sieci wewnętrznej na hoście/VM w Proxmoxie w postaci **wyłącznie dwóch kontenerów** zarządzanych przez `docker-compose.yml`. Zewnętrzny demon `cloudflared` (działający już w sieci LAN) kieruje ruch HTTPS do portu aplikacji (`APP_PORT`, domyślnie `3000`).

```mermaid
flowchart LR
    U["Użytkownik (Przeglądarka / PWA)"] -->|HTTPS| CF["Cloudflare Edge"]
    CF -->|Tunel szyfrowany| CFD["Zewnętrzny cloudflared (LAN)"]
    CFD -->|"HTTP + X-Forwarded-Proto + CF-Connecting-IP"| APP["Kontener app (Next.js standalone, non-root, :3000)"]
    APP -->|"Sieć wewnętrzna Docker (Prisma)"| DB["Kontener db (PostgreSQL 16, bez otwartego portu na hosta)"]
    DB --- VOL[("Wolumen pgdata")]
```

### Wymagania konfiguracyjne Dockera i proxy
- **`Dockerfile`:**
  - Etap 1 (`deps`): instalacja zależności produkcyjnych/budowania (`npm ci`).
  - Etap 2 (`builder`): `npx prisma generate` oraz `npm run build` (z `output: 'standalone'`).
  - Etap 3 (`runner`): lekki obraz `node:22-alpine`, utworzony dedykowany użytkownik/grupa non-root (`nextjs:nodejs`, UID/GID `1001`), kopiowanie `.next/standalone`, `.next/static`, `public`, `prisma/` i klienta Prisma, `USER nextjs`, `EXPOSE 3000`.
- **`docker-compose.yml`:**
  - Usługa `db`: `postgres:16-alpine`, zmienne `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, wolumen `pgdata:/var/lib/postgresql/data`, `healthcheck` (`pg_isready`), **brak sekcji `ports`** (baza dostępna wyłącznie w wewnętrznej sieci Dockera).
  - Usługa `app`: `build: .`, port `${APP_PORT:-3000}:3000`, `depends_on: db (condition: service_healthy)`, zmienne z `.env` (`DATABASE_URL`, `SESSION_SECRET`, opcjonalne `ENCRYPTION_KEY`, `OPENAI_API_KEY`, `OPENAI_DEFAULT_MODEL`, `REGISTRATION_ACCESS_CODE`, `NODE_ENV=production`).
  - **Brak** kontenera `cloudflared`.
- **Obsługa reverse proxy (`X-Forwarded-Proto`):**
  - Ponieważ TLS kończy się na Cloudflare / `cloudflared`, połączenie do kontenera `app` wewnątrz LAN odbywa się po HTTP.
  - Aplikacja rozpoznaje protokół HTTPS na podstawie `request.headers.get('x-forwarded-proto') === 'https'` (lub `NODE_ENV === 'production'` przy wymuszonym dostępie przez tunel), aby prawidłowo ustawiać flagę `Secure` na ciasteczku sesyjnym oraz weryfikować nagłówki `Origin` / `Host`.
