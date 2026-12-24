---
paths:
  - "src/renderer/app/PhoneNow.tsx"
  - "src/renderer/app/PhoneParallel.tsx"
  - "src/renderer/store/phoneChrome.ts"
  - "src/renderer/widget/barRules.ts"
  - "src/renderer/widget/Bar.tsx"
  - "src/renderer/widget/phoneLine.ts"
  - "src/renderer/components/sheet.tsx"
  - "src/main/widget.ts"
  - "tests/web/phone-now*.test.ts"
  - "tests/fs/phone-now.test.ts"
  - "tests/e2e-mobile/arkusz-teraz.spec.ts"
---

# Arkusz „Teraz” na telefonie (D1127, T6810–T6829)

Spec „Telefon: arkusz „Teraz””; D827, D1126. Komputer bez zmian: pasek dalej rozwija się w miejscu (`unfold`), wszystko tu za `fold` / `phone === true`.

- **Droga**: linia (`bar-phone-open`) → `fold.open()` → `openNow` (`store/phoneChrome.ts`, `now: { steps } | null`) → `PhoneNow` w `PhoneHead`, poza `OnView` i gestem góry. „Kroki ▸” – `openNow(<linia>)`. Zamyka go: wybór, tło, uchwyt, „×”, Esc,
  inny ekran / dzień, każde `onNavigate` (powiadomienie – też na ten sam ekran), inna zakładka (`leaveWindow`), szybki wpis (`openQuick`), brak widoku. Nowy arkusz otwierany spoza okna też musi wołać `closeNow` – naraz stoi jeden.
- **Jedna reguła przycisków** (T6811): które stoją – `barRules(view, wait, lines, asked)`; słowa i części – z `Bar.tsx` (`Line`, `RequestPeople`, `SignalRow`, `AssessPools`, `CostUnfold`, `VariantsPanel`, `RoutineUnfold`, `QuickField`, `AutosList`, `BehindRow`…).
  Nowy przycisk paska: warunek w `barRules`, część w `Bar.tsx`, miejsce w `Buttons` arkusza. Pilnuje `tests/web/phone-now-parity.test.ts`: każde kliknięcie pełnego paska w 19 stanach da się wysłać z linii, wiersza albo arkusza.
- **`InSheet`** (`BarInSheet act`): w arkuszu części biorą `act`, który czeka na wynik, i wygląd `SHEET_LOOK` (44 px, słowa się zawijają, nic nie ucięte – także `.truncate`). `useAct()` zamiast `window.rd.widgetAction` w każdej części wspólnej.
- **Kiedy się zamyka** (T6813): `act` → `WidgetActResult`: `ok: false` – powód w stopce (`phone-now-failed`), arkusz zostaje; `waits` (koszt czeka na „Potwierdź”) – krok `pending`; `staysOpen` (±1 kosztu, ±15, wersja rutyny, ptaszek kroku, „Anuluj”,
  otwarcie wariantów) – zostaje. Telefon dostaje je z `WidgetEngine.sheetHears` – też odmowy, które mówi tylko notka paska. Drugi klik dwukliku (0,5 s, pominięty) słyszy odmowę pierwszego, nigdy starszą notkę innego przycisku (`lastClick.noted`). Nowa akcja: jeśli nie kończy wyboru – dopisz do `STEPPING` / `staysOpen`.
  „Anuluj” zamyka tylko, gdy wynik w wierszu jest inny niż przed kliknięciem, którego koszt czeka (T6818, `resultBefore`). Warianty zamówione, a jeszcze nie na widoku (`variantsAsked`), zamknięcie arkusza też składa (T6820).
- **Wynik w wierszu** (T6814): każda akcja arkusza zostawia na telefonie linię z „Cofnij” (`said` w `actNow`; `phone`) – pauza, start, wznowienie, „Na pierwszy plan”, prośba i jej koniec, „wypite”, wybrany wariant, wklejona lista. Na komputerze te linie nie powstają.
  „Odcinam się” (T6829): linia kliknięcia zrobionego w jego trakcie (`ClickUndo.hidden`, tylko telefon: prośba, „Koniec”) i `quick:` stoją też przy `view.hidden`; sprzed niego – nie, a po „Wracam” linii z jego środka nie ma (`disconnect.end` – „Cofnij” byłoby odmową). „Odcinam się” i „Wracam” nie mają linii.
- **Nigdy inny blok** (T6815): akcje niosą blok z ekranu (`next|pause|park|finished` id, `extend` `<min>|<blok>`, `start` `buttons.startBlock`, `requestEnd` id prośby) i silnik odmawia, gdy z przodu stoi inny. Po zmianie przycisków pod palcem (`what`)
  treść przez `ROW_GUARD_MS` nie bierze dotknięć (`data-held`); „Enter” pola „Do Skrzynki” tak. Test po zmianie kroku czeka 400 ms, E2E – na brak `data-held`.
- **Dwuklik** (T6816): `TapShield` – 64 px w miejscu ostatniego dotknięcia przez `ROW_GUARD_MS` po otwarciu i zamknięciu; reszta ekranu odpowiada od razu.
- Linia, którą trzyma już wiersz pod linią, w arkuszu się nie powtarza – ale raz pokazana w otwartym arkuszu zostaje, póki jest w widoku (T6827, `kept`): krok „Skończył się o …” nie znika, gdy wiersz przejmie pytanie; „Dalej?” – jej „Dalej” i „Przedłuż” to duże przyciski, obok pytania reszta odpowiedzi.
- **Pole** (T6828): tekst i „prośba” – `usePhoneChrome.quickText` / `quickAsRequest` (tylko pamięć), przeżywają zamknięcie arkusza (D847); czyści je dopiero udany zapis tego tekstu (`nowFieldSaved`, też po zamknięciu arkusza), nie `QuickField`. Test, który pisze w polu, zeruje je w `beforeEach`.
- **Miejsce** (T6824): `Sheet top` – dół `phone-header` zmierzony przy otwarciu: linia i wiersz pod nią zostają na widoku; najmniej `SHEET_ROOM` (22 rem) dla arkusza (klawiatura). Nie mierz w trakcie – wiersz, który przyszedł, przesunąłby przyciski pod palcem.
- **„wypite”** (T6826): `water.drink` jest odwracalne (`clickUndoEvents`), `lastDrink` pomija cofnięte. Wynik silnika dla dni bez tego „Cofnij” bez zmian – bez nowego `RULES_VERSION`.
