---
paths:
  - "src/shared/quickLink.ts"
  - "src/mobile/quickLinks.ts"
  - "src/mobile/app/ShortcutSection.tsx"
  - "src/mobile/app/quickAdded.ts"
  - "src/mobile/platform.ts"
  - "src/mobile/phone.ts"
  - "tests/unit/quick-link.test.ts"
  - "tests/mobile/quick-link*.test.ts"
  - "tests/e2e-mobile/link-skrzynka.spec.ts"
---

# Telefon: link aplikacji → „Skrzynka” i skrót „Do Skrzynki” (D1128)

Spec „Link aplikacji i skrót iPhone’a „Do Skrzynki” (D1128)”; D803. Zapis jak z pola – `sprawy-skrzynka.md`.

- Jedyny link: `regulatedday://dodaj?tekst=` (`shared/quickLink.ts`, `QUICK_LINK`). Czytany tylko tekst – wszystko po „tekst=”; nowego
  parametru ani innej czynności link nie dostaje (woła go każda aplikacja). `regulatedday://auth` to logowanie (`sync/auth.ts`), nie link.
- Bez części natywnej: schemat w `Info.plist`, zdarzenie `appUrlOpen` wtyczki `@capacitor/app` (`retainUntilConsumed` – adres, który
  uruchomił aplikację, czeka na pierwszy nasłuch; `Platform.onLink`, rejestrowany w `startPhone` przed wszystkim, co może czekać albo paść).
  Bez `getLaunchUrl` (oddawałby ten sam adres po każdym przeładowaniu).
- `mobile/quickLinks.ts`: lista w `rd.phone.links` zapisana przed zapisem sprawy, zdjęta po udanym; po kolei; ten sam adres w `LINK_TWICE_MS`
  – jeden, dopóki sprawa stoi (`host.linkStands` – po „Cofnij” to nowa); id sprawy nadany przy przyjęciu (`hub.quickAdd({ id })` – sprawa już
  jest, nie powstaje druga); słowa dat od chwili przyjęcia (`at` → `saidAt`). Z ostatniego linku zostaje tylko skrót SHA-1, nie tekst.
- Zapis, gdy `phase` „ready”, nie `busy`, folder otwarty i `host.foreground` (iOS podaje adres przed `didBecomeActive`; `touch` w tle nic nie
  zapisuje); ponawiany po zmianie fazy, `openedOut` i powrocie na pierwszy plan.
- Link z „@” (może postawić blok) czeka na pierwszy przebieg po starcie i powrocie (`linksAwait` w `startSync` i `foreground`, `LINK_RUN_WAIT_MS`)
  – inaczej zapis w starym pliku dnia kończy się kopią `-IPHONE-`, a „Cofnij” odmawia. Zejście z ekranu w trakcie zapisuje go przed tłem.
- Wylogowanie: `links.clear()` (`signOut`, `giveUpCopy('signout')`); czekające linki w liczbie pytania – `linksWaiting` obok
  `pendingChanges` („Inny folder” ich nie traci).
- Dymek i „Cofnij” – `app/quickAdded.ts` `linkSaved` (ten sam `quickAddedToast` co arkusz); czerwony „Nie zapisano jeszcze…” zamyka następna próba. Instrukcja – `app/ShortcutSection.tsx`; nazwy
  czynności Skrótów z angielskimi w nawiasie (polskie „Koduj URL” i „Dyktuj tekst” nie są potwierdzone w dokumentacji Apple).
