---
paths:
  - "src/mobile/keyboard.ts"
  - "src/renderer/lib/useKeyboardInset.ts"
  - "capacitor.config.json"
  - "ios/App/CapApp-SPM/**"
  - "tests/mobile/keyboard-inset.test.ts"
  - "tests/e2e-mobile/belka-klawiatura.spec.ts"
---

# Telefon: klawiatura i arkusze (D954, D962, T5240–T5250)

- Wtyczka `@capacitor/keyboard` (8.0.6, przypięta) z `resize: none` (`capacitor.config.json`): iOS nie zmniejsza okna, WebView stoi cały, wtyczka zeruje `contentInset`
  przewijania. Wtyczka wchodzi do `.ipa` przez `ios/App/CapApp-SPM/Package.swift` (po zmianie wtyczek: `npx cap sync ios` i zacommituj ten plik – CI robi to samo przed budową).
  Zmiana odcisku natywnego (`nativeFingerprint`) podnosi `minNative` do wydania z wtyczką: starsza powłoka nie pobierze nowej części webowej (D833), więc kod
  musi działać bez wtyczki tylko dla przeglądarki testów i `dev:mobile` – to ścieżka zapasowa, nie droga aktualizacji.
- Jeden hak `renderer/lib/useKeyboardInset.ts` (montuje go tylko `Shell`): wysokość klawiatury od dołu ekranu → `--kb-inset` na `<html>` i `data-kb`. Źródło: zdarzenia wtyczki
  (`mobile/keyboard.ts` `nativeKeyboard`: `keyboardWill/DidShow` → wysokość, `keyboardWill/DidHide` → 0; tylko `Capacitor.isNativePlatform()` i `isPluginAvailable('Keyboard')` – w przeglądarce
  wtyczka ma implementację webową, która nic nie wysyła), inaczej `window.visualViewport` (`viewportInset`: `innerHeight − height − offsetTop`, < `KB_MIN_PX` 100 albo `scale` > 1 – nic).
  `startKeyboard()` w `main.tsx` (przed pierwszym ekranem, T5249) woła `setAccessoryBarVisible(true)` – wtyczka domyślnie chowa pasek ◀ ▶ ✓ systemu; odmowa – `console.warn`. Wysokość wtyczki jest w punktach iOS: dzielona przez `useTextSize` (rozmiar tekstu 115 / 130 % zwęża układ – T5246); `pageScale()` (`screen.width / innerWidth`) zgaduje skalę tylko zapas `visualViewport`, który nie bierze jej za powiększenie palcami. Po zmianie wysokości pole z fokusem (`input`, `textarea`, `select`, `contenteditable`) – `scrollIntoView({ block: 'nearest' })` po dwóch klatkach.
- Kto siada na klawiaturze: `bottom: var(--kb-inset, 0px)` w klasach – `QuickSheet`, `SHEET_BACKDROP` (`Dialog`, menu), `NewBlockPopover` (`max-h` = `min(85%, 100% − inset − 44px)`), „Powiększ” notatki, `Palette` (`bottom: max(--phone-nav-h, --kb-inset)`);
  w `phone.css` – `phone-block-sheet` (plik `TodayPage.tsx` bez zmian) i zdjęcie dopełnienia pod uchwyt „do domu” przy `data-kb`. Nowy arkusz z polem – ta sama klasa, nie nowy mechanizm. Na komputerze zmiennej nie ma – `0px`.
- Reguła D968 (zatwierdzona): bez arkusza (`:has` nie widzi `[data-sheet]`, `[role=dialog]`, arkuszy „Dodaj” i bloku) `phone-shell` dostaje `padding-bottom: var(--kb-inset)` – ekran kończy się nad klawiaturą jak przy natywnym zmniejszeniu (T5243); oś i listy pod arkuszem stoją.
- Testy: klawiatura w E2E to atrapa `visualViewport` (`addInitScript`, `__setKb(px)`), zdarzenia wtyczki – `tests/mobile/keyboard-inset.test.ts` z `vi.doMock`. Prawdziwą klawiaturę sprawdza tylko odbiór na iPhonie.
- Przy tym samym warunku (bez arkusza) menu (`phone-nav-panel`, `phone-nav-away`) traci dopełnienie bezpiecznego obszaru – leży na krawędzi klawiatury (T5247); z arkuszem nic pod spodem się nie przestawia (D962). Szukanie (UX-TEL-8, T5248): pozycja ekranu już pokazanego tylko zamyka je (`leaveSearch(go, here)`),
  uchwyt i przesunięcie belki nie działają, dopóki szukanie otwarte; `here` = `onWindow && page === …` (szukanie otwarte Ctrl+K nad „Więcej”); „Dodaj” otwiera arkusz po klatce od zamknięcia szukania (czyszczenie palety oddaje fokus staremu polu). Nazwa „+” – „Dodaj – szybki wpis do Skrzynki” (T5250).
