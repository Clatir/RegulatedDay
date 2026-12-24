---
paths:
  - "src/renderer/features/today/TodayPage.tsx"
  - "src/renderer/features/today/MorningPlan.tsx"
  - "src/renderer/features/today/morningApprove.ts"
  - "src/shared/engine/morningKeep.ts"
  - "src/renderer/features/today/RoutineCard.tsx"
  - "src/renderer/features/today/DayNumbers.tsx"
  - "src/renderer/features/today/DayWarnings.tsx"
  - "src/renderer/features/plan/EnergyLanes.tsx"
  - "src/renderer/features/plan/TileCost.tsx"
  - "src/renderer/store/dayPanels.ts"
  - "src/renderer/components/PanelHandle.tsx"
  - "src/renderer/app/DayPanels.tsx"
  - "src/renderer/features/today/DayPanels.tsx"
  - "tests/web/day-panels.test.ts"
  - "tests/mobile/day-panels-phone.test.ts"
  - "tests/e2e/day-panels.spec.ts"
  - "tests/e2e-mobile/day-panels.spec.ts"
  - "src/renderer/features/plan/axisKeys.ts"
  - "src/renderer/components/narrow.ts"
  - "tests/web/axis-keys.test.ts"
  - "tests/e2e/intuicyjnosc-pc.spec.ts"
---

# „Dziś” lżej (UX9)

Źródło prawdy: D563 P10, P11; przegląd UX D3, D4, D7, D8, D10; specyfikacja „Konwencje interfejsu” („Dziś” lżej). Testy `tests/web/ux9-today.test.ts` (`SidePanel` eksportowany do renderu).

- Nad osią zostają tylko karty, które o coś pytają: plan poranny, `LateWakeCard`, `UnclosedDays`, rytuał (`data-prompt-card`, reguły `widoki.md`
  – oś nie przewija się ponad pierwszą z nich). Panel boczny (`SidePanel` w `TodayPage`): `RoutineCards` (tylko dziś), `CasesPanel`, `DayNumbers`,
  `DayWarnings`, zaparkowane, podpowiedź osi. Panel bloku zastępuje go całkiem – karty rutyn nie są wtedy widoczne (kroki ma panel bloku, to ten sam stan).
- Ostrzeżenia dnia: jedna lista `dayWarningTexts(model)` (`DayWarnings.tsx`: `morningWarnings` z tekstami planu porannego – godzina maksimum, liczby budżetu, co zrobić – i `EnergyState.warnings`
  z wielką literą; na dniu minionym bez rady „co zrobić” – `past`; „minimum” ma dwa zdania według `hardEnd.unreachable`) w `DayWarnings` (`day-warnings`) – w panelu bocznym i w panelu bloku (`BlockEditor dayNotes`, pod nagłówkiem; szablony i serie go nie podają). Planu porannego już nie dotyczą. Po ostrzeżeniu energii – linia „Najtańsza zamiana” (`swap`, N22, reguły `interfejs.md`).
  Panel bloku (`BlockDayNotes` w `DayNotes.tsx`: ostrzeżenia, na dniu bieżącym `RoutinesWaiting`) mówi też „Rutyna „X” czeka na kroki” + „Pokaż kartę” = `closePanel` (`routine-waiting`) – także o rutynie otwartego bloku, bo panel nie ma „Zakończ rutynę” ani „✓ Wszystkie”; karty rutyn stoją w panelu bocznym.
- Legenda energii (`EnergyLegendHelp`; D1032 – tylko z pasami przy osi, `prefs.energyLanes`): przycisk „?” przy linii budżetu (telefon: litery „G E B C” nad pasami pul – niżej), zwinięta na starcie, stan tylko w oknie. Linia `energy-legend-cost` (`COST_SCALE_TEXT`
  w `energyDraw.ts`) mówi o jednostce i zakresie kosztu; okienko kosztu na kafelku – nagłówek `cost-pop-head` (`COST_SCALE_TEXT`, zdanie zawija się do dwóch linii; okienko jest ustawiane od nowa po narysowaniu według mierzonej wysokości, `POP_H` to pierwszy szacunek).
