# Gruntowny przegląd ciągu telefonu (przed PR `claude/telefon` → `main` i wydaniem 1.48.0)

Zlecenie użytkownika (3.12.2026): przegląd dokładny i całkowity; jakość przed kosztem – więcej czasu, agentów i tokenów,
Fable tam, gdzie to potrzebne. Przegląd wieloagentowy jest tu dozwolony (CLAUDE.md globalne §7): nowy obszar, pierwszy
pełny przegląd całości, na polecenie użytkownika. Dotychczas każdy etap TEL0–TEL7b miał osobny `/code-review` – nikt nie
patrzył na całość naraz ani na zgodność z prawdziwym OneDrive (atrapa `tests/mobile/fakeGraph.ts` była zbyt grzeczna:
pierwsza instalacja 3.12 padła na identyfikatorach w dwóch wielkościach liter, T4373–T4375).

## Zakres

Gałąź `claude/telefon` (drzewo `.claude/worktrees/wtel`) względem `origin/main`: ok. 195 plików, +21,5 tys. linii.

| Obszar | Pliki | Ryzyko |
| --- | --- | --- |
| S – synchronizacja | `src/mobile/sync/` (engine, graph, state, scheduler, folders, http) | najwyższe – dane użytkownika |
| V – lustro i powłoka Node | `src/mobile/vfs/` (vfs, idb), `src/mobile/node/` (fs, path, crypto) | najwyższe – trwałość, atomowość |
| H – gospodarz telefonu | `src/mobile/host/`, `src/mobile/phone.ts`, `src/mobile/platform.ts`, `src/mobile/main.tsx` | wysokie – cykl życia, prowadzenie dnia (D805), obecność, powiadomienia |
| A – logowanie | `src/mobile/sync/auth.ts`, `http.ts`, `platform.ts` (signIn, CapacitorHttp), `ios/App/App/Info.plist` | wysokie – bezpieczeństwo (PKCE, tokeny, schemat `regulatedday://`) |
| P – strona komputera | zmiany w `src/main/` (data/dataApi, data/folder, index), `src/shared/sync/` (leader, presence), `src/shared/phoneVersion.ts`, `src/shared/notifyPlan.ts` | wysokie – regresje na PC, zgodność wersji PC ↔ telefon (D810, D815) |
| U – interfejs (kod) | `src/mobile/app/`, zmiany w `src/renderer/` (usePressGesture, ContextMenu, touchBars, sheet, DayGrid, Timeline, TodayPage, ustawienia) | średnie – regresje UI na PC, gesty, dostępność |
| X – UX i UI telefonu (funkcjonalnie) | cała aplikacja oczami użytkownika na iPhonie: każdy ekran i przepływ (logowanie, wybór folderu, pierwsza kopia, Dziś, Tydzień, „+”, Sprawy, Więcej, Szukaj, ustawienia telefonu, powiadomienia, konflikty, brak sieci) | wysokie – czy da się z niej wygodnie korzystać na co dzień |
| R – budowa i wydanie | `.github/workflows/ci.yml` (zadania `ios`, `ios-release`), `scripts/altstore-source.mjs`, `ios/`, `vite.mobile.config.mts`, `tsconfig.mobile.json` | wysokie – wydanie, bramka `RD_CLIENT_ID`, źródło AltStore |
| T – testy | `tests/mobile/`, `tests/e2e-mobile/`, `tests/web/`, nowe `tests/unit/` | wysokie – wierność atrapy wobec prawdziwego Graph/iOS, luki pokrycia |
| D – zgodność z decyzjami | D800–D825, T4000–T4375, `docs/iphone.md`, rozdział telefonu w `docs/specyfikacja.md` | średnie – zachowanie widoczne dla użytkownika |

Poza zakresem: kod PC, którego gałąź nie zmienia (przeglądany w poprzednich ciągach).

## Modele

