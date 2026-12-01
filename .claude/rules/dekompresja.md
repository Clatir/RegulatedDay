---
paths:
  - "src/shared/engine/decompress.ts"
  - "src/shared/engine/bufferLength.ts"
  - "src/shared/engine/forecast.ts"
  - "src/shared/engine/context.ts"
  - "src/renderer/features/today/RigidLines.tsx"
  - "src/renderer/features/plan/RegenAfterField.tsx"
  - "src/renderer/features/today/dayPush.ts"
  - "tests/unit/engine/decompress.test.ts"
  - "tests/unit/engine/regen-after.test.ts"
  - "tests/web/regen-after-ui.test.ts"
  - "tests/e2e/decompress.spec.ts"
---

# Regeneracja po bloku (dawniej bufory dekompresji, N7)

Źródło prawdy: D386, D569, D696 p. 9, D708 p. 5, D711, D712 (`docs/decyzje.md`), specyfikacja – wiersz „Regeneracja po bloku” w „Macierzy ustawień”
(Grep `Regeneracja po bloku (D386`). Do 1.42 bufor był osobnym rodzajem bloku (T2450–T2489, archiwum reguł w historii gita).

## Propozycja (D708 p. 5, D711)
- Nic nie wstawia się samo. `context.ts` `bufferProposals` – propozycje dnia (`plannedBuffers` z `decompress.ts` liczy dawny plan z buforami: miejsce i
  długość z prognozy od początku dnia – `placementOf`, `layBuffers`, `passedToday`; bufory istnieją tylko w tym liczeniu, nigdy w planie dnia).
- Warunek: blok planu na pierwszym planie, nie regeneracja, nie obok innego, długość (z „Przedłuż”) ≥ `minLengthMin`, ustawienie `decompress.on` w chwili
  planowanego końca (`decompressOn`; wyłączone – nic, także przy „zawsze”, D713), a koszt całości (`blockCosts`) – `regenCall`: „auto” – którakolwiek
  pula ≥ swój próg `minCosts` (G, E, B, C) i długość ≥ `minLengthMin`; „zawsze” – też poniżej progów i krótszy (koszt 0 → 5 min); „nigdy” – brak.
  Pozycja bloku – `regenAfterOf` / `regenAfterSource`: własna (`PlanBlock.regenAfter`) → rutyny (`DayContext.routinesRegenAfter`, podpis rutyn w
  `folder.ts`; tylko blok kategorii rutyn – T3382) → wariantu (`Variant.regenAfter`, `VariantEntry` w `categoryTree.ts`) → podkategorii (`CategoryRules.regenAfter`) → „auto”.
- Długość `bufferLength.ts` `bufferMinutes` z najwyższego z kosztów głowy, emocji i bodźców (gdy któraś pula ≥ progu; jak przed D711), 5–20 min.
- Brak propozycji po bloku, po którym stoi blok o id `decompressBlockId` (wstawiony) albo blok Regeneracji „po bloku” tego bloku, ani gdy id jest w
  `cancelled`/`movedTo` pliku dnia.

## „Wstaw” (D712)
- `insertedBuffer(ctx, changes, file, source, state?)` → zwykły blok Regeneracji: `origin: 'user'`, `name: null`, `sourceId: null`, `anchor` = blok,
  sposób `suggestRegen(settings, pula)` (jak N3; pula – najdroższa spośród pul ponad progiem, przy „zawsze” poniżej – najdroższa w ogóle). Miejsce i
  przesunięcia – `pushApart(…, { shown: true })` na dniu policzonym (dziś `model.state`, inny dzień `computeDay(ctx)`); po niej bez bufora przejścia
  (D713: `blocks.ts` `restAfter` – blok Regeneracji o id `regenAfterId` bloku planu, `forecast.ts` `catAfter`); blok „po bloku” X stoi po niej
  (T3376: `after`, ranga jak bufor; tylko na pierwszym planie – T3385); „Koniec pracy” jej nie parkuje (T3379); „Usuń” odwołuje ją na dzień
  (T3380, T3387: `leavesByCancel(…, { date, plan })`, `isRegenAfterIn` na planie dnia), dymek „Usunięty” (T3388 `removalWord`); długość przycięta do miejsca przed najbliższym stałym, który nie biegnie, i przed porą snu (`bufferRoom`; brak – null, linii nie ma).
