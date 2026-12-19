# 03-SECURITY: Bezpieczeństwo Aplikacji (OWASP Top 10)

## 1. Model zagrożeń i kontekst wdrożeniowy

Aplikacja **Planer Posiłków** jest dostępna publicznie przez internet za pośrednictwem zewnętrznego tunelu **Cloudflare Tunnel (`cloudflared`)** kierującego ruch do kontenera Next.js w sieci LAN (Proxmox). Przechowuje dane kont użytkowników, prywatne dane rodzinne (plany posiłków, listy zakupów) oraz korzysta z płatnego API OpenAI przy użyciu domyślnego klucza serwerowego `OPENAI_API_KEY` lub indywidualnych, zaszyfrowanych kluczy poszczególnych Rodzin.

Główne wektory ryzyka:
1. Przełamanie izolacji między rodzinami (IDOR) lub nieautoryzowane akcje administracyjne (`OWNER` vs `MEMBER`).
2. Brute-force logowania, rejestracji i zgadywania kodów zaproszeń (`inviteCode`).
3. Nadużycie płatnych endpointów AI (DoS kosztowy) oraz próby *Prompt Injection*.
4. Ataki XSS przez przepisy, nazwy składników lub linki zewnętrzne wygenerowane przez użytkownika/AI (`web_search`).
5. Wyciek sekretów (`SESSION_SECRET`, `OPENAI_API_KEY`, `DATABASE_URL`) lub błędna konfiguracja ciasteczek za reverse proxy.

---

## 2. Mapowanie OWASP Top 10 (2021) na mechanizmy w kodzie

### A01:2021 – Broken Access Control (Brak kontroli dostępu / IDOR)
- **Centralni strażnicy sesji po stronie serwera (`src/lib/auth.ts`):**
  - `requireSession()`: weryfikuje podpisany token JWT z ciasteczka `httpOnly` oraz sprawdza aktualność użytkownika w bazie danych (czy konto nadal istnieje i jakie ma aktualne `familyId` oraz `role` – zapobiega używaniu nieaktualnych uprawnień po usunięciu z rodziny).
  - `requireFamilySession()`: wymaga `user.familyId !== null`.
  - `requireOwnerSession()`: wymaga `user.role === 'OWNER'` (chroni rotację kodu zaproszenia, usuwanie członków, zmianę nazwy rodziny oraz konfigurację modelu i klucza API OpenAI Rodziny w `/api/family/ai-key`).
- **Bezwzględne filtrowanie po `session.familyId`:**
  - Każde zapytanie Prisma (`findMany`, `findFirst`, `update`, `delete`) dla zasobów `Dish`, `MealPlanEntry`, `ShoppingList`, `ShoppingListItem` zawiera warunek `familyId: session.familyId` (lub relację `shoppingList: { familyId: session.familyId }`).
  - Zakaz ufania jakimkolwiek identyfikatorom `familyId`, `userId`, `role` przesłanym w body/query żądania.
- **Weryfikacja referencji w Draftach AI:**
  - Podczas zatwierdzania planu z Auto-Planera (`commit-draft`) backend weryfikuje w bazie, czy wszystkie przekazane `dishId` należą do `session.familyId`.

### A02:2021 – Cryptographic Failures (Błędy kryptograficzne)
- **Hasła:** haszowanie przez `bcryptjs` z kosztem minimum **12 rund** (`BCRYPT_COST = 12`).
- **Tokeny sesyjne:** podpisywane algorytmem `HS256` za pomocą biblioteki `jose`. Wymagany sekret `SESSION_SECRET` o długości **minimum 32 znaków** (walidowany przy starcie w `src/lib/env.ts` – brak domyślnych sekretów w kodzie).
- **Ciasteczko sesyjne:**
  - `httpOnly: true` (niedostępne dla JS w przeglądarce),
  - `sameSite: 'lax'` (ochrona przed CSRF przy zachowaniu poprawnego działania nawigacji),
  - `secure: true` gdy `NODE_ENV === 'production'` lub nagłówek `X-Forwarded-Proto === 'https'` (z możliwością jawnego override jedynie przy czysto lokalnym testowaniu HTTP po stronie deweloperskiej, np. przez zmienną `COOKIE_SECURE=false` tylko na localhost),
  - krótki/rozsądny czas wygaśnięcia (np. 7 dni) z walidacją `exp`.
