---
paths:
  - "src/shared/engine/decompress.ts"
  - "src/shared/engine/bufferLength.ts"
  - "src/shared/engine/forecast.ts"
  - "src/shared/engine/context.ts"
  - "src/renderer/features/today/RigidLines.tsx"
  - "src/renderer/features/plan/RegenAfterField.tsx"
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
  planowanego końca (`decompressOn`), a koszt całości (`blockCosts`) – `regenCall`: „auto” – którakolwiek pula ≥ swój próg `minCosts` (G, E, B, C);
  „zawsze” – też poniżej progów (wtedy koszt 0 → 5 min); „nigdy” – brak. Pozycja bloku – `regenAfterOf`: własna (`PlanBlock.regenAfter`) → rutyny
  (`DayContext.routinesRegenAfter`, `routinesRegenAfterOf`; podpis rutyn w `folder.ts`) → podkategorii (`CategoryRules.regenAfter`) → „auto”.
- Długość `bufferLength.ts` `bufferMinutes` z najwyższego z kosztów głowy, emocji i bodźców (gdy któraś pula ≥ progu; jak przed D711), 5–20 min.
- Brak propozycji po bloku, po którym stoi blok o id `decompressBlockId` (wstawiony) albo blok Regeneracji „po bloku” tego bloku, ani gdy id jest w
  `cancelled`/`movedTo` pliku dnia.

## „Wstaw” (D712)
- `insertedBuffer(ctx, changes, file, source, state?)` → zwykły blok Regeneracji: `origin: 'user'`, `name: null`, `sourceId: null`, `anchor` = blok,
  sposób `suggestRegen(settings, pula)` (jak N3; pula – najdroższa spośród pul ponad progiem, przy „zawsze” poniżej – najdroższa w ogóle). Miejsce i
  przesunięcia – `pushApart(…, { shown: true })` na dniu policzonym (dziś `model.state`, inny dzień `computeDay(ctx)`), bufor przejścia po nim jak po
  każdym bloku; długość przycięta do miejsca przed najbliższym stałym, który nie biegnie, i przed porą snu (`bufferRoom`; brak – null, linii nie ma).
- `RigidLines.tsx`: „Regeneracja po „X” (N min) · Wstaw” – N to długość, którą zapisze „Wstaw”; po zapisie „Wstawiono regenerację po „X” · Cofnij”.

## Stare bufory w plikach
- `plan.ts` `planBlockFrom`: `origin: 'decompress'` → `'user'`, nazwa „Dekompresja” (`OLD_BUFFER_NAME`) → brak, `sourceId` → null; plik się nie
  przepisuje (`blockJson` porównuje z odczytem). Dzień nie ma już `planWithBuffers`/`offBuffers`; `replanned` zwraca plan bez zmian.
- Martwe po D712 (żaden blok planu nie ma `origin: 'decompress'`): zabieranie bufora (`dayPush.ts` `bufferTakenBy`, `withBufferPushes`, `takenNotice`,
  `decompressWarning`, `Timeline.warnPreview`), kolor i filiżanka (`DECOMPRESS_COLOR`, `DecompressIcon`), wyjątki w `auto.ts`, `timer.ts`, `energy.ts`,
  `gapFill.ts`, `costSource.ts`. Zdjęte: `rigid.ts` `anchorsToHours`, `planEdit.ts` (`leavesByCancel`, `onlySelected`), `parallel.ts` (`parallelDrop`,
  `besideOpen`), `weekViews.ts` `weekOnto`, `blockView.ts` `anchorCandidates`, `anchorCascade.ts` (T3140), `BlockEditor` (N6), `TodayPage` („Usuń”).
- `forecast.ts` i `blocks.ts` (`BlockInfo.decompress`) zostają – liczą miejsce propozycji.

## Ustawienia
- `DecompressRules { on, minLengthMin, minCosts }`; pola `decompress.minCosts.{head,emotions,senses,body}` (grupa `plan`, z datą, 1–100, domyślnie 9).
- Stary `minCost` (≤ 1.42): `patchOf` w `settingsOn`/`decompressOn`/`settingsWithdraw` zamienia go w łatce na cztery progi ×3 (najwyżej 100); w tej samej
  łatce `minCosts` wygrywa; łatka w rd.json zostaje, jak była (starsza wersja czyta swój `minCost`).
- Przełącznik: `RegenAfterField.tsx` (`RegenAfterChoice`) – `BlockEditor` (`block-regen-after`; podpowiedź „Jak podkategoria.” / „Jak rutyna.”),
  `CategoryRow` (`category-regen-after`, od dziś), `RoutinesPage` (`routine-regen-after`, rekord od razu).

## Pułapki
- Pamięć `placementOf` ma klucz z pól położenia planu, kategorii i zaczętych – nowe wejście prognozy musi trafić do klucza.
- Edycje plików przez Pythona na Windows: zapis z `newline=''` (repo ma LF).
