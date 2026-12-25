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
  - "tests/fs/permanentProbe.ts"
  - "tests/web/template-permanent.test.ts"
  - "tests/e2e/template-permanent.spec.ts"
  - "tests/e2e-mobile/template-permanent-phone.spec.ts"
---

# „Na stałe w szablonie”: godzina, nowy i odwołany blok (D1119, T6625–T6636, T6656–T6664, T6675–T6679)

Źródło prawdy: specyfikacja „Konwencje interfejsu” – „„Na stałe w szablonie”: godzina, nowy i odwołany blok”. Koszt i długość – `koszt-zrodlo.md` (D640, D649).

## Pola z datą w wersji szablonu (`model/plan.ts`)
- `placeFrom { steps: [{ until, place }], after }` – miejsce (`BlockPlace`: godzina, `anchor`, `alongside`, `besideMin`) dni przed `until`; `since` – pierwszy dzień bloku dołożonego
  do wersji; `until` – pierwszy dzień bez bloku. Tylko w szablonach (`planBlockFrom` z origin `template`), w tej samej wersji – nigdy nowa wersja (jak `costsFrom`, `durationFrom`).
- **Kto czyta wersję dla dnia, bierze `templateBlockFor(b, data)` / `templateBlocksOn(v, data)`** (koszt, długość i miejsce daty, bez pól z datą; blok, którego dzień nie ma – brak) albo pyta
  `templateBlockIn(b, data)`. `v.blocks` wprost – tylko edycja szablonu. Nowe miejsce, które liczy bloki wersji (kalibracja, indeks źródeł, załączniki, wyszukiwarka), też musi pytać o datę.
  Sesje wersji tak samo: `sessionEntries(v, data)` (T6662); bez daty – sesje któregokolwiek dnia wersji (id zajęte, giełdy). Pytanie o okres („Zmieni N bloków”, „Przelicz koszty ×N”) liczy blok
  tylko, gdy ma dzień w tym okresie (`countScope`, `costScale.has`, T6661).
- Zły krok odrzuca całe `placeFrom` (`placeFromOf` – pole zostaje w pliku dla nowszej wersji), więc zapis nie może takiego zrobić: godzina najwyżej `PLAN_MAX` (`atHour`, `followersOf`), kotwica spoza kopiowanych
  bloków zostaje w kopii szablonu taka, jaka jest (`copiedPlaces`: miejsce bez godziny i bez kotwicy jest nieczytelne). Testy: czytaj z pliku (`readAgain`), okno trzyma to, co samo wysłało; więcej ziaren próby losowej: `RD_PROBE_SEEDS=<ile>` (prawdziwa data).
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
- **Niezmiennik dnia zmienionego ręcznie (T6664; `changedByHand` – jedna definicja dla `placesOn` i `usualPlace`: bloki, odwołane, przeniesione, pobudka, odpowiedź o sesji, którą wersja ma albo po której
  stoi jej blok; plik z samym rodzajem dnia – dzień jak bez pliku):** każdy blok poza ruszonym jest w planie dokładnie wtedy, gdy był, o tej samej godzinie; z przesuniętym idzie tylko ten, który w tym dniu dalej jest
  „po” nim albo obok. Bez listy przypadków: `placesOn` (odcinek na dobę) porównuje plan sprzed i po z silnika (`dayMaker`: `createDay` + `dayPlan`) i daje pierwsze pasujące miejsce: jak w zwykłe dni →
  dawne → „po” / „obok” (blok, którego nie było – „po” nieobecnym, T6676; najpierw ten, który szablon dalej ma, odwołany na końcu – po nim blok nie wróciłby do dnia nigdy) → godzina z tego dnia.
  Ruszony: miejsce docelowe albo godzina, gdy dzień coś przez nie traci (T6677) – także dopiero po oddaniu mu odwołanego bloku (koło z blokiem z pliku: `roundIn`). Gdy nic nie pasuje w całości,
  wystąpienie serii rusza się przed blokiem (`weight`). Szablon nie pokaże miejsca po serii (D401) ani ostatnich minut przed pierwszym stałym przy wcześniejszej pobudce (D617) – najbliższe.
- Blok, który trzyma plik dnia, ma w szablonie tego dnia miejsce zwykłych dni (`held`), nie dawne „po” / „obok”: plan go nie pokazuje, ale „Szablony” i dzień założony z samego szablonu tak. Nikt nie stoi obok
  stojącego obok (`chained`, `uneven`) – blok, którego dzień nie ma z szablonu (z pliku, odwołany, przeniesiony), i ruszony dostają wtedy godzinę. Sprawdza to próba losowa (`strays`).
- „Czy późniejsza wersja ma blok tak samo” pytaj `usualPlace`, nie `templatePlaceOn`: miejsce, które mają tylko dni zmienione ręcznie, zapisała aplikacja (`placesOn`), nie użytkownik (T6677). Porównuje tylko z dniami
  tej samej wersji (bez nich – własne miejsce). Osobne miejsce dostaje więc wyłącznie dzień `changedByHand` – inaczej nowa godzina na stałe by do niego nie doszła.
