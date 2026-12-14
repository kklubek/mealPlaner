# 05-CONTEXT: Baza Kontekstu Projektu (Living Document)

> **Przeznaczenie:** Ten plik jest głównym źródłem prawdy o aktualnym stanie projektu **Planer Posiłków**, podjętych decyzjach architektonicznych (ADR) oraz zasadach bezpiecznego rozwoju kodu w obecnej i przyszłych sesjach.

---

## 1. Cel projektu i najważniejsze zasady

- **Nazwa:** Planer Posiłków
- **Cel:** Bezpieczna, darmowa (open-source), samohostowana aplikacja webowa (RWD + PWA) w 100% po polsku, umożliwiająca rodzinie wspólne zarządzanie bazą potraw, planowanie posiłków (ręczne i przez AI), generowanie pomysłów kulinarnych oraz tworzenie inteligentnej listy zakupów.
- **Zasady nadrzędne (`AGENTS.md`):**
  1. UI, komunikaty błędów i dokumentacja w `docs/` – **wyłącznie po polsku**. Kod, nazwy zmiennych, schemat Prisma i komentarze techniczne – **po angielsku**.
  2. TypeScript w trybie `strict`, zakaz `any`.
  3. Zero wpisywania modeli AI na sztywno – model pochodzi zawsze z `Family.aiModel` z fallbackiem do `OPENAI_DEFAULT_MODEL`. Wyłącznie **OpenAI Responses API** + walidacja `zod`.
  4. Brak kontenera `cloudflared` i brak wystawiania portu `5432` bazy PostgreSQL na hosta.
  5. Każde API/Server Action weryfikuje sesję na serwerze i filtruje zapytania Prisma po `session.familyId`.

---

## 2. Aktualny status projektu

- **Bieżąca faza:** **Wersja `1.7.1` — ukończona v1 (Etapy 1–7) + usprawnienia po v1 (szczegółowe przepisy w Auto-Planerze AI, redesign UI/UX „Warm Culinary Modern”, asynchroniczne zadania w tle `AiMealPlanJob` i `AiIdeasJob`, wersjonowanie SemVer i Changelog w aplikacji, mechanizmy różnorodności i podmiany wariantów, pamięć ostatnich draftów z `AiMealPlanJob` i dynamiczny profil inspiracji `diversityProfile`, inteligentny dobór pierwszej wolnej daty startowej w Auto-Planerze AI, bezpieczny import przepisów z linku URL z obsługą JSON-LD/Microdata i limitami LLM10, ujednolicone adaptacyjne zarządzanie budżetem tokenów, `temperature` i ponowieniami w `src/lib/ai/responses.ts`, sterowanie udziałem mięsa, dozwolonych gatunków mięsa i ryb w Auto-Planerze AI i Pomysłach AI, wspólne domyślne preferencje żywieniowe Rodziny oraz pełne utrzymanie i walidacja warunków planu podczas podmiany pojedynczego slotu `swap-slot`).**
- **Kod aplikacji:** Wszystkie zaplanowane moduły wersji v1 zostały zaimplementowane: autoryzacja i wielorodzinny model z `REGISTRATION_ACCESS_CODE`, ustawienia AI (dynamiczny model z `openai.models.list()` i test Responses API) oraz domyślne preferencje żywieniowe Rodziny (`PATCH /api/family/preferences` wraz z `defaultAllowedMeatTypes`), książka kucharska z uzupełnianiem AI, bezpiecznym importem przepisów ze stron internetowych (`POST /api/ai/dishes/import-url` + `src/lib/safe-fetch.ts` + `src/lib/recipe-parser.ts`) i trybem gotowania (przelicznik porcji + checklista składników), Generator Pomysłów AI (`INGREDIENTS` + `TASTE_DISCOVERY` z profilem smaków Rodziny, domyślnymi dietami i dozwolonymi mięsami Rodziny, zwijanymi filtrami, „Wyszukaj inne” i opcjonalnym `web_search_preview`), Planer Posiłków (układ desktop/tablet/mobile z kodowaniem kolorami slotów) + Auto-Planer AI Draft (z asynchronicznymi zadaniami `AiMealPlanJob` w tle z zapisem `generationConfig` i odpornym pollingiem, automatyczną domyślną datą startową jako pierwszym wolnym dniem dla wybranych typów posiłków w `src/lib/meal-plan-schedule.ts`, deduplikacją `newDishes`, pełnym kontekstem `recentMeals` ze składnikami dla wszystkich trybów, pamięcią ostatnich szkiców `rejectedDraftDishes` ze składnikami, dynamicznym profilem inspiracji `diversityProfile`, tasowaniem i filtrowaniem `familyDishes`, deterministycznym bilansem białek, klasyfikacją potraw oraz gatunków mięsa i walidacją pojedynczego slotu w `src/lib/ai/meal-plan-protein.ts`, kontrolą udziału mięsa `0%–100%`, dozwolonych gatunków mięsa i preferencji ryb, warunkowymi regułami rotacji białek, adaptacyjnym `MIXED`, akcjami „Wylosuj inny wariant” / „Inna propozycja AI” w `POST /api/ai/meal-plan/swap-slot` z pełnym utrzymaniem warunków planu, post-walidacją i korekcyjnym ponowieniem, zachowaniem pamięci wykluczeń po powrocie do konfiguracji, szczegółowymi instrukcjami przygotowania oraz opcjonalnym 2-etapowym rozwijaniem przepisów przy zatwierdzaniu), Inteligentna Lista Zakupów z paskiem postępu, generatorem w modalu i Trybem Sklepu, konfiguracja PWA z ikonami oraz `README.md`. Audyt OWASP potwierdził brak `dangerouslySetInnerHTML`, `$queryRawUnsafe`, brak otwartego portu `5432`, użytkownika non-root `nextjs` oraz `0` luk krytycznych w `npm audit --omit=dev`.