- **Kody zaproszeń (`inviteCode`):** generowane wyłącznie przy użyciu `crypto.randomBytes` (np. 8 bajtów → 16 znaków hex lub bezpieczny alfabet), nigdy `Math.random()`.
- **Kod dostępu serwera (`REGISTRATION_ACCESS_CODE`):** weryfikowany po stronie serwera przy użyciu porównania w stałym czasie (`crypto.timingSafeEqual` na zhashowanych lub wyrównanych długością buforach), co chroni przed atakami czasowymi (timing attacks).
- **Klucz OpenAI:**
  - Serwerowy `OPENAI_API_KEY` istnieje wyłącznie w zmiennych środowiskowych serwera; nigdy nie trafia do `NEXT_PUBLIC_*`, komponentów klienckich ani odpowiedzi API (UI otrzymuje wyłącznie flagę logiczną `hasServerKey` / źródło `server`, bez jakiegokolwiek fragmentu czy maski klucza serwera).
  - Indywidualny klucz OpenAI Rodziny (`Family.openAiApiKeyEncrypted`) jest szyfrowany w `src/lib/crypto.ts` algorytmem **AES-256-GCM** (12-bajtowy losowy IV, 16-bajtowy authTag, AAD powiązane z `family:<familyId>:openai-api-key` przeciwko zamianie między Rodzinami) z kluczem wyprowadzonym przez **HKDF-SHA256** z serwerowej zmiennej `ENCRYPTION_KEY` (min. 32 znaki) lub — gdy nieustawiona — z `SESSION_SECRET` przy użyciu oddzielnej etykiety domeny (`ses-fallback:v1`), z zachowaniem pełnej zgodności wstecznej po późniejszym dodaniu `ENCRYPTION_KEY`.
  - Zapisane pole `openAiApiKeyEncrypted` nigdy nie jest zwracane do klienta (write-only); właścicielowi Rodziny (`OWNER`) prezentowane są wyłącznie ostatnie 4 znaki własnego klucza (`openAiApiKeyLast4`).

### A03:2021 – Injection (Wstrzyknięcia i XSS)
- **Walidacja wejścia (`zod`):** Każdy endpoint API i Server Action parsuje dane wejściowe przez ścisłe schematy `zod` z limitami długości pól (np. nazwa potrawy max 120 znaków, przepis max 20 000 znaków, tag max 40 znaków, maks. 100 składników) i odrzucaniem nadmiarowych pól.
- **SQL Injection:** Wyłącznie parametryzowane zapytania Prisma ORM. Bezwzględny zakaz używania `$queryRawUnsafe` i `$executeRawUnsafe`.
- **XSS (Cross-Site Scripting):**
  - Bezwzględny zakaz używania `dangerouslySetInnerHTML`, `eval()`, `new Function()` oraz niebezpiecznych parserów HTML.
  - Przepisy tekstowe/Markdown renderowane bezpiecznie jako czysty tekst (lub bezpieczny renderer bez surowego HTML).
- **Walidacja zewnętrznych URL-i (użytkownika i z AI `web_search`):**
  - Funkcja `isSafeHttpUrl(url)` parsuje URL przez `new URL(url)` i dopuszcza **wyłącznie** protokoły `http:` oraz `https:` (blokuje `javascript:`, `data:`, `vbscript:`, `file:`).
  - Wszystkie linki zewnętrzne renderowane są w UI z atrybutami `target="_blank" rel="noopener noreferrer"`.

