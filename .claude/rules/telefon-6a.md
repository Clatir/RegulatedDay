---
paths:
  - "src/mobile/app/Shell.tsx"
  - "src/mobile/app/Connect.tsx"
  - "src/mobile/app/PhoneSettings.tsx"
  - "src/mobile/app/phone.css"
  - "src/mobile/index.html"
  - "tests/e2e-mobile/zawijanie.spec.ts"
  - "tests/e2e-mobile/zrzuty-6a.spec.ts"
---
# iPhone w wyglądzie 6a (D1030, D1034; T5810–T5849)

Dopełnienie `telefon-ekrany.md` i `wyglad.md`.

- Telefon rysuje się zawsze za systemem (`startLook()` w `main.tsx`; `html[data-theme]`, `meta theme-color` = tło trybu). Powłoka, ekrany łączenia, ustawienia telefonu i banery używają tokenów 6a (`accent`, `on-accent`, `danger`, `warn`, `panel`, `line`): czynność główna – pełny akcent z tekstem `on-accent` (`PRIMARY` w `Connect.tsx` i `PhoneSettings.tsx`, wyłączona `disabled:opacity-(--disabled-action)`), pozostałe – panel z linią, karty i przyciski 8 px (`rounded-lg`), baner wersji (`VersionBanner`) – ostrzeżenie w ochrze (`warn`); ostrzeżenia synchronizacji (`syncTone`, kropka przy ⌃) też `warn`, nigdy akcent (T5921); przycisk utraty danych – `DANGER` bez klas `text-fg`/`border-line-strong` (T5920); zasłony – `.scrim` (T5923). `select` telefonu: strzałka w kolorze tekstu trybu (jasny `#1e2a22` w regule ogólnej, ciemny `#e4e8e3` pod `:root[data-theme='dark'][data-phone]`).
- Pasek stanu iOS: brak wtyczki `@capacitor/status-bar`; styl paska wynika z trybu aplikacji. `ios/App/App/Info.plist` ma `UIUserInterfaceStyle` = `Dark` (i `capacitor.config.json` `backgroundColor` `#211b23`) – aplikacja jest wymuszona na ciemną, więc `prefers-color-scheme` w WebView zawsze `dark` i jasny motyw 6a nie pokaże się, dopóki tego nie zmieni część natywna (zmiana `ios/` albo `capacitor.config.json` podnosi `minNative`, T4507 – telefon wymaga wtedy ponownej instalacji `.ipa`).
- Testy: E2E `zawijanie.spec.ts` (390 px: `brokenWholes` puste, brak przewijania w bok – Dziś w obu gęstościach, także z energią: pasy B+ i dymek przebiegu, Tydzień, Sprawy, Ustawienia, Telefon i synchronizacja), zrzuty `zrzuty-6a.spec.ts` (`RD_ZRZUTY=<folder>`, jasny i ciemny).
- Dolne menu (T5810): miejsce pokazane `text-accent font-semibold`, reszta `text-muted` – także „Dodaj” (jak makieta bp-3; D951 mówił o kolorze lampy – to zmiana wyglądu z D1030). Ikona góry `PhoneTopToggle`: bez wypełnienia (`bg-transparent border-transparent` – przezroczysta ramka trzyma pudełko pola dotyku, T4901), jak ‹ › ⋯ wiersza daty.
