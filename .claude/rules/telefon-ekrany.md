---
paths:
  - "src/mobile/app/Shell.tsx"
  - "src/mobile/app/PhoneSettings.tsx"
  - "src/mobile/banners.ts"
  - "src/renderer/components/sheet.tsx"
  - "src/renderer/widget/QuickApp.tsx"
  - "src/renderer/widget/PasteAnswer.tsx"
  - "src/renderer/widget/usePasteList.ts"
  - "tests/mobile/sync-line.test.ts"
  - "tests/mobile/notice-card.test.ts"
  - "tests/web/quick-phone.test.ts"
  - "tests/web/sheet-menu-close.test.ts"
  - "tests/web/phone-no-keys.test.ts"
  - "src/mobile/textSize.ts"
  - "src/renderer/components/Dialog.tsx"
  - "src/renderer/components/touchBars.tsx"
  - "src/renderer/store/phoneChrome.ts"
  - "src/mobile/changeText.ts"
  - "src/mobile/syncShow.ts"
  - "src/renderer/features/calendar/DayPeek.tsx"
  - "src/renderer/features/calendar/MonthGrid.tsx"
  - "src/renderer/features/steps/StepsEditor.tsx"
  - "src/renderer/features/week/AgendaView.tsx"
  - "src/renderer/features/week/GoalsPanel.tsx"
  - "src/renderer/features/week/EnergyStrip.tsx"
  - "src/renderer/features/week/WeekCopyFlow.tsx"
  - "src/renderer/features/today/DayMenu.tsx"
  - "src/renderer/features/today/MorningPlan.tsx"
  - "src/renderer/features/cases/CasesPage.tsx"
  - "src/renderer/features/cases/CasesPanel.tsx"
  - "src/renderer/features/cases/doneFrom.ts"
  - "src/renderer/components/fields.tsx"
  - "tests/web/phone-*.test.ts"
  - "tests/mobile/phone-words.test.ts"
  - "tests/mobile/sync-show.test.ts"
  - "tests/e2e-mobile/screens-n3b.spec.ts"
  - "tests/e2e-mobile/steps-phone.spec.ts"
  - "tests/e2e-mobile/drawing.spec.ts"
  - "src/renderer/features/today/PhoneDayRow.tsx"
  - "src/renderer/components/phoneSlots.ts"
  - "src/renderer/lib/useDoubleTap.ts"
  - "tests/web/phone-focus.test.ts"
  - "tests/mobile/day-panels-phone.test.ts"
  - "src/mobile/density.ts"
  - "src/renderer/store/density.ts"
  - "src/mobile/app/phone.css"
  - "tests/mobile/density.test.ts"
  - "tests/web/phone-density.test.ts"
  - "tests/e2e-mobile/density.spec.ts"
---

# iPhone: ekrany po przeglądzie telefonu (TELN3, D839–D849, D862–D895; T4460–T4489, T4600–T4659, T4770–T4777; gęstość D898, D899 – T4930–T4939)

Dopełnienie `telefon.md` (poprawki po przeglądzie telefonu, TELN3): kto co robi i gdzie to leży. Każda zmiana ekranów tylko za `useCompact()` (PC bez zmian), chyba że wpis mówi inaczej.

## Linia synchronizacji, nagłówek „Dziś”, arkusze, szybki wpis, okna (grupy 1, 2, 4; D839–D849, D863, D866–D872, D884, D895)