### A04:2021 – Insecure Design (Niezabezpieczone projektowanie + ochrona AI)
- **Ochrona przed Prompt Injection:**
  - Ścisła separacja instrukcji systemowych (`instructions` w Responses API) od danych użytkownika (`input`).
  - Instrukcje systemowe jawnie nakazują ignorowanie poleceń zmieniających rolę modelu lub próbujących ujawnić prompt w polach tekstowych użytkownika (np. „Składniki w lodówce”, „Dodatkowe uwagi”) oraz w nazwach/tagach potraw przekazywanych jako profil smaków Rodziny (`useFamilyTasteProfile`).
  - Parametry trybu „Zaproponuj coś, co mi posmakuje” (`mode`, `difficulty`, `cookingMethod`, `mealType`) są walidowane ścisłymi enumami `zod`, a tablica `excludeTitles` ma twardy limit (maks. 30 pozycji x 120 znaków).
  - Profil smaków Rodziny pobiera maksymalnie 80 potraw wyłącznie z `where: { familyId: session.familyId }` i trafia wyłącznie do `input` (nigdy do `instructions`).
- **Structured Outputs:** Odpowiedzi AI wymuszają schemat JSON (`zod`) i są ponownie walidowane przez `zod.safeParse()` po stronie serwera przed użyciem lub zapisem.
- **Kontrola kosztów i zasobów AI:**
  - Limity `max_output_tokens` oraz timeout po stronie klienta OpenAI (np. 45–60 s).
  - Rygorystyczny rate-limiting endpointów AI per rodzina i per IP.
  - Walidacja ID modelu (`Family.aiModel`) wyrażeniem regularnym `/^[a-zA-Z0-9._:-]{2,100}$/`.

