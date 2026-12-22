---
paths:
  - "src/renderer/lib/useDialogFocus.ts"
  - "src/renderer/lib/focusable.ts"
  - "src/renderer/lib/textScaled.ts"
  - "src/renderer/lib/outside.ts"
  - "src/renderer/features/plan/TileFit.tsx"
  - "src/renderer/features/plan/tileFitRules.ts"
  - "src/mobile/textSize.ts"
  - "tests/e2e-mobile/telefon-dostepnosc.spec.ts"
  - "tests/web/telefon-dostepnosc.test.ts"
  - "tests/web/tile-fit.test.ts"
---

# Telefon: dostępność – rozmiar tekstu, arkusze, kontrast (D1005–D1008, T5520–T5531)

- **Rozmiar tekstu 115 / 130 %** (D1005): `textSize.ts` ustawia `data-text-scaled` na `<html>`; tylko z nim działa ciaśniejsza reguła. Kafelek osi (`TileFit` + czysta `tileFit` w `tileFitRules.ts`): nazwa pierwsza, godziny tylko gdy
  linia mieści się cała (`data-fit-hours`), słupki kosztu tylko gdy nazwa mieści się obok nich (`data-fit-bars`); CSS w końcowym bloku `phone.css`. Nagłówek dnia (`DayTitle` `shorter`, `dayTitleShorter`) skraca się o formę, dopóki
  się nie mieści. Nie dopisuj skracania „na stałe” – 100 % i komputer mają zostać jak były. Wiersz pole + przycisk o stałej szerokości pola (`w-[220px]` – „Osoby” w „Sprawach”): pole `min-w-0` (ustępuje przy 300 px układu), przycisk `shrink-0` (słowo całe) – TEL-8.6, E2E `sprawy-tekst-130.spec.ts`. Powiększanie dwoma palcami wyłączone; systemowy rozmiar iOS poza zakresem (natywne).
- **Kreska chowania menu** (D1006): pole 120 × 20 pt = przycisk 120 px w pasie 7 px + `::after` 13 px w górę (`phone.css`); nigdy nad pozycjami menu (T4902).
- **Arkusze od dołu** (D1007): `role="dialog"`, `aria-modal`, nazwa, fokus (`lib/useDialogFocus.ts`; `Dialog` ma własny). Nowy arkusz: nazwa (`aria-label` albo `aria-labelledby` nagłówka), `useDialogFocus(ref)`, a gdy to nie
  osobne okno dla reguł wyglądu – `data-bare-dialog` (`BARE_DIALOG`): `IN_DIALOG` i selektory gęstości `phone.css` (`[role='dialog']:not([data-bare-dialog]) *`) go pomijają. Okno nad arkuszem ma własny fokus.
  Nie używaj `onModal` dla arkuszy telefonu (`modalOpen()` wstrzymuje szukanie i słownik).
- **Tab na telefonie (T5534):** WebKit (Safari, iPhone z klawiaturą) pomija przyciski przy Tab, a dotknięcie przycisku nie daje mu fokusu. Dlatego arkusz (`useDialogFocus`) i `Dialog` na telefonie robią każdy krok Tab sami (`stepTabAfterOwnKeys`: nasłuch w przechwytywaniu – `SheetMenu` zatrzymuje klawisze – krok jako ostatni słuchacz celu, po klawiszach pola; pole, które samo bierze Tab – lista notatki – woła `preventDefault`). Przystanki – `tabStops` (bez `tabindex=-1`, z grupy opcji tylko zaznaczona, tekst notatki jednym przystankiem). Pole z własnym Tab musi mieć natywny słuchacz na elemencie z fokusem – `onKeyDown` Reacta przychodzi po kroku. Fokus wraca do `openerNow()` (fokus albo przycisk naciśnięty < 1,5 s temu). Testy Chromium tego nie wykryją – sprawdza zadanie iPhone w CI.
- **Nazwy:** belka „Menu główne” (`NAV_LABEL`), „⋯” dnia „Menu dnia” (`DAY_MENU_LABEL`, telefon), przełącznik powiadomień z `aria-label`.
- **Kontrast ≥ 4,5 : 1** (D1008): wyłączony „Dodaj” arkuszy ma krycie `DISABLED_ACTION_OPACITY[theme]` (jasny 0.91, ciemny 0.78 – klasa `disabled:opacity-(--disabled-action)`, T5654), nie 45–50 %; każda nowa para tekst/tło telefonu – do `contrastPairs` (`shared/theme.ts`).
- Testy: E2E `telefon-dostepnosc.spec.ts` (pomiary w przeglądarce: kafelki, data, „Tydzień”, kreska przez `elementFromPoint`, Tab w arkuszach, kontrast z `getComputedStyle`).
