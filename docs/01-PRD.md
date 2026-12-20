# 01-PRD: Specyfikacja Produktu (Planer Posiłków)

## 1. Cel i wizja produktu

**Planer Posiłków** to kompletna, bezpieczna, responsywna aplikacja webowa (RWD + PWA) w 100% w języku polskim, przeznaczona do wspólnego planowania domowych obiadów i codziennych posiłków przez członków jednej rodziny. Aplikacja jest oparta wyłącznie o darmowe rozwiązania open-source i zaprojektowana do samodzielnego hostowania (self-hosted, np. na domowym serwerze Proxmox za zewnętrznym tunelem Cloudflare).

### Główne założenia produktowe
- **Współpraca rodzinna:** Wszystkie dane (baza potraw, kalendarz posiłków, listy zakupów) są współdzielone w ramach jednej Rodziny (`Family`).
- **Mobile-first + Desktop:** Wygodne planowanie tygodniowe na dużym ekranie oraz szybkie korzystanie z kalendarza i „Trybu Sklepu” na telefonie (PWA z możliwością dodania do ekranu głównego).
- **Wsparcie AI bez uzależnienia od jednego modelu:** Integracja z OpenAI Responses API umożliwia dynamiczny wybór modelu w ustawieniach Rodziny, generowanie przepisów, inspiracji kulinarnych oraz automatyczne układanie planu tygodniowego z poszanowaniem domowych preferencji.
- **Przewidywalność i kontrola użytkownika:** AI pełni rolę asystenta – każda propozycja (uzupełnienie składników, pomysł na obiad, automatyczny plan tygodnia) przechodzi przez podgląd przed zapisem do bazy lub kalendarza.

---

## 2. Role użytkowników i model dostępu

Aplikacja rozróżnia dwie role w ramach Rodziny (`Family`):

| Rola | Opis | Uprawnienia |
| --- | --- | --- |
| `OWNER` | Założyciel Rodziny (automatycznie przypisywana przy utworzeniu nowej Rodziny) | Pełny CRUD potraw, kalendarza, list zakupów i generatorów AI; przeglądanie i edycja domyślnych preferencji żywieniowych Rodziny; dodatkowo zarządzanie Rodziną (zmiana nazwy, rotacja kodu zaproszenia `inviteCode`, przegląd/usuwanie członków, konfiguracja ustawień AI i test połączenia z OpenAI). |
| `MEMBER` | Członek Rodziny (dołącza za pomocą kodu zaproszenia) | Pełny CRUD potraw, kalendarza, list zakupów, generatorów i auto-planera AI; przeglądanie i edycja wspólnych domyślnych preferencji żywieniowych Rodziny; podgląd członków Rodziny oraz podgląd aktualnie wybranego modelu AI (bez możliwości modyfikacji ustawień AI i rotacji kodu zaproszenia). Możliwość opuszczenia Rodziny. |

> [!NOTE]
> Użytkownik po rejestracji nie należy jeszcze do żadnej Rodziny (`familyId = null`), dopóki podczas kroku onboardingowego nie utworzy nowej Rodziny albo nie dołączy do istniejącej przy użyciu kodu zaproszenia.

---

## 3. Wymagania funkcjonalne i User Stories

### Moduł A: Konta użytkowników, Rodzina i Ustawienia AI

#### User Stories
- **US-A1:** Jako nowy użytkownik chcę zarejestrować konto (email, imię, hasło min. 10 znaków), aby bezpiecznie korzystać z aplikacji.
- **US-A2:** Jako zalogowany użytkownik bez rodziny chcę utworzyć nową Rodzinę (otrzymując losowy kod zaproszenia) lub dołączyć do istniejącej Rodziny wpisując kod zaproszenia.
- **US-A3:** Jako `OWNER` Rodziny chcę skopiować kod zaproszenia dla bliskich oraz zrotować go w dowolnym momencie, aby unieważnić stary kod.
- **US-A4:** Jako `OWNER` Rodziny chcę pobrać listę aktualnie dostępnych modeli tekstowych z OpenAI, wybrać model (lub podać własne ID modelu) oraz przetestować połączenie z AI, aby nie być przywiązanym do modelu wpisanego na sztywno.
- **US-A5:** Jako członek Rodziny chcę zapisać domyślne preferencje żywieniowe Rodziny (domyślne diety, domyślną liczbę porcji, domyślny udział mięsa i zakres jego stosowania, dozwolone rodzaje mięsa, preferencję ryb oraz piątek bezmięsny/rybny), aby Auto-Planer AI i Generator Pomysłów AI otwierały się już dopasowane do stylu jedzenia naszego domu.
- **US-A6:** Jako `OWNER` Rodziny chcę opcjonalnie ustawić lub podmienić indywidualny klucz `OPENAI_API_KEY` naszej Rodziny (lub powrócić do domyślnego klucza serwera), przy czym serwerowy klucz nigdy nie może być ujawniany w aplikacji.

#### Szczegółowe wymagania
1. **Rejestracja i logowanie (tryb „Wiele rodzin na zaproszenie serwera”):**
   - Pola rejestracji: `email`, `name` (imię), `password` (min. 10 znaków, maks. 128 znaków) oraz opcjonalny/warunkowy kod dostępu.
   - Gdy na serwerze skonfigurowana jest zmienna `REGISTRATION_ACCESS_CODE`:
     - Rejestracja wymaga podania **albo** kodu dostępu serwera (`accessCode` – dla założycieli nowych Rodzin), **albo** poprawnego `inviteCode` istniejącej Rodziny (dla zapraszanych domowników, którzy dzięki temu od razu dołączają do Rodziny jako `MEMBER` bez znajomości kodu serwera).
     - Utworzenie nowej Rodziny w kroku onboardingowym wymaga podania `accessCode` (aby `MEMBER` po ewentualnym opuszczeniu Rodziny nie mógł bez zaproszenia serwera tworzyć kolejnych Rodzin).
   - Gdy `REGISTRATION_ACCESS_CODE` nie jest ustawione (np. w lokalnym środowisku deweloperskim), rejestracja i tworzenie Rodziny działają bez kodu dostępu serwera.
   - Pola logowania: `email`, `password`. Generyczny komunikat błędu przy niepoprawnych danych („Nieprawidłowy adres e-mail lub hasło.”) – brak możliwości sprawdzenia, czy konto istnieje.
   - Wylogowanie czyści sesyjne ciasteczko `httpOnly`.
