---
paths:
  - "src/shared/theme.ts"
  - "src/renderer/styles/**"
  - "src/renderer/store/machine.ts"
  - "src/renderer/components/ui.tsx"
  - "src/main/windows/windowTheme.ts"
  - "src/renderer/features/settings/MachineSections.tsx"
  - "tests/unit/theme*.test.ts"
  - "tests/web/theme-look.test.ts"
---
# Wygląd 6a: tryb jasny / ciemny (D1030–D1035, T5651–T5679)

Wzorzec: FI `src/shared/theme.ts`, `index.css` @ 9b7fb8c (nagłówki `// adapted from FI …`). Opis dla użytkownika – specyfikacja „## Wygląd i nazwy”.

- **Tokeny** – jedno źródło: `THEME_TOKENS[theme]` (`bg`, `panel`, `hover`, `line`, `lineStrong`, `fg`, `muted`, `dim`, `accent`, `accentSoft`, `warn`,
  `danger`, `onAccent`, `tint`, `side`, `selected`) i `ALIAS_TOKENS[theme]` (dawne nazwy, T5651). `index.css`: jasne w `@theme static`, ciemne w
  `:root[data-theme='dark']` (+ `color-scheme`, `--disabled-action`); test `theme.test.ts` porównuje CSS z tokenami – nowy kolor dopisz w obu miejscach.
- **Dawne nazwy klas** (`lamp`, `lamp-soft`, `rose`, `sea`, `cutoff-*`, `prio-*`) zostają: czyste to `var()` do tokenu (`--color-lamp: var(--color-accent)`),
  `rose-soft`, `sea`, `sea-soft`, `prio-*`, `cutoff*` mają wartości w obu blokach. Nowy kod może pisać `accent`, `danger`, `warn`.
- **Tryb rysowany:** `<html data-theme>` ustawia `applyLook` (`store/machine.ts`) z `prefs.theme` i `prefers-color-scheme` (nasłuch zmiany, raz na okno);
  telefon (`html[data-phone]`) zawsze za systemem (`themeOf`, `startLook` w `mobile/main.tsx`; `meta theme-color` = `themeColor`). Kod, który liczy kolor,
  bierze `useTheme()` (poza Reactem `themeNow()`), nigdy stałej trybu. Klasy Tailwinda idą za `data-theme` same.
- **Jasność** (`themeVars(theme, b)`, inline na `<html>`) działa tylko w ciemnym (`brightnessOf`); ściemnia tła, linie, grafikę (`DIMMED_TOKENS`,
  `DIMMED_ALIASES`), nigdy tekstu ani pasków priorytetu. W jasnym `BrightnessChoice` wyłączony z dopiskiem `BRIGHTNESS_LIGHT_NOTE`.
- **Kolory z danych** – zawsze z `theme`: `poolColor(pool, theme)` (HSL, odcienie `POOL_HUE`, T5653), `categoryStrong` (pasek, obwódka, kropka),
  `categoryFill` / `blockFill` / `blockFillDim` / `blockEdgeDim` / `artFill` (wypełnienia, z jasnością), `barBackground(…, theme, b, set)`,
  `PRIORITY_COLORS[theme]`, `reserveColor(theme)` (= `warn`, T5656). Surowy kolor kategorii nie trafia na ekran jako tło ani tekst.
- **Kontrast:** nowa para tekst/tło → `contrastPairs(theme, b)`; test – oba tryby, ciemny przy każdym `BRIGHTNESS_STEPS` (tekst 4,5 : 1, grafika 3 : 1).
  Wyłączone „Dodaj” arkuszy: `disabled:opacity-(--disabled-action)` (0.91 / 0.78 – `DISABLED_ACTION_OPACITY`, T5654), nie `opacity-50`; wyłączony `.btn-accent` – tło `hover`, tekst `muted` (T5872). Wskazanie (menu, najechanie) nie w kolorze tła: `raised` = `panel`, `side` = `hover` w jasnym (T5873). Fokus w grupie, która przycina – obrys wewnątrz (T5871).
- **Całości** (D1031, `styles/text.css`, warstwa `components`): `white-space: nowrap` tylko na `[data-whole]` i `.num` bez elementów w środku – klasę `num` dawaj liczbie / godzinie, nie oknu ani pudełku ze zdaniami (nowrap się dziedziczy; kontener `.num` zawija zdania, T5870).
- **Bez cieni i gradientów** (D1030): obramowanie `border-line` zamiast `shadow-*`; karty 8 px, przyciski 8 px, chipy 6 px.
- **Elementy wspólne (A2a, T5750–T5755):** `.btn-accent` = pełny akcent + `on-accent` (wyłączony: tło `hover` + `muted`, para `przycisk główny …` w `contrastPairs`); wybrany `.btn` / `.chip` / pozycja `Segmented` – `accent-soft`;
  zasłona okien i arkuszy – `.scrim` (nie `bg-black`); `Section rows` + `Field` (kontrolka z prawej, `stack` – pod nazwą; telefon bez wierszy); `Toggle` 36 × 20 (telefon 32 × 18).
  Test `tests/unit/look-6a-wspolne.test.ts` przegląda źródła ekranów A2a (cienie, czerń, kolory z kodu, kapitaliki).
- **Proces główny:** `windows/windowTheme.ts` – `setThemeSource(pref)` (`nativeTheme.themeSource`), `themeNow()`, `onThemeUpdated`; tło okna przy
  tworzeniu `windowBackground(kind, theme)`; `index.ts` `recolorWindows` – okno główne, panel ikony, „Do Skrzynki” (`recolor`). Pasek pulpitu tylko przy
  tworzeniu – jego okno zmienia wyłącznie `DesktopBar.apply` (D229, `check-code`), stronę maluje jego strona.
- Ikona przy zegarze (`trayIcon.ts`) bez zmian – stałe literały (D1035).