### Tabela postępu etapów

| Etap | Nazwa | Status |
| --- | --- | --- |
| Faza 0 | Dokumentacja i Baza Kontekstu (`docs/`) | Ukończona |
| Etap 1 | Setup projektu, Baza danych (Prisma + PostgreSQL) i Docker | Ukończony |
| Etap 2 | Bezpieczeństwo, Autoryzacja, Rodzina i Ustawienia AI | Ukończony |
| Etap 3 | Baza Potraw (Książka kucharska) + AI Uzupełnianie | Ukończony |
| Etap 4 | Generator Pomysłów AI („Nie wiem co ugotować”) | Ukończony |
| Etap 5 | Planer Posiłków (Kalendarz) + Auto-Planer Tygodniowy AI | Ukończony |
| Etap 6 | Inteligentna Lista Zakupów | Ukończony |
| Etap 7 | RWD, PWA, Audyt Bezpieczeństwa OWASP i README | Ukończony |

---

## 3. Rejestr Decyzji Architektonicznych (ADR)

### ADR-001: Next.js App Router (`output: 'standalone'`) + PostgreSQL + Prisma
- **Decyzja:** Zastosowanie Next.js App Router z TypeScript `strict`, `output: 'standalone'`, Tailwind CSS + komponenty w stylu shadcn/ui + `lucide-react` oraz PostgreSQL 16 z Prisma ORM.
- **Uzasadnienie:** Jeden spójny stos full-stack o minimalnych wymaganiach zasobowych na kontenerze/VM Proxmox, pełne bezpieczeństwo typów oraz deterministyczne migracje schematu.

### ADR-002: Lokalna autoryzacja (`bcryptjs` + `jose` HS256) za zewnętrznym Cloudflare Tunnel
- **Decyzja:** Hasła haszowane `bcryptjs` (koszt >= 12), sesja jako podpisany JWT (HS256, `jose`) w ciasteczku `httpOnly`, `sameSite: 'lax'`. Obsługa flagi `Secure` z uwzględnieniem `X-Forwarded-Proto: https`.
- **Uzasadnienie:** Brak zewnętrznych dostawców auth (zero kosztów, pełna prywatność domowa) oraz poprawne działanie za reverse proxy `cloudflared` kończącym TLS.

### ADR-003: Model wielodostępności `Family` z rolami `OWNER` i `MEMBER`
- **Decyzja:** Współdzielenie potraw, kalendarza i list zakupów na poziomie rekordu `Family`. Twórca Rodziny otrzymuje rolę `OWNER` (zarządza kodem zaproszenia, członkami i ustawieniami AI), a osoby dołączające przez `inviteCode` otrzymują rolę `MEMBER` (pełne korzystanie z posiłków/planu/zakupów, brak modyfikacji ustawień AI i rotacji kodu).
- **Uzasadnienie:** Zabezpiecza płatną konfigurację modelu AI oraz dostęp do Rodziny przed przypadkową zmianą przez pozostałych domowników, przy jednoczesnym pełnym dostępie do codziennych funkcji dla wszystkich członków.