2. **Zarządzanie Rodziną (zakładka `Rodzina`):**
   - Tworzenie Rodziny generuje kryptograficznie losowy `inviteCode` (z `crypto.randomBytes`, czytelny format np. 12 znaków hex/alphanum wielkimi literami) i przypisuje twórcy rolę `OWNER`.
   - Dołączenie do Rodziny po `inviteCode` przypisuje użytkownikowi rolę `MEMBER`.
   - `OWNER` widzi listę członków (imię, rola, data dołączenia), przycisk rotacji kodu zaproszenia oraz opcję usunięcia innego członka.
3. **Sekcja „Ustawienia AI” w zakładce `Rodzina`:**
   - Widoczny aktualnie używany model (z `Family.aiModel` lub informacja o użyciu domyślnego modelu serwera `OPENAI_DEFAULT_MODEL`) oraz źródło klucza API OpenAI (`Własny klucz Rodziny` albo `Domyślny klucz serwera` — bez ujawniania samego klucza serwera).
   - Sekcja **„Klucz API OpenAI Rodziny”** (wyłącznie dla `OWNER`): pozwala zapisać/podmienić własny klucz OpenAI (przechowywany w bazie w postaci zaszyfrowanej AES-256-GCM; po zapisie wyświetlane są wyłącznie ostatnie 4 znaki własnego klucza Rodziny, nigdy serwerowego) oraz w dowolnym momencie usunąć własny klucz i przywrócić domyślny klucz serwera. Wszystkie dotychczasowe oraz nowo tworzone Rodziny domyślnie korzystają z ukrytego klucza serwerowego do czasu ustawienia własnego klucza.
   - Przycisk **„Pobierz dostępne modele z OpenAI”** wywołuje `openai.models.list()` na backendzie, odfiltrowuje modele nietekstowe/specjalistyczne (`embedding`, `whisper`, `tts`, `dall-e`, `moderation`, `audio`, `realtime`, `transcribe`, `sora`, `babbage`, `davinci`) i sortuje wyniki malejąco po polu `created` (najnowsze na górze).
   - Lista wyboru pobranych modeli + pole tekstowe **„Własne ID modelu”** (gdy niepuste, nadpisuje wybór z listy przy zapisie).
   - Przycisk **„Testuj połączenie z AI”**, wykonujący krótkie testowe zapytanie do Responses API na aktualnie zapisanym/wskazanym modelu i zwracający czytelny status (sukces z nazwą modelu oraz informacją o użytym źródle klucza lub bezpieczny komunikat błędu po polsku).
4. **Sekcja „Preferencje żywieniowe Rodziny” w zakładce `Rodzina`:**
   - Dostępna do przeglądania i edycji dla wszystkich członków Rodziny (`OWNER` i `MEMBER`).
   - Pozwala zapisać wspólne ustawienia domyślne Rodziny: `defaultDiets` (domyślne diety), `defaultServings` (domyślna liczba porcji), `defaultMeatPercent` (domyślny udział mięsa `0%–100%`), `defaultMeatScope` (zakres: obiady vs wszystkie posiłki), `defaultAllowedMeatTypes` (dozwolone rodzaje mięsa: Kurczak, Indyk, Wieprzowina, Wołowina, Kaczka / gęś, Cielęcina, Jagnięcina, Królik lub `Dowolne`), `defaultFishPreference` (preferencja ryb) oraz `defaultMeatlessOrFishFriday` (piątek bezmięsny/rybny).
   - Zapisane ustawienia stanowią wartości początkowe przy otwieraniu Auto-Planera AI oraz filtra diet i dozwolonych mięs w Generatorze Pomysłów AI (z zachowaniem możliwości jednorazowej zmiany na potrzeby pojedynczego generowania).

---

### Moduł B: Baza Potraw (Książka kucharska)

#### User Stories
- **US-B1:** Jako członek Rodziny chcę dodawać, edytować, przeglądać i usuwać potrawy wraz ze składnikami i przepisem, aby budować wspólną książkę kucharską.
- **US-B2:** Jako członek Rodziny chcę wyszukiwać potrawy po nazwie oraz filtrować po kategorii i tagach, aby szybko znaleźć odpowiedni posiłek.
- **US-B3:** Jako członek Rodziny chcę kliknąć „Uzupełnij składniki i przepis” na nowej lub niepełnej potrawie, aby AI zaproponowało strukturę składników i opis przygotowania do akceptacji przed zapisem.
- **US-B4:** Jako członek Rodziny chcę wkleić link do przepisu w internecie i kliknąć „Pobierz przepis z linku”, aby aplikacja automatycznie odczytała nazwę, kategorię, porcje, czas, składniki, tagi oraz instrukcję i wypełniła nimi formularz potrawy przed zapisem.
- **US-B5:** Jako członek Rodziny chcę oceniać potrawy w skali 1–5 gwiazdek (bez komentarzy), widzieć średnią ocenę Rodziny i oceny poszczególnych domowników oraz sortować i filtrować bazę potraw według ocen, aby łatwiej wracać do ulubionych dań.

#### Szczegółowe wymagania
1. **Pola potrawy (`Dish`):**
   - `name` – nazwa potrawy (wymagana, 2–120 znaków).
   - `category` – jedna z kategorii:
     - `Śniadanie` (`BREAKFAST`)
     - `Zupa` (`SOUP`)
     - `Drugie danie` (`MAIN_COURSE`)
     - `Obiad jednodaniowy` (`ONE_POT`)
     - `Kolacja` (`DINNER`)
     - `Przekąska/Deser` (`SNACK_DESSERT`)
   - `defaultServings` – domyślna liczba porcji (domyślnie 4, zakres 1–30).
   - `prepTimeMinutes` – szacowany czas przygotowania w minutach (opcjonalny lub domyślnie np. 30, zakres 1–600).
   - `instructions` – opcjonalny przepis w czystym tekście / Markdown (bez renderowania surowego HTML).
   - `sourceUrl` – opcjonalny link zewnętrzny (walidowany wyłącznie pod kątem `http://` lub `https://`).
   - `tags` – lista tagów tekstowych (np. `szybkie`, `bez mięsa`, `dla dzieci`, `na 2 dni`).