- Sesja główna (koordynacja, scalanie wyników, plan napraw): **Opus 5.5 · xhigh**.
- Recenzenci obszarów S, V, A: **Opus · max** (pieniądze/granice danych – CLAUDE.md globalne §2); H, P, R, T, X: **Opus · xhigh**;
  U, D: **Opus · high**. X – dwóch recenzentów: Opus (przepływy, funkcje) i **Fable** (świeże oko na intuicyjność).
- Druga, niezależna opinia: **Fable 5.2** – cały obszar S i V (osobny recenzent, nie widzi wyników Opusa) oraz każde
  znalezisko critical/high z dowolnego obszaru.
- Weryfikacja sceptyczna każdego znaleziska critical/high/medium: osobny agent **Opus · xhigh**, który ma je obalić
  (czyta kod, pisze test, który powinien paść); nit/minor bez weryfikacji → „Uwagi na później”.

## Przebieg

1. **Przygotowanie (sesja główna).** `docs/postep.md`, `.claude/rules/telefon.md`, `.claude/rules/dane.md`; `git fetch`;
   potwierdzić, że drzewo `wtel` jest na `claude/telefon` i czyste. Lista plików obszarów: `git diff --name-only origin/main...HEAD`.
2. **Przegląd (workflow, w tle).** Dziesięciu recenzentów obszarów (S, V, H, A, P, U, X, R, T, D) i trzech recenzentów Fable
   (S, V, X) równolegle; każdy czyta całe pliki swojego obszaru (nie tylko diff) i pliki, z którymi się łączą. Każde
   znalezisko: waga (critical/high/medium/minor/nit), `plik:linia`, konkretny scenariusz awarii (wejście → zły wynik),
   propozycja testu, który dziś nie przechodzi. Pytania kontrolne dla wszystkich:
   - co robi **prawdziwy** OneDrive Personal / Graph / iOS WKWebView / AltStore inaczej niż atrapa i symulator
     (wielkość liter identyfikatorów, brak `downloadUrl`, przekierowania `/content` i CORS, `Retry-After`, 410
     `resyncRequired`, pliki w trakcie wysyłania przez OneDrive na PC, nazwy z polskimi znakami, limit 4 MiB, wygaśnięcie
     tokenu po 24 h / 90 dniach, iOS zabijający aplikację w tle, brak pamięci IndexedDB);
   - otwarte po poprawce pierwszej kopii (T4373–T4375, cztery rundy `/code-review` 3.12): część dysku identyfikatora
     z zerem wiodącym albo bez (rclone, abraunegg) – czy Graph przyjmuje obie postacie w żądaniach i jak porównywać bez
     wysyłania postaci, której Graph nie dał (rundy 3–4 odrzuciły dopełnianie i pamiętanie postaci „od Graph” w pamięci);
     czy `eTag`/`cTag` i `If-Match` zmieniają postać między odpowiedziami (fałszywe kopie `-IPHONE-`) – sprawdzić na
     prawdziwych odpowiedziach konta użytkownika (Graph Explorer albo log diagnostyczny telefonu);
   - utrata lub podwojenie danych: konflikty `-IPHONE-`, usunięcia, przeniesienia, przerwany przebieg, dwa urządzenia
     naraz, telefon offline przez wiele dni, starsza wersja na jednym z urządzeń;
   - zachowanie PC bez telefonu jest identyczne jak w 1.47 (regresje);
   - zgodność z D800–D825 i z `docs/iphone.md` (instrukcja dla użytkownika).
   Obszar X (UX i UI, funkcjonalnie – polecenie użytkownika 3.12) patrzy na zachowanie, nie na kod: przechodzi każdy
   przepływ w E2E telefonu (`tests/e2e-mobile/`, WebKit, zrzuty `RD_E2E_SHOTS` na 390×844 i 375×667) i ocenia:
   - ile miejsca zostaje na treść (oś „Dziś” przy otwartej klawiaturze, banerach, pasku „Teraz”, linii synchronizacji);
     czy każdy baner i komunikat da się zamknąć albo zwinąć; czy nic ważnego nie chowa się pod dolnym menu i notchem;
   - cele dotyku (≥ 44 pt), gesty (przytrzymanie, przeciąganie, cofanie) – czy są odkrywalne i czy nie kolidują z
     przewijaniem; czy każda czynność ma drogę bez gestu;
   - czy teksty mówią użytkownikowi, co zrobić (błędy synchronizacji, konflikty, brak sieci, wygasłe logowanie,
     ostrzeżenie o wersji); spójność nazw z wersją na PC; język polski, bez żargonu;
   - pierwsze uruchomienie od zera (logowanie → folder → pierwsza kopia → Dziś) i powrót po tygodniu (podpis AltStore);
   - czego brakuje względem codziennego użycia na PC i co na telefonie powinno działać inaczej (krótsze drogi, mniej
     kroków, domyślne zwinięcia);
   - dostępność: Dynamic Type / powiększenie tekstu, kontrast w jasnym i ciemnym, VoiceOver dla głównych przycisków.
   Znaleziska X to propozycje zmian zachowania widocznego dla użytkownika: każda idzie do użytkownika jako klikalne
   pytanie z rekomendacją (bez zgody hurtem), nie wprost do napraw.