- `RigidLines.tsx`: „Regeneracja po „X” (N min) · Wstaw” – N to długość, którą zapisze „Wstaw”; po zapisie „Wstawiono regenerację po „X” · Cofnij”.

## Stare bufory w plikach
- `plan.ts` `planBlockFrom`: `origin: 'decompress'` → `'user'`, nazwa „Dekompresja” (`OLD_BUFFER_NAME`) → brak, `sourceId` → null; plik się nie
  przepisuje (`blockJson` porównuje z odczytem). Bez `planWithBuffers`, `offBuffers`, `replanned`.
- Usunięte (T3374, T3375): zabieranie bufora D582 (`DayChange.takes`, `bufferTakenBy`, `withBufferPushes`, `tellTaken`, `withTaken`, `CasePush.taken`,
  `RegenHere.takes`), ostrzeżenie przy przeciąganiu (`warnPreview`), `DECOMPRESS_COLOR`, `DecompressIcon`, samoczynny start/koniec bufora (`auto.ts`),
  wyjątki `timer.ts`, `costSource.ts`, `rigid`, `planEdit`, `parallel`, `weekViews`, `blockView`, `anchorCascade`, `BlockEditor`, `TodayPage`.
- Zostają: `forecast.ts`, `blocks.ts` (`BlockInfo.decompress` – miejsce propozycji), reguły z `BlockInfo.decompress` w `day.ts`, `ritual`, `happened`,
  `engineView`, `moveAhead`, `energy.ts` (bez wpływu na plan dnia). Zaczęty bufor 1.42 (`planned.decompress`) – Regeneracja wszędzie (T3381).
- Seria: `regenAfter` w `SeriesBlock` (T3378); okienko kosztu pyta o zakres serii (`saveTileRegenAfter`, `touchesSeries`, T3377), zaczęte wystąpienie –
  bez pytania, blok dnia (`changeScope` `begun`, T3386). `saveTileRegenAfter` bez bramki kosztu (`costSave.ts` `blockNowOf(…, costGate false)` – też
  blok skończony albo miniony dziś; dzień miniony i blok, którego nie ma – odmowa). Linia nad osią: `proposalsByEnd` i pierwsza z miejscem (T3383).

## Ustawienia
- `DecompressRules { on, minLengthMin, minCosts }`; pola `decompress.minCosts.{head,emotions,senses,body}` (grupa `plan`, z datą, 1–100, domyślnie 9).
- Stary `minCost` (≤ 1.42): `patchOf` w `settingsOn`/`decompressOn`/`settingsWithdraw` zamienia go w łatce na cztery progi ×3 (najwyżej 100); w tej samej
  łatce `minCosts` wygrywa; łatka w rd.json zostaje, jak była (starsza wersja czyta swój `minCost`).
- Przełącznik: `RegenAfterField.tsx` (`RegenAfterChoice`, `regenAfterOfBlock`) – `BlockEditor` (`block-regen-after`; „Jak rutyna.” / „Jak wariant.” /
  „Jak podkategoria.”), `TileCost` (`cost-pop-regen-after`, `tile-regen-after` – „Tydzień”/„3 dni”, `costSave.ts` `saveTileRegenAfter`, `HorizonBlock.regenAfter`),
  `NewBlockPopover` (`week-new-regen-after`), `CategoryRow` (`category-regen-after`, od dziś), `VariantRows` (`variant-regen-after`), `RoutinesPage`
  (`routine-regen-after`, rekord od razu).

## Pułapki
- Pamięć `placementOf` ma klucz z pól położenia planu, kategorii i zaczętych – nowe wejście prognozy musi trafić do klucza.
- Edycje plików przez Pythona na Windows: zapis z `newline=''` (repo ma LF).