2. **Ustrukturyzowane składniki (`Ingredient`):**
   - `name` – nazwa składnika (np. „pierś z kurczaka”, „marchewka”).
   - `amount` – ilość jako liczba zmiennoprzecinkowa (`float > 0`).
   - `unit` – jednostka ze słownika: `g`, `kg`, `ml`, `l`, `szt`, `łyżka`, `łyżeczka`, `szklanka`, `opakowanie`.
   - `shoppingCategory` – dział sklepowy ze słownika: `Warzywa i owoce`, `Mięso i ryby`, `Nabiał`, `Pieczywo`, `Produkty sypkie`, `Przyprawy`, `Inne`.
3. **AI – „Uzupełnij składniki i przepis”:**
   - Dostępne zarówno podczas tworzenia nowej potrawy (gdy wpisano co najmniej nazwę i kategorię), jak i na ekranie edycji/szczegółów potrawy bez składników lub bez przepisu.
   - Wykorzystuje wybrany model Rodziny (`Family.aiModel` / `OPENAI_DEFAULT_MODEL`) i Responses API z wymuszonym schematem `zod` (Structured Output).
   - Wynik otwiera się w oknie podglądu (Modal/Drawer) – użytkownik może przejrzeć i zmodyfikować wygenerowane składniki, czas, porcje oraz treść przepisu przed kliknięciem **„Zastosuj do potrawy”** / **„Zapisz”**.
4. **Import przepisu z linku URL („Pobierz przepis z linku”):**
   - Przy polu `sourceUrl` w formularzu dodawania i edycji potrawy dostępny jest przycisk **„Pobierz przepis z linku”**.
   - Po kliknięciu backend (`POST /api/ai/dishes/import-url`) w sposób zabezpieczony przed SSRF pobiera wskazaną stronę publiczną, wyodrębnia dane `schema.org/Recipe` (JSON-LD) lub oczyszczoną treść HTML i strukturyzuje je po polsku za pomocą OpenAI Responses API na modelu Rodziny.
   - Pobranymi danymi (`name`, `category`, `defaultServings`, `prepTimeMinutes`, `sourceUrl`, `tags`, `ingredients`, `instructions`) bezpośrednio wypełniane są pola formularza; jeśli formularz zawiera już wpisane dane, aplikacja najpierw prosi użytkownika o potwierdzenie nadpisania. Użytkownik zachowuje pełną kontrolę nad edycją pól przed zapisem potrawy.
5. **Ocenianie potraw (gwiazdki 1–5):**
   - Każdy członek Rodziny może ocenić potrawę w skali całkowitej **1–5 gwiazdek** (bez komentarzy tekstowych) z możliwością późniejszej zmiany lub usunięcia własnej oceny.
   - Na ekranie szczegółów potrawy (`/dishes/[id]`) widoczna jest średnia ocena Rodziny, liczba ocen, interaktywny panel własnej oceny oraz lista ocen domowników.
   - Na liście potraw (`/dishes`) widoczna jest średnia ocena i liczba głosów (wraz z oznaczeniem własnej oceny), sortowanie (`Ostatnio zmienione`, `Najwyżej oceniane`, `Najniżej oceniane`, `Alfabetycznie (A–Z)`) oraz szybkie filtry (`Wszystkie`, `Ulubione (4+ ★)`, `Bez mojej oceny`).
   - Oceny historyczne użytkowników zachowywane są w bazie Rodziny nawet po opuszczeniu lub usunięciu członka z Rodziny.

---

### Moduł C: Generator pomysłów AI („Nie wiem co ugotować”)

#### User Stories
- **US-C1:** Jako członek Rodziny chcę podać dostępne składniki w lodówce, preferencje dietetyczne i maks. czas gotowania, aby dostać 5 trafnych pomysłów na posiłek.
- **US-C2:** Jako członek Rodziny chcę w trybie **„Zaproponuj coś, co mi posmakuje”** (bez podawania składników z lodówki) określić poziom skomplikowania, czas, sposób przyrządzania i typ potrawy — oraz opcjonalnie włączyć dopasowanie do smaków naszej bazy potraw — aby odkryć 5 nowych dań trafiających w nasz gust.
- **US-C3:** Jako członek Rodziny chcę opcjonalnie włączyć wyszukiwanie przepisów w internecie, aby otrzymać bezpośrednie linki do sprawdzonych stron (obok pewnych linków wyszukiwania), a jeśli propozycje nie trafią w nastrój, kliknąć **„Wyszukaj inne”** po kolejne 5 pomysłów.
- **US-C4:** Jako członek Rodziny chcę jednym kliknięciem zapisać wybraną propozycję do bazy potraw lub od razu wpisać ją do kalendarza.

#### Szczegółowe wymagania
1. **Dwa przełączane tryby formularza i filtry:**
   - **Tryb 1 (`INGREDIENTS`) – „Mam składniki / na co mam ochotę”:**
     - Kuchnia (opcjonalnie, np. Polska, Włoska, Azjatycka, Śródziemnomorska, Meksykańska, Dowolna lub własna).
     - Dieta / ograniczenia: `Standardowa`, `Wegetariańska`, `Wegańska`, `Bez glutenu`, `Bez laktozy`, `Keto`, `Niskokaloryczna`, `Przyjazna dzieciom` (możliwość wyboru jednej lub kilku; filtr wstępnie wypełniany domyślnymi dietami zapisanymi w preferencjach Rodziny, z możliwością swobodnej zmiany dla bieżącego wyszukiwania).
     - Typ posiłku (mapowany na kategorie potraw: Śniadanie, Zupa, Drugie danie, Obiad jednodaniowy, Kolacja, Przekąska/Deser lub Dowolny).
     - Maksymalny czas przygotowania (np. 15, 30, 45, 60, 90+ minut).
     - Pole tekstowe: **„Składniki w lodówce / na co mam ochotę”**.
   - **Tryb 2 (`TASTE_DISCOVERY`) – „Zaproponuj coś, co mi posmakuje”** (bez wymagania składników w lodówce):
     - **Poziom skomplikowania (`difficulty`):** `Dowolny` (`ANY`), `Proste` (`EASY`), `Średnie` (`MEDIUM`), `Ambitne` (`ADVANCED`).
     - **Maksymalny czas przygotowania (`maxPrepTimeMinutes`):** 15, 30, 45, 60, 90+ minut lub dowolny.
     - **Sposób przyrządzania (`cookingMethod`):** `Dowolny` (`ANY`), `Jednogarnkowe` (`ONE_POT`), `Z piekarnika` (`OVEN`), `Z patelni` (`PAN`), `Gotowane / na parze` (`BOILED_STEAM`), `Bez gotowania / na zimno` (`NO_COOK`), `Airfryer` (`AIRFRYER`), `Grill` (`GRILL`).
     - **Typ potrawy (`mealType`):** kategorie potraw lub `Dowolny` (+ opcjonalnie kuchnia, dieta/ograniczenia oraz wspólny filtr **„Dozwolone rodzaje mięsa”** wstępnie wypełniany z preferencji Rodziny i wyłączany przy diecie wegetariańskiej/wegańskiej).
     - **Przełącznik „Bazuj na moich smakach” (`useFamilyTasteProfile`):** gdy włączony, backend pobiera kompaktowy profil potraw zapisanych w bazie Rodziny (nazwy, kategorie, tagi oraz średnie oceny `averageRating` i liczbę ocen `ratingsCount` – wyłącznie dla `session.familyId`, z priorytetem dla potraw ocenionych), na jego podstawie wnioskuje preferencje smakowe (wzorując się na potrawach `>= 4,0` i unikając kierunków `<= 2,5`) i proponuje **nowe** dania (niebędące duplikatami z bazy), które powinny posmakować Rodzinie. Gdy baza potraw Rodziny jest pusta, przełącznik jest nieaktywny z czytelną podpowiedzią w UI.
   - **Wspólny przełącznik (domyślnie WYŁĄCZONY):** **„Szukaj konkretnych przepisów w internecie (Web Search)”**.