### ADR-004: Dynamiczny wybór modelu AI i OpenAI Responses API
- **Decyzja:** Model AI nie jest wpisany na sztywno. Funkcja `resolveAiModel(familyId)` pobiera `Family.aiModel`, a przy jego braku używa `OPENAI_DEFAULT_MODEL`. Lista modeli pobierana jest na żądanie przez `openai.models.list()` z odfiltrowaniem modeli nietekstowych i sortowaniem malejącym po `created`. Wszystkie zapytania używają `openai.responses.create` ze Structured Outputs (`zod`).
- **Uzasadnienie:** Odporność na wycofywanie lub zmiany nazw modeli OpenAI bez konieczności przebudowywania aplikacji.

### ADR-005: Hybrydowe linki do przepisów i bezpieczny fallback `web_search`
- **Decyzja:** Generator pomysłów AI zawsze generuje w kodzie deterministyczne linki wyszukiwania (Google, Kwestia Smaku, AniaGotuje przez `encodeURIComponent`). Gdy użytkownik włączy przełącznik `Web Search`, przekazywane jest narzędzie `web_search` w Responses API; przy błędzie nieobsługiwanego narzędzia backend automatycznie powtarza zapytanie bez `web_search` i informuje UI.
- **Uzasadnienie:** Gwarantuje użyteczne linki do przepisów nawet wtedy, gdy użytkownik wybierze model nieobsługujący `web_search`.

### ADR-006: Flaga `isLeftover` dla gotowania na 2 dni
- **Decyzja:** Model `MealPlanEntry` posiada pole logiczne `isLeftover` (domyślnie `false`). Przy kopiowaniu posiłku na kolejny dzień (lub przy planowaniu zupy/dania jednogarnkowego na 2 dni przez Auto-Planer AI) wpis drugiego dnia otrzymuje `isLeftover = true`. Generator listy zakupów pomija wpisy z `isLeftover = true`.
- **Uzasadnienie:** Zapobiega podwójnemu doliczaniu tych samych składników na listę zakupów, gdy rodzina gotuje jeden garnek zupy lub gulaszu na dwa dni.

### ADR-007: Minimalna topologia Dockera (wyłącznie `app` + `db`)
- **Decyzja:** `docker-compose.yml` zawiera wyłącznie usługi `app` (kontener Node Alpine non-root, port `${APP_PORT:-3000}:3000`) oraz `db` (PostgreSQL z wolumenem, bez wystawiania portu 5432 na hosta). Brak kontenera `cloudflared`.
- **Uzasadnienie:** Tunel Cloudflare działa już zewnętrznie w sieci LAN użytkownika; zamknięty port DB ogranicza powierzchnię ataku.

### ADR-008: Rate-limiting za Cloudflare (`CF-Connecting-IP`) i zakaz SSRF
- **Decyzja:** Rate-limiter rozpoznaje IP klienta z `CF-Connecting-IP` (z fallbackiem do `X-Forwarded-For`) dla tras logowania, rejestracji, dołączania kodem oraz endpointów AI. Przy zwykłym zapisie potrawy backend nie pobiera `sourceUrl` (waliduje je wyłącznie pod kątem `http://`/`https://` i renderuje w UI z `rel="noopener noreferrer"`). Jedyny jawny import przepisu z linku przez `POST /api/ai/dishes/import-url` podlega ścisłej ochronie SSRF opisanej w **ADR-016**.
- **Uzasadnienie:** Zapobiega nadużyciom z jednego adresu za proxy oraz eliminuje ryzyko SSRF przy zewnętrznych linkach.