- Kroki miejsca łączy `sameStep`, nie `samePlace`: godzina „obok” też się liczy (dzień bez pierwszego z grupy, T6675).
- Pliki dni czyta każdy zapis; nieczytelny zatrzymuje go tylko, gdy blok jest „po” / „obok” albo inne się ruszają (`movesOthers`, T6678).
- „Ma już tę godzinę” (przycisk znika) mówi tylko dzień zmiany; późniejszy krok tego bloku zostaje, dopóki dzień zmiany się nie różni.
- Blok, który odchodzi z dnia, nie może zostawić kotwicy do siebie – `dayPlan` wyrzuciłby z planu blok za nim. `releasedInDay` daje godzinę każdemu, też zaczętemu i zaparkowanemu.
- Id nowego bloku wyliczone (`derivedId('na-stale', szablon, blok dnia[, n])`): dwa komputery piszą to samo (bez pytania), drugi klik nic nie dodaje; po odwołaniu – następne `n`.

## Zapis (`plan/permanent.ts`)
- Zapis czyta dzień i szablon w swojej turze (`plannedDay`, `templateNow`); widok podaje tylko blok, dzień, `today` i `blockId` bloku szablonu. Godzina i nowy blok – `saveTemplateChange` (wspólne z kosztem).
- `cancelBlock`: jedna edycja, właścicielem szablon (`withOwner`): plik dnia (dziś zawsze `cancelled` – migawka ma już blok; dzień przyszły tylko, gdy jego plik trzyma blok) i załączniki dnia i szablonu – całość
  albo nic, „Cofnij” też (`undoCancel`; cudze późniejsze zmiany zostają). Dzień bez bloku (odwołany na drugim komputerze) – i tak zdejmuje z szablonu. Dymek tylko po `isSaved`.
- Załączniki dni (`withAttachments`, T6660): dzień, którego plik trzyma blok (`dayKeepsBlock` – kopia bloku w pliku, także odwołana potem w tym dniu, albo blok przełożony na inny dzień; samo „odwołany” bez kopii nie wystarcza), zachowuje jego załączniki. Tą samą drogą idą „Usuń z
  szablonu”, usunięcie szablonu, grupa i „Zastąp”. Załączniki dnia, z którego blok schodzi (`off`), idą z nim.
- `daysAfterBlock` (T6635, T6679; dla każdego odwołanego osobno, po kolei – `calledOff`, też „Co poprawić” D1129): plik dnia następnego zmienia się tylko, gdy trzyma blok „po” odwołanym albo obok, a jego samego nie – ten blok dostaje godzinę w tej samej edycji. Bloków szablonu do pliku
  nie kopiuj (zostałyby po następnym odwołaniu). Blok z pliku, którego dzień nie ma razem z odwołanym, idzie w pliku „po” bloku albo sesji, na którą odwołany czekał (`waited`, `dayAnchorOf` – z szablonu, bo migawka bez sesji go nie ma) – wraca z nim; nie, gdy plik ma własną kopię odwołanego (wraca ona). Nieczytelny dzień albo folder –
  nic nie zapisane, powód z datą.

## Ekrany
- Panel „Dziś” i arkusz telefonu: `BlockEditor hourSource` (pod „Początek”), „Zapisz blok…” / „Odwołaj…” obok „Usuń” / „Odwołaj na ten dzień”; zapis po polu, które zostawił klik (`afterPanelSave`).
- Menu: `BlockMenuOn.permanent` (`groupMenu.ts` `permanentEntries`: godzina i nowy przy „Koszt…”, odwołany pod „Odwołaj”; wyłączone z powodem `PERMANENT_LABEL`), `MenuBlock.permanent` z `useAxisGroup` („Dziś” –
  `permanentOfDay`) i `useWeekGroup` (kolumny, „Agenda”, miesiąc: `HorizonBlock.hourChanged`, `templateId` dnia). Godzina w obu tylko, gdy szablon by się zmienił: `DayContext.movedBlocks` = `movedOfTemplate` i `hourToSave` (T6636). „Szablony” – bez pozycji. Menu komputera ma najwyżej
  380 px: długa nazwa szablonu się zawija.
- „Szablony”: oś pokazuje dzień próbki, reszta słowami – `placeBeforeNote` (`template-place-before`), `datedBlocks` (`template-dated-blocks`, też blok wersji, którego dzień próbki nie rysuje: `linkedOn`; bez takiego dnia w tej wersji – pierwszy dzień następnej, `next`; lista „po bloku” ich pomija). Pytania i historia – nazwy pól w `lib/recordText.ts`.
- Dymek ma jedną akcję (D1003), więc „na stałe” nie stoi w dymku zmiany dnia. Paleta Ctrl K (`szukanie.md`) tych działań nie ma.
- „Co poprawić” z tygodnia (D1129, `poprawki-tygodnia.md`) zapisuje tymi samymi zmianami: `templateWithStart` (godzina bez dnia, z którego się ją bierze), `templateWithDuration`, `templateWithoutBlock`.
