# Historia zmian (Changelog)

Wszystkie istotne zmiany w aplikacji **Planer Posiłków** są dokumentowane w tym pliku zgodnie ze standardem [Keep a Changelog](https://keepachangelog.com/pl/1.1.0/) oraz wersjonowaniem [SemVer](https://semver.org/lang/pl/).

## [1.10.1] - 2026-12-20

### Poprawki
- **Sumowanie porcji obu dni dla posiłków na 2 dni na Liście Zakupów (`/shopping`, `/api/shopping-lists`):**
  - Naprawiono błąd, w którym wpisy `Dzień 2` (`isLeftover = true`) były całkowicie pomijane podczas generowania listy zakupów, przez co dla dań gotowanych na 2 dni trafiały na listę porcje tylko z 1 dnia (lub połowa składników przy przepisach 2-dniowych).
  - Rozbudowano `src/lib/shopping-aggregator.ts` o `selectEntriesForShoppingRange` i okno `MAX_LEFTOVER_LOOKAHEAD_DAYS = 3`: gdy Dzień 1 mieści się w zakresie `[dateFrom, dateTo]`, lista zakupów sumuje porcje obu dni (także gdy Dzień 2 wypada tuż po `dateTo`, np. niedziela → poniedziałek), a osierocony `Dzień 2` bez Dnia 1 w zakresie pozostaje pomijany.
  - Rozszerzono `POST /api/shopping-lists` o pobieranie wpisów w oknie `[dateFrom, dateTo + 3 dni]` (bez zmiany zapisywanego `ShoppingList.dateTo`).
  - Doprecyzowano instrukcje Auto-Planera AI (`src/lib/ai/meal-plan-runner.ts`), aby `servings` oznaczało zawsze porcje dzienne, a składniki w `newDishes` odpowiadały `defaultServings`.
  - Zaktualizowano opisy i podpowiedzi `Dzień 2` w interfejsie (`PlanClient`, `MoveEntryDialog`, `ShoppingClient`, `AuthShell`) oraz testy jednostkowe w `src/lib/shopping-aggregator.test.ts`.

## [1.10.0] - 2026-12-19

### Nowości
- **Przenoszenie potraw w kalendarzu na inne dni i sloty (`/plan`):**
  - Dodano menu akcji na każdej karcie posiłku (`EntryActionsMenu` z portalem `createPortal` odpornym na przycinanie w widoku tabletowym i kartach) oraz modal **„Przenieś posiłek”** (`MoveEntryDialog`) z szybkim paskiem 7 dni bieżącego tygodnia, wyborem dowolnej daty i docelowego slotu.
  - Dodano wykrywanie kolizji w docelowym dniu i slocie z wyborem **„Zamień miejscami”** (atomowy Swap w transakcji `prisma.$transaction`) albo **„Dodaj obok”**, a także domyślnie włączone wspólne przenoszenie powiązanego **Dnia 2** (`isLeftover`).
  - Dodano obsługę przeciągania **Drag & Drop** na desktopie (`md+`) z podświetleniem kolumny docelowej (przy kolizji lub parze 2-dniowej automatycznie otwiera modal z wybraną datą docelową).
  - Dodano endpoint `POST /api/meal-plans/[id]/move` oraz współdzieloną logikę operacji na kalendarzu (`src/lib/meal-plan-operations.ts` + testy jednostkowe `src/lib/meal-plan-operations.test.ts`).
- **Zamiana zaplanowanej potrawy na inną z domowej bazy (`/plan`):**
  - Dodano modal **„Zamień potrawę z bazy”** (`SwapDishFromDbDialog`) z wyszukiwarką po nazwie i tagach, filtrami kategorii (domyślnie „Pasujące do slotu”), podglądem typu białka, czasu przygotowania i średniej oceny (`★`), zachowaniem liczby porcji (z szybkim przyciskiem domyślnych porcji nowej potrawy) oraz opcją kaskadowej aktualizacji powiązanego **Dnia 2**.
  - Rozszerzono `PATCH /api/meal-plans/[id]` o opcjonalną flagę `updatePairedLeftover` oraz zwrot `updatedEntries` (z pełną kompatybilnością wsteczną pola `entry`).
- **Ponowna generacja pojedynczego wpisu przez AI już po dodaniu do kalendarza (`/plan`):**
  - Wydzielono wspólny silnik podmiany pojedynczego slotu AI do `src/lib/ai/meal-plan-slot-swap.ts` (bez zmian w kontrakcie `POST /api/ai/meal-plan/swap-slot`).
  - Dodano endpointy `POST /api/ai/meal-plan/regenerate-entry` (uwzględniający preferencje Rodziny, pozostałe posiłki z tego samego tygodnia, historię 14 dni, oceny oraz limity `AI_BURST` / `AI_HOURLY`) i `POST /api/meal-plans/[id]/apply-proposal` (atomowe zastosowanie propozycji, opcjonalny zapis nowej potrawy AI w Książce kucharskiej bez usuwania starej oraz aktualizacja powiązanego Dnia 2).
  - Dodano 2-etapowy modal **„Wygeneruj ponownie z AI”** (`RegenerateEntryDialog`) z podglądem składników i instrukcji przed zapisem, wielokrotnym losowaniem (**„Wylosuj inną”**), zwijanymi filtrami preferencji i natychmiastowym dopisaniem nowo utworzonej potrawy do listy wyboru w kalendarzu.

## [1.9.0] - 2026-12-19

### Nowości
- **Ocenianie potraw (1–5 gwiazdek per użytkownik, bez komentarzy):**
  - Dodano model `DishRating` w bazie danych (migracja `20261219000000_dish_ratings` z ograniczeniem `CHECK (score >= 1 AND score <= 5)` i `@@unique([dishId, userId])`), zachowujący oceny historyczne po opuszczeniu lub usunięciu członka z Rodziny.
  - Dodano endpointy `PUT /api/dishes/[id]/rating` oraz `DELETE /api/dishes/[id]/rating` (filtrowane po `session.familyId` i `session.userId`), rozszerzono odpowiedzi `/api/dishes`, `/api/dishes/[id]` i `/api/meal-plans*` o `ratingSummary` (oraz listę ocen domowników w szczegółach potrawy).
  - Dodano współdzielone komponenty `StarRatingDisplay`, `StarRatingRow`, `StarRatingInput` (`src/components/shared/star-rating.tsx`) oraz modal szybkiej oceny `DishRatingDialog` (`src/components/dishes/dish-rating-dialog.tsx`).
  - W widoku szczegółów potrawy (`/dishes/[id]`) dodano sekcję **„Twoja ocena”** (1-klikowy zapis i usunięcie oceny) oraz listę **„Oceny domowników”**, w bazie potraw (`/dishes`) dodano odznaki średniej i własnej oceny, sortowanie (`Najwyżej oceniane`, `Najniżej oceniane`, `Alfabetycznie`) oraz filtry (`Ulubione (4+ ★)`, `Bez mojej oceny`), a w Planerze Posiłków (`/plan`) szybkie ocenianie bezpośrednio z kart posiłków i podgląd średnich ocen przy wyborze potraw.
  - Zintegrowano oceny z AI: Auto-Planer AI i `swap-slot` otrzymały `averageRating` / `ratingsCount` oraz nowy przełącznik **„Pomijaj potrawy ocenione poniżej progu”** (`2 ★`–`5 ★`, przy zachowaniu potraw bez ocen, persystowany w `generationConfig`), a Generator Pomysłów AI w trybie *„Bazuj na moich smakach”* priorytetyzuje potrawy ocenione.

## [1.8.0] - 2026-12-17

### Nowości
- **Indywidualny klucz `OPENAI_API_KEY` per Rodzina:**
  - Dodano bezpieczne przechowywanie własnego klucza API OpenAI dla każdej Rodziny (pola `openAiApiKeyEncrypted`, `openAiApiKeyLast4`, `openAiApiKeyUpdatedAt` na modelu `Family` z migracją `20261217000000_family_openai_api_key`).
  - Wszystkie istniejące i nowe Rodziny domyślnie korzystają ze wspólnego klucza serwerowego `OPENAI_API_KEY` (który nigdy nie jest prezentowany ani ujawniany w aplikacji lub odpowiedziach API).
  - Właściciel Rodziny (`OWNER`) może w zakładce **Rodzina → Ustawienia AI** zapisać lub podmienić własny klucz API (`PUT /api/family/ai-key`) oraz w dowolnym momencie przywrócić domyślny klucz serwera (`DELETE /api/family/ai-key`).
  - Klucz Rodziny jest szyfrowany po stronie serwera algorytmem **AES-256-GCM** (`src/lib/crypto.ts`) z kluczem wyprowadzonym przez **HKDF-SHA256** (z opcjonalnej zmiennej `ENCRYPTION_KEY` lub z bezpiecznego fallbacku opartego o `SESSION_SECRET`) oraz AAD wiążącym szyfrogram z konkretnym `familyId`.

## [1.7.1] - 2026-12-14

### Poprawki
- **Utrzymanie warunków planu przy podmianie pojedynczego przepisu („Inna propozycja AI” / `POST /api/ai/meal-plan/swap-slot`):**
  - Naprawiono brak przekazywania udziału mięsa (`meatPercent`), zakresu (`meatScope`), listy slotów planu (`planSlots`) oraz typu białka bieżącego slotu (`currentProteinType`) przy podmianie pojedynczego przepisu w podglądzie Draftu.
  - Dodano deterministyczny kalkulator ograniczeń slotu (`resolveSlotProteinConstraint`) oraz walidator kandydatów (`validateDishAgainstSlotConstraint`) w `src/lib/ai/meal-plan-protein.ts`, wsparte doprecyzowanymi regułami dla części drobiu, żeberek, odmiany słowa „boczek” oraz dziczyzny.
  - Rozwiązano sprzeczność w instrukcjach AI dla `swap-slot` (reguła różnorodności nie wymusza już zmiany na zakazany gatunek mięsa, rybę lub danie wege, gdy ograniczenia planu wykluczają inne białka), dodano spójne filtrowanie bazy Rodziny także w trybie `DB_ONLY` oraz wprowadzono post-walidację wyniku z 1 automatycznym korekcyjnym ponowieniem.
  - Zapisano parametry generowania (`generationConfig`) w `AiMealPlanJob.resultJson`, aby podmiana pojedynczego przepisu zachowywała aktywne warunki planu również po odświeżeniu strony lub wznowieniu aplikacji z tła, oraz dopasowano kontrolki typu białka i podgląd dozwolonych mięs w `AutoPlannerDialog`.

## [1.7.0] - 2026-12-14

### Nowości
- **Ograniczenie dozwolonych rodzajów mięsa (`Kurczak`, `Indyk`, `Wieprzowina`, `Wołowina`, `Kaczka / gęś`, `Cielęcina`, `Jagnięcina`, `Królik`):**
  - Dodano wielokrotny wybór dozwolonych gatunków mięsa (`Dowolne`, szybki preset `Podstawowe` [Kurczak, Indyk, Wieprzowina, Wołowina] oraz 8 przełączników gatunków) w ustawieniach **Preferencji żywieniowych Rodziny** (`/family`, pole `Family.defaultAllowedMeatTypes` w PostgreSQL), **Auto-Planerze AI** (`/plan`), **podmianie pojedynczego slotu** (`POST /api/ai/meal-plan/swap-slot`) oraz **Generatorze Pomysłów AI** (`/ideas`).
  - Rozbudowano moduł `src/lib/ai/meal-plan-protein.ts` o automatyczną klasyfikację gatunków mięsa (`classifyDishMeatTypes`) oraz filtrowanie istniejących potraw z bazy Rodziny (`isDishAllowedByMeatTypes`) w trybach `MIXED` i `DB_ONLY`, a także przekazano twarde zakazy niewybranych mięs (w tym wędlin i wywarów) do promptów AI.

## [1.6.1] - 2026-12-12

### Ulepszenia
- **Większa różnorodność ponownych generacji w Auto-Planerze AI (`AI_ONLY`, `MIXED`, `DB_ONLY`, `swap-slot`):**
  - Backend automatycznie wczytuje ostatnie ukończone szkice z `AiMealPlanJob` danej Rodziny (z ostatnich 6 godzin) w postaci `rejectedDraftDishes` (z kategorią, typem białka, tagami i głównymi składnikami) oraz łączy je z `excludeTitles`, dzięki czemu zamknięcie lub ponowne otwarcie Auto-Planera bez zatwierdzania planu nie powoduje powtarzania podobnych dań.
  - Wprowadzono dynamiczny profil inspiracji `diversityProfile` (oraz `diversityCue` w podmianie pojedynczego slotu) losujący kierunki kulinarne (gdy kuchnia to `Dowolna`), style zup, techniki obróbki i bazy węglowodanowe, wsparty anty-klonowymi regułami w prompcie zakazującymi proponowania „bliskich kuzynów” odrzuconych dań.
  - W `AutoPlannerDialog` zachowano pamięć odrzuconych propozycji po powrocie do konfiguracji (`Wróć do konfiguracji`), ponownym otwarciu okna przed zatwierdzeniem oraz z pojedynczych podmian slotów (`slotExcludedTitles`), dodając też możliwość ręcznego wyczyszczenia tej historii.
  - Lista `familyDishes` jest teraz tasowana przy każdym wywołaniu (eliminacja efektu kolejności `updatedAt desc`) oraz filtrowana z wcześniej odrzuconych tytułów, a moduł `src/lib/ai/responses.ts` bezpiecznie przekazuje podwyższoną `temperature` przy regeneracji i podmianie slotów z automatycznym fallbackiem i pamięcią runtime dla modeli nieobsługujących tego parametru.

### Poprawki
- **Śledzenie ostatniego użycia potraw (`lastUsedByDishId`):** Poprawiono wyliczanie `lastUsedDate` w `fetchFamilyPlanningContext()`, aby uwzględniało również wpisy już zaplanowane w bieżącym lub przyszłym zakresie dat przy ponownym generowaniu planu.

## [1.6.0] - 2026-12-07

### Nowości
- **Sterowanie udziałem mięsa i ryb w Auto-Planerze AI:** W konfiguratorze planu tygodniowego dodano szybkie presety udziału mięsa (`0%` Bez mięsa, `30%` Sporadycznie, `50%` Pół na pół, `75%` Głównie mięsne, `100%` Codziennie mięso), suwak `0%–100%` (co `5%`) z żywym podglądem przeliczonym na dni/posiłki, przełącznik zakresu (**„Dotyczy obiadów”** domyślnie vs **„Wszystkich posiłków”**) oraz wybór preferencji ryb (**„Bez ryb”**, **„1–2× w tyg.”**, **„Dowolnie”**).
- **Domyślne preferencje żywieniowe Rodziny (`/family` + `PATCH /api/family/preferences`):** W zakładce `Rodzina` dodano wspólną dla wszystkich domowników kartę **„Preferencje żywieniowe Rodziny”** (domyślne diety, porcje, udział mięsa, zakres, preferencja ryb i reguła piątkowa), która automatycznie wypełnia Auto-Planer AI oraz filtr diet w Generatorze Pomysłów AI.
- **Deterministyczny bilans białek, klasyfikacja potraw i podmiana ukierunkowana (`src/lib/ai/meal-plan-protein.ts`):** Automatyczna klasyfikacja potraw w bazie Rodziny (`Mięsne` / `Rybne` / `Bezmięsne`), kalkulator celów `computeProteinGuidance()`, pasek bilansu w podglądzie Draftu oraz możliwość wyboru oczekiwanego typu białka (`Dowolne` / `Mięsne` / `Rybne` / `Bezmięsne`) przy akcji **„Inna propozycja AI”** (`POST /api/ai/meal-plan/swap-slot`).

### Ulepszenia
- **Warunkowe reguły rotacji białek i spójność diet:** Przy wysokim udziale mięsa (80–100%) AI rotuje rodzaje mięsa bez narzucania dań roślinnych, przy `0%` lub diecie wegetariańskiej/wegańskiej blokuje ryby, mięso i wywary mięsne oraz ukrywa regułę piątku rybnego, a przy planach mieszanych równomiernie rozkłada dni mięsne i bezmięsne.

## [1.5.3] - 2026-12-06

### Poprawki
- **Ujednolicona obsługa limitu długości (`max_output_tokens`) i `reasoning_tokens` dla Generatora Pomysłów oraz pozostałych endpointów AI:** Wyodrębniono wspólny moduł `src/lib/ai/responses.ts` (`createStructuredResponseWithRetry`) z automatycznym ponowieniem w trybie zwięzłym, podniesionym budżetem tokenów wyjściowych oraz obniżeniem `reasoning.effort` do `low` (z fallbackiem `400`/`404` dla modeli bez parametru `reasoning`, niższego limitu `16000` lub narzędzia `web_search_preview`).
- **Generator Pomysłów AI (`src/lib/ai/ideas-runner.ts`):** Podniesiono limit `max_output_tokens` z `6500` do `10000` (`12000` z Web Search) oraz do `24000` przy ponowieniu w trybie zwięzłym, wyrównując też czas wygaszania zadań w tle (`STALE_IDEAS_JOB_MS`) do 4 minut.
- **Pozostałe funkcje AI:** Podniesiono budżety tokenów i dodano automatyczne ponowienie w trybie zwięzłym oraz jawną detekcję obcięcia odpowiedzi (`isMaxOutputTokensIncomplete`) w podmianie pojedynczego slotu (`/api/ai/meal-plan/swap-slot`), uzupełnianiu potrawy (`/api/ai/dishes/enrich`), imporcie przepisu z linku (`/api/ai/dishes/import-url`) oraz rozwijaniu instrukcji krok po kroku (`src/lib/ai/recipe-instructions.ts`).

## [1.5.2] - 2026-12-06

### Poprawki
- **Naprawa błędu przekroczenia długości w Auto-Planerze AI na 7 dni:** Wyeliminowano zbyt niski limit `max_output_tokens` (`4000` dla `DB_ONLY`, `9800` dla 7 dni × 2 sloty w `MIXED`/`AI_ONLY`) dzięki funkcji `computeMealPlanOutputBudget` (`8000–16000` w 1. próbie), adaptacyjnemu trybowi zwięzłych opisów w `newDishes` dla większych planów oraz automatycznemu ponowieniu w trybie `ULTRA_COMPACT` (z wyższym limitem do `32000` i `reasoning: { effort: "low" }`, gdy model zużywa `reasoning_tokens`).

## [1.5.1] - 2026-12-06

### Ulepszenia
- **Obsługa Microdata (`schema.org/Recipe`) w imporcie z linku:** Ekstraktor [src/lib/recipe-parser.ts](src/lib/recipe-parser.ts) obsługuje teraz również znaczniki Microdata (`itemtype="...schema.org/Recipe"` / `itemprop`), izolując wyłącznie kontener przepisu od menu nawigacji oraz komentarzy użytkowników (m.in. na portalach takich jak Kwestia Smaku), co redukuje zużycie tokenów i ogranicza powierzchnię *Indirect Prompt Injection* (`LLM01`).
- **Twardy limit rozmiaru danych wejściowych AI (`LLM10`):** Wprowadzono limity długości pól strukturalnych (`structuredRecipe`) oraz funkcję `serializeAiInputPayload(..., 16_000)` gwarantującą nieprzekroczenie `16 000` znaków w `input` przekazywanym do OpenAI Responses API.

## [1.5.0] - 2026-12-06

### Nowości
- **Automatyczny import przepisu z linku URL w Bazie Potraw:** W formularzu dodawania i edycji potrawy dodano przycisk **„Pobierz przepis z linku”** (`POST /api/ai/dishes/import-url`), który bezpiecznie pobiera publiczną stronę przepisu, odczytuje dane strukturalne `schema.org/Recipe` (JSON-LD) lub oczyszczoną treść HTML, tłumaczy oraz strukturyzuje składniki i kroki przez OpenAI Responses API i bezpośrednio wypełnia pola formularza (z potwierdzeniem przed nadpisaniem istniejących danych).
- **Wielowarstwowa ochrona SSRF dla pobierania przepisów (`src/lib/safe-fetch.ts`):** Walidacja protokołów (`http:`/`https:`), blokada adresów prywatnych/LAN/loopback/CGNAT/link-local/ULA oraz domen lokalnych, DNS pinning przeciwko DNS rebinding, ponowna weryfikacja każdego przekierowania (maks. 5), ograniczenie portów (80/443), limit czasu (12 s) i rozmiaru (2 MB na strumieniu wejściowym i zdekompresowanym).

## [1.4.1] - 2026-12-06

### Ulepszenia
- **Inteligentna domyślna data startowa w Auto-Planerze AI:** Konfigurator „Zaplanuj automatycznie z AI” automatycznie wyszukuje i ustawia jako datę początkową pierwszy dzień (od dzisiaj lub od początku oglądanego przyszłego tygodnia), w którym nie ma jeszcze zaplanowanego żadnego z wybranych typów posiłków (np. `Zupa`, `Obiad`), z natychmiastowym przeliczeniem przy przełączaniu slotów i zachowaniem ręcznego wyboru użytkownika.

## [1.4.0] - 2026-12-06

### Nowości
- **Różnorodność planów i pełna historia posiłków w Auto-Planerze AI:** Kontekst `recentMeals` (ostatnie 14 dni oraz sąsiednie dni, zarówno z bazy `Dish`, jak i wpisów własnych `customTitle`, wraz z tagami i głównymi składnikami) jest teraz przekazywany we wszystkich trybach (również `AI_ONLY`), a AI kieruje się regułami rotacji białek, baz węglowodanowych, stylów zup i profili smakowych.
- **Adaptacyjny tryb „Miks”:** Przy niewielkiej puli nieużywanych ostatnio potraw w domowej bazie backend automatycznie skaluje rekomendowany udział bazy i nowości AI (`mixingGuidance`), zapobiegając powtórkom.
- **Akcje „Wylosuj inny wariant” oraz „Inna propozycja AI” w Drafcie:** Możliwość wygenerowania nowego wariantu całego planu (z automatycznym wykluczeniem dotychczasowych propozycji `excludeTitles`) lub szybkiej podmiany pojedynczego slotu przez AI (`POST /api/ai/meal-plan/swap-slot`) z automatyczną aktualizacją dnia 2 dla dań 2-dniowych.

## [1.3.0] - 2026-12-05

### Nowości
- **Wersjonowanie i Changelog w aplikacji:** Dodano numerację wersji SemVer (`package.json` + stopka nawigacji + zakładka `Rodzina`) oraz dedykowany ekran `/changelog` z historią wydań.
- **Asynchroniczny Generator Pomysłów AI w tle (`AiIdeasJob`):** Przeniesiono generowanie propozycji w `/ideas` na zadania w tle (`after()` + polling co 2,5 s z wznowieniem po powrocie karty/odblokowaniu telefonu), eliminując błędy połączenia i limity czasu Cloudflare (100 s).

### Poprawki
- **Pasek „Aktywne kryteria” w Generatorze Pomysłów AI:** Poprawiono symetrię odstępów oraz wyrównanie ikony i przycisków po zwinięciu filtrów.
- **Obsługa odpowiedzi błędów w kliencie AI:** Bezpieczne parsowanie JSON w `/ideas` zapobiega mylącemu komunikatowi błędu połączenia przy niestandardowych odpowiedziach serwera/proxy.

## [1.2.0] - 2026-12-02

### Nowości
- **Asynchroniczny Auto-Planer AI w tle (`AiMealPlanJob`):** Generowanie planu tygodniowego działa w tle po stronie serwera z zapisem stanu w PostgreSQL, obsługą `sessionStorage`, `navigator.wakeLock` oraz banerem postępu w kalendarzu.

## [1.1.0] - 2026-12-02

### Nowości
- **Szczegółowe przepisy w Auto-Planerze AI:** Deduplikacja nowych potraw (`newDishes`), dynamiczne skalowanie `max_output_tokens` oraz opcjonalne 2-etapowe rozwijanie instrukcji krok po kroku przy zatwierdzaniu Draftu.
- **Redesign UI/UX „Warm Culinary Modern”:** Nowa typografia (`Fraunces` + `Plus Jakarta Sans`), paleta pergaminowo-zielona, 3-progowy widok Planera (desktop/tablet/mobile), pasek postępu w Zakupach oraz tryb gotowania z przelicznikiem porcji w Książce kucharskiej.

## [1.0.0] - 2026-12-02

### Nowości
- **Pierwsze wydanie produkcyjne (Etapy 1–7):** Autoryzacja i wielorodzinny model z opcjonalnym `REGISTRATION_ACCESS_CODE`, ustawienia AI (dynamiczna lista modeli z OpenAI Responses API), Baza Potraw z uzupełnianiem AI, Generator Pomysłów AI (`INGREDIENTS` + `TASTE_DISCOVERY` + `web_search_preview`), Planer Posiłków z flagą `isLeftover`, Inteligentna Lista Zakupów z Trybem Sklepu, konfiguracja PWA oraz zabezpieczenia OWASP.