### ADR-009: Wiele rodzin na zaproszenie serwera (`REGISTRATION_ACCESS_CODE`)
- **Decyzja:** Aplikacja obsługuje wiele odizolowanych Rodzin, ale w trybie chronionym przez opcjonalną zmienną środowiskową `REGISTRATION_ACCESS_CODE` (zalecaną na produkcji). Gdy jest ustawiona, rejestracja wymaga podania albo kodu dostępu serwera (`accessCode` – weryfikowanego przez `crypto.timingSafeEqual`), albo poprawnego `inviteCode` istniejącej Rodziny (dla zapraszanych domowników). Tworzenie nowej Rodziny w `/api/family/create` również wymaga `accessCode`.
- **Uzasadnienie:** Chroni serwerowy klucz `OPENAI_API_KEY` przed nieautoryzowanym zakładaniem kont i nowych Rodzin z internetu przez Cloudflare Tunnel, nie utrudniając zapraszania domowników do istniejących Rodzin.

### ADR-010: Fabryka `getOpenAiClient(familyId)` pod przyszły `OPENAI_API_KEY` per Rodzina
- **Decyzja:** Wszystkie endpointy AI uzyskują klienta OpenAI przez funkcję `getOpenAiClient(familyId)` w `src/lib/ai/client.ts`. W wersji v1 zwraca ona klienta skonfigurowanego serwerowym `process.env.OPENAI_API_KEY`.
- **Uzasadnienie:** Umożliwi w przyszłości bezinwazyjne dodanie indywidualnych, zaszyfrowanych (AES-256-GCM) kluczy OpenAI per Rodzina bez modyfikacji logiki endpointów AI.

### ADR-011: Tryb „Zaproponuj coś, co mi posmakuje” z opcjonalnym profilem smaków Rodziny i „Wyszukaj inne”
- **Decyzja:** Generator Pomysłów AI (`/ideas`, `POST /api/ai/ideas`) wspiera dwa tryby: `INGREDIENTS` (składniki w lodówce / na co mam ochotę) oraz `TASTE_DISCOVERY` (poziom skomplikowania, czas, sposób przyrządzania, typ potrawy, opcjonalne kuchnia/dieta). W trybie `TASTE_DISCOVERY` dostępna jest opcja „Bazuj na moich smakach” (pobierająca maks. 80 potraw Rodziny po `session.familyId` do `input` i sugerująca nowe dania z polem `matchReason`). Pod 5 propozycjami dostępna jest akcja „Wyszukaj inne” przekazująca listę `excludeTitles` (maks. 30 tytułów).
- **Uzasadnienie:** Pozwala korzystać z generatora także wtedy, gdy użytkownik szuka czystej inspiracji bez składników w lodówce, wykorzystuje zbudowaną domową książkę kucharską jako profil gustu i ułatwia szybkie losowanie kolejnych propozycji.

### ADR-012: Deduplikacja `newDishes` w Auto-Planerze i opcjonalne 2-etapowe rozwijanie przepisów AI bez zmiany składników
- **Decyzja:** `POST /api/ai/meal-plan` deduplikuje nowe propozycje AI do tablicy `newDishes` (powiązanej przez `tempKey`/`newDishKey` we wpisach `entries`), wylicza budżet tokenów wyjściowych w `computeMealPlanOutputBudget()` (`8000–16000` w 1. próbie z trybem zwięzłym `COMPACT` dla planów 7-dniowych/większych oraz automatycznym ponowieniem `ULTRA_COMPACT` do `32000` z `reasoning: { effort: "low" }`, gdy wykryto `reasoning_tokens`). Dodatkowo w Drafcie udostępniono domyślnie wyłączony przełącznik „Wygeneruj szczegółowe przepisy AI dla nowych potraw” (`expandNewDishInstructions`), który w `POST /api/meal-plans/commit-draft` (przed transakcją bazodanową, pod rate-limitingiem `AI_BURST`/`AI_HOURLY`) równolegle rozbudowuje pole `instructions` wyłącznie z istniejących składników poprzez `src/lib/ai/recipe-instructions.ts` z bezpiecznym fallbackiem do opisu z Draftu.
- **Uzasadnienie:** Eliminuje duplikowanie danych przy gotowaniu na 2 dni i uwalnia budżet tokenów na lepsze opisy od razu w Drafcie, a użytkownikom oczekującym pełnych przepisów jakości pojedynczego generowania daje kontrolowaną kosztowo opcję ich rozwinięcia bez rozjazdu ze składnikami i listą zakupów.

