---
paths:
  - "src/shared/engineView.ts"
  - "src/shared/widget.ts"
  - "src/shared/engine/modes.ts"
  - "src/shared/engine/care.ts"
  - "src/main/widget.ts"
  - "src/main/windows/**"
  - "src/renderer/widget/**"
  - "tests/unit/engine/widget-view.test.ts"
  - "tests/fs/widget.test.ts"
  - "tests/web/bar-cost.test.ts"
  - "tests/web/bar-*.test.ts"
  - "tests/e2e/bar-menu.spec.ts"
---

# Pasek: wiersz, róg, „⋯”, podpowiedzi, pauza (wydzielone z `widget.md`)

Źródło prawdy: specyfikacja „Widget” (Grep `Wiersz bloku pracy (D564 P17`); D564 P12–P20, D559, D560, D673, paczka D przeglądu intuicyjności
(1.58.0): D960, D961, D982–D985, D987, D988 – T5360–T5376; D1070 (T6130), D1072 (T6140, T6141). Reszta paska – `widget.md`, pułapki – `widget-pulapki.md`.

- Dwuklik w przycisk (C8): `BarButton` pomija drugie kliknięcie dwukliku – w oknie i panelu `detail > 1` (klawisz daje 0), na pasku pulpitu
  puszczenia `secondRelease` z ostatniego (`ButtonClicks` – kontekst jednego `Bar`: ostatni przycisk i puszczenie); `repeat` – krok ±5 min liczy szybkie
  kliknięcie tylko po kliknięciu w siebie (dwuklik w „Skończył się o…” nie trafia w −5, które stanęło w jego miejscu). Przyciski
  nagłówka i stopki panelu (`PanelButton`) – to samo `detail`.
- Pasek pulpitu „↗” i „×” (D564 P12, D559, T1975, D982): `BarCorner` (`bar-corner`) w pasie 24 px – u góry `bar-open-main` (`showMain` na puszczenie),
  pod nim „×” (`bar-close`), oba 24 × 24 px (`CORNER_BUTTON` `h-6 w-6`); `BAR_BASE_WIDTH` 504, treść `pr-8` → `barClose('x'|'quit')`,
  `barCloseOf` tylko od nadawcy `bar`; `barClosed` w `barWanted` do pokazania albo restartu.
  Dwuklik ikony → `openMainFromIcon`; dwuklik w panelu – `doubleOpensMain` (bez warunku `data-busy` i rozwinięcia).
- Pasek schowany „×” (D564 P16, UX11): `WidgetView.barClosed` = schowany i włączony (`widgetView`; wyłączony – false). Pokazują go: „Pasek pulpitu” w menu
  ikony (`trayMenuItems`: zawsze, `type: 'checkbox'`, ptaszek = `barChosen`, klik → `barWant(…, barState(), 'z menu ikony')`; bez zmiany log „już …” tylko przy pasku na ekranie), stopka panelu, linia `bar-closed`
  „Pasek pulpitu schowany · Pokaż pasek” (`BarNote` w `Bar`, tylko `mode === 'panel'`, także przy ukrytym widgecie – wtedy „Pokaż po „Wracam”” (`SHOW_BAR_AFTER_BACK_TEXT`); `showBar`), Ustawienia (`settings/BarSwitch.tsx`:
  przełącznik `barSwitchOf` – „schowany” niezaznaczony, `Toggle once` – dwuklik działa raz; linia `settings-bar-closed`; oba `setPrefs({ desktopBar: true })` przez
  `CH.setPrefs` = `by: 'settings'`), wybór miejsca w makiecie (`CH.placeBar`) i rogu w kreatorze (`barAction('corner')`) – `showClosedAt` po zapisie miejsca, tylko włączony – i `barBackWithMain`. Które zapisy zdejmują
  „×” – `unclosesBar`: wyłączony → włączony zawsze, już włączony tylko `settings` (kreator `setPrefs(w.prefs)` nie).
  `barNote` (pomocnik, nieudane położenie) i linia „schowany” nigdy razem – notka tylko bez „×”.
