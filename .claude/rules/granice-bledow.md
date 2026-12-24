---
paths:
  - "src/renderer/app/ErrorBoundary.tsx"
  - "src/renderer/app/WindowBoundary.tsx"
  - "src/renderer/app/windowGuards.ts"
  - "src/renderer/app/App.tsx"
  - "src/renderer/main.tsx"
  - "src/mobile/app/PhoneApp.tsx"
  - "src/mobile/app/Shell.tsx"
  - "tests/e2e-mobile/**"
---
# Granice błędów okien i błędy stron w E2E telefonu (dryf FI #3, #6, #8; wzór FI T707, T688)

- React 19 odmontowuje cały korzeń przy wyjątku rysowania bez granicy – białe okno do restartu. Każde okno ma granicę (D1042: okno główne, pasek pulpitu,
  panel ikony, „Do Skrzynki”, dźwięk, telefon).
- Ekran: `app/ErrorBoundary.tsx` (`error-boundary`, „Ten widok napotkał błąd”, przyczyna `viewErrorReason` – pierwsza linia ≤ 200 znaków, „Dane na dysku nie zostały
  naruszone.”, „Spróbuj ponownie”, „Wróć do „Dziś”” – nie na samym „Dziś” (`home`), „Otwórz logi” – tylko komputer; `small` – jedna linia z „Spróbuj ponownie”; `resetKey`).
  Miejsca: `App` – treść `<main key={page}>` i kreator; `main.tsx` – korzeń każdego widoku (pasek, panel, quick, sound – `small`); telefon – korzeń `PhoneApp.mount`
  i ekrany powłoki poza oknem („Więcej”, „Telefon i synchronizacja” – `resetKey={tab}`, „Wróć” = `goPage('today')`).
- Części globalne: `app/WindowBoundary.tsx` + `app/windowGuards.ts` (`WINDOW_GUARDS`): część z `onClose` zamyka się w swoim sklepie (paleta `closeSearch`, pomoc
  `closeHelp`, zakres serii `cancelScopeAsk` – jak „Anuluj”, „Na skali” `closeOnScale`, pytanie o usunięcie `cancelDeleteAsk` – „nie”, komunikaty – wszystkie zamknięte)
  i rysuje od nowa (arkusz „Teraz” telefonu `now` – `closeNow`, D1127); bez `onClose` (pasek „Teraz” `head`, banery, świętowanie) – ukryta do zmiany ekranu. Czerwony dymek `windowErrorText`; drugi błąd przed dobrym
  narysowaniem (`Drawn` – efekt po efektach części) – `windowGiveUpText`, część ukryta, bez pętli. Telefon: `PHONE_GUARDS` w `Shell.tsx` (banery do zmiany zakładki,
  arkusz „Dodaj” – `closeQuick`, `LeftNotice`, komunikaty). Renderer nie importuje `src/mobile`.
- Nowa część globalna okna (dialog ze sklepem, nakładka) – w `WindowBoundary` z wpisem w `WINDOW_GUARDS`. Testy: `tests/web/error-boundary*.test.ts`,
  `tests/mobile/shell-error-boundary.test.ts`.
- E2E telefonu: każdy spec bierze `test`/`expect` z `tests/e2e-mobile/page-errors.ts` (automatyczny fixture `pageErrors` oblewa test przy `pageerror`; szum WebKitu
  „Fetch API cannot load … due to access control checks” pominięty – `engineNoise`); pilnuje `tests/unit/e2e-mobile-errors.test.ts`. `server.ts` `close` woła
  `closeAllConnections` (połączenia strony nie trzymają `afterEach`; test `tests/mobile/e2e-server-close.test.ts`).