### ADR-013: System wizualny „Warm Culinary Modern” (Desktop + Mobile/PWA)
- **Decyzja:** Zastosowano spójny system wizualny oparty na self-hostowanych przez `next/font/google` czcionkach `Fraunces` (nagłówki i tytuły potraw) oraz `Plus Jakarta Sans` (interfejs, z podzbiorem `latin-ext` dla polskich znaków i zgodnością z `CSP: font-src 'self'`), ciepłej palecie pergaminowo-zielonej w `src/app/globals.css`, centralnej mapie kolorów i ikon domenowych `src/lib/ui-theme.ts` oraz responsywnych wzorcach (animowany bottom sheet na mobile w `Dialog`, 3-progowy widok Planera desktop/tablet/mobile, priorytet listy i pasek postępu w Zakupach, lokalny tryb gotowania z przelicznikiem porcji w Książce kucharskiej oraz zwijane filtry i skeletony w Generatorze AI).
- **Uzasadnienie:** Nadaje aplikacji przyjazny, kulinarny charakter zamiast surowego panelu CRUD, eliminuje ścisk kolumn w Planerze na tabletach i mniejszych laptopach oraz skraca liczbę przewinięć i kliknięć na telefonie w kuchni i w sklepie, bez modyfikacji schematu bazy danych czy kontraktów API.

### ADR-014: Asynchroniczne zadania w tle (`AiMealPlanJob` i `AiIdeasJob`) dla Auto-Planera AI i Generatora Pomysłów AI
- **Decyzja:** Generowanie planu tygodniowego w `POST /api/ai/meal-plan` oraz propozycji w `POST /api/ai/ideas` zapisuje rekord zadania (`AiMealPlanJob` / `AiIdeasJob`) w PostgreSQL (filtrowany po `familyId`), uruchamia wykonanie (`executeMealPlanJob()` / `executeIdeasJob()` z `timeoutMs: 110_000` per próba przez wspólny moduł `src/lib/ai/responses.ts`, z automatycznym ponowieniem przy `max_output_tokens`) w tle przez `after()` z `next/server` i natychmiast zwraca `202 Accepted` z `jobId` (lub `409` z `activeJobId` przy trwającym już zadaniu Rodziny). Klient zapisuje `jobId` w `sessionStorage`, odpytuje odpowiedni endpoint `[jobId]` (`Cache-Control: no-store`) co 2,5 s, natychmiast wznawia sprawdzanie na `visibilitychange` / `focus` / `online` (tolerując błędy sieciowe w uśpionej karcie) oraz bezpiecznie parsuje odpowiedzi JSON. Przeterminowane zadania `PENDING` (> 4 min) są automatycznie oznaczane jako `FAILED`.
- **Uzasadnienie:** Safari/PWA na iOS zrywa długie żądania `fetch` po wygaszeniu ekranu lub przejściu aplikacji w tło, a Cloudflare przerywa połączenia HTTP po 100 s (`524`), co w połączeniu z domyślnym 45-sekundowym limitem SDK OpenAI (i retry) mogło powodować błąd połączenia. Wykonanie po stronie serwera z persystencją w bazie eliminuje utratę tokenów i pozwala bezproblemowo odzyskać gotowy wynik po odblokowaniu telefonu.

### ADR-015: Kontekst różnorodności (`recentMeals`, `rejectedDraftDishes`, `diversityProfile`), adaptacyjny `MIXED` i podmiana wariantów w Auto-Planerze AI
- **Decyzja:** Auto-Planer AI przekazuje we wszystkich trybach (w tym `AI_ONLY`) listę `recentMeals` z ostatnich 14 dni oraz sąsiednich dni wokół zakresu planu (obejmującą zarówno `Dish`, jak i wpisy własne `customTitle`, wraz z kluczowymi składnikami `keyIngredients` z `src/lib/ai/meal-plan-diversity.ts`), automatycznie wczytuje ostatnie ukończone szkice z `AiMealPlanJob` danej Rodziny z ostatnich 6 godzin jako `rejectedDraftDishes` (z kategorią, typem białka, tagami i głównymi składnikami), tasuje i filtruje `familyDishes` względem `excludeTitles`, generuje losowy profil inspiracji kulinarnych `diversityProfile` (`pickMealPlanDiversityProfile()` / `pickSlotDiversityCue()`), stosuje w `SYSTEM_INSTRUCTIONS` anty-klonowe reguły rotacji białek, baz węglowodanowych, zup i profili smakowych oraz przekazuje podwyższoną `temperature` przy regeneracji i podmianie slotów (z dynamicznym fallbackiem w `src/lib/ai/responses.ts` dla modeli bez tego parametru). W trybie `MIXED` adaptacyjnie wylicza docelowy udział bazy (`computeMixingGuidance()`) na podstawie liczby świeżych potraw w bazie Rodziny. Dodatkowo Draft obsługuje akcje „Wylosuj inny wariant” (`excludeTitles` z akumulacją także przy powrocie do konfiguracji i po podmianach slotów) oraz „Inna propozycja AI” dla pojedynczego slotu (`POST /api/ai/meal-plan/swap-slot`) z automatyczną aktualizacją powiązanego dnia 2 (`isLeftover`).
- **Uzasadnienie:** Bez historii niezatwierdzonych draftów, informacji o składnikach odrzuconych dań, losowego profilu inspiracji oraz przy zerowaniu wykluczeń po powrocie do konfiguracji model LLM w kolejnych generacjach (zwłaszcza w `AI_ONLY`) zwracał bardzo podobne klasyki o zmienionych nazwach. Rozwiązanie nie wymaga migracji schematu bazy danych i działa niezależnie od wybranego modelu OpenAI.