- Podpowiedzi liczb (`title`): `DAY_NUMBER_HINTS` („Dzień w liczbach”), `DAY_SUMMARY_HINTS` (linia nad osią, `daySummaryParts` – `daySummary` zostaje tekstem).
- Plan poranny: `MorningHeader` (zwijanie i „Zatwierdź” to dwa osobne przyciski – przycisk w przycisku nie istnieje; jedno `busy` z `MorningPlan` dla niego i dla `Boundary`); „Zatwierdź” w nagłówku tylko, gdy
  stoi krok „plan” (nie Strona B, cele ani check-in) i `approveShown` (propozycja granicy albo karta „bez zmian”, nigdy po zatwierdzeniu); zdarzenie z `approveEvents`, to samo co przycisk na dole
  karty (`boundary-approve` zostaje w `MorningPlan.tsx` z napisem „Zatwierdź” – pilnuje go `ritual-close-undo.test.ts`).
  D1076: oba „Zatwierdź” wołają `approveMorning(model, keep)` (`morningApprove.ts`) – `keep` z czystego `morningKeep` (`shared/engine/morningKeep.ts`,
  przez `useMorningKeep` – te same pytania co karty: `PlanAsksProbe` daje je też przy zwiniętej karcie). Każda część opisu (`keepText`, `KeepLine`
  `morning-keep`, `title` nagłówka) ma swój zapis – tylko gdy świeży plik nie ma jeszcze odpowiedzi tej karty (`files[].edit` → `{ raw, cards }`; odpowiedziana w międzyczasie zostaje, poza dymkiem i „Cofnij”); nowa karta z odpowiedzią „bez zmian” = część + zapis w `morningKeep` (bez niej – poza „Zatwierdź”:
  kalibracja, zapowiedzi, kolejka, check-in). Kolejność: odpowiedzi jednym `trySaveWith` (dziś + pliki świąt) → `approveEvents`; odmowa – bez zatwierdzenia.
  Dymek z „Cofnij” tylko, gdy coś odpowiedziano (`approvedText`); cofnięcie: `undoApproval` + `inverseEdit` tylko pliku, który stoi (`editStands`).
  D1104: karta po zjeździe (`lighterDay` – nie, gdy dziś też zjazd) – `regenDay.ts` `toRegenDay`: dzień założony (`fromLog`) przez
  `planTypeChange` z domyślnymi wyborami i `typeChangeSave.ts` (wspólne z `TypeChangeDialog`), niezałożony – sam `dayType` w pliku;
  „Cofnij”: `undoStands` (plik dnia albo rekord prośby zmieniony – nic, T6463), dnia założonego potem `undoTypeChange` (proces główny, `typeChangeUndo` –
  `undo` nie jest na liście `USER_EVENTS`), na końcu `undoFiles` (day, request); niezałożonego – dzień założony od tamtej pory jako regeneracyjny
  zostaje (dymek; typ z logu – `typeInLog`: ostatni żywy `day.snapshot`, bez niego migawka `day.create`, T6465).
  `block.end` z okna tylko `rule: 'type'`, `done: false`; `saveTypeChange` cofa pliki, gdy zdarzeń nie zapisano.
  Testy: `tests/web/regen-after-classes.test.ts` (prawdziwy folder danych), `lighter-day.test.ts`, E2E.
  Paleta Ctrl K (P5) woła to samo `approveMorning`. Testy: `morning-approve.test.ts`, `morning-keep.test.ts`.
  D1068: `Checkin` zaczyna się wierszem `checkin-usual` / `checkin-usual-save` / `checkin-unfold` (bez wiersza: podpowiedź krótkiej nocy, `checkinUnfolded`
  dnia w `ui.ts`, własna odpowiedź, zapisany check-in z czymś poza „nie”); „Zapisz” wiersza = `save(false, NO_SYMPTOMS)` – to samo `checkinEvent`.
  „pytania ▸” z paska (D1069) → `CHECKIN_PAGE` → `openCheckin` (`focus: 'checkin'`): karta otwarta na kroku check-inu, rozwinięta, przewinięta (`anchor`).
  W nagłówku zawsze `WorseDayHead`, na górze kroku planu `WorseDayProposal` (N4 – reguły `gorszy-dzien.md`).
  D715 (2): karta `BehindBefore` (`ask-behind-<id>`) – blok elastyczny w tle z wczoraj bez końca (`morning.ts` `behindQuestions` na `useDay(wczoraj)`,
  `behindText`; gdy dziś coś się zaczęło – też wczorajszy blok z przodu, bez „w tle”): „Skończyłem o planowanym końcu” – `endBlockAt(dzień bloku, id,
  planowany koniec)`; „Zostaw” – `asked[behindAskKey(dzień, id)] = 'keep'`.
  D949: po zapisie przyciski kart trzymają do nowego odczytu albo 5 s (T5224; klik w luce pominięty po cichu) – „Skończyłem…” `useHeldBusy([before.data])` (wczoraj),
  „Zostaw” osobny `useHeldBusy([model.data])` (dziś – `asked`), `disabled` = któryś trzyma; po nowym odczycie następna karta może stać pod kursorem – klik
  w tym samym miejscu przez 0,4 s i reszta dwukliku pominięte (strażnik haka, T5227; zwolnienie po 5 s bez odczytu – bez tej chwili);
  odmowa `alreadyOver` (`endBlockAt(…, { overDone: true })`, T5225) – `reloadData()`, szary `ALREADY_ENDED_TEXT` „Ten blok jest już zakończony.”, inne odmowy czerwone.
