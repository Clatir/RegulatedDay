---
paths:
  - "src/shared/engine/templatePermanent.ts"
  - "src/shared/engine/templateCost.ts"
  - "src/shared/model/plan.ts"
  - "src/renderer/features/plan/permanent.ts"
  - "src/renderer/features/plan/PermanentButtons.tsx"
  - "src/renderer/features/plan/templateCost.ts"
  - "src/renderer/features/templates/TemplatesPage.tsx"
  - "tests/unit/engine/template-permanent.test.ts"
  - "tests/unit/engine/template-permanent-dated.test.ts"
  - "tests/fs/template-permanent.test.ts"
  - "tests/web/template-permanent.test.ts"
  - "tests/e2e/template-permanent.spec.ts"
  - "tests/e2e-mobile/template-permanent-phone.spec.ts"
---

# „Na stałe w szablonie”: godzina, nowy i odwołany blok (D1119, T6625–T6636, T6656–T6664)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „„Na stałe w szablonie”: godzina, nowy i odwołany blok”. Koszt i długość – `koszt-zrodlo.md` (D640, D649).

## Pola z datą w wersji szablonu (`model/plan.ts`)
- `placeFrom { steps: [{ until, place }], after }` – miejsce (`BlockPlace`: godzina, `anchor`, `alongside`, `besideMin`) dni przed `until`; `since` – pierwszy dzień bloku dołożonego
  do wersji; `until` – pierwszy dzień bez bloku. Tylko w szablonach (`planBlockFrom` z origin `template`), w tej samej wersji – nigdy nowa wersja (jak `costsFrom`, `durationFrom`).
- **Kto czyta wersję dla dnia, bierze `templateBlockFor(b, data)` / `templateBlocksOn(v, data)`** (koszt, długość i miejsce daty, bez pól z datą; blok, którego dzień nie ma – brak) albo pyta
  `templateBlockIn(b, data)`. `v.blocks` wprost – tylko edycja szablonu. Nowe miejsce, które liczy bloki wersji (kalibracja, indeks źródeł, załączniki, wyszukiwarka), też musi pytać o datę.
  Sesje wersji tak samo: `sessionEntries(v, data)` (T6662); bez daty – sesje któregokolwiek dnia wersji (id zajęte, giełdy). Pytanie o okres („Zmieni N bloków”, „Przelicz koszty ×N”) liczy blok
  tylko, gdy ma dzień w tym okresie (`countScope`, `costScale.has`, T6661).
- `versionCopy` gubi bloki z `until` ≤ początku i kroki, które się skończyły (`blockFromDate`). `after` inne niż miejsce bloku = podział martwy (zmiana starszą wersją) – `withoutDeadSplits`,
  nie czytany, przy zapisie znika. Godzina zmieniona w „Szablonach” (panel, oś, grupa) – `patchedPlace` / `withOwnTemplatePlace`: jedna na całą wersję. Kopie bloku (`asCopy`) – bez pól z datą,
  kopia szablonu – z id kopii (`copiedPlaces`).
- `RULES_VERSION` 33: starsza wersja pól nie zna i założyłaby dzień z odwołanym blokiem albo o innej godzinie – ustępuje prowadzenia (T6625).

## Reguły (`engine/templatePermanent.ts`)
- `judgePermanent` – jedna odpowiedź panelu i menu: `hour` (blok szablonu, `moved` z `movedOfTemplate` – plik dnia stawia go gdzie indziej niż migawka z pobudką dnia), `add` (Twój blok, też blok
  szablonu już z niego odwołany), `cancel`, albo `why`; `source` – blok z własnym źródłem (seria, sesja, wykład, zjazd): panel pokazuje zdanie, inne powody tylko menu.
- Od kiedy: godzina – dzień bloku (nigdy przed dziś), nowy – dzień po swoim (D616: ten dzień już go ma), odwołany – dzień bloku, a dziś zaczęty / miniony – od jutra (`cancelledFrom`).
- Godzina idzie do szablonu bez przesunięcia pobudki (`unshiftedStart`, pierwszy stały wersji – jak D617). Późniejsza wersja: tylko tam, gdzie blok stoi jak dotąd (`laterField`).
- Bloki „po” i reszta grupy, które w dniu za blokiem nie poszły, zostają z godziną (`released`, D708 p. 3) – liczba w dymku (`stayedWords`, każdy blok raz, ze wszystkich wersji i dni).
  O tym, co dzień zostawił, mówi tylko wersja dnia; blok, którego dzień nie ma (odwołany, przeniesiony, z późniejszej wersji), idzie w szablonie dalej za przesuniętym (T6634).
- **Każdą zmianę oceniaj w każdym odcinku wersji, nie tylko w dniu zmiany** (`stretchesOf`: cięcia na `since`, `until`, krokach miejsca i długości; `linkedOn` – bloki odcinka z kotwicami jak w `dayPlan`,
  `dropLost`). Blok idący za odwołanym dopiero od daty dostaje godzinę od tej daty (T6656); godzina zapisana komuś od daty zostaje – zmieniają się tylko odcinki, w których szedł za ruszonym albo
  stał obok (`placedIn`, T6657); „po bloku” / „obok”, które w odcinku zamknęłoby koło albo wskazało blok, którego nie ma – godzina (`placerFor`, `waitsFor`, T6658).