### ADR-016: Bezpieczny import przepisów z adresu URL (SSRF-hardened fetch + JSON-LD/Microdata + OpenAI Responses API)
- **Decyzja:** Formularz potrawy (`DishFormClient`) udostępnia przycisk **„Pobierz przepis z linku”**, który wywołuje `POST /api/ai/dishes/import-url`. Backend pobiera stronę przez dedykowany moduł `src/lib/safe-fetch.ts` (blokada adresów prywatnych/LAN/loopback/link-local/CGNAT/ULA/IPv4-mapped IPv6 i domen lokalnych, DNS pinning przeciwko DNS rebinding, ponowna walidacja przekierowań maks. 5 skoków, porty 80/443, limit `12 s` i `2 MB` przed i po dekompresji), wyodrębnia dane `schema.org/Recipe` (JSON-LD lub Microdata `itemtype`/`itemprop`, z izolacją kontenera przepisu od menu i komentarzy) lub oczyszczoną treść HTML w `src/lib/recipe-parser.ts` z twardym limitem ładunku `16 000` znaków (`serializeAiInputPayload` — ochrona `LLM10`), a następnie przekazuje je w polu `input` do OpenAI Responses API (`aiDishImportOutputSchema`), wypełniając pola formularza bezpośrednio po stronie klienta (z oknem potwierdzenia przed nadpisaniem istniejących danych).
- **Uzasadnienie:** Pozwala użytkownikom błyskawicznie przenosić przepisy z dowolnych blogów kulinarnych (zarówno z JSON-LD, jak i ze zwykłego HTML oraz stron obcojęzycznych) na dowolnym modelu wybranym przez Rodzinę, bez zależności od zewnętrznych serwisów scrapujących i bez narażania domowej sieci LAN/Proxmox na ataki SSRF.

