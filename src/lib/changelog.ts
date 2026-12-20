import packageJson from "../../package.json";

export const APP_VERSION: string = packageJson.version;

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  summary: string;
  added?: string[];
  improved?: string[];
  fixed?: string[];
}

export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    version: "1.10.1",
    date: "2026-12-20",
    title: "Poprawka sumowania porcji dań na 2 dni na liście zakupów",
    summary:
      "Dla posiłków gotowanych na 2 dni (Dzień 1 + Dzień 2) lista zakupów sumuje teraz porcje z obu dni, dzięki czemu nie brakuje składników na drugi dzień.",
    fixed: [
      "Lista zakupów (src/lib/shopping-aggregator.ts, POST /api/shopping-lists) sumuje porcje obu dni, gdy Dzień 1 mieści się w wybranym zakresie dat (w tym gdy Dzień 2 wypada tuż po dateTo, np. niedziela → poniedziałek), a nadal pomija sam Dzień 2 spoza zakresu Dnia 1.",
      "Doprecyzowano instrukcje Auto-Planera AI (servings jako porcje dzienne w oba dni, składniki dopasowane do defaultServings) oraz ujednolicono opisy i podpowiedzi „Dzień 2” w kalendarzu i generatorze listy zakupów.",
    ],
  },
  {
    version: "1.10.0",
    date: "2026-12-19",
    title: "Przenoszenie potraw, zamiana z bazy i regeneracja wpisu AI w kalendarzu",
    summary:
      "Na każdej karcie posiłku w Planerze (/plan) dostępne jest teraz menu akcji umożliwiające przenoszenie potraw między dniami (także przez Drag & Drop i zamianę miejscami), zamianę potrawy z domowej bazy oraz ponowną generację pojedynczego posiłku przez AI.",
    added: [
      "Przenoszenie i zamiana miejscami (Swap) potraw na inne dni i sloty przez modal MoveEntryDialog lub Drag & Drop na desktopie (POST /api/meal-plans/[id]/move), z automatycznym przenoszeniem powiązanego Dnia 2.",
      "Zamiana zaplanowanej potrawy na inną z Książki kucharskiej (SwapDishFromDbDialog) z wyszukiwarką po nazwie i tagach, filtrami kategorii/slotu, podglądem ocen i białka oraz opcją aktualizacji Dnia 2 (rozszerzenie PATCH /api/meal-plans/[id]).",
      "Ponowna generacja pojedynczego wpisu już po dodaniu do kalendarza (RegenerateEntryDialog, POST /api/ai/meal-plan/regenerate-entry i POST /api/meal-plans/[id]/apply-proposal) z podglądem przed zapisem, przyciskiem „Wylosuj inną” i domyślnym zapisem nowej potrawy w bazie bez usuwania starej.",
    ],
    improved: [
      "Wydzielono wspólny moduł src/lib/ai/meal-plan-slot-swap.ts współdzielony przez Draft Auto-Planera (swap-slot) i regenerację pojedynczego wpisu w kalendarzu, a menu akcji kart posiłków (EntryActionsMenu) używa portalu createPortal odpornego na przycinanie na tabletach i małych ekranach.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-19",
    title: "Ocenianie potraw przez członków Rodziny (1–5 gwiazdek)",
    summary:
      "Każdy domownik może teraz oceniać potrawy w skali 1–5 gwiazdek zarówno w szczegółach przepisu, jak i bezpośrednio z kalendarza, a Auto-Planer AI pozwala pomijać nisko oceniane dania.",
    added: [
      "Model DishRating (1–5 gwiazdek, bez komentarzy) z zachowaniem ocen historycznych po opuszczeniu Rodziny oraz endpointy PUT / DELETE /api/dishes/[id]/rating.",
      "Sekcja „Twoja ocena” i lista „Oceny domowników” w szczegółach potrawy (/dishes/[id]), sortowanie i filtry ocen w bazie potraw (/dishes) oraz szybkie ocenianie z kart posiłków w Planerze (/plan).",
      "Przełącznik „Pomijaj potrawy ocenione poniżej progu” (2 ★ – 5 ★, z zachowaniem potraw nieocenionych) w Auto-Planerze AI i podmianie slotów (swap-slot) oraz priorytetyzacja ocenionych dań w profilu smaków Generatora Pomysłów AI.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-17",
    title: "Indywidualny klucz API OpenAI dla każdej Rodziny",
    summary:
      "Każda Rodzina może teraz ustawić własny, zaszyfrowany klucz OPENAI_API_KEY w Ustawieniach AI, zachowując domyślne korzystanie z ukrytego klucza serwerowego dla istniejących i nowych Rodzin.",
    added: [
      "Szyfrowane przechowywanie indywidualnego klucza OpenAI Rodziny (AES-256-GCM + HKDF-SHA256 z AAD przypisanym do familyId w src/lib/crypto.ts, opcjonalna zmienna ENCRYPTION_KEY) oraz endpointy PUT / DELETE /api/family/ai-key dostępne wyłącznie dla roli OWNER.",
      "Panel „Klucz API OpenAI Rodziny” w zakładce Rodzina → Ustawienia AI umożliwiający zapisanie/podmianę własnego klucza oraz powrót do domyślnego klucza serwera — przy pełnym ukryciu klucza serwerowego w UI i odpowiedziach API.",
      "Automatyczne korzystanie z klucza Rodziny (z fallbackiem do serwerowego OPENAI_API_KEY) we wszystkich funkcjach AI oraz czytelne komunikaty przy odrzuceniu klucza (401).",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-12-14",
    title: "Utrzymanie warunków planu przy podmianie pojedynczego przepisu",
    summary:
      "Podmiana pojedynczego posiłku w podglądzie Draftu („Inna propozycja AI”) ściśle utrzymuje teraz wszystkie warunki wygenerowanego planu — w tym 100% lub 0% mięsa, dozwolone gatunki mięsa, preferencję ryb oraz piątek bezmięsny.",
    fixed: [
      "Przekazywanie pełnych parametrów planu (meatPercent, meatScope, planSlots, currentProteinType) z AutoPlannerDialog do POST /api/ai/meal-plan/swap-slot oraz zapisywanie generationConfig w AiMealPlanJob na wypadek odświeżenia lub wznowienia aplikacji z tła.",
      "Usunięcie sprzeczności w instrukcjach AI przy podmianie slotu, spójne filtrowanie bazy Rodziny (DB_ONLY i MIXED), post-walidacja zwróconej potrawy z 1 korekcyjnym ponowieniem oraz kontekstowy wybór typu białka per slot w podglądzie Draftu.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-14",
    title: "Ograniczenie dozwolonych rodzajów mięsa w planie i pomysłach AI",
    summary:
      "Możesz teraz ograniczyć rodzaje mięsa (np. wykluczyć jagnięcinę, królika czy cielęcinę i zostawić tylko podstawowe gatunki) zarówno w domyślnych preferencjach Rodziny, jak i bezpośrednio w Auto-Planerze oraz Generatorze Pomysłów AI.",
    added: [
      "Wybór dozwolonych gatunków mięsa („Dowolne”, szybki preset „Podstawowe”: Kurczak, Indyk, Wieprzowina, Wołowina oraz indywidualne przełączniki dla 8 rodzajów mięsa) zapisywany w Preferencjach żywieniowych Rodziny (/family) i ładowany domyślnie w Auto-Planerze AI oraz Generatorze Pomysłów AI.",
      "Automatyczna klasyfikacja i filtrowanie istniejących potraw w bazie Rodziny po gatunkach mięsa oraz ścisłe respektowanie wykluczeń (łącznie z wędlinami i wywarami) przy generowaniu planu, podmianie pojedynczego slotu (swap-slot) i wyszukiwaniu pomysłów.",
    ],
  },
  {
    version: "1.6.1",
    date: "2026-12-12",
    title: "Większa różnorodność ponownych generacji w Auto-Planerze AI",
    summary:
      "Kolejne próby generowania planu (szczególnie w trybie „Tylko nowości AI” i po powrocie do konfiguracji) wyraźnie różnicują kuchnie, style zup, techniki obróbki i składniki zamiast powtarzać bliskie warianty.",
    improved: [
      "Pamięć ostatnich szkiców z serwera (AiMealPlanJob z ostatnich 6 godz.) ze składnikami i typem białka (rejectedDraftDishes) oraz zachowywanie historii odrzuconych propozycji po powrocie do konfiguracji i podmianach pojedynczych slotów.",
      "Dynamiczny profil inspiracji kulinarnej (diversityProfile w planie i diversityCue w podmianie slotu) oraz anty-klonowe reguły promptu blokujące proponowanie bliskich wariantów odrzuconych dań.",
      "Tasowanie i filtrowanie kandydatów z bazy Rodziny (familyDishes) oraz bezpieczne wsparcie parametru temperature przy regeneracji z automatycznym fallbackiem dla modeli bez tego parametru.",
    ],
    fixed: [
      "Poprawiono wyliczanie lastUsedDate w kontekście planowania, aby uwzględniało także posiłki już zaplanowane w bieżącym zakresie dat.",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-07",
    title: "Udział mięsa i ryb w Auto-Planerze AI oraz preferencje żywieniowe Rodziny",
    summary:
      "Planer uwzględnia teraz zarówno rodziny mięsożerne, jak i wegetariańskie czy fleksitariańskie dzięki suwakowi udziału mięsa, wyborowi ryb i zapisywanym preferencjom Rodziny.",
    added: [
      "Presety i suwak udziału mięsa (0%–100%) z żywym podglądem na dni/posiłki, przełącznik zakresu („Dotyczy obiadów” vs „Wszystkich posiłków”) oraz preferencja ryb („Bez ryb”, „1–2× w tyg.”, „Dowolnie”) w Auto-Planerze AI.",
      "Karta „Preferencje żywieniowe Rodziny” w zakładce Rodzina (PATCH /api/family/preferences) wstępnie wypełniająca Auto-Planer AI i filtr diet w Generatorze Pomysłów AI.",
      "Deterministyczny kalkulator celów białkowych (computeProteinGuidance), automatyczna klasyfikacja potraw z bazy (Mięsne / Rybne / Bezmięsne), pasek bilansu w podglądzie Draftu oraz wybór oczekiwanego typu potrawy przy akcji „Inna propozycja AI”.",
    ],
    improved: [
      "Warunkowe reguły rotacji białek w Auto-Planerze AI dopasowane do wybranego udziału mięsa oraz automatyczna blokada spójności przy diecie wegetariańskiej lub wegańskiej.",
    ],
  },
  {
    version: "1.5.3",
    date: "2026-12-06",
    title: "Naprawa limitu długości w Generatorze Pomysłów i pozostałych funkcjach AI",
    summary:
      "Wszystkie funkcje AI korzystają teraz ze wspólnego mechanizmu większych limitów tokenów, zwięzłego trybu ponowienia oraz obniżania reasoning.effort dla modeli z rozumowaniem.",
    fixed: [
      "Usunięto błąd „Odpowiedź modelu AI przekroczyła limit długości” w Generatorze Pomysłów AI (podniesienie budżetu z 6500 do 10000/12000 oraz automatyczne ponowienie do 24000 w trybie zwięzłym i z reasoning.effort = low).",
      "Zabezpieczono tym samym wspólnym mechanizmem podmianę pojedynczego slotu, uzupełnianie potraw, import przepisu z linku oraz rozwijanie szczegółowych instrukcji krok po kroku.",
    ],
  },
  {
    version: "1.5.2",
    date: "2026-12-06",
    title: "Naprawa limitu długości przy generowaniu planu na 7 dni",
    summary:
      "Auto-Planer AI otrzymał większy budżet tokenów wyjściowych, zwięzły format dla dłuższych planów oraz automatyczne ponowienie przy modelach z rozumowaniem.",
    fixed: [
      "Usunięto błąd „Wygenerowany plan przekroczył limit długości odpowiedzi AI” podczas planowania na 7 dni (większy budżet tokenów wyjściowych w computeMealPlanOutputBudget oraz zwięzłe przepisy w większych planach).",
      "Dodano automatyczne ponowienie w trybie bardzo zwięzłym po przekroczeniu max_output_tokens (z wyższym limitem do 32 000 tokenów i obniżeniem reasoning.effort do low dla modeli zużywających reasoning_tokens).",
    ],
  },
  {
    version: "1.5.1",
    date: "2026-12-06",
    title: "Obsługa Microdata (schema.org/Recipe) i utwardzenie limitu wejścia AI",
    summary:
      "Importer przepisów z linku obsługuje teraz również format Microdata, wycinając menu i komentarze spoza karty przepisu oraz pilnując twardego limitu rozmiaru wejścia AI.",
    improved: [
      "Obsługa znaczników Microdata (itemtype/itemprop schema.org/Recipe) w parserze przepisów z izolacją kontenera przepisu od menu i komentarzy użytkowników.",
      "Twarde limity długości pól strukturalnych oraz łącznego ładunku JSON (16 000 znaków) przekazywanego do OpenAI Responses API (ochrona przed LLM10 i redukcja Indirect Prompt Injection).",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-06",
    title: "Automatyczny import przepisu ze strony internetowej (URL)",
    summary:
      "Formularz potrawy umożliwia pobranie przepisu bezpośrednio z podanego linku i automatyczne wypełnienie wszystkich pól.",
    added: [
      "Przycisk „Pobierz przepis z linku” w formularzu dodawania i edycji potrawy (POST /api/ai/dishes/import-url) z potwierdzeniem przed nadpisaniem istniejących danych.",
      "Ekstraktor danych schema.org/Recipe (JSON-LD) z fallbackiem do oczyszczonej treści HTML oraz strukturyzacją (i ewentualnym tłumaczeniem) przez OpenAI Responses API.",
      "Kontrolowany fetcher z ochroną SSRF (blokada adresów prywatnych/LAN i lokalnych domen, DNS pinning, walidacja przekierowań oraz limity czasu i rozmiaru).",
    ],
  },
  {
    version: "1.4.1",
    date: "2026-12-06",
    title: "Domyślna data Auto-Planera AI od pierwszego wolnego dnia",
    summary:
      "Konfigurator nowego planu posiłków automatycznie wybiera pierwszy dzień bez zaplanowanych wybranych typów posiłków.",
    improved: [
      "Automatyczne ustawianie daty początkowej w Auto-Planerze AI na pierwszy dzień (od dzisiaj lub od wybranego przyszłego tygodnia), w którym żaden z zaznaczonych slotów posiłków nie jest jeszcze zaplanowany.",
      "Dynamiczne przeliczanie proponowanej daty po zmianie zaznaczonych typów posiłków, dopóki użytkownik ręcznie nie zmodyfikuje daty.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-06",
    title: "Większa różnorodność Auto-Planera AI i podmiana wariantów w Drafcie",
    summary:
      "Auto-Planer AI uwzględnia pełną historię ostatnich posiłków także w trybie nowości AI, pilnuje rotacji składników i pozwala losować inne propozycje przed zapisem.",
    added: [
      "Przycisk „Wylosuj inny wariant” w podglądzie Draftu (automatycznie wykluczający odrzucone propozycje z sesji).",
      "Przycisk „Inna propozycja AI” dla pojedynczego slotu w Drafcie (POST /api/ai/meal-plan/swap-slot) z automatyczną aktualizacją dnia 2 przy daniach 2-dniowych.",
    ],
    improved: [
      "Przekazywanie pełnej historii ostatnich i sąsiednich posiłków (recentMeals z bazy i wpisów własnych wraz z kluczowymi składnikami) we wszystkich trybach, także AI_ONLY.",
      "Jawne reguły rotacji białek, baz węglowodanowych, stylów zup i kuchni w instrukcjach AI oraz adaptacyjne proporcje trybu „Miks” przy małej puli świeżych dań w bazie.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-05",
    title: "Wersjonowanie, Changelog i stabilniejszy Generator Pomysłów AI",
    summary:
      "Wprowadzono wbudowaną historię zmian oraz przeniesiono Generator Pomysłów AI na odporne zadania w tle.",
    added: [
      "Wersjonowanie aplikacji (SemVer) widoczne w panelu bocznym i zakładce Rodzina oraz dedykowany widok historii zmian (/changelog).",
      "Asynchroniczne zadania w tle (AiIdeasJob) dla Generatora Pomysłów AI z automatycznym odświeżaniem statusu i wznowieniem po odblokowaniu ekranu.",
    ],
    fixed: [
      "Wyrównanie oraz symetryczne odstępy paska „Aktywne kryteria” w Generatorze Pomysłów AI.",
      "Bezpieczne parsowanie odpowiedzi HTTP w kliencie /ideas zamiast ogólnego błędu połączenia przy niestandardowych odpowiedziach proxy.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-02",
    title: "Asynchroniczny Auto-Planer AI w tle",
    summary:
      "Generowanie planu tygodniowego stało się odporne na wygaszenie ekranu iOS oraz limity czasu proxy.",
    added: [
      "Kolejkowanie zadań Auto-Planera w bazie PostgreSQL (AiMealPlanJob) z odpytywaniem statusu, przywracaniem po odświeżeniu strony i banerem postępu w kalendarzu.",
      "Obsługa Screen Wake Lock podczas oczekiwania na wygenerowanie planu.",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-12-02",
    title: "Redesign „Warm Culinary Modern” i pełniejsze przepisy AI",
    summary:
      "Odświeżono interfejs na desktop i mobile oraz rozszerzono jakość przepisów generowanych przez Auto-Planer.",
    added: [
      "Deduplikacja nowych potraw w Drafcie Auto-Planera oraz opcjonalne 2-etapowe rozwijanie szczegółowych instrukcji krok po kroku.",
      "Tryb gotowania w szczegółach potrawy z przelicznikiem porcji na żywo i interaktywną listą składników.",
    ],
    improved: [
      "Nowy system wizualny z typografią Fraunces i Plus Jakarta Sans, 3-progowym układem Planera oraz paskiem postępu na Liście Zakupów.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-12-02",
    title: "Pierwsze wydanie Planera Posiłków",
    summary:
      "Kompletna aplikacja rodzinna do planowania posiłków, zarządzania przepisami i tworzenia list zakupów.",
    added: [
      "Konta użytkowników, model Rodziny (OWNER / MEMBER), kody zaproszeń oraz opcjonalny kod dostępu serwera.",
      "Książka kucharska z uzupełnianiem składników i przepisów przez OpenAI Responses API.",
      "Generator Pomysłów AI (tryb składnikowy oraz odkrywanie smaków z profilem Rodziny).",
      "Kalendarz posiłków z gotowaniem na 2 dni (isLeftover) i Auto-Planerem tygodniowym AI.",
      "Inteligentna Lista Zakupów z automatyczną agregacją jednostek, Trybem Sklepu oraz instalacją PWA.",
    ],
  },
] as const;