2. **Wynik z OpenAI Responses API (Structured Output):**
   - Dokładnie 5 propozycji, każda zawiera: nazwę, krótki opis, kategorię, domyślną liczbę porcji, czas przygotowania, listę ustrukturyzowanych składników (z jednostką i kategorią zakupową), skrócony przepis, tagi oraz opcjonalne krótkie uzasadnienie dopasowania do smaków Rodziny (`matchReason`, gdy włączono „Bazuj na moich smakach”).
   - Przycisk **„Wyszukaj inne”** pod wynikami: ponawia zapytanie z tymi samymi parametrami oraz listą wykluczonych tytułów z bieżącej sesji (`excludeTitles`), aby AI zaproponowało 5 kolejnych, niepowtarzających się potraw.
3. **Tryb hybrydowy linków:**
   - **Zawsze** generowane deterministycznie w kodzie (z użyciem `encodeURIComponent(dishName)`) trzy przyciski wyszukiwania:
     - *Szukaj w Google* (`https://www.google.com/search?q=...`)
     - *Kwestia Smaku* (`https://www.google.com/search?q=site:kwestiasmaku.com+...`)
     - *AniaGotuje* (`https://www.google.com/search?q=site:aniagotuje.pl+...`)
   - **Dodatkowo przy włączonym Web Search:** backend przekazuje w Responses API narzędzie `web_search`. Jeśli API zwróci zweryfikowane cytowania/URL-e (po walidacji protokołu `http://`/`https://`), są one prezentowane jako bezpośrednie linki do przepisów. Jeśli aktualnie wybrany model nie obsługuje `web_search`, backend bezpiecznie ponawia zapytanie bez narzędzia `web_search` i zwraca informację w UI (np. baner: „Wybrany model nie obsługuje wyszukiwania w sieci – wygenerowano propozycje wraz z linkami wyszukiwania.”).
4. **Akcje jednym kliknięciem na karcie propozycji:**
   - **„Zapisz do bazy potraw”** – tworzy nowy rekord `Dish` + `Ingredient[]` w bazie Rodziny (z komunikatem potwierdzającym i odnośnikiem do edycji).
   - **„Dodaj do kalendarza”** – otwiera lekki wybór daty, slotu i liczby porcji; zapisuje potrawę do bazy (jeśli jeszcze nie istnieje) oraz tworzy wpis `MealPlanEntry`.

---

### Moduł D: Planer Posiłków (Kalendarz) i D2: Automatyczny Planer Tygodniowy AI

#### User Stories
- **US-D1:** Jako członek Rodziny chcę widzieć plan posiłków na cały tydzień (lub dzień po dniu na telefonie), dodawać potrawy w elastyczne sloty, zmieniać liczbę porcji i kopiować posiłek na kolejny dzień (gotowanie na 2 dni).
- **US-D2:** Jako członek Rodziny chcę wygenerować automatyczny plan tygodniowy przez AI na podstawie domowej bazy potraw i własnych reguł, przejrzeć go w trybie szkicu (Draft), ewentualnie ręcznie skorygować wybrane sloty i zatwierdzić jednym kliknięciem.
- **US-D3:** Jako członek Rodziny chcę przenieść zaplanowany posiłek na inny dzień lub slot (z opcją zamiany miejscami przy zajętym slocie lub wspólnego przeniesienia pary 2-dniowej oraz wygodnym Drag & Drop na desktopie).
- **US-D4:** Jako członek Rodziny chcę zamienić już zaplanowaną potrawę na inną z domowej bazy potraw (z wyszukiwarką, filtrami kategorii/slotu i podglądem ocen), zachowując liczbę porcji i opcjonalnie aktualizując powiązany Dzień 2.
- **US-D5:** Jako członek Rodziny chcę ponownie wygenerować pojedynczy, wybrany posiłek już po dodaniu do kalendarza przy użyciu AI (z podglądem przed zapisem, opcją „Wylosuj inną”, domyślnym zapisem nowej potrawy w bazie bez usuwania starej oraz aktualizacją powiązanego Dnia 2).

#### Szczegółowe wymagania – D. Kalendarz ręczny
1. **Widok kalendarza:**
   - **Desktop (`>= 768px`):** siatka 7 dni (Poniedziałek–Niedziela) z nawigacją po tygodniach („Poprzedni tydzień”, „Bieżący tydzień”, „Następny tydzień”).
   - **Mobile (`< 768px`):** poziomy pasek wyboru dnia tygodnia (7 kafelków Pon–Nd z datą i wskaźnikiem zaplanowanych posiłków) + pionowa lista slotów dla wybranego dnia.