3. **Weryfikacja (ten sam workflow, potokiem).** Każde znalezisko critical/high/medium idzie do weryfikatora zaraz po
   swoim recenzencie; critical/high dodatkowo do Fable. Zostaje tylko to, co potwierdzone (najlepiej testem).
4. **Raport.** `docs/przeglad-telefonu-wyniki.md`: tabela potwierdzonych znalezisk (id P-1…, obszar, waga, `plik:linia`,
   scenariusz, test, wykonawca), osobno „Uwagi na później”; skrót w `docs/postep.md`. Pytania o zachowanie widoczne dla
   użytkownika – klikalne, z rekomendacją (bez zgody hurtem).
5. **Naprawy.** Zadania w `docs/plan.md` z kolumną „Wykonawca” (`.claude/agents/wykonawca-*`: S/V/A/P → `wykonawca-opus`,
   H/R/T → `wykonawca-opus` lub `-sonnet` według przyczyny, U/D → `wykonawca-sonnet`). Każda poprawka z testem, który na
   starym kodzie pada; T-decyzje od **T4390** (T4376–T4389 – zmiany D826–D830) (zakres T4000–T4399; gdy zabraknie – zarezerwować nowy blok w `docs/decyzje-techniczne.md`).
   Podział na sesje: **jedna sesja przeglądu** (workflow), potem **2–3 sesje napraw** równolegle na osobnych gałęziach od
   `claude/telefon` w osobnych drzewach (bez junction, własne `npm ci`): sesja 1 – S+V, sesja 2 – H+A+P, sesja 3 – U+X+R+T+D (X dopiero po odpowiedziach użytkownika);
   „gotowe, gdy”: testy lokalne zielone, `/code-review` na poprawkach (najwyżej 3 rundy), scalone do `claude/telefon`.
   Ta sesja koordynuje i scala.
6. **Zamknięcie.** Pełne `npm test`, `npm run build && npm run lint`, E2E telefonu (Chromium + WebKit), CI na
   `claude/telefon` (z `.ipa`), odbiór na iPhonie, potem PR `claude/telefon` → `main` (po scaleniu `main` do gałęzi –
   od rozgałęzienia `main` poszedł do przodu) i wydanie 1.48.0.

## Gotowe, gdy

Każdy obszar przejrzany przez Opusa, S, V i X także przez Fable; każde znalezisko critical/high/medium potwierdzone albo
obalone z uzasadnieniem; raport w `docs/przeglad-telefonu-wyniki.md`, zadania napraw w `docs/plan.md`, stan w
`docs/postep.md`, wszystko wypchnięte.

## Koszt

Około 13 recenzentów + weryfikatorzy (zwykle 10–30) – więcej niż domyślne 10 agentów na workflow; użytkownik zgodził się
na wyższy koszt. Fable ≈ 2,5× Opus – tylko S, V, X i druga opinia critical/high.