- Linia synchronizacji i jej komunikat (D849, D839, P-23, P-22; T4468, T4469): `syncLine` (`PhoneSettings.tsx`) – krótki stan w linii (błąd: „Błąd synchronizacji.”, logowanie: „Zaloguj się ponownie do OneDrive.”,
  pliki odrzucone przez OneDrive – `sync.failed` – „· N plików nie przeszło – dotknij” kolorem ostrzeżenia, `failedFilesText`); `syncText` – pełny tekst (Więcej → Telefon, `phone-sync-text`, lista `phone-sync-failed`
  przy ≥ 2 plikach; przyczyna odrzucenia razem z czekającymi zmianami, T4489 – `waitingText`: „Zmiany czekające na telefonie: N.”, T4658). `SyncMessageBanner` (`phone-sync-message`) – pełny tekst błędu pod linią z „Spróbuj ponownie” (`syncNow`) i „×” (`syncDismissed` w `banners.ts`):
  zamknięty zostaje przez ponowienia (`syncing`), wraca przy innym tekście, po końcu błędu i po „Synchronizuj teraz” w ustawieniach (`reopenSyncMessage`); nie dubluje czerwonego komunikatu ekranów połączenia (`MessageBanner`).
  Wygasłe logowanie (D867, T4488): baner `authText(pending)` z jedynym „Zaloguj ponownie” (`signIn`) na każdym ekranie, bez „×”, do zalogowania – ustawienia tylko mówią; stoi przy `signInNeeded` (`auth` albo `expired` – odmowa przy szukaniu folderów, T4746). Ton ostrzeżenia linii tylko w spoczynku (T4640). Linia i `syncText` przy `expired` mówią logowanie jak przy „auth” (`signInShown`, poza „Synchronizacja…”; T4796).
  Brak połączenia (D868, T4644): linia paska `sync:onedrive` „Telefon nie łączy się teraz z OneDrive” z „×” (`syncLines(…, phone)`; `WidgetEngine phone` chowa do powrotu połączenia –
  `host.online` wraca dopiero po przebiegu, który dotarł do OneDrive: `syncing` → `idle`; ponowienie bez sieci i `idle` po ponownym logowaniu go nie przywracają, T4652; zmienia go tylko koniec przebiegu, T4820). Zegar komputera z przodu – „wyprzedza ten telefon … sprawdź czas w Windows na <komputer>” (T4770).
  Linia nie ma `shrink-0` – długi tekst zawija się (T4462). Testy: `tests/mobile/sync-line.test.ts`, `sync-failed-text.test.ts`, `sync-failed-pull.test.ts`, E2E `sync-line.spec.ts`.
- Nagłówek „Dziś” (D848, T4472): na telefonie `day-head` to jeden stały wiersz „[← powrót] ‹ data › [⌃] ⋯” (bez „Dziś” – do dziś wraca dotknięcie daty `DayTitle` i ponowne dotknięcie zakładki „Dziś”, D895, T4651); typ dnia, pobudka, „+ Blok” i notki (`day-head-notes`) to pierwszy wiersz przewijanej treści (`day-controls`
  w `day-scroll`). Wiersz, góra i dolne menu po D898/D900 – sekcja niżej. Szkic nowego bloku z „+ Blok” (D845, T4473): `BlockEditor newBlock.onAdd/onDiscard` – „Dodaj” i „Odrzuć”; zmiana pola tylko wpisuje do szkicu (`changeBlock(…, hold)` – bez pierwszego zapisu, pole zatwierdzone z tą samą wartością nie „rusza” szkicu),
  „×”, tło i ściągnięcie arkusza (`closePanel` → `leaveDraft`) odrzucają szkic nietknięty z „+ Blok” (`blockDraft.plus`, T4641; szkic z „Więcej” Tygodnia i miesiąca zapisują) i zapisują ruszony; w trakcie zapisu „Dodaj” oba przyciski wyłączone (T4642), także w trakcie pierwszego zapisu zaczętego wyjściem z panelu (`useFirstSaveRunning`, T4656). Arkusz menu (D846, T4474): `Sheet onClose` (`sheet.tsx` – uchwyt `useSheetDrag` wspólny z `BlockSheet`, chwyt kończy tylko jego palec – puszczenie i `pointercancel`, T4643, T4657; „×” `sheet-close`, wysokość ≤ 100 % − 44 pt − pasek stanu).
  Szybki wpis (D847, T4470): `QuickApp` za `CompactContext` – „Dodaj” (`quick-save`), `enterKeyHint="send"`, `PasteAnswer` („Dodaj N”, „Jeden tytuł”), tekst w `usePhoneTab.quickText` (przeżywa zamknięcie arkusza). Zgoda na powiadomienia (D842, T4471): `host.noticePermission`,
  `refreshNoticePermission`, `askNotices`; `PhoneSettings` – karta `phone-notify-card` z „Włącz powiadomienia” (D892, T4798) przy `prompt`, zdanie `phone-notify-denied` przy `denied` (przełącznik włączony). Bez klawiszy i myszy (D866, T4475): dialogi usunięcia i niezapisanej reguły, podpowiedzi pól, „Dotknij” zamiast „Kliknij”
  za `useCompact()`. Ostrzeżenie o nowszej wersji (D843, T4467): `newerVersionPeer` bez warunku obecności (zapomniane urządzenia pominięte). Testy: `tests/web/quick-phone.test.ts`, `sheet-menu-close.test.ts`, `phone-no-keys.test.ts`, `ux9-today.test.ts`, `tests/mobile/notice-card.test.ts`, E2E `tel4.spec.ts`, `tel6.spec.ts`.