2. **Elastyczne sloty posiłków:**
   - Dostępne typy slotów (`MealSlot`): `Śniadanie` (`BREAKFAST`), `Zupa` (`SOUP`), `Obiad / Drugie danie` (`MAIN`), `Kolacja` (`DINNER`), `Przekąska` (`SNACK`).
   - Dzień może mieć dowolną kombinację slotów (np. tylko `Obiad`, albo `Zupa` + `Obiad`, albo wszystkie 5 slotów) – brak wymuszania pustych pól dla nieużywanych pór dnia.
3. **Wpis w planie (`MealPlanEntry`):**
   - Powiązanie z potrawą z bazy (`dishId`) lub szybki wpis własny/notatka (docelowo spójny z bazą potraw).
   - `servings` – liczba porcji na ten dzień (domyślnie z `Dish.defaultServings`, z możliwością szybkiej zmiany +/- lub mnożnikiem).
   - `isLeftover` (flaga „Resztki / Dzień 2 z garnka”): `servings` oznacza liczbę porcji zjadanych **danego dnia**. Przy użyciu akcji **„Kopiuj na następny dzień (na 2 dni)”** nowy wpis może zostać oznaczony jako `isLeftover = true` (domyślnie zaznaczone w modalu kopiowania). Lista zakupów sumuje porcje obu dni, gdy Dzień 1 mieści się w zakresie zakupów (wliczając powiązany Dzień 2 także tuż po `dateTo`), natomiast samodzielny wpis `isLeftover = true` bez Dnia 1 w zakresie jest pomijany, aby uniknąć podwójnego liczenia między tygodniami. Użytkownik widzi na kafelku wyraźną etykietę „Dzień 2 (z wczoraj)” i może ją przełączyć.
   - **Podgląd i szybkie ocenianie z kalendarza:** na karcie zaplanowanego posiłku powiązanego z bazą potraw widoczny jest kompaktowy wskaźnik średniej oceny Rodziny oraz przycisk szybkiego ocenienia (modal z wyborem 1–5 gwiazdek, bez komentarzy), a w modalu ręcznego wyboru potrawy wyświetlana jest średnia ocena każdej pozycji.
4. **Menu akcji na karcie posiłku (przenoszenie, zamiana z bazy, ponowna generacja AI):**
   - **Przenoszenie na inny dzień / slot:** modal dostępny na desktopie i mobile z szybkim paskiem 7 dni bieżącego tygodnia, wyborem dowolnej daty oraz docelowego slotu. Gdy docelowy dzień i slot są już zajęte, użytkownik może wybrać **„Zamień miejscami”** (atomowy Swap) lub **„Dodaj obok”**. Gdy przenoszony wpis ma powiązany **Dzień 2** (`isLeftover = true`), dostępny jest domyślnie włączony przełącznik wspólnego przeniesienia obu dni. Na desktopie (`>= 768px`) dodatkowo działa przeciąganie **Drag & Drop** (gdy wykryta zostanie kolizja lub para 2-dniowa, otwiera modal z wybraną datą docelową).
   - **Zamiana potrawy z bazy:** modal z wyszukiwarką po nazwie i tagach, pigułkami filtrów kategorii (w tym „Pasujące do slotu”), podglądem typu białka, czasu przygotowania i średniej oceny (`★`). Zachowuje bieżącą liczbę porcji (z opcją dopasowania do domyślnej liczby porcji wybranej potrawy) oraz umożliwia kaskadową aktualizację powiązanego Dnia 2 (domyślnie włączona).
   - **Ponowna generacja pojedynczego wpisu z AI:** modal 2-etapowy uruchamiany bezpośrednio z karty posiłku. Uwzględnia domyślne preferencje żywieniowe Rodziny (z możliwością dostosowania źródła `Miks` / `Tylko nowości AI` / `Tylko z bazy`, oczekiwanego typu białka, kuchni, diet, dozwolonych mięs, minimalnej oceny i uwag), historię z ostatnich 14 dni oraz pozostałe posiłki w bieżącym tygodniu. W podglądzie przed zapisem użytkownik może kliknąć **„Wylosuj inną”**, zmienić kryteria albo **„Zastosuj w kalendarzu”** (dla nowej propozycji AI domyślnie włączony zapis nowej potrawy do Książki kucharskiej przy zachowaniu starej potrawy w bazie oraz domyślnie włączona aktualizacja powiązanego Dnia 2).