- Dwuklik paska pulpitu (D560, T1976): `barDouble.ts` – dwa puszczenia (nie `dblclick`: wciśnięcie często nie dochodzi, T1500) ≤ 500 ms i ≤ 4 px na `freeSpot` → `showMain`. Powrót paska: `barBackWithMain` przy `minimize`/`hide` okna głównego, pref `barBackWithMain` (domyślnie true).
- Wiersz przycisków (UX12, D564 P17–P20, D960): `bar-buttons` – „Dalej: <nazwa>” (`buttons.nextName`, `nextLabel`; też odpowiedź „Dalej?”), Pauza,
  Zaparkuj (D1040: `buttons.park` – reguła „Pauzy”, `bar-park` → `act('park')`, reguły `zaparkowane.md`), „Przedłuż +15” (`EXTEND_LABEL`, niżej), „Skończyłem: <nazwa>”, „+ Do Skrzynki”, „⋯” – bez „Koniec pracy” (`rowWorkEnd` tylko w nocy, bez „⋯”); sygnały, Odcinam się, „Prośba ▸”, „Ocena puli ▸” – `bar-more-actions` w „⋯” (noc: „Prośba ▸” i „Koniec pracy” w wierszu); przy
  „Dalej?” wiersz bez jego odpowiedzi (C5); `BarButton fit` – nazwa się tnie (jeden wiersz przy 100 %; z dwiema nazwami `fit="wrap"` – może być druga linia, D673); koszt z „Anuluj” (`cancelPending`);
  linia `clickUndo:<rodzaj>:<n>` „<akcja> · Cofnij” – pierwsza, `CLICK_UNDO_MS` 10 s; znika po udanym albo `clickGone` (`undoClick` – `timer.md`).
- „⋯” (D960, D984, T5362, T5365): `bar-more-actions` – na samej górze (D1070, T6130; przy `view.signals`) rząd `bar-signals`: szare `SIGNAL_LABEL`
  „Sygnał:” i `bar-signal-<id>` → `act('signal', id)` + `setUnfold(null)` (zwija „⋯”; linia „Sygnał: … · Cofnij · Mniej pytań” – `clickUndo`, D1098); pod nim kolumna
  „Odcinam się” + szara linia `bar-cut-off-hint` (`cutOffHint(nazwa)` – część o pauzie
  przy `buttons.pause && block`), pod nimi „Prośba ▸”, `bar-group-assess` „Ocena puli ▸” (`ASSESS_GROUP_TEXT`; rozwinięcie `bar-assess` – tylko
  `bar-assess-<pula>-<−10|0|10>` → `act('relative')` i zwija), „Koszt ▸”; dalej bloki w tle, ostatni wiersz: `bar-end-work` „Kończę pracę na dziś”
  (`END_WORK_TODAY_TEXT`, `moreWorkEnd`; akcja `endWork`; zwinięta linia telefonu – te same słowa, D987), „Mniej pytań” / „Jest lepiej”, „Przestaw plan”. „Wypite”
  jedną drogą (D987, T5372, T5376): kropla wiersza `bar-drop` przy `view.drop`, inaczej `bar-water` ostatni w ostatnim wierszu „⋯” – miejsce stoi
  niewidoczne przy kropli (nic się nie przesuwa), tylko przy `view.waterOn`. Telefon: `PhoneMain.whole` – stałe słowa bez `fit` (T5374).
  Rozwinięcie z „⋯” (`outOfMore`: `request`, `assess`, `cost`) ma na górze `bar-more-back` „‹ Wstecz” → `setUnfold('more')`; „⋯” wciśnięte (`fromMore`).
- „Przedłuż +15” od razu (D1100, T6362–T6366): wiersz `bar-extend`, odpowiedź „Dalej?” `bar-q-extend`, `bar-bg-extend-<id>` i linie z `extend` wysyłają 15 min bez
  rozwijania długości; słowa i długości – `EXTEND_*`, `extendLabel`, `extendedLineText` (`shared/widget.ts`). `extending` (zapis) → `extendedLine` – linia `clickUndo:extend:<n>`
  „Przedłużono do HH:MM · +15 · +30 · Cofnij” (koniec z `timerNow` przy każdym odświeżeniu, blok w tle z nazwą); `add15` / `add30` (`extendMore`) i kolejne
  „Przedłuż +15” tego bloku dokładają `ids` do tej samej linii (10 s od nowa) – jedno „Cofnij” cofa wszystkie (`CLICK_KINDS` z `block.extend` i `undo` z `reason: 'extend'`).
  Za granicą (`confirm`) – `wait` z „Potwierdź · Anuluj” i ±15 jak dotąd (D86, T289), po nim ta sama linia; „Cofnij” linii zdejmuje też czekający koszt tego bloku.
  Od teraz (T6369, T6370): każde kliknięcie paska wysyła `fromNow` – `timer.ts` `extendBy` (planowany koniec minął: od teraz do siatki 5 min, nigdy mniej niż N);
  `confirm.add` – minuty z pierwszego kliknięcia, które pisze drugie (`secondClick`). `resize` i silnik bez `fromNow` – od planowanego końca, jak dotąd.
  Linia nie mija w trakcie zapisu (`adding`, `undoing`; T6371), a nowy koszt tego samego przedłużenia ją odnawia (`setPending`, T6372).