### ADR-017: Deterministyczny bilans białek (`meatPercent`, `fishPreference`, `allowedMeatTypes`) i domyślne preferencje żywieniowe Rodziny
- **Decyzja:** Model `Family` przechowuje wspólne domyślne preferencje żywieniowe (`defaultDiets`, `defaultServings`, `defaultMeatPercent`, `defaultMeatScope`, `defaultAllowedMeatTypes`, `defaultFishPreference`, `defaultMeatlessOrFishFriday`), edytowalne przez każdego członka Rodziny (`OWNER`/`MEMBER`) w `/family` przez `PATCH /api/family/preferences` (z pełnym filtrowaniem po `session.familyId`). Moduł `src/lib/ai/meal-plan-protein.ts` automatycznie klasyfikuje istniejące potrawy z bazy (`classifyDishProteinType`: `MEAT` / `FISH` / `VEGETARIAN` oraz `classifyDishMeatTypes`: 8 gatunków `CHICKEN`, `TURKEY`, `PORK`, `BEEF`, `DUCK`, `VEAL`, `LAMB`, `RABBIT` i detekcja dziczyzny w `hasOtherDisallowedMeatSpecies`), filtruje bazę pod kątem dozwolonych mięs (`isDishAllowedByMeatTypes`), przelicza udział procentowy mięsa, zakres (`MAIN_ONLY` domyślnie vs `ALL_SLOTS`), dozwolone gatunki mięsa (`buildMeatTypesPromptContext`), preferencję ryb i regułę piątkową na konkretne liczby całkowite i listy w `computeProteinGuidance()`, a dla podmiany pojedynczego slotu wyznacza `resolveSlotProteinConstraint()` i weryfikuje kandydatów w `validateDishAgainstSlotConstraint()`. `buildSystemInstructions()`, `swap-slot` (z filtrowaniem `DB_ONLY`/`MIXED`, bezsprzecznościową hierarchią reguł, post-walidacją i 1 korekcyjnym ponowieniem) oraz `ideas-runner.ts` egzekwują twarde wykluczenie niepożądanych typów białek i gatunków mięsa (w tym wędlin i wywarów). W `AiMealPlanJob.resultJson` zapisywane jest `generationConfig`, aby odświeżenie lub wznowienie aplikacji zachowało warunki planu, a w podglądzie Draftu prezentowany jest bilans planu (`Mięsne · Rybne · Bezmięsne`), aktywne gatunki mięsa oraz kontekstowy filtr typu białka per slot przy podmianie (`swap-slot`).
- **Uzasadnienie:** Sztywna instrukcja rotacji ze strączkami nie odpowiadała rodzinom preferującym codzienne posiłki mięsne, brak parametru procentowego uniemożliwiał wygodne planowanie fleksitariańskie i spójne domyślne zachowanie dla rodzin wegetariańskich, brak filtrowania gatunków mięsa powodował proponowanie trudno dostępnych mięs (jak jagnięcina czy królik), a brak pełnych ograniczeń i post-walidacji w `swap-slot` sprawiał, że pojedyncze podmiany w Drafcie wyłamywały się z założeń całego planu. Deterministyczne cele liczbowe, jawne listy gatunków oraz walidacja po stronie serwera dają znacznie wyższą powtarzalność niż sam opis ogólny w prompcie.

---

## 4. Instrukcja operacyjna dla przyszłych sesji AI

1. **Na starcie każdej sesji** obowiązkowo przeczytaj:
   - `docs/05-CONTEXT.md` (ten plik),
   - `docs/02-ARCHITECTURE.md`,
   - `docs/03-SECURITY.md`,
   - `docs/04-TASKS.md`.
2. **Realizuj po jednym etapie na raz** z `docs/04-TASKS.md`.
3. **Po zakończeniu etapu lub istotnej zmiany:**
   - uruchom `npx tsc --noEmit` oraz `npm run build` i napraw wszystkie błędy,
   - odhacz wykonane pozycje (`- [x]`) w `docs/04-TASKS.md`,
   - zaktualizuj status i ewentualne nowe ADR w `docs/05-CONTEXT.md`,
   - zaktualizuj `docs/02-ARCHITECTURE.md`, jeśli zmienił się schemat `schema.prisma`, endpointy API lub konfiguracja Dockera,
   - zaktualizuj `README.md`, jeśli zmieniły się funkcje aplikacji, zmienne środowiskowe lub sposób uruchomienia/wdrożenia,
   - podbij wersję SemVer w `package.json` oraz dopisz zmiany do `CHANGELOG.md` i `src/lib/changelog.ts` (przy nowych funkcjach, poprawkach lub zmianach przełomowych).
4. **Nigdy nie omijaj zasad OWASP** z `docs/03-SECURITY.md` ani reguł z `AGENTS.md`.

---

## 5. Punkty do potwierdzenia przed Etapem 1

Przed rozpoczęciem kodowania w Etapie 1 prosimy o potwierdzenie (lub ewentualną korektę):
1. **Podział ról `OWNER` / `MEMBER` (ADR-003):** Założyciel Rodziny (`OWNER`) zarządza kodem zaproszenia, członkami i ustawieniami AI, a pozostali domownicy (`MEMBER`) mają pełny dostęp do potraw, kalendarza, generatora AI, auto-planera i zakupów.
2. **Obsługa gotowania na 2 dni przez flagę `isLeftover` (ADR-006):** Skopiowanie posiłku na kolejny dzień domyślnie oznacza dzień 2 jako `isLeftover = true`, aby lista zakupów nie podwajała składników.
3. **Wiele rodzin na zaproszenie serwera (ADR-009) oraz gotowość na klucz OpenAI per Rodzina (ADR-010):** Potwierdzone przez użytkownika; po akceptacji przechodzimy do Etapu 1.
