# Planer Posiłków

Kompletna, bezpieczna i samohostowana aplikacja webowa (RWD + PWA) w języku polskim do wspólnego planowania domowych obiadów i posiłków przez rodzinę.

## Główne funkcje

- **Konta, Rodziny i Ustawienia AI (`/family`):**
  - Rejestracja, logowanie i wylogowanie z hashowaniem haseł (`bcryptjs`, 12 rund) i podpisem sesji JWT (`jose` HS256 w ciasteczku `httpOnly`).
  - Obsługa wielu niezależnych Rodzin chroniona opcjonalnym kodem dostępu serwera (`REGISTRATION_ACCESS_CODE`), z kodami zaproszeń dla domowników (`inviteCode`) i rolami `OWNER` / `MEMBER`.
  - Wspólne **preferencje żywieniowe Rodziny** (domyślne diety, porcje, udział mięsa, zakres, dozwolone rodzaje mięsa, preferencja ryb, reguła piątkowa) wstępnie wypełniające Auto-Planer i Generator Pomysłów AI.
  - Dynamiczny wybór modelu AI i zarządzanie kluczem API OpenAI w zakładce **Rodzina → Ustawienia AI**: domyślne korzystanie z ukrytego klucza serwerowego `OPENAI_API_KEY` (nigdy nieprezentowanego w UI), możliwość zapisania indywidualnego, zaszyfrowanego (AES-256-GCM) klucza OpenAI per Rodzina oraz powrotu do klucza serwera przez rolę `OWNER`, pobieranie dostępnych modeli tekstowych z OpenAI (`openai.models.list()`), własne ID modelu, fallback do `OPENAI_DEFAULT_MODEL` oraz test połączenia z **OpenAI Responses API**.
- **Baza Potraw (`/dishes`):**
  - Książka kucharska Rodziny z wyszukiwaniem po nazwie, składnikach i tagach, filtrowaniem po kategoriach i ocenach (`Ulubione (4+ ★)`, `Bez mojej oceny`) oraz sortowaniem (`Najwyżej oceniane`, `Najniżej oceniane`, `Alfabetycznie`).
  - Ocenianie potraw przez członków Rodziny w skali **1–5 gwiazdek** (bez komentarzy tekstowych) z zachowaniem ocen historycznych po odejściu członka z Rodziny — dostępne zarówno w szczegółach potrawy (`/dishes/[id]`), jak i szybko z kart posiłków w kalendarzu (`/plan`).
  - Ustrukturyzowane składniki (ilość, jednostka, dział sklepowy), opcjonalny przepis tekstowy i walidowany link zewnętrzny.
  - Automatyczny import przepisu z podanego linku URL (**„Pobierz przepis z linku”**): bezpieczne pobranie strony z ochroną przed SSRF, odczyt danych `schema.org/Recipe` lub treści HTML i wypełnienie pól formularza przez Responses API.
  - Przycisk **„Uzupełnij składniki i przepis”** generujący propozycję przez Responses API (Structured Output) z oknem podglądu przed zapisem.
- **Generator Pomysłów AI (`/ideas`):**
  - Dwa tryby: **„Mam składniki / na co mam ochotę”** oraz **„Zaproponuj coś, co mi posmakuje”** (poziom skomplikowania, czas, sposób przyrządzania, typ potrawy + opcjonalne **„Bazuj na moich smakach”** analizujące bazę potraw Rodziny).
  - Zawsze 5 propozycji, przycisk **„Wyszukaj inne”**, linki hybrydowe (*Google*, *Kwestia Smaku*, *AniaGotuje*) oraz opcjonalny przełącznik **Web Search** (z bezpiecznym fallbackiem).
  - Akcje jednym kliknięciem: **„Zapisz do bazy potraw”** lub **„Dodaj do kalendarza”**.