- Rozmiar tekstu (D863, T4649, T4650): `src/mobile/textSize.ts` – 100/115/130 % przez viewport (`width` = ekran ÷ rozmiar, skala do ekranu; cały ekran i współrzędne dotyku jednym przeliczeniem), `rd.phone.textSize` tylko na telefonie,
  wczytany w `main.tsx` przed pierwszym ekranem – najwyżej `TEXT_SIZE_WAIT_MS` 500 ms, późny odczyt bez wyboru w międzyczasie ustawia go potem (T4792); pole `phone-text-size-pick` w ustawieniach. Fokus okien (D872, T4648): `Dialog typing` – na telefonie pierwsze pole tylko w oknach do wpisywania (nowa rutyna, wariant, podkategoria,
  „Zapisz jako rutynę”), inne – przycisk `data-autofocus` albo okno; `FieldFocusContext` wyłącza `TextField autoFocus` w nich. Tryb „Zaznacz” (D870, D871; T4646, T4647): `holdSelect` – przytrzymanie dokłada blok, menu całości;
  `leaveWindow()` (`phoneChrome.left`, woła powłoka przy wyjściu z okna do „Więcej”/„Telefonu”) – `usePickMode(scope, clear)` kończy tryb i czyści zaznaczenie; `start`/`stop` stałe między renderami (T4655 – menu bloku liczone raz, T1720).
  `PickBar` stoi nad dolnym menu (`bottom: var(--phone-nav-h)` – wysokość mierzy `BottomNav` w `Shell.tsx`, T4771), „Więcej” zawsze pod palcem. Nazwy urządzeń w pytaniach o konflikt (D884, T4485–T4487) – reguły `dane.md`;
  okno pytań na telefonie: przyciski nazwami stron („Zostaw: ten telefon” / „Przyjmij: PC-DOM”), tytuł „Zmiany do rozstrzygnięcia”, pasek bez „innego komputera” (T4654).
  Testy: `tests/mobile/text-size.test.ts`, `tests/web/dialog-focus.test.ts`, `tel6-touch.test.ts`, `tests/mobile/shell-nav.test.ts`, `host.test.ts`, E2E `tel4.spec.ts`, `tel6.spec.ts`, `sync-line.spec.ts`.

## Góra, wiersz daty i dolne menu bez pustych pasów (D898, D900; T4900–T4905)

