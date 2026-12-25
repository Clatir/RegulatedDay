---
paths:
  - "src/renderer/features/cases/QuickPhone.tsx"
  - "src/renderer/widget/QuickApp.tsx"
  - "src/mobile/app/Shell.tsx"
  - "src/mobile/app/quickAdded.ts"
  - "src/shared/quickDates.ts"
  - "tests/web/quick-sheet.test.ts"
  - "tests/fs/quick-sheet.test.ts"
  - "tests/e2e-mobile/dodaj-arkusz.spec.ts"
---

# Arkusz „Dodaj” na telefonie (D1125)

Spec „Arkusz „Dodaj” na telefonie (D1125)”; D847, D961. Nazwy i zapis – `sprawy-skrzynka.md`. Komputer bez zmian (wszystko za `useCompact`).

- Nagłówek arkusza „Dodaj” (`QUICK_SHEET_TITLE`, `Shell.tsx`; też komunikat granicy błędu `PHONE_GUARDS.quick`), przycisk zapisu „Do Skrzynki” (`quick-save`, `QUICK_NAME`). Części pod polem – `features/cases/QuickPhone.tsx`: `QuickChips`, `QuickSaves`, `RequestNow`; „+ Blok” w `QuickApp` → `newBlockFromQuick` (zamyka arkusz, po klatce `openPick` komendy `newBlock` w „Dziś”).
- Przycisk = słowo tytułu (T6780): `setQuickWord` (`shared/quickDates.ts`) zdejmuje wszystkie końcowe słowa tego rodzaju i dopisuje swoje (godzina jako „HH:MM” – nigdy `logicalClock`, „+1” nie jest słowem); podświetlenie czyta te same słowa co zapis (`quickEntry`), „15 min” / „30 min” także z przyjętej podpowiedzi (D1121; dotknięcie zdejmuje z niej sam czas – `useTaskLike.dropLength`, T6788). Kursor podaje i oddaje ta sama funkcja (T6783, T6787): stoi przed słowami – pisane za słowem zrobiłoby z niego tytuł –, a spacja przed nim zostaje („Kupić  @jutro”; parser i zapis przycinają), inaczej następne słowo skleja się z poprzednim. Test kursora: tekst po dotknięciu bez spacji z przodu. Przyciski nie zabierają fokusu (`onMouseDown`), drugi klik dwukliku pominięty.
- „Ważne” nie ma słowa: stan `important` w `usePhoneTab.quickImportant` obok tekstu (czyszczony po zapisie i efektem przy każdym pustym polu, nie tylko przy pisaniu).
- „Na oś” (T6781, T6782): godzina ze słów, inaczej `caseFreeStart` dnia „Wykonać” / dziś (`freeStartNow` czyta dzień od nowa w chwili zapisu); idzie jako `quickAdd(…, extra)` – `QuickExtra { priority?, at? }` (`shared/api.ts`, telefon sprawdza `quickExtraFrom`, okno komputera nie wysyła). Rekord ma `doDate` tylko ze słów; blok – `extra.at`. Dymek z `placed` / `notPlaced` (`quickAddedToast`), „Cofnij” = `quickUndo(batch)` (sprawa i blok).
- Dzień albo wpisana godzina już minęły (`notPlacedBefore`, T6789): „Na oś” wyłączone, powód w podglądzie „nie stanie na osi: …” (te same słowa co po zapisie, `NOT_PLACED`). Testy z podglądem ustawiają zegar na dzień z `quickToday`.
- Układ: treść w przewijaniu ma `min-h-[216px]` (samo przewijanie `min-h-0` – z minimum na nim przyciski zapisu wchodziły pod wysoką klawiaturę, T6790) – pierwsza litera nie przesuwa pola; przyciski zapisu `sticky bottom-0` w przewijanej treści (nad klawiaturą), dolny odstęp jest w nich (`pb-3`), nie w kontenerze – inaczej prześwitują pod nimi przewijane wiersze; w „Gęsta” (D898) przyciski rzędów sięgają palcem 44 pt.
- „Prośba teraz” (T6807): arkusz zamyka się dopiero po zapisie; odmowa stoi pod polem (`onFailed`). Odpowiedź paska („Zaczęto: … · Cofnij”) przychodzi po kliknięciu – `sayAnswer` czeka na nią i mówi ją dymkiem tylko, gdy linii paska nie widać (`lineOnView`: „Więcej”, góra schowana albo zwinięta). To „Cofnij” paska, nie okna: `ToastAction.bar` – bez stosu zmian (Ctrl+Z, „⋯ → Cofnij ostatnią zmianę”) i bez 20 s telefonu, a dymek znika razem z linią.