- **Planer Posiłków (`/plan`):**
  - Widok 7-dniowy na desktopie i dzienny selektor tygodnia na telefonach.
  - Elastyczne sloty, szybka zmiana liczby porcji, kopiowanie posiłku na kolejny dzień (gotowanie na 2 dni z flagą `Dzień 2 (z wczoraj)`), przenoszenie potraw na inne dni i sloty (**Drag & Drop** na desktopie lub modal z opcją **„Zamień miejscami”** przy zajętym slocie i wspólnym przeniesieniem Dnia 2), zamiana potrawy z domowej bazy (wyszukiwarka po nazwie/tagach, filtry kategorii/slotu, oceny) oraz **ponowna generacja pojedynczego wpisu przez AI** z podglądem przed zapisem, opcją „Wylosuj inną” i domyślnym zapisem nowej potrawy w bazie.
  - **Automatyczny Planer Tygodniowy AI** z zadaniami w tle, sterowaniem udziałem mięsa (`0%–100%` z presetami), zakresem (obiady vs wszystkie posiłki), ograniczeniem dozwolonych gatunków mięsa (np. tylko kurczak, indyk, wieprzowina, wołowina) i preferencją ryb, filtrem **„Pomijaj potrawy ocenione poniżej progu”** (`2 ★`–`5 ★` dla bazy Rodziny), pełnym kontekstem ostatnich posiłków i warunkowymi regułami różnorodności, adaptacyjnym trybem `Miks` oraz trybem podglądu **Draft** (pasek bilansu `Mięsne · Rybne · Bezmięsne`, oznaczenia `Z bazy` / `Nowość AI`, ręczna podmiana/usuwanie slotów, „Wylosuj inny wariant”, ukierunkowana „Inna propozycja AI” dla pojedynczego slotu, opcjonalny zapis nowości w bazie i rozwijanie pełnych przepisów).
- **Inteligentna Lista Zakupów (`/shopping`):**
  - Generowanie listy na 3 dni, 7 dni lub własny zakres dat z kalendarza (skalowanie porcji, sumowanie porcji z obu dni dla dań na 2 dni z pominięciem `Dzień 2` spoza zakresu Dnia 1, sumowanie jednostek, konwersja `g` → `kg` i `ml` → `l`).
  - Grupowanie po działach sklepowych, ręczne dopisywanie produktów spoza planu oraz **„Tryb Sklepu”** z dużymi checkboxami dotykowymi i synchronizacją w tle dla całej Rodziny.
- **PWA i Mobile-first:**
  - Dolny pasek nawigacji na urządzeniach mobilnych, konfiguracja `manifest.json` i zestaw ikon umożliwiający dodanie aplikacji do ekranu głównego.

---

## Stos technologiczny i bezpieczeństwo (OWASP Top 10)