- Sloty powłoki (T4900): `components/phoneSlots.ts` – `PhoneSlotsContext` (`sync`, `topToggle`), `PhoneSlot name`; `Shell` podaje stałe `SLOTS` wokół `App` (`BarSync`, `PhoneTopToggle` czytają `usePhone` same – zmiana synchronizacji nie renderuje okna). Bez powłoki (komputer, testy web) – pusto. Renderer nie importuje `src/mobile`.
- Pasek „Teraz” (`PhoneHead`, `phone-header`): jeden wiersz `py-1`, linia paska (`PhoneLine` `min-h-[30px]`) i `BarSync` (`phone-sync`, `syncShort` – „✓ 9:10”, „↑ 2”, „Bez sieci”, „↻ …”, „⚠︎ Błąd”/„Zaloguj”/„2 pliki”; `aria-label` = `syncLine`, ton `syncTone`, dotknięcie – `setPhoneTab('phone')`, `max-w-[40%] truncate`); rozwinięty pasek – stan w linii nad nim. `BarSync` tylko na karcie okna, `PhoneTop` (`phone-sync-away`, `SyncLine`) tylko na „Więcej”/„Telefon” – jeden `phone-sync` na ekranie. Bez `phone-top-grip` i `phone-top-away`: pod wycięciem sam `safe-area-inset-top`.
- Wiersz daty (`today/PhoneDayRow.tsx`, `day-head` 40 px, `[touch-action:manipulation]`): ‹ › „⋯” `PHONE_ROW_BUTTON` (32×32 bez ramek; „⋯” – `DayMenu` za `useCompact`), data 14,5 px bez `flex-1`, odstęp `day-head-gap` (`min-w-[24px] flex-1`), ikona i „⋯” co 12 px (pola 44 pt się stykają, T4901). Ikona `PhoneTopToggle` (`phone-top-hide` ⌃ / `phone-top-show` ⌄ z `phone-top-dot` – też gdy góra przewinięta, `phoneChrome.hidden && !barOpen`, D830; `syncDot` z `expired`, słowa `SYNC_DOT_WORDS` w nazwie; 32×32 `bg-panel border-line`, `data-dense`, pole 44 × 39 – wnętrze wiersza, insety od wnętrza ramki: 30 + 2 × 7 na 30 + 2 × 4,5; `aria-controls` zawsze – góra zostaje zamontowana; przeciągnięcie w stronę strzałki = dotknięcie).
- Dolne menu (`BottomNav`, `phone-nav-panel` 56 px: `border-t` + `phone-nav-grip` 7 px + `phone-nav` 48 px): kreska `phone-nav-hide` (28×4, pole = pas 88×7, nigdy nad miejscami menu, T4902; przeciągnięcie w dół, klawisz – fokus na `phone-nav-show`), przesunięcie menu palcem w dół – jak D883; ikony 20 px, podpisy 10 px, sześć równych miejsc (D951; „+” = „Dodaj”, bez koła); pod „Szukaj” menu zostaje (T5244). Schowane: `phone-nav-away` (sam `pb-safe`) i `phone-nav-show` – `fixed` okrągły 40 px, `right-3`, 8 px nad `safe-area-inset-bottom`, pole 44 (T4903); `PHONE_NAV_VAR` = `NAV_AWAY_HEIGHT` (`calc(safe + 56px)`) – `PickBar` nad nim. Poza „Dziś” pas kreski pusty.
- Tryb skupienia (D900, T4904): `lib/useDoubleTap.ts` (`tapStep`, `DOUBLE_TAP_MS` 300, `DOUBLE_TAP_SLOP_PX` 24, ruch > `TAP_MOVE_PX` 10 – nie dotknięcie; dotknięcie przycisku/pola w wierszu zrywa parę) na `day-head` → `togglePhoneFocus` (`dayPanels.ts`: `focusToggled` – oba widoczne → oba precz, inaczej oba z powrotem; pule bez zmian; pokazana góra zeruje `phoneChrome.hidden`).
- Testy: `tests/mobile/day-panels-phone.test.ts`, `tests/web/phone-focus.test.ts`, `day-panels.test.ts`, `day-title-today.test.ts`, `phone-bar.test.ts`, E2E `day-panels.spec.ts` (Chromium i WebKit), `sync-line.spec.ts`, `tel4.spec.ts`.

## Cofanie, odmiana, kroki, Tydzień, Kalendarz, Sprawy, plan poranny, klawiatura (grupa 3; D862, D864, D865, D873–D882, D886–D888, D893, D894)

- **Cofanie (D862, T4600):** „⋯” dnia (`DayMenu`) ma na telefonie pierwszą pozycję „Cofnij ostatnią zmianę” (`day-undo-last` → `undoLast()`, stos N23 –
  `cofanie.md`), wyłączoną przy pustym stosie; dymek „Cofnij” stoi 20 s (`UNDO_PHONE_MS`, `toast()` czyta `html[data-phone]`).
- **Odmiana (D873, T4601):** zmiany do wysłania – tylko przez `mobile/changeText.ts` („1 zmiana”, „2 zmiany”, „5 zmian”, z czasownikiem) albo jedną formą bez odmiany
  (`waitingText` – „Zmiany czekające na telefonie: N.” w spoczynku i w `authText`, T4658); nowy tekst z liczbą – `countLabel`/`plural`.
- **Nazwa ekranu (D876, T4602):** „Telefon i synchronizacja” (`phone-more-phone`) – tak samo w komunikatach odsyłających („Więcej → Telefon i synchronizacja”) i w `docs/iphone.md`; „Wyloguj” uzbrojone ma „Anuluj”.
- **Krok (D865, D887, T4603, T4615):** nazwa na całą szerokość, czas / ↑ ↓ / „×” w `step-tools` tylko przy kroku dotkniętym (`touched` z `focus` i `click`, nigdy z `pointerdown`);
  bez dotknięcia krok z czasem ma pod nazwą mały czas (`step-time-hint`); ↑/↓ nie oddają fokusu nazwie (klawiatura nie wyskakuje).