- Karta rutyny: „Zakończ rutynę (N z M)” (`routine-card-save`, wyłączone przy N = 0), „✓ Wszystkie” bez zmian.
- Szkic nowego bloku (`BlockEditor newBlock`): nagłówek „Nowy blok”, `block-draft-hint` (`newBlock.discards` = `escapeDraft`: po ruszeniu szkicu albo rozpoczętym zapisie bez „Esc – odrzuć”); okienko „Tygodnia” – `week-new-hint`; „Tydzień” i „3 dni” – `week-hint`
  nad siatką (bez „Agendy”); notatka – `note-esc-hint` „Esc – cofnij zmiany”, w „Powiększ” „Esc – pomniejsz” (Esc zachowuje się jak dotąd, P11).

## Chowanie paneli „Dziś” (D883, TELN4, T4490–T4499, T4690–T4698, T4810–T4814)

- Stan: `store/dayPanels.ts` – `useDayPanels.hidden` (`top`, `menu`, `side` – komputer; `top`, `pools`, `nav` – telefon), `localStorage` `rd.dayPanels` tego urządzenia
  (`panelsFrom` – tylko znane, bez wartości = wszystko widoczne); `setPanelHidden` (ustawia, nigdy nie przełącza – gesty zagnieżdżone nie dublują), `toggleAllPanels(PC_PANELS)` (Ctrl+\:
  któryś widoczny – wszystkie precz, wszystkie schowane – z powrotem). Działa tylko na „Dziś”: `usePanelAway(panel, onToday)` – komputer `page === 'today'` bez kreatora,
  telefon – zakładka okna i `today`; poza nim wszystko jak przed D883 – ramki `TopFrame`/`MenuFrame` zostają na każdym ekranie (bez uchwytu), żeby zmiana ekranu nie montowała od nowa `WindowHead` i `SideMenu`.
- Uchwyt i gest: `components/PanelHandle.tsx` – `PanelHandle` (`toward` – strzałka i kierunek przeciągnięcia, `place` – pozycja, `hit` – pole dotyku ≥ 44 pt jako
  przezroczysty `span`, `data-dense` zdejmuje globalne 44 px telefonu), `useSwipe(toward, onSwipe, touchOnly)` (zdarzenia `pointer*`, `SWIPE_PX` 32, przewaga 1,5×, raz w trakcie
  ruchu; ciało panelu – tylko palec, uchwyt – każdy wskaźnik, mysz z przechwyceniem; klik po ruchu > 8 px pominięty, klik klawiatury zawsze). `touch-action`: góra i dolne
  menu `pan-x`, pas pul `pan-y` (oś przewija się jak dotąd), uchwyt `none`. Oś nie ma żadnego gestu chowania (TEL6 bez zmian).
- Komputer: `app/DayPanels.tsx` (`TopFrame`/`TopAway` 16 px, `MenuFrame`/`MenuAway` 16 px; uchwyt 22 px na krawędzi, `z-30`), Ctrl+\ – `useHotkeys(panels)` (`e.code === 'Backslash'`,
  bez Shift, nie przy `modalOpen()`), wpis w `SHORTCUTS`. Panel „Dzień” – `today/DayPanels.tsx`: `SideFrame` (uchwyt na lewej krawędzi), `DayRail` (cała szyna 34 px to przycisk;
  liczba `dayWarningTexts`, kropka `routinesDue` tylko dziś, `railLabel`); panel bloku zastępuje panel albo szynę jak dotąd.
