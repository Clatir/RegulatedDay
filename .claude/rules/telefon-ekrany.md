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
---

# iPhone: linia synchronizacji, nagłówek „Dziś”, arkusze, szybki wpis (D839–D849, D866)

Dopełnienie `telefon.md` (poprawki po przeglądzie telefonu, TELN3): kto co robi i gdzie to leży.

- Linia synchronizacji i jej komunikat (D849, D839, P-23, P-22; T4468, T4469): `syncLine` (`PhoneSettings.tsx`) – krótki stan w linii (błąd: „Błąd synchronizacji.”, logowanie: „Zaloguj się ponownie do OneDrive.”,
  pliki odrzucone przez OneDrive – `sync.failed` – „· N plików nie przeszło – dotknij” kolorem ostrzeżenia, `failedFilesText`); `syncText` – pełny tekst (Więcej → Telefon, `phone-sync-text`, lista `phone-sync-failed`
  przy ≥ 2 plikach). `SyncMessageBanner` (`phone-sync-message`) – pełny tekst błędu / logowania pod linią z przyciskiem („Spróbuj ponownie” = `syncNow`, „Zaloguj ponownie” = `signIn`) i „×” (`syncDismissed` w `banners.ts`):
  zamknięty zostaje przez ponowienia (`syncing`), wraca przy innym tekście, po końcu błędu i po „Synchronizuj teraz” w ustawieniach (`reopenSyncMessage`); nie dubluje czerwonego komunikatu ekranów połączenia (`MessageBanner`).
  Linia nie ma `shrink-0` – długi tekst zawija się (T4462). Testy: `tests/mobile/sync-line.test.ts`, `sync-failed-text.test.ts`, `sync-failed-pull.test.ts`, E2E `sync-line.spec.ts`.
- Nagłówek „Dziś” (D848, T4472): na telefonie `day-head` to jeden stały wiersz „[← powrót] ‹ data › ⋯” (bez „Dziś” – rolę pełni dolne menu); typ dnia, pobudka, „+ Blok” i notki (`day-head-notes`) to pierwszy wiersz przewijanej treści (`day-controls`
  w `day-scroll`). Szkic nowego bloku z „+ Blok” (D845, T4473): `BlockEditor newBlock.onAdd/onDiscard` – „Dodaj” i „Odrzuć”; zmiana pola tylko wpisuje do szkicu (`changeBlock(…, hold)` – bez pierwszego zapisu, pole zatwierdzone z tą samą wartością nie „rusza” szkicu),
  „×”, tło i ściągnięcie arkusza (`closePanel` → `leaveDraft`) odrzucają szkic nietknięty i zapisują ruszony. Arkusz menu (D846, T4474): `Sheet onClose` (`sheet.tsx` – uchwyt `useSheetDrag` wspólny z `BlockSheet`, „×” `sheet-close`, wysokość ≤ 100 % − 44 pt − pasek stanu).
  Szybki wpis (D847, T4470): `QuickApp` za `CompactContext` – „Dodaj” (`quick-save`), `enterKeyHint="send"`, `PasteAnswer` („Dodaj N”, „Jeden tytuł”), tekst w `usePhoneTab.quickText` (przeżywa zamknięcie arkusza). Zgoda na powiadomienia (D842, T4471): `host.noticePermission`,
  `refreshNoticePermission`, `askNotices`; `PhoneSettings` – karta `phone-notify-card` przy `prompt`, zdanie `phone-notify-denied` przy `denied` (przełącznik włączony). Bez klawiszy i myszy (D866, T4475): dialogi usunięcia i niezapisanej reguły, podpowiedzi pól, „Dotknij” zamiast „Kliknij”
  za `useCompact()`. Ostrzeżenie o nowszej wersji (D843, T4467): `newerVersionPeer` bez warunku obecności (zapomniane urządzenia pominięte). Testy: `tests/web/quick-phone.test.ts`, `sheet-menu-close.test.ts`, `phone-no-keys.test.ts`, `ux9-today.test.ts`, `tests/mobile/notice-card.test.ts`, E2E `tel4.spec.ts`, `tel6.spec.ts`.