- **Agenda i Tydzień (D874, D875, T4604, T4605):** nazwa bloku bez ucinania, podkategoria pod nią; cele w trzech kolumnach jednej linii; legenda energii pod „?”; „Skopiuj tydzień do…” w „⋯” (`week-menu`).
- **Kalendarz (D864, D893, T4606, T4612, T4617, T4624):** komórka = numer, kolor typu, kropki (6 pt) w pełnym kolorze kategorii (`b.edge`, nie tło paska), przy > 3 pozycjach małe „+N”;
  dotknięcie dnia – lista `DayPeek` pod siatką z „Otwórz dzień”; wsuwa ją w widok `CalendarPage` przy każdym dotknięciu (`peekTap`), nie przy powrocie po „Zaznacz dni”; w „Zaznacz dni” dotknięcie zaznacza.
- **Sprawy (D877, D878, D886, T4607, T4616, T4619, T4620):** słowa sprawy to przycisk (`case-title-text`) – dotknięcie rozwija; tytuł jest polem dopiero w rozwiniętej; pole „zrobione” (`case-done-check`, w „Dzień” `case-chip-done`);
  odznaczenie w „Zrobione” – na listę, z której sprawa przyszła (pamięć telefonu `doneFrom.ts`, rekord jej nie trzyma); bez pamięci – „Dziś”. Każda droga telefonu do i z „Zrobione” (pole, „Zrobione”, menu, ruch po pytaniu
  o niezapisane powtarzanie, rytuał) idzie przez `noteCaseMove`: do – zapamiętuje listę z chwilą, z – puszcza; `doneFromOf(id, doneAt)` – pamięć tylko tego „zrobione” (±10 min, inaczej „Dziś”).
- **Plan poranny (D879, D888, T4608, T4618, T4621–T4623):** karta startuje zwinięta, „Plan poranny · do zrobienia ▸”, chyba że czeka check-in albo pytanie planu (`PlanAsksProbe`; po zatwierdzeniu planu przez Ciebie pytanie planu już nie) – wtedy sama się rozwija
  (także gdy pytanie przyjdzie później), nigdy wbrew zwinięciu ręką; rozwinięta przez check-in – jego krok przed „Stroną B” i „Celami”; stan jest jednego dnia (`MorningCard` z `key` = data), nie pamiętany.
  Pytania planu i wczorajszy dzień czyta raz `PlanAsksProbe` i podaje krokowi planu (`Plan asks`); komputer – `OwnPlan` czyta je sam, gdy karta otwarta.
- **Klawiatura (D880, D894, T4609, T4614):** `inputMode="numeric"` (`useNumberPad`) dla godzin i długości (`TimeField`, `DurationField`, `EndField`, czas kroku, `SettingNumber` `time`/`duration`); liczby całkowite i tekst – po odbiorze na iPhonie.
  Podpowiedzi cyframi („np. 705”, „np. 90”, `usePadHint`) i pod polem podgląd „= 7:05” / „= 1 h 30 min” (`readAs` – tylko telefon, pływający, bez przesuwania układu).
- **Linia synchronizacji (D881, T4610):** „Synchronizacja…” po 1 s (`SyncShow` między harmonogramem a `usePhone.sync`); „Synchronizuj teraz” i zmiana folderu – od razu (`phone.syncNow` → `demand`/`release`, żądania liczone – trwają do końca ostatniego, bez migania); `SyncScheduler.status` nietknięty. Stan spoza przebiegów (`authLost`, `authBack`, błąd wczytania stanu) – `note`, wczytany stan – `feed` (T4797, T4808).
- **Rysunek (D882, T4611):** wiersz liter pasów energii z pełnym tłem; pusta historia z marginesem.
- Testy: `tests/web/phone-*.test.ts`, `tests/mobile/phone-words.test.ts`, `sync-show.test.ts`, E2E `screens-n3b`, `steps-phone`, `drawing` (Chromium i WebKit).

## Gęstość (D898, D899; T4930–T4939)

- Ustawienie „Gęstość” (Więcej → Telefon i synchronizacja, `phone-density-pick`): „Gęsta” (domyślna) / „Zwykła” = wymiary 1.48.0. `src/mobile/density.ts` (jak `textSize.ts`: `rd.phone.density`, `loadDensity` w `main.tsx` przed pierwszym ekranem,
  `DENSITY_WAIT_MS` 500 ms) ustawia `html[data-density]` (reguły CSS) i `useDensity` (`renderer/store/density.ts`: startuje „normal” – komputer i testy ekranów bez zmian; `useDense()` = „Gęsta” **i** `CompactContext`, więc komputer nigdy nie jest gęsty). T4930.