- Telefon (uchwyty góry i dolnego menu od D898 – `telefon-ekrany.md`): góra – `PhoneHead` w `App.tsx` (w `ScrollAway`), ikona ⌃/⌄ `PhoneTopToggle` w wierszu daty z `syncDot`:
  błąd/logowanie (także wygasłe poza przebiegiem, `signInShown`) różowa, czekające albo odrzucone pliki bursztynowa; `showPhoneTop` zeruje też `phoneChrome.hidden` – D830); dolne menu – `BottomNav` (`phone-nav-panel`,
  schowane – okrągły `phone-nav-show` w rogu; `useNavHeight(ref, away)` – `PickBar` nad tym, co na dole); pule – `Timeline.energyPanel`
  z `TodayPage`: `PoolsPanel` (pigułka `sticky top-[30vh]` przy lewej krawędzi pasa, pole dotyku w pasie), schowane – `PoolsGutter` (odstęp `POOLS_GUTTER` 28 px obok osi, też
  `AllDayBar endPx`) z `PoolsAway` (26×64, cztery kropki; `sticky`, `top: calc(50% − 32px)` przewijanego dnia, `margin-left` do krawędzi ekranu nad `p-4` – nigdy nad osią ani
  pod jej końcem, T4813; wcześniej `absolute` w widoku dnia – zasłaniała kartę planu i linię budżetu).
- Po przeglądzie (T4498–T4499, T4690–T4698): pole dotyku uchwytu telefonu – w jego własnym pasie (od D898: wiersz daty, pas kreski menu, przycisk w rogu
  nad wskaźnikiem „do domu”; T4901–T4903) – nigdy na linii paska, „Zwiń”, „+”, dniu, pod paskiem stanu; `POOLS_GUTTER` = 44 − 16. Komputer: `MenuFrame`
  `pr-[22px]` (uchwyt obok menu), `SideFrame` `pl-[11px]` – nic na paskach przewijania; panel bloku w kolumnie (nie nakładka, nie telefon) stoi w `BlockPanelFrame` z tym samym rowkiem (`SIDE_GUTTER`, `PanelOverlay`) – oś nie zmienia szerokości przy otwarciu bloku (UX1.4, T6315). `keep` zatwierdza pole, gdy panel odchodzi; schowana góra zamontowana
  (`TopFrame away` / `phone-head-kept`: `hidden` + `inert`). Ctrl+\ – `toggleWindowPanels` (nie w `isEditable`; `onView` z `data-day-panel`; fokus z panelu – `focusHandleOf`).
  `PanelHandle` `panel`/`expanded` → `aria-expanded`, `aria-controls` (`panelId`), `useHandleFocus` (klawisz – fokus na uchwyt po drugiej stronie; szyna „Dzień” też), `data-no-axis`
  (`onAxis` je pomija). Rozwinięty pasek telefonu – bez gestu góry. Linia budżetu telefonu: własny wiersz (`day-summary-row`, T4760).
- Runda 2 (T4810–T4814): schowana góra nie jest na widoku – `lib/onView.ts` (`OnView when={!away}` w `TopFrame` i `PhoneHead`, `useOnView`): `useSeen` paska nic nie
  mówi (D231), `useEscapeLayer` zostawia warstwę na miejscu, ale jej `applies` jest fałszywe – Esc idzie dalej (pole „Do Skrzynki”, pytanie o wklejoną listę, odmowa pola kosztu).
  `aria-controls` uchwytu tylko do panelu w oknie (`PanelHandle controls` – domyślnie `expanded`; `top-show`/`phone-top-show` – `controls`, szyna „Dzień” bez). Telefon:
  `MorningHeader` – `flex-wrap justify-end`, przycisk zwijania `flex-auto [overflow-wrap:normal]` (T4814).
- Testy: `tests/web/day-panels.test.ts`, `tests/mobile/day-panels-phone.test.ts`, E2E `tests/e2e/day-panels.spec.ts`, `tests/e2e-mobile/day-panels.spec.ts` (Chromium i WebKit, `RD_SHOTS`;
  zakładka pul przy osi i nagłówek planu porannego przy 100–130 %).