- Dzień następny z własnym plikiem to osobny odcinek (`LaterDays`, T6664): gdy jego blok („Kawa” dalej po „Spacerze”) nie da się pogodzić z zapisanym „po Kawie” albo „Kawy” ten dzień nie ma, szablon ma na
  ten jeden dzień godzinę (krok na dobę). Zapis godziny czyta pliki tylko, gdy blok jest „po” albo „obok” lub zostawia inne (`movesOthers`); nieczytelny – nic nie zapisane.
- **W dniu z własnym plikiem nie rusza się nic, czego ten plik nie trzyma** (`releasedOn`, T6664): dzień ma własną kopię ruszonego bloku – zostaje cały (godzina: kotwice do niego bez zmian, też w samym
  dniu zapisu; odwołany: jego plik przejmuje bloki szablonu, które za nim idą – `dayWithOwn`). Inaczej każdy zostaje tam, gdzie stał tego dnia; reszta grupy nigdy „obok” bloku z pliku, chyba że odwołanie
  daje mu godzinę tą samą regułą w pliku (`dayWithout`) – pierwszy w grupie wybierany w kolejności planu dnia (`withDayFile` sortuje jak `createDay`), nie wersji.
- „Ma już tę godzinę” (przycisk znika) mówi tylko dzień zmiany; późniejszy krok tego bloku zostaje, dopóki dzień zmiany się nie różni.
- Blok, który odchodzi z dnia, nie może zostawić kotwicy do siebie – `dayPlan` wyrzuciłby z planu blok za nim. `releasedInDay` daje godzinę każdemu, też zaczętemu i zaparkowanemu.
- Id nowego bloku wyliczone (`derivedId('na-stale', szablon, blok dnia[, n])`): dwa komputery piszą to samo (bez pytania), drugi klik nic nie dodaje; po odwołaniu – następne `n`.

## Zapis (`plan/permanent.ts`)
- Zapis czyta dzień i szablon w swojej turze (`plannedDay`, `templateNow`); widok podaje tylko blok, dzień, `today` i `blockId` bloku szablonu. Godzina i nowy blok – `saveTemplateChange` (wspólne z kosztem).
- `cancelBlock`: jedna edycja, właścicielem szablon (`withOwner`): plik dnia (dziś zawsze `cancelled` – migawka ma już blok; dzień przyszły tylko, gdy jego plik trzyma blok) i załączniki dnia i szablonu – całość
  albo nic, „Cofnij” też (`undoCancel`; cudze późniejsze zmiany zostają). Dzień bez bloku (odwołany na drugim komputerze) – i tak zdejmuje z szablonu. Dymek tylko po `isSaved`.
- Załączniki dni (`withAttachments`, T6660): dzień, którego plik trzyma blok (`dayKeepsBlock` – kopia bloku w pliku, także odwołana potem w tym dniu, albo blok przełożony na inny dzień; samo „odwołany” bez kopii nie wystarcza), zachowuje jego załączniki. Tą samą drogą idą „Usuń z
  szablonu”, usunięcie szablonu, grupa i „Zastąp”. Załączniki dnia, z którego blok schodzi (`off`), idą z nim.
- `daysAfterBlock` (T6635): dni następne z pliku (`dayDatesFrom`), w których blok stoi po odwołanym albo obok niego, dostają w tej samej edycji godzinę, a gdy plik trzyma samego odwołanego – jego bloki
  „po” i „obok” z szablonu jak stoją (T6664; „Cofnij” wyjmuje je z pliku); dnia albo folderu nie da się odczytać – nic nie zapisane, powód z datą. Te same pliki dostaje `templateWithoutBlock`.

## Ekrany
- Panel „Dziś” i arkusz telefonu: `BlockEditor hourSource` (pod „Początek”), „Zapisz blok…” / „Odwołaj…” obok „Usuń” / „Odwołaj na ten dzień”; zapis po polu, które zostawił klik (`afterPanelSave`).
- Menu: `BlockMenuOn.permanent` (`groupMenu.ts` `permanentEntries`: godzina i nowy przy „Koszt…”, odwołany pod „Odwołaj”; wyłączone z powodem `PERMANENT_LABEL`), `MenuBlock.permanent` z `useAxisGroup` („Dziś” –
  `permanentOfDay`) i `useWeekGroup` (kolumny, „Agenda”, miesiąc: `HorizonBlock.hourChanged`, `templateId` dnia). Godzina w obu tylko, gdy szablon by się zmienił: `DayContext.movedBlocks` = `movedOfTemplate` i `hourToSave` (T6636). „Szablony” – bez pozycji. Menu komputera ma najwyżej
  380 px: długa nazwa szablonu się zawija.
- „Szablony”: oś pokazuje dzień próbki, reszta słowami – `placeBeforeNote` (`template-place-before`), `datedBlocks` (`template-dated-blocks`; lista „po bloku” ich pomija). Pytania i historia – nazwy pól w `lib/recordText.ts`.
- Dymek ma jedną akcję (D1003), więc „na stałe” nie stoi w dymku zmiany dnia. Paleta Ctrl K (`szukanie.md`) tych działań nie ma.