- **Frontend / Backend:** Next.js 15 (App Router, `output: 'standalone'`), React 19, TypeScript (`strict`), Tailwind CSS v4, `lucide-react`.
- **Baza danych:** PostgreSQL 16 + Prisma ORM (`prisma/schema.prisma`).
- **AI:** Oficjalne SDK `openai` + Responses API + walidacja `zod`.
- **Bezpieczeństwo:**
  - Izolacja wielorodzinna (brak IDOR): każde zapytanie weryfikuje sesję po stronie serwera i filtruje dane po `session.familyId`.
  - `bcryptjs` (koszt 12), podpisane ciasteczko `httpOnly` (`sameSite: 'lax'`, obsługa `X-Forwarded-Proto: https`), porównywanie kodów przez `crypto.timingSafeEqual`.
  - Rate-limiter uwzględniający `CF-Connecting-IP` / `X-Forwarded-For` na logowaniu, rejestracji, kodach zaproszeń i endpointach AI.
  - Walidacja wejścia `zod`, brak `dangerouslySetInnerHTML`, brak `$queryRawUnsafe`, walidacja URL-i (`http://` / `https://`) + `rel="noopener noreferrer"`, ochrona SSRF przy imporcie przepisów z URL (blokada sieci prywatnych/LAN, DNS pinning, limity rozmiaru i czasu), nagłówki `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.

---

## Uruchomienie lokalne (Development)

### Wymagania wstępne
- Node.js 22+ oraz npm 10+
- PostgreSQL 16 (lokalnie lub w kontenerze)
- Klucz API OpenAI (`OPENAI_API_KEY` — domyślny dla wszystkich Rodzin, lub indywidualny klucz dodany w ustawieniach Rodziny)
- Opcjonalny (zalecany na produkcji) klucz szyfrowania AES-256-GCM `ENCRYPTION_KEY` (min. 32 znaki) do szyfrowania indywidualnych kluczy OpenAI Rodzin

### Kroki uruchomienia
1. Zainstaluj zależności:
   ```bash
   npm install
   ```
2. Skopiuj plik konfiguracyjny i uzupełnij zmienne środowiskowe:
   ```bash
   cp .env.example .env
   ```
   Wygeneruj bezpieczny sekret sesji (min. 32 znaki):
   ```bash
   openssl rand -base64 48
   ```
   W środowisku lokalnym po HTTP możesz opcjonalnie dodać `COOKIE_SECURE=false` do `.env`, jeśli przeglądarka testowa blokuje ciasteczka `Secure` na niestandardowym hoście LAN.
3. Wykonaj migracje bazy danych:
   ```bash
   npx prisma migrate deploy
   ```
4. Uruchom testy jednostkowe oraz serwer deweloperski:
   ```bash
   npm test
   npm run dev
   ```
5. Weryfikacja typów i kompilacji produkcyjnej:
   ```bash
   npx tsc --noEmit
   npm run build
   npm run lint
   ```

---

## Wdrożenie produkcyjne (Proxmox + Docker Compose + zewnętrzny Cloudflare Tunnel)

Aplikacja jest spakowana w wielostopniowy `Dockerfile` (Node 22 Alpine, użytkownik non-root `nextjs`) oraz `docker-compose.yml` z wyłącznie dwiema usługami:
- `db` (`postgres:16-alpine` z wolumenem `pgdata`, bez wystawiania portu `5432` na hosta),
- `app` (`${APP_PORT:-3000}:3000`, uruchamiająca automatycznie `prisma migrate deploy` przed startem serwera).

Kontener `cloudflared` **nie jest częścią** `docker-compose.yml` – zakłada się, że tunel Cloudflare działa już w sieci LAN.

### Instrukcja wdrożenia krok po kroku
1. Sklonuj repozytorium na VM/LXC z Dockerem na Proxmoxie i przygotuj plik `.env`:
   ```bash
   cp .env.example .env
   ```
2. Uzupełnij w `.env`:
   - `POSTGRES_PASSWORD` oraz zsynchronizowany `DATABASE_URL` (`@db:5432/...`),
   - `SESSION_SECRET` wygenerowany przez `openssl rand -base64 48`,
   - opcjonalnie (zalecane na produkcji) `ENCRYPTION_KEY` wygenerowany przez `openssl rand -base64 32` do szyfrowania indywidualnych kluczy OpenAI Rodzin,
   - `OPENAI_API_KEY` (domyślny klucz serwerowy dla wszystkich Rodzin, nigdy nieprezentowany w UI) oraz opcjonalnie `OPENAI_DEFAULT_MODEL` (np. `gpt-4.1-mini`),
   - **`REGISTRATION_ACCESS_CODE`** – ustaw silny kod dostępu serwera, aby przypadkowe osoby z internetu nie mogły zakładać nowych Rodzin (członkowie Twojej Rodziny nadal będą mogli dołączać samym kodem zaproszenia Rodziny).
3. Zbuduj i uruchom kontenery:
   ```bash
   docker compose up -d --build
   ```
4. Sprawdź stan usług i healthcheck:
   ```bash
   docker compose ps
   curl -fsS http://127.0.0.1:3000/api/health
   ```
5. W panelu **Cloudflare Zero Trust → Networks → Tunnels** skonfiguruj Public Hostname (np. `obiady.twojadomena.pl`) wskazujący na `http://<IP_VM_PROXMOX>:3000`. Cloudflare automatycznie przekaże nagłówki `X-Forwarded-Proto: https` oraz `CF-Connecting-IP`.

### Aktualizacja i kopia zapasowa bazy danych
- **Aktualizacja aplikacji:**
  ```bash
  git pull
  docker compose up -d --build
  ```
- **Kopia zapasowa PostgreSQL:**
  ```bash
  docker compose exec -T db pg_dump -U mealplanner mealplanner > backup_$(date +%F).sql
  ```
- **Przywrócenie kopii zapasowej:**
  ```bash
  cat backup_YYYY-MM-DD.sql | docker compose exec -T db psql -U mealplanner mealplanner
  ```

---

## Dokumentacja projektu

Szczegółowa specyfikacja, architektura, model zagrożeń OWASP i historia decyzji znajdują się w katalogu `docs/`:
- [docs/01-PRD.md](docs/01-PRD.md) – specyfikacja produktu i User Stories
- [docs/02-ARCHITECTURE.md](docs/02-ARCHITECTURE.md) – architektura systemu, schemat Prisma i API
- [docs/03-SECURITY.md](docs/03-SECURITY.md) – wymagania i checklista OWASP Top 10
- [docs/04-TASKS.md](docs/04-TASKS.md) – plan wdrożenia i checklista etapów
- [docs/05-CONTEXT.md](docs/05-CONTEXT.md) – Baza Kontekstu i rejestr decyzji ADR

---

## Licencja

Copyright (c) 2026 Krzysztof Klubek (`kklubek`)

Projekt jest udostępniany na licencji **GNU Affero General Public License v3.0 (AGPL-3.0)** — szczegóły w pliku [LICENSE](LICENSE).
