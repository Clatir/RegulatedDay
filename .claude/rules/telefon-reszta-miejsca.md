---
paths:
  - "src/renderer/features/calendar/CalendarPage.tsx"
  - "src/renderer/features/calendar/DayPeek.tsx"
  - "src/renderer/features/today/MorningPlan.tsx"
  - "src/renderer/features/ritual/RitualPanel.tsx"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "src/renderer/features/today/RigidLines.tsx"
  - "src/renderer/features/week/DayGrid.tsx"
  - "src/renderer/features/week/useCostFit.ts"
  - "src/mobile/app/Shell.tsx"
  - "tests/e2e-mobile/telefon-reszta-miejsca.spec.ts"
---

# iPhone: reszta miejsca (przegląd intuicyjności, paczka F, 1.59.0; D989–D993, D994–D996; T5440–T5448)

Pomiary: iPhone 13 (390 × 844, wcięcia 47 / 34), dane „rich”, spec `tests/e2e-mobile/telefon-reszta-miejsca.spec.ts` (każdy punkt pada na starym kodzie). Komputer bez zmian (każda zmiana za `useCompact()` / `phone:`).

- **Kalendarz (D989, T5440):** `CalendarPage` – `chosen` (`undefined` = nie wybrano: lista dzisiejszego dnia, gdy siatka go ma; „×” = `null`; dotknięcie = dzień; dzień spoza siatki liczy się jak niewybrany; wybór wraca do dziś po zejściu okna z widoku (`useOnView`, „Więcej”) i o północy). Dotknięcie dnia nie przewija ekranu (nie ma `peekTap` ani `scrollIntoView`, `DayPeek` bez `boxRef`): nazwa miesiąca i „‹ ›” zostają. Lista (377 px) sięga pod belkę – dalej przewijanie ręką.
- **„Więcej” (D990, T5441):** `MoreScreen` – kolumna `flex-col overflow-y-auto`: tytuł `more-title` (12,5 px, `shrink-0`) u góry, lista `more-list` z `mt-auto` (ostatnia pozycja przy belce: 754 → 754 w „Gęstej”, 750 → 750 w „Zwykłej”). Lista dłuższa (tekst 130 %) – margines 0, zwykłe przewijanie od góry. `phone-more` zostaje korzeniem (testy), `more-title` / `more-list` bez prefiksu `phone-more-` (selektory `^=phone-more-` łapią tylko pozycje).
- **Check-in (D991, T5442):** wiersz pytania `flex-wrap`: nazwa `flex-[1_1_9rem] min-w-0` 13,5 px (zawija się), `radiogroup` `shrink-0 flex-nowrap` (CSS `phone:[&>[role=radiogroup]]`, `Segmented` globalnie bez zmian) – „nie / trochę / tak” zawsze w rzędzie, przy braku miejsca pod nazwą. Przyciski zostają 44 px (D899), odstęp `gap-1`. Od D1108 pytania rozwijają się pod wierszem check-inu listy (`plan-poranny.md`): bez zdania o objawach, wynik obok „Pomiń pytania dziś” – wiersz z ośmioma pytaniami „Gęsta” 499 px, kończy się nad przyklejonym „Zatwierdź” bez przewijania (666 przy 693); „Zwykła” 527 px – mieści się nad nim po przewinięciu wiersza do góry (T6510).
- **Rytuał (D992, T5443):** `RitualPanel` – pasek `ritual-close-bar` na telefonie `sticky bottom-0 z-10 -mx-3 -mb-3 bg-panel` (przylega do belki, a na końcu karty stoi tam, gdzie był); przycisk `flex-1`, „Zamknij dzień · N do potwierdzenia” (N = wiersze bez wyboru, `left`; bez nich sam napis). Po dotknięciu pytanie „N wierszy bez wyboru” ma ten sam pasek. Komputer: pasek jak dotąd, z „Ctrl+Enter”.
- **„Zaplanuj” w „Sprawach” (D994, T5444):** `PlanForm` przy `compact` = `Dialog` (`case-plan-sheet`, arkusz od dołu, tytuł „Zaplanuj: <sprawa>”), pola i miejsca w `case-plan-form` w jego treści, „Anuluj” (`case-plan-cancel`) i „Postaw na osi” (`case-plan-save`) w stopce; `data-row-form` wokół (dotknięcie w arkusz nie zaznacza wiersza). Zamykanie: tło, Esc, „Anuluj” (bez `keepOnBackdrop` – arkusz nie ma uchwytu). Grupa – `PlanGroupDialog` od zawsze arkuszem.
- **Karta „Nachodzi na…” (D995, T5445):** `RigidLines` przy `compact`: linia na całą szerokość (`flex-wrap`, nazwa `flex-[1_1_9rem]`), przycisk „Przesuń resztę +60 min” (`overrunActionShort`) `whitespace-normal max-w-full h-auto` – zawija się w przycisku, nic nie wychodzi poza przycisk ani ekran.
- **Koszt w „3 dni” (D996, T5446):** `BlockBox` – kafelek z kosztem w rogu (≥ 30 px, bez sąsiada) mierzy `useCostBars(tileRef, compact && costAt === 'corner', klucz kosztu)`: liczby rysowane najpierw, szerszy niż wnętrze kafelka napis (`scrollWidth + 2 > clientWidth`) → `TileCostBars` (`data-place="bars"`, ten sam testid `week-block-<dzień>-<id>-cost`, pole godzin `barsRoom` = `BARS_ROOM_PX` + znaki „zmieniony” / „nie liczy się”; tak samo w `Timeline` „Dziś”); szerokość liczb pamięta `ResizeObserver` – większy kafelek oddaje liczby; zmiana klucza (koszt, znaki, `tight`) pokazuje liczby jeszcze raz i mierzy od nowa. W „3 dni” 100 % kafelek ma 92 px, a liczby ok. 100 px – wszystkie kafelki z kosztem mają słupki; 130 % – to samo (62 px).
- **Pasek „Teraz” (D993, T5448):** `PhoneLine` – `kind` linii liczony raz; gdy `idle` („Bez bloku”) i przyciskiem jest „Start: <nazwa>” (`startRest`), `bar-phone-open` ma `flex-[1_1_auto]` (szerokość słów, 145 → 94 px; ustępuje przy braku miejsca, także 130 %), a `bar-phone-main` `fit="rest"` (`max-w-max flex-[100_1_0%]`: reszta wiersza, nigdy więcej niż jego napis, 147 → 199 px; reszta wraca do `bar-phone-open`, więc dotknięcie pustej części otwiera arkusz „Teraz”, D1127). Długa nazwa – wielokropek w wierszu. Inne przyciski linii – jak dotąd (`whole`, T5374).