#### Szczegółowe wymagania – D2. Automatyczny Planer Tygodniowy AI
1. **Konfigurator („Zaplanuj automatycznie z AI”):**
   - Formularz wstępnie wypełnia domyślne ustawienia z profilu preferencji Rodziny (`defaultServings`, `diets`, udział mięsa, zakres udziału mięsa, preferencję ryb oraz piątek bezmięsny/rybny), z możliwością ich jednorazowej zmiany dla bieżącego planu.
   - Zakres dat: data początkowa (domyślnie pierwszy dzień od dzisiaj lub początku oglądanego przyszłego tygodnia, w którym nie ma zaplanowanego żadnego z wybranych typów posiłków, przeliczana dynamicznie przy zmianie slotów do czasu ręcznej edycji) + liczba dni (domyślnie 7 dni, zakres 1–14 dni).
   - Wybór slotów do zaplanowania (checkboxy: `Śniadanie`, `Zupa`, `Obiad / Drugie danie`, `Kolacja`, `Przekąska` – domyślnie zaznaczone np. `Zupa` i `Obiad / Drugie danie` lub wybrane przez użytkownika).
   - Źródło potraw:
     - `Tylko baza` (`DB_ONLY`) – AI wybiera wyłącznie istniejące `dishId` z bazy Rodziny.
     - `Miks (~70% baza + 30% nowości AI)` (`MIXED`, domyślne).
     - `Tylko nowości AI` (`AI_ONLY`).
   - Filtry kuchni i diety (jak w generatorze).
   - Sekcja **„Udział mięsa i ryb w planie”**:
     - Szybkie presety udziału mięsa (`0%` Bez mięsa, `30%` Sporadycznie, `50%` Pół na pół, `75%` Głównie mięsne, `100%` Codziennie mięso) oraz suwak `0%–100%` (krok co `5%`) z żywym podglądem przeliczonym na konkretną liczbę dni/posiłków w bieżącym zakresie.
     - Przełącznik zakresu (`meatScope`): **„Dotyczy obiadów”** (`MAIN_ONLY`, domyślnie — gdy slot `MAIN` nie jest wybrany, stosuje się do wszystkich wybranych slotów) vs **„Wszystkich posiłków”** (`ALL_SLOTS`).
     - Wybór **„Dozwolone rodzaje mięsa”** (`allowedMeatTypes`: `Dowolne`, szybki preset `Podstawowe` [Kurczak, Indyk, Wieprzowina, Wołowina] oraz indywidualne przełączniki dla 8 gatunków: Kurczak, Indyk, Wieprzowina, Wołowina, Kaczka / gęś, Cielęcina, Jagnięcina, Królik), respektowany także przy akcji **„Inna propozycja AI”** (`swap-slot`), z automatyczną klasyfikacją i filtrowaniem potraw w bazie Rodziny oraz twardym zakazem używania niewybranych mięs (w tym wędlin i wywarów).
     - Wybór preferencji ryb (`fishPreference`): **„Bez ryb”** (`NONE`), **„1–2× w tygodniu”** (`OCCASIONAL`), **„Dowolnie”** (`ANY`).
     - Automatyczne utrzymanie spójności: przy zaznaczeniu diety `Wegetariańska` lub `Wegańska` (lub przy ustawieniu udziału mięsa na `0%`) wybór rodzajów mięsa jest nieaktywny (z zachowaniem zapisanych wartości na przyszłość), a dla diet wege/wegańskich udział mięsa jest automatycznie ustawiany i blokowany na `0%`, preferencja ryb na `Bez ryb`, zaś opcja `Piątek bezmięsny / rybny` zostaje ukryta/wyłączona. Przy `100%` mięsa i włączonym piątku bezmięsnym/rybnym piątek jest jawnym wyjątkiem widocznym w podglądzie.
   - Reguły planowania (przełączniki):
     - *Gotowanie zup i dań jednogarnkowych na 2 dni* (AI planuje tę samą zupę/danie jednogarnkowe na 2 kolejne dni z ustawieniem `isLeftover: true` drugiego dnia).
     - *Piątek bezmięsny / rybny*.
     - *Unikaj dań z ostatnich 14 dni* (backend przekazuje datę ostatniego użycia potraw).
     - *Pomijaj potrawy ocenione poniżej wybranego progu* (`2 ★`, `3 ★`, `4 ★`, `5 ★`) — twardy filtr dla potraw z bazy Rodziny w trybach `DB_ONLY` i `MIXED` (również podczas podmiany pojedynczego slotu `swap-slot`). Potrawy jeszcze nieocenione pozostają dostępne.
   - Pole tekstowe: **„Dodatkowe uwagi”** (np. „w środę mamy gości – zrób 6 porcji”, „w sobotę coś szybkiego”).
2. **Przepływ backendowy:**
   - Zadanie generowania planu działa **asynchronicznie w tle po stronie serwera** jako zapisane w bazie zlecenie powiązane z Rodziną (`AiMealPlanJob` w PostgreSQL). Klient otrzymuje identyfikator zadania (`jobId`), okresowo odpytuje serwer o status (polling) i automatycznie odzyskuje postęp lub gotowy wynik po odblokowaniu ekranu telefonu (np. na iOS) czy powrocie do karty/aplikacji PWA, co chroni także przed przerwaniem połączenia po stronie proxy (np. limitem 100 s Cloudflare) i utratą wygenerowanych danych.
   - Deterministyczny kalkulator `computeProteinGuidance()` przelicza udział mięsa, zakres (`MAIN_ONLY` vs `ALL_SLOTS`), preferencję ryb, wybrane diety oraz regułę piątku na konkretne cele liczbowe (`targetMeatCount`, `targetFishCount`, `targetVegetarianCount`) przekazywane do AI w polu `input`.
   - Backend automatycznie klasyfikuje potrawy z bazy Rodziny (`MEAT` / `FISH` / `VEGETARIAN`) na podstawie składników (`shoppingCategory === "MEAT_FISH"` i słownika mięs/ryb), nazwy oraz tagów (bez konieczności ręcznego tagowania starych przepisów), przekazując tę klasyfikację w `familyDishes`.
   - Backend pobiera kompaktową listę potraw Rodziny (`id`, `name`, `category`, `tags`, `defaultServings`, `prepTimeMinutes`, `keyIngredients`, `lastUsedDate`, `averageRating`, `ratingsCount`) oraz pełną historię ostatnich i sąsiednich posiłków (`recentMeals` z ostatnich 14 dni oraz sąsiednich dni wokół zakresu planu, obejmującą zarówno potrawy z bazy `Dish`, jak i wpisy własne `customTitle`, wraz z tagami i kluczowymi składnikami) **niezależnie od wybranego trybu źródła** (w tym `AI_ONLY`). AI preferuje wyżej oceniane potrawy z bazy, unika bardzo nisko ocenianych (`<= 2,0`) i inspiruje się ulubionymi daniami Rodziny przy tworzeniu nowości.
   - Backend stosuje jawne reguły różnorodności (unikanie bliskich wariantów niedawnych dań, rotacja głównych źródeł białka i baz węglowodanowych między dniami, zróżnicowanie zup/technik oraz profili smakowych), warunkowe reguły rotacji białek dopasowane do zadanego bilansu (przy wysokim udziale mięsa rotacja rodzajów mięsa bez narzucania tofu/strączków; przy `0%` rotacja białek roślinnych/nabiału/jaj bez mięsnych wywarów; przy miksie równomierne rozłożenie dni mięsnych i bezmięsnych) oraz adaptacyjnie dobiera proporcje bazy i nowości AI w trybie `MIXED`, gdy liczba nieużywanych ostatnio potraw w bazie jest niewielka.
   - Wysyła ustrukturyzowane zapytanie do Responses API (Structured Output z `zod`). Schemat odpowiedzi AI deduplikuje nowe potrawy w tablicy `newDishes` (powiązanej przez klucz referencyjny `newDishKey` we wpisach `entries`, dzięki czemu dania planowane na 2 dni nie powielają składników i opisu), przypisuje kategorię białka `proteinType`, dynamicznie skaluje limit tokenów wyjściowych oraz wymaga wielokrokowego opisu przygotowania spójnego ze składnikami.
   - Dla pozycji wskazanych jako `FROM_DB` backend weryfikuje w bazie, czy `dishId` faktycznie należy do `session.familyId` (ochrona przed halucynacją ID lub IDOR).