### A05:2021 – Security Misconfiguration (Błędna konfiguracja)
- **Nagłówki bezpieczeństwa HTTP** (ustawiane w `src/middleware.ts` oraz `next.config.ts`):
  - `poweredByHeader: false` (wyłączenie `X-Powered-By: Next.js`),
  - `X-Content-Type-Options: nosniff`,
  - `X-Frame-Options: DENY`,
  - `Referrer-Policy: strict-origin-when-cross-origin`,
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
  - Restrykcyjny `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, odpowiednia polityka skryptów i stylów dla Next.js/Tailwind).
- **Bezpieczeństwo kontenerów:**
  - Kontener `app` działa jako użytkownik **non-root** (`nextjs`, UID 1001).
  - Kontener `db` (PostgreSQL) nie wystawia portu `5432` na hosta w `docker-compose.yml`.
  - Brak zbędnych narzędzi/usług (brak dodatkowego kontenera `cloudflared`).

### A06:2021 – Vulnerable and Outdated Components
- Wykorzystanie wyłącznie sprawdzonych, darmowych bibliotek open-source z oficjalnych rejestrów.
- Przypięte wersje obrazów bazowych w Dockerze (`node:22-alpine`, `postgres:16-alpine`).
- Okresowe uruchamianie `npm audit` przed wydaniem produkcyjnym.

### A07:2021 – Identification and Authentication Failures
- **Polityka haseł:** minimum 10 znaków, maksimum 128 znaków (ochrona przed DoS na bcrypt powyżej 72 bajtów – walidacja długości przed haszowaniem).
- **Brak enumeracji użytkowników:** logowanie zwraca ten sam generyczny komunikat (`Nieprawidłowy adres e-mail lub hasło.`) niezależnie od tego, czy konto nie istnieje, czy hasło jest błędne. Rejestracja dla istniejącego e-maila zwraca bezpieczny komunikat bez ujawniania danych konta.
- **Ochrona instancji wielorodzinnej przed nieautoryzowaną rejestracją (`REGISTRATION_ACCESS_CODE`):**
  - Gdy `REGISTRATION_ACCESS_CODE` jest ustawione, `/api/auth/register` wymaga poprawnego `accessCode` lub ważnego `inviteCode` istniejącej Rodziny, a `/api/family/create` wymaga poprawnego `accessCode`.
  - W `NODE_ENV === 'production'` brak ustawionego `REGISTRATION_ACCESS_CODE` loguje wyraźne ostrzeżenie startowe na serwerze, przypominając o ryzyku otwartej rejestracji za tunelem Cloudflare.
  - Błąd kodu dostępu/zaproszenia zwraca generyczny komunikat po polsku (bez rozróżniania szczegółów, które ułatwiłyby zgadywanie).
- **Rate-limiting za Cloudflare Tunnel (`src/lib/rate-limit.ts`):**
  - Ekstrakcja adresu IP klienta w kolejności: `CF-Connecting-IP` → pierwszy adres z `X-Forwarded-For` → fallback.
  - Limity okien czasowych (przykładowe progi):
    - `/api/auth/login`: maks. 10 prób / 15 min per IP + email,
    - `/api/auth/register`: maks. 5 prób / godz. per IP,
    - `/api/family/create`: maks. 5 prób / godz. per IP + User,
    - `/api/family/join`: maks. 10 prób / 15 min per user/IP (ochrona `inviteCode` przed zgadywaniem),
    - `/api/family/ai-key`: maks. 10 operacji / 15 min per rodzina i właściciela (`PUT`/`DELETE`),
    - `/api/ai/*`: maks. 20 zapytań / godz. per rodzina (oraz krótszy limit burst, np. 5 / min).

### A08:2021 – Software and Data Integrity Failures
- Migracje bazy danych wykonywane deterministycznie (`prisma migrate deploy` / `prisma migrate dev`).
- Weryfikacja nagłówka `Origin` / `Host` (z uwzględnieniem `X-Forwarded-Host` / `X-Forwarded-Proto`) w `middleware.ts` dla żądań mutujących (`POST`, `PATCH`, `PUT`, `DELETE`) w celu dodatkowej ochrony przed CSRF.
- Brak dynamicznego ładowania niezweryfikowanych skryptów z zewnętrznych CDN.

### A09:2021 – Security Logging and Monitoring Failures
- Centralny logger/handler błędów:
  - Nigdy nie loguje haseł, `passwordHash`, ciasteczek, tokenów JWT, `SESSION_SECRET`, `ENCRYPTION_KEY`, `OPENAI_API_KEY`, indywidualnych kluczy OpenAI Rodzin ani `DATABASE_URL`.
  - Zwraca do klienta wyłącznie przyjazne komunikaty po polsku (np. „Wystąpił wewnętrzny błąd serwera. Spróbuj ponownie.”), nigdy surowych błędów Prisma/PostgreSQL ani stack trace'ów.
  - Loguje zdarzenia bezpieczeństwa po stronie serwera (nieudane logowania, przekroczenia rate-limitów, błędy walidacji sesji, rotacje kodu zaproszenia, zmiany/usunięcia indywidualnego klucza OpenAI Rodziny bez ujawniania treści klucza).

### A10:2021 – Server-Side Request Forgery (SSRF)
- Co do zasady aplikacja nie pobiera dowolnych adresów URL podanych przez użytkownika (np. podczas zapisu `Dish.sourceUrl` w `/api/dishes` link jest wyłącznie walidowany pod kątem protokołu i nigdy nie jest wywoływany przez `fetch()`).
- **Wyjątek kontrolowany (`POST /api/ai/dishes/import-url`):** wyłącznym miejscem pobierającym zewnętrzny link na żądanie zalogowanego użytkownika jest dedykowany moduł `src/lib/safe-fetch.ts` (`safeFetchPublicWebPage`), który egzekwuje wielowarstwową ochronę przed SSRF:
  - dopuszcza wyłącznie protokoły `http:` i `https:`, bez danych logowania w URL i wyłącznie na portach `80` / `443`,
  - blokuje `localhost` oraz domeny wewnętrzne (`.localhost`, `.local`, `.internal`, `.lan`, `.home`, `.arpa`),
  - sprawdza każdy rekord zwrócony przez `dns.lookup(..., { all: true })` i blokuje (fail-closed) wszystkie adresy prywatne, loopback, link-local (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), multicast, zarezerwowane oraz IPv4-mapped/IPv4-compatible IPv6 i zone ID,
  - stosuje **DNS pinning** (`autoSelectFamily: false` + własny `lookup` w `node:http`/`node:https`) eliminujący ataki TOCTOU / DNS rebinding,
  - ręcznie obsługuje przekierowania (maks. 5 skoków) z pełną ponowną walidacją każdego docelowego URL i IP,
  - ogranicza odpowiedź do `text/html`, `application/xhtml+xml` lub `text/plain`, wymusza timeout `12 s` oraz limit `2 MB` zarówno na surowym strumieniu sieciowym, jak i po dekompresji (`gzip`/`deflate`/`br`),
  - jest chroniony limitami AI (`AI_BURST` i `AI_HOURLY` per `familyId`), a pobrana treść jest przycinana i ograniczana (limity pól `structuredRecipe` + twardy limit `16 000` znaków z `serializeAiInputPayload()` w ramach ochrony **LLM10** oraz izolacja kontenera Microdata `schema.org/Recipe` od komentarzy użytkowników ograniczająca **LLM01 Indirect Prompt Injection**), trafiając do OpenAI Responses API wyłącznie w polu `input`.
- Poza powyższym modułem jedynym hostem zewnętrznym odpytywanym przez backend jest oficjalne API OpenAI poprzez SDK `openai`.

---

## 3. Checklista weryfikacyjna przed wdrożeniem (Pre-Deploy Security Gate)

- [x] Wszystkie endpointy API i Server Actions wywołują `requireSession()` / `requireFamilySession()` / `requireOwnerSession()` i filtrują Prisma po `session.familyId`.
- [x] Brak zaufania do `familyId`, `userId` czy `role` przesyłanych w ciele lub parametrach żądania klienta.
- [x] `SESSION_SECRET` ma min. 32 znaki i jest wymagany w runtime (brak fallbacku w kodzie).
- [x] Hasła mają min. 10 znaków i są haszowane `bcryptjs` z kosztem >= 12.
- [x] Ciasteczko sesyjne ma `httpOnly: true`, `sameSite: 'lax'`, `secure: true` w produkcji (`X-Forwarded-Proto`).
- [x] Rate-limiter działa dla `/api/auth/login`, `/api/auth/register`, `/api/family/create`, `/api/family/join`, `/api/ai/*` i rozpoznaje `CF-Connecting-IP` / `X-Forwarded-For`.
- [x] Jeśli ustawiono `REGISTRATION_ACCESS_CODE`, weryfikacja używa `crypto.timingSafeEqual`, a rejestracja bez ważnego `accessCode` lub `inviteCode` jest blokowana.
- [x] Wszystkie dane wejściowe są walidowane przez `zod` z limitami długości.
- [x] Brak użycia `dangerouslySetInnerHTML`, `$queryRawUnsafe`, `$executeRawUnsafe`.
- [x] Wszystkie URL-e zewnętrzne (w tym z `web_search`) przechodzą walidację `http://`/`https://` i mają `rel="noopener noreferrer"`, a import przepisu z linku w `POST /api/ai/dishes/import-url` wykorzystuje wyłącznie `safeFetchPublicWebPage()` z blokadą sieci prywatnych/LAN, DNS pinningiem, re-walidacją przekierowań oraz limitami czasu i rozmiaru.
- [x] Nagłówki bezpieczeństwa HTTP (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, brak `X-Powered-By`) są obecne w odpowiedziach serwera.
- [x] W logach oraz odpowiedziach HTTP nie ma sekretów, haseł, serwerowego ani rodzinnego klucza OpenAI, `ENCRYPTION_KEY` ani stack trace'ów SQL.
- [x] `Dockerfile` uruchamia aplikację jako użytkownik non-root (`nextjs`), a `docker-compose.yml` nie wystawia portu `5432` bazy `db` na hosta.
- [x] Wynik `npm audit --omit=dev` nie wykazuje luk krytycznych *(0 `critical`; zgłoszone advisory `high` dotyczą aktualizacji breaking-major w `postcss`/Next 16, `@prisma/config`/Prisma 7 oraz `zod` v4 w `openai@4.104.0`, mitygowane przez ścisłe limity rozmiarów w schematach `zod` i brak przetwarzania nieznanego CSS w runtime)*.