- „Mniej pytań” po sygnale (D1098, T6360, T6361): `clickUndo:signal:<n>` ma akcję `fewer`, gdy `offerFewer` (sygnał albo pula „gorzej”) i `view.fewer === false`;
  `actNow` zamienia ją na akcję `fewer` (też ze starszej linii) – dalej jak przycisk „⋯”. Osobnej propozycji „Włączyć mniej pytań?” (`fewerOffer:`) nie ma.
- „Mniej pytań” · „Cofnij” (D984, T5364, T5368): kliknięcie ocenia świeży widok (`refreshed()` – tryb już taki albo inny dzień: nic, bez linii);
  `actNow` – `toggled` → `ClickUndo` `fewer`/`better`, tekst `FEWER_LINE_TEXT`; „Cofnij” = `undoToggle` (kliknięcie
  odwrotne po świeżym odświeżeniu, tylko gdy dzień i `view.fewer` jak po kliknięciu; inaczej `CLICK_UNDO_TEXT.later`). Testy `tests/fs/widget.test.ts`.
- Podpowiedzi (D982, T5360, T5361): `BarHintSet` (stan w `Bar`) + `useHint(tekst)` – „↗” `OPEN_MAIN_TEXT`, „×” `BAR_HINT.close`, ⠿ `BAR_HINT.drag`
  (każdy początek przeciągania chowa – też ruchem, T1500 – a trzymany uchwyt jej nie pokazuje, T5370), „⋯” `BarButton hint={BAR_HINT.more}`; linia `bar-hint` absolutnie nad pierwszą linią (`BarView` – `hintLine`, bez zmiany wysokości),
  czyszczona przy `blur` / `visibilitychange`. Nigdy `title` (D229, check-code). Uchwyt `bar-drag` zawsze widoczny (`text-muted`, bez `opacity`).
  Testy `tests/web/bar-hints.test.ts`, `bar-row.test.ts`.
- Pauza w nagłówku (D983, T5363): `WidgetView.paused` (`engineView`) → `pausedHead` „Pauza: <nazwa> · 12 min” zamiast „Bez bloku” (`BarView`, `PhoneLine`);
  `since` null (bieg nie skończony) – bez minut (T5371); `resumeShown` – linia `paused:<blok>` pod wierszem, wtedy wiersz bez „Wznów: <nazwa>”; w „⋯” ta linia bez „Wznów” (`inMore`, T5373 – wiersz stoi). Testy `tests/web/bar-pause.test.ts`, `widget-view.test.ts`.
- E2E: `tests/e2e/bar-menu.spec.ts` (wiersz bez „Koniec pracy”, „⋯”, „+ Do Skrzynki”, podpowiedź „×”, pauza); kolejność okien – `bar-windows.spec.ts` (CI Windows).
- „Mniej pytań” (D1072, T6140, T6141): `engineView` czyta `modes.fewer` (log dnia) – bez `break:` (`workRunStart` nie liczony), `solitude:`
  (`contactEnded` nie liczony) i `felt:` (`feltLines(i, fewer)`; przywrócone „Zmień” / „Oceń jednak” stoją); „Dalej?” raz – `nextText(q, fewer)`:
  przy `next2` tekst „Dalej?” zamiast „Dalej? (drugi raz)”, id linii zostaje `next2:…` (odpowiedź `folder.answer` szuka bieżącego pytania);
  koniec bez odpowiedzi i jego czas bez zmian (silnik `questionsOf`/`takeTwoQuestions` nietknięty, bez nowego `RULES_VERSION`). Testy
  `widget-view.test.ts` („D1072”), `felt-bar.test.ts`.