## Telefon: miejsce na „Dziś” (D957, D958, D973, D978, D1020, T5400–T5410)

- `Timeline phone` (tylko `TodayPage` pod `compact`; szablony, kreator i „Tydzień” bez zmian): kafelek „nazwa najpierw” – bez godzin (godziny od 56 px), nazwa `line-clamp-2` na całej szerokości od 32 px, `PHONE_MIN_H` 16 px;
  koszt = cztery słupki pul `TileCostBars` od 32 px (niżej bez kosztu, D957), liczby w panelu bloku. Przesuwany kafelek mówi godzinę w `drag-hours`.
- Bloki naraz (D1020, zastępuje paski D977): kafelek grupy z wierszami albo kafelek bloku z przodu i pasek 36 px → arkusz – reguły w `rownolegle.md` („Telefon”).
- D958: pusty wiersz „całodn.” znika (`AllDayBar away`), „+ Wydarzenie całodniowe” w „⋯” dnia (`askAllDay`, `store/allDayAsk.ts`). D978: linia budżetu `daySummaryShort` (`PhoneSummary` – pełne zdania po dotknięciu),
  litery „G E B C” (`energy-legend-toggle`, `EnergyLegendRow`) zamiast „?”, karta planu zwinięta ok. 36 px, „teraz HH:MM” w kolumnie godzin (`marker-now-label`).
- D1036: pasy B+ stoją w „górze” dnia (chowają się z nią); oś ≥ 11 h (D978) mierzona przy schowanej górze, z widoczną – strażnik regresji (`HOURS_TOP_SHOWN` − 0,3 h).
- Testy: `tests/e2e-mobile/dzis-miejsce.spec.ts` (pomiar: oś ≥ 11 h, nazwy bez wielokropka, grupy, „całodn.”), `tests/web/phone-axis-strips.test.ts`.

## Wąskie okno i klawiatura osi (D1010, D1011)

- Okno komputera węższe niż `NARROW_WINDOW_PX` (1000, `components/ui.tsx`; `useNarrowWindow`): panel otwartego bloku to `PanelOverlay` (`block-panel-overlay`, `absolute` nad prawą częścią osi, `z-40`, cień) – oś ma pod spodem całą szerokość
  (bez panelu bocznego „Dzień”, który wraca po zamknięciu bloku). Zamykanie, szkic nowego bloku (`DRAFT_OWN` – `block-editor`) i klik w inny blok obok nakładki – jak w kolumnie. Szersze okno i telefon (arkusz) bez zmian.
  Okno ma minimum 1024 px (`MIN_WINDOW`) – nakładka pojawia się na małym obszarze roboczym.
- Oś „Dziś” komputera (`Timeline arrowKeys`) to jeden przystanek Tab: `tabIndex` 0 ma kafelek wg `axisKeys.tabStopOf` (zaznaczony, kafelek z fokusem w środku – `focusedTile` z `onFocus`/`onBlur` osi, po Esc panelu Tab idzie do jego kosztu (1.61.0-DW.3, T6314), trwający, pierwszy od teraz, pierwszy), reszta −1. Goła ↑ / ↓ na kafelku
  (`axisKeyStep`; Ctrl, Alt, Shift, Meta zostają skrótom, Home – „wróć do dziś”) przenosi fokus i `onSelect` na sąsiada w kolejności startu (`arrowTarget`); nie w polu, z oknem (`modalOpen`) ani w trakcie przeciągania. Kafel z fokusem pod przyklejonymi pasami B+ – kafel ma `scroll-margin-top` = ich wysokość (`STICKY_HEAD_MARGIN`, `--sticky-head`, T5850). Enter – klik z klawiatury (panel). Koszt na kafelku (`TileCost tabStop`) jest przystankiem Tab tylko na kafelku-przystanku (Tab: kafelek → jego koszt → poza oś; ↑ / ↓ przenosi oba; koszt „hover” jest widoczny przy najechaniu i fokusie z klawiatury, nie po kliknięciu) – panel bloku nie ma pola kosztu, to jedyna droga z klawiatury do okienka kosztu.
  Testy: `tests/web/axis-keys.test.ts`, `tests/e2e/intuicyjnosc-pc.spec.ts`.