3. **Okno podglądu (Draft):**
   - Wyświetla pasek podsumowania bilansu wygenerowanego planu (`Mięsne · Rybne · Bezmięsne`) oraz proponowany plan dzień po dniu.
   - Każdy slot ma wyraźną odznakę: **`Z bazy`** lub **`Nowość AI`** oraz czytelne oznaczenie typu białka (`Mięsne` / `Rybne` / `Bezmięsne`).
   - Użytkownik przed zatwierdzeniem może:
     - podmienić potrawę w dowolnym slocie na inną z domowej bazy,
     - kliknąć **„Inna propozycja AI”** przy pojedynczym slocie (z opcjonalnym wskazaniem oczekiwanego typu nowej propozycji: dowolne / mięsne / rybne / bezmięsne), aby wygenerować nową alternatywę AI (`POST /api/ai/meal-plan/swap-slot`) z uwzględnieniem reszty Draftu, historii posiłków i pominięciem odrzuconych dań (oraz automatyczną aktualizacją dnia 2 przy daniach 2-dniowych),
     - kliknąć **„Wylosuj inny wariant”**, aby wygenerować nowy szkic całego planu z automatycznym wykluczeniem (`excludeTitles`) tytułów z dotychczasowych wariantów w tej sesji,
     - usunąć propozycję z wybranego slotu,
     - zmienić liczbę porcji lub oznaczenie „Dzień 2 (z wczoraj)”,
     - zaznaczyć/odznaczyć opcję **„Zapisz nowe propozycje AI w domowej bazie potraw”** (domyślnie włączona, aby kalendarz opierał się na zapisanych potrawach),
     - włączyć opcjonalny przełącznik (domyślnie wyłączony) **„Wygeneruj szczegółowe przepisy AI dla nowych potraw”**, który podczas zatwierdzania planu równolegle generuje dokładne przepisy krok po kroku wyłącznie na bazie zapisanych składników (bez ich modyfikacji).
   - Przycisk **„Zatwierdź i wpisz do kalendarza”** zapisuje (opcjonalnie) nowe potrawy i tworzy wpisy w kalendarzu w jednej transakcji bazodanowej (z opcją nadpisania lub zachowania już istniejących slotów).

---

### Moduł E: Inteligentna Lista Zakupów

#### User Stories
- **US-E1:** Jako członek Rodziny chcę wygenerować listę zakupów na najbliższe 3 lub 7 dni (albo własny zakres dat), aby szybko zrobić zakupy na zaplanowane obiady.
- **US-E2:** Jako członek Rodziny chcę, aby te same składniki z różnych dań zostały zsumowane i przeliczone (np. 600 g + 500 g = 1,1 kg), a dla dań gotowanych na 2 dni (`Dzień 1 + Dzień 2`) zsumowane zostały porcje obu dni (przy pominięciu samego `Dzień 2`, jeśli Dzień 1 był poza zakresem zakupów).
- **US-E3:** Jako osoba robiąca zakupy w markecie chcę włączyć „Tryb Sklepu” z dużymi checkboxami pogrupowanymi po działach i móc dopisać produkty spoza planu (np. ręcznik papierowy), widząc odhaczenia zsynchronizowane z innymi domownikami.

#### Szczegółowe wymagania
1. **Generowanie listy:**
   - Szybkie presety: **„Najbliższe 3 dni”**, **„Najbliższe 7 dni”** oraz **„Własny zakres dat”** (`dateFrom` – `dateTo`).
   - Możliwość utworzenia nazwanej listy (np. „Zakupy 1–7 grudnia”) i przechowywania aktywnych/archiwalnych list w bazie Rodziny.
2. **Algorytm agregacji składników:**
   - Pobiera wpisy `MealPlanEntry` dla `familyId` w zakresie `[dateFrom, dateTo]` oraz bufor `isLeftover = true` do 3 dni po `dateTo` (np. Dzień 1 w niedzielę, Dzień 2 w poniedziałek).
   - Funkcja selekcji włącza wszystkie wpisy świeże (`isLeftover = false`) z zakresu `[dateFrom, dateTo]` oraz powiązane z nimi wpisy `isLeftover = true` tej samej potrawy (sumując porcje dzienne z obu dni, np. `4 + 4 = 8`), natomiast pomija osierocone wpisy `isLeftover = true` bez Dnia 1 w zakresie (aby nie dublować zakupów między tygodniami).
   - Dla każdego składnika wylicza skalowaną ilość: `amount * (entry.servings / dish.defaultServings)`.
   - Normalizuje nazwę składnika (trim, lowercase przy grupowaniu, z zachowaniem czytelnej nazwy wyświetlanej) oraz normalizuje jednostki bazowe:
     - masa: `kg` przeliczane tymczasowo na `g` (`* 1000`) do sumowania, a po zsumowaniu jeśli wynik `>= 1000 g` – konwersja z powrotem na `kg` (zaokrąglenie do 2 miejsc po przecinku),
     - objętość: `l` przeliczane tymczasowo na `ml` (`* 1000`) do sumowania, a po zsumowaniu jeśli wynik `>= 1000 ml` – konwersja z powrotem na `l`,
     - pozostałe jednostki (`szt`, `łyżka`, `łyżeczka`, `szklanka`, `opakowanie`) sumowane w ramach identycznej jednostki (jeśli ten sam produkt ma niekompatybilne jednostki, np. `szt` i `g`, powstają dwie osobne pozycje zamiast błędnego sumowania).
3. **Organizacja i „Tryb Sklepu”:**
   - Grupowanie pozycji według działów sklepowych (`Warzywa i owoce`, `Mięso i ryby`, `Nabiał`, `Pieczywo`, `Produkty sypkie`, `Przyprawy`, `Inne`).
   - Ręczne dopisywanie pozycji spoza planu (nazwa, opcjonalna ilość/jednostka, dział sklepowy).
   - Przełącznik **„Tryb Sklepu”**: powiększone wiersze dotykowe (`min-h-[52px]`), duże checkboxy, automatyczne przesuwanie lub wyszarzanie odhaczonych pozycji, wyczyszczenie odhaczonych na żądanie oraz odświeżanie stanu z bazy (synchronizacja w czasie rzeczywistym/polling co kilka sekund + po powrocie focusu okna dla całej Rodziny).

