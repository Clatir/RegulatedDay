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
---

# iPhone: linia synchronizacji, nagłówek „Dziś”, arkusze, szybki wpis (D839–D849, D863–D872, D884, D895)

Dopełnienie `telefon.md` (poprawki po przeglądzie telefonu, TELN3): kto co robi i gdzie to leży.

- Linia synchronizacji i jej komunikat (D849, D839, P-23, P-22; T4468, T4469): `syncLine` (`PhoneSettings.tsx`) – krótki stan w linii (błąd: „Błąd synchronizacji.”, logowanie: „Zaloguj się ponownie do OneDrive.”,
  pliki odrzucone przez OneDrive – `sync.failed` – „· N plików nie przeszło – dotknij” kolorem ostrzeżenia, `failedFilesText`); `syncText` – pełny tekst (Więcej → Telefon, `phone-sync-text`, lista `phone-sync-failed`
  przy ≥ 2 plikach; przyczyna odrzucenia razem z czekającymi zmianami, T4489 – `waitingText`: „Zmiany czekające na telefonie: N.”, T4658). `SyncMessageBanner` (`phone-sync-message`) – pełny tekst błędu pod linią z „Spróbuj ponownie” (`syncNow`) i „×” (`syncDismissed` w `banners.ts`):
  zamknięty zostaje przez ponowienia (`syncing`), wraca przy innym tekście, po końcu błędu i po „Synchronizuj teraz” w ustawieniach (`reopenSyncMessage`); nie dubluje czerwonego komunikatu ekranów połączenia (`MessageBanner`).
  Wygasłe logowanie (D867, T4488): baner `authText(pending)` z jedynym „Zaloguj ponownie” (`signIn`) na każdym ekranie, bez „×”, do zalogowania – ustawienia tylko mówią. Ton ostrzeżenia linii tylko w spoczynku (T4640).
  Brak połączenia (D868, T4644): linia paska `sync:onedrive` „Telefon nie łączy się teraz z OneDrive” z „×” (`syncLines(…, phone)`; `WidgetEngine phone` chowa do powrotu połączenia –
  `host.online` wraca dopiero po przebiegu, który dotarł do OneDrive: `syncing` → `idle`; ponowienie bez sieci i `idle` po ponownym logowaniu go nie przywracają, T4652). Zegar komputera z przodu – „wyprzedza ten telefon … sprawdź czas w Windows na <komputer>” (T4660).
  Linia nie ma `shrink-0` – długi tekst zawija się (T4462). Testy: `tests/mobile/sync-line.test.ts`, `sync-failed-text.test.ts`, `sync-failed-pull.test.ts`, E2E `sync-line.spec.ts`.
- Nagłówek „Dziś” (D848, T4472): na telefonie `day-head` to jeden stały wiersz „[← powrót] ‹ data › ⋯” (bez „Dziś” – do dziś wraca dotknięcie daty `DayTitle` i ponowne dotknięcie zakładki „Dziś”, D895, T4651); typ dnia, pobudka, „+ Blok” i notki (`day-head-notes`) to pierwszy wiersz przewijanej treści (`day-controls`
  w `day-scroll`). Szkic nowego bloku z „+ Blok” (D845, T4473): `BlockEditor newBlock.onAdd/onDiscard` – „Dodaj” i „Odrzuć”; zmiana pola tylko wpisuje do szkicu (`changeBlock(…, hold)` – bez pierwszego zapisu, pole zatwierdzone z tą samą wartością nie „rusza” szkicu),
  „×”, tło i ściągnięcie arkusza (`closePanel` → `leaveDraft`) odrzucają szkic nietknięty z „+ Blok” (`blockDraft.plus`, T4641; szkic z „Więcej” Tygodnia i miesiąca zapisują) i zapisują ruszony; w trakcie zapisu „Dodaj” oba przyciski wyłączone (T4642), także w trakcie pierwszego zapisu zaczętego wyjściem z panelu (`useFirstSaveRunning`, T4656). Arkusz menu (D846, T4474): `Sheet onClose` (`sheet.tsx` – uchwyt `useSheetDrag` wspólny z `BlockSheet`, chwyt kończy tylko jego palec – puszczenie i `pointercancel`, T4643, T4657; „×” `sheet-close`, wysokość ≤ 100 % − 44 pt − pasek stanu).
  Szybki wpis (D847, T4470): `QuickApp` za `CompactContext` – „Dodaj” (`quick-save`), `enterKeyHint="send"`, `PasteAnswer` („Dodaj N”, „Jeden tytuł”), tekst w `usePhoneTab.quickText` (przeżywa zamknięcie arkusza). Zgoda na powiadomienia (D842, T4471): `host.noticePermission`,
  `refreshNoticePermission`, `askNotices`; `PhoneSettings` – karta `phone-notify-card` przy `prompt`, zdanie `phone-notify-denied` przy `denied` (przełącznik włączony). Bez klawiszy i myszy (D866, T4475): dialogi usunięcia i niezapisanej reguły, podpowiedzi pól, „Dotknij” zamiast „Kliknij”
  za `useCompact()`. Ostrzeżenie o nowszej wersji (D843, T4467): `newerVersionPeer` bez warunku obecności (zapomniane urządzenia pominięte). Testy: `tests/web/quick-phone.test.ts`, `sheet-menu-close.test.ts`, `phone-no-keys.test.ts`, `ux9-today.test.ts`, `tests/mobile/notice-card.test.ts`, E2E `tel4.spec.ts`, `tel6.spec.ts`.
- Rozmiar tekstu (D863, T4649, T4650): `src/mobile/textSize.ts` – 100/115/130 % przez viewport (`width` = ekran ÷ rozmiar, skala do ekranu; cały ekran i współrzędne dotyku jednym przeliczeniem), `rd.phone.textSize` tylko na telefonie,
  wczytany w `main.tsx` przed pierwszym ekranem; pole `phone-text-size-pick` w ustawieniach. Fokus okien (D872, T4648): `Dialog typing` – na telefonie pierwsze pole tylko w oknach do wpisywania (nowa rutyna, wariant, podkategoria,
  „Zapisz jako rutynę”), inne – przycisk `data-autofocus` albo okno; `FieldFocusContext` wyłącza `TextField autoFocus` w nich. Tryb „Zaznacz” (D870, D871; T4646, T4647): `holdSelect` – przytrzymanie dokłada blok, menu całości;
  `leaveWindow()` (`phoneChrome.left`, woła powłoka przy wyjściu z okna do „Więcej”/„Telefonu”) – `usePickMode(scope, clear)` kończy tryb i czyści zaznaczenie; `start`/`stop` stałe między renderami (T4655 – menu bloku liczone raz, T1720).
  `PickBar` stoi nad dolnym menu (`bottom: var(--phone-nav-h)` – wysokość mierzy `BottomNav` w `Shell.tsx`, T4661), „Więcej” zawsze pod palcem. Nazwy urządzeń w pytaniach o konflikt (D884, T4485–T4487) – reguły `dane.md`;
  okno pytań na telefonie: przyciski nazwami stron („Zostaw: ten telefon” / „Przyjmij: PC-DOM”), tytuł „Zmiany do rozstrzygnięcia”, pasek bez „innego komputera” (T4654).
  Testy: `tests/mobile/text-size.test.ts`, `tests/web/dialog-focus.test.ts`, `tel6-touch.test.ts`, `tests/mobile/shell-nav.test.ts`, `host.test.ts`, E2E `tel4.spec.ts`, `tel6.spec.ts`, `sync-line.spec.ts`.
