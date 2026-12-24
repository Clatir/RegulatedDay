---
paths:
  - "src/main/barKeys.ts"
  - "src/shared/barKeyAct.ts"
  - "src/shared/machine.ts"
  - "src/main/windows/quickWindow.ts"
  - "src/main/widget.ts"
  - "src/renderer/features/settings/quickKey.ts"
  - "src/renderer/features/settings/QuickKeyField.tsx"
  - "src/renderer/features/settings/BarKeysField.tsx"
  - "src/renderer/lib/shortcuts.ts"
  - "tests/unit/bar-keys.test.ts"
  - "tests/fs/bar-keys.test.ts"
  - "tests/web/bar-keys-field.test.ts"
  - "tests/e2e/bar-keys.spec.ts"
---

# Skróty globalne (D385, D408, D1116; T6644–T6649)

Źródło prawdy: specyfikacja „Widget” – „Skróty globalne paska”. Są cztery: „Do Skrzynki” (`QuickWindow`, `quickKey` + `quickOn`) i trzy paska (`BarKeys`,
`MachinePrefs.barKeys`: `main`, `next`, `extend`; null – brak, tak na start). Tylko ten komputer, nigdy w `rd.json`; telefon ich nie ma (`host.ts` – same „off”).

- **Klawisze** (`machine.ts`): `quickKeyFrom` – zapis; `barKeyFrom` – to samo bez `writesPolish` (Ctrl+Alt i litera, która na polskim układzie pisze znak; także przy
  czytaniu config.json). „Do Skrzynki” zapisany dawniej z AltGr zostaje; nowy wpis odmawia ta sama reguła `ownKeyRefusal` (`quickKey.ts`: AltGr → inny skrót globalny
  aplikacji → skrót okna z listy F1). Nowy skrót okna dopisz do `SHORTCUTS`, a odmowa zna go sama.
- **Rejestracja** (`barKeys.ts`): zawsze przez `setShortcuts` w `index.ts` – najpierw pasek oddaje, potem `quick.setShortcut`, na końcu pasek bierze (inaczej zamiana
  klawiszy między nimi kończy się „zajęty”). Stany: `on`, `off`, `taken` (inny program; ponawiane co `QUICK_RETRY_MS`), `own` (ta sama kombinacja w ręcznie
  zmienionym pliku; pierwszeństwo: „Do Skrzynki”, główna, „Dalej”, „Przedłuż +15”). Windows powtarza przytrzymany skrót: powtórki odrzucają `HELD_FIRST_MS` / `HELD_NEXT_MS`.
- **Który przycisk** (`barKeyClick(key, view, waiting)`): czyta wyłącznie `WidgetView` – to, co stoi na pasku. Kolejność głównej akcji = `phoneMain` telefonu, pilnuje jej
  test parytetu w `tests/unit/bar-keys.test.ts`; zmieniasz jedno – zmień oba. Odpowiedzi linii (check-in, czekająca sesja, „Jak poszło?”) nie wchodzą: skrót nie
  odpowiada na pytanie, którego możesz nie widzieć.
- **Klik** (`WidgetEngine.key`): zwykłe `act(…, 'main')` – bez `clickedApp` i bez „zobaczone”, bo pierwszy plan zostaje innego programu. `keyNow` na czas zapisu znaczy
  linię (`ClickUndo.key` – `KEY_UNDO_MS` 30 s), koszt (`Pending.key` – ten sam skrót potwierdza) i odmowę (`note.key`). Start, „Wznów” i „Koniec” prośby mają linię z
  „Cofnij” tylko ze skrótu; nowa akcja skrótu bez linii to błąd.
- **Pasek niewidoczny**: `keySaid` w widoku i `iconTip(view, bar.isVisible)` – dymek ikony, a „Cofnij” w panelu ikony. Bez powiadomienia, dźwięku i okna (D229).
- Testy bez Windows podstawiają `shortcuts` (unit) albo `globalShortcut` w procesie głównym (E2E); prawdziwe klawisze sprawdza tylko odbiór.