- Skala osi: `usePpm()` – 44/60 px na minutę w „Gęstej”, 1,1 gdzie indziej (`Timeline` – kafelki, przeciąganie, upuszczanie z zewnątrz przez `data-ppm`, `axisOpening`, `PlanAxis`, `EnergyLanes`); `draggedStart/End/TopStart` biorą `ppm` ostatnim
  argumentem (domyślnie `PPM`). Kafelek „Gęsta”: margines 3 × 8 px (jednowierszowy 2 × 8), nazwa 12 px, niski = < 35 px (zwykle 34; dwie linie z marginesem mieszczą się od 35 px). Strefa brzegu dotyku do rozciągania: 16 px w „Gęstej” (`TOUCH_EDGE_DENSE_PX`, D902 – blok od ~45 min), 24 px (`TOUCH_EDGE_PX`) w „Zwykłej”; `touchEdgeAt(offset, height, has, zone)`; kafelek niższy niż 2 × strefa nie ma brzegów – długość w arkuszu. T4931, T4936, T4940.
- Pas pul: `LANES_DENSE` 34 px (4 × 6 + 5 × 2), `useLaneDims()`; liczby przy „teraz” w wąskich pasach (`nowChipBox`: na zmianę nad linią i pod nią, 14 px, w obrębie kolumny); `TodayPage` – `endPx` pasa dnia z `useLaneDims().width`. Uchwyt pul: strefa 44 px od lewej
  krawędzi pasa wychodzi 12 px w prawy margines strony (16 px, nic tam nie ma), nie na oś. T4934.
- „Dziś” w „Gęstej”: typ dnia, pobudka, notki (`day-head-notes` – zawijają się same, puste znikają `empty:hidden`) i „+ Blok” w jednym wierszu; „+ Blok” w `ml-auto` (przy prawej krawędzi także przy pustych notkach); budżet z „Potwierdź (N)” (krótko, pełne słowa w `aria-label`, `confirmPastShort`) i „?” w drugim; odstępy `gap-2 pt-2.5`
  (boki zostają 16 px – od nich liczy się zakładka pul, T4499). T4935.
- Przyciski i pola (`phone.css`, tylko `html[data-density='dense']`): przycisk 30 px (min. szerokość 32), pole 34 px (tekst 16 px); pole dotyku przycisku ≥ 44 × 44 pt przez `::after` z `inset: min(0px, calc((100% - 44px) / 2))` – sięga do 44 px, nie dalej
  (stały `-6px` poszerzał stronę przy prawej krawędzi). Przyciski `role='radio'` (`Segmented`: pudełko grupy ucina pole dotyku): 44 px, bez `::after` (T4941). Sąsiednie przyciski (`ConfirmPast` `gap-2`, `day-controls` `gap-y-3.5`): odstęp ≥ zasięg (6–7 px), by `::after` późniejszego nie zabierał dotyku (T4942). Bez zmiany (zostają 44 px): okna i arkusze (`role='dialog'`), menu, dymki, dolne menu, przyciski `w-full` (wiersze list), pole wyboru.
  Pole (`input`, `select`) nie ma pseudoelementu – obszar to ono samo (34 px). Przycisk w `overflow: hidden` ma obszar ucięty – `data-dense` albo miejsce. T4932, T4933.
- „Zwykła” (D899, T4937, T4943): wymiary 1.48.0 regułami po `data-testid` na końcu `phone.css` (mierzy je `density.spec.ts` – po zmianie klas powłoki sprawdź): `phone-header` padding 6 px, `day-head` ≥ 52 px, ikona góry (`data-dense`) 44 × 44 z polem = pudełko (`inset: -1px` spanu), `phone-nav` ≥ 52 px, ikony 22, podpisy 11. Uchwyty (kreska menu, przycisk schowanego menu) – D898 w obu.
- Wiersz daty „Gęstej” (D904, T4944): ‹ › „⋯” data – 44 px na boki, w pionie do 39 px wiersza (`inset-block` `!important`); ‹ › `z-index: 1` w `isolation` wiersza; „← Tydzień” `mr-1.5`. Pasek „Teraz” 40 px + linia (41), pole jego przycisków 40 px (T4945). `truncate` na przycisku ucina jego `::after` – tnie `span` w środku.
- Testy: `tests/mobile/density.test.ts`, `tests/web/phone-density.test.ts`, `axis-opening`, `confirm-past`, E2E `density.spec.ts` (`touch.ts`; góra, wiersz daty, menu w obu gęstościach); `tel6` liczy oś 44/60 (T4938).