---

## 4. Architektura informacji, ekrany i UX (RWD + PWA)

### Nawigacja główna
Aplikacja używa wspólnego layoutu z adaptacyjną nawigacją po zalogowaniu i dołączeniu do Rodziny:

| Pozycja nawigacji | Ikona (`lucide-react`) | Ścieżka | Rola na Mobile | Rola na Desktop |
| --- | --- | --- | --- | --- |
| **Plan** | `CalendarDays` | `/plan` | Dolny pasek (1/5) | Sidebar po lewej (1/5) |
| **Potrawy** | `BookOpen` | `/dishes` | Dolny pasek (2/5) | Sidebar po lewej (2/5) |
| **Pomysły AI** | `Sparkles` | `/ideas` | Dolny pasek (3/5) | Sidebar po lewej (3/5) |
| **Zakupy** | `ShoppingCart` | `/shopping` | Dolny pasek (4/5) | Sidebar po lewej (4/5) |
| **Rodzina** | `Users` | `/family` | Dolny pasek (5/5) | Sidebar po lewej (5/5) |

### Wykaz ekranów
1. **`/login` oraz `/register`:** Czysty, wyśrodkowany formularz z walidacją po stronie klienta i serwera, komunikatami w języku polskim i przełącznikiem między logowaniem a rejestracją. Na ekranie `/register` (gdy tryb zaproszeń serwera jest aktywny) wyświetlane jest pole **„Kod dostępu serwera lub kod zaproszenia Rodziny”**.
2. **`/onboarding`:** Ekran dla zalogowanych użytkowników bez `familyId` – dwie wyraźne karty: „Utwórz nową Rodzinę” (z polem „Kod dostępu serwera”, gdy jest wymagany) oraz „Dołącz do Rodziny z kodem”.
3. **`/plan` (Planer Posiłków):**
   - Desktop: siatka 7-dniowa, przycisk „Zaplanuj automatycznie z AI”, nawigacja tygodniowa, karty posiłków z akcjami szybkiej zmiany porcji, kopiowania na kolejny dzień i usuwania.
   - Mobile: selektor dni tygodnia u góry, widok pionowy wybranego dnia, pływający lub górny przycisk „Auto-Planer AI” oraz „+ Dodaj posiłek”.
   - Modal dodawania/podmiany posiłku (wybór z bazy z wyszukiwarką) oraz okno konfiguratora + Draftu Auto-Planera AI.
4. **`/dishes` i `/dishes/[id]` (Baza Potraw):**
   - Lista kart/wierszy z paskiem wyszukiwania, filtrem kategorii i tagów, przyciskiem „+ Nowa potrawa”.
   - Formularz tworzenia/edycji potrawy z polem linku i przyciskiem **„Pobierz przepis z linku”** (automatyczne wypełnienie pól ze strony), dynamiczną listą składników, sekcją tagów, przyciskiem „Uzupełnij składniki i przepis przez AI” oraz oknem podglądu propozycji AI.
5. **`/ideas` (Generator Pomysłów AI):**
   - Przełącznik trybu („Mam składniki / ochotę” vs „Zaproponuj coś, co mi posmakuje”), panel filtrów (w tym poziom skomplikowania, czas, sposób przyrządzania, typ potrawy, opcja „Bazuj na moich smakach” oraz przełącznik Web Search) + lista 5 kart propozycji (z uzasadnieniem dopasowania, linkami hybrydowymi, przyciskami „Zapisz do bazy” / „Dodaj do kalendarza”) oraz przycisk **„Wyszukaj inne”**.
6. **`/shopping` i `/shopping/[id]` (Inteligentna Lista Zakupów):**
   - Panel generowania nowej listy (3 dni / 7 dni / własny zakres), przełącznik listy aktywnej, formularz szybkiego dodania produktu ręcznie, przycisk „Tryb Sklepu” oraz pogrupowane sekcje działów z dużymi checkboxami.
7. **`/family` (Rodzina i Ustawienia AI):**
   - Sekcja informacyjna Rodziny (nazwa, kod zaproszenia z kopiowaniem i rotacją dla `OWNER`, lista członków).
   - Sekcja **„Preferencje żywieniowe Rodziny”** (domyślne diety, porcje, udział mięsa i zakres jego stosowania, dozwolone rodzaje mięsa, preferencja ryb oraz piątek bezmięsny/rybny — dostępna dla członków Rodziny).
   - Sekcja **„Ustawienia AI”** (status źródła klucza API, zarządzanie indywidualnym kluczem OpenAI dla `OWNER` bez ujawniania klucza serwera, pobranie listy modeli z OpenAI, wybór z listy lub własne ID modelu, test połączenia z AI).
   - Przycisk wylogowania, informacje o koncie zalogowanego użytkownika oraz sekcja „O aplikacji” z numerem wersji i linkiem do `/changelog`.
8. **`/changelog` (Historia zmian i wersjonowanie):**
   - Dedykowany ekran prezentujący aktualną wersję aplikacji (SemVer z `package.json`) oraz chronologiczną listę wydań pogrupowaną na *Nowości*, *Ulepszenia* i *Poprawki*. Dostępny również z poziomu stopki bocznego panelu nawigacji.

### Wymagania PWA
- Kompletny `manifest.webmanifest` / `manifest.json` (nazwa: „Planer Posiłków”, `short_name`: „Planer”, `lang: "pl"`, `display: "standalone"`, `start_url: "/plan"`).
- Zestaw ikon PWA (`192x192`, `512x512`, `apple-touch-icon`).
- Odpowiednie meta tagi (`theme-color`, `apple-mobile-web-app-capable`, `viewport` z poszanowaniem `safe-area-inset-bottom` dla dolnego paska na iOS/Android).

---

## 5. Rozszerzenia zrealizowane po v1

- **Indywidualny klucz `OPENAI_API_KEY` per Rodzina (zrealizowano w `v1.8.0`):** Wszystkie istniejące i nowe Rodziny domyślnie korzystają ze wspólnego, ukrytego klucza serwerowego `OPENAI_API_KEY` (nigdy nieprezentowanego w aplikacji), a właściciel Rodziny (`OWNER`) może zapisać własny klucz API (szyfrowany AES-256-GCM) lub przywrócić klucz serwera w zakładce `Rodzina → Ustawienia AI`.
