# Przegląd ciągu telefonu – wyniki

Data: 3.12.2026. Stan kodu: `claude/telefon` @ `fa5417cc` (przeglądany w drzewie `.claude/worktrees/wprzeglad`).
Plan przeglądu: `docs/przeglad-telefonu.md`. Testy, które dziś padają: `docs/przeglad-telefonu-testy/<id>.test.ts`
(przy naprawie przenieść do `tests/mobile/`, E2E do `tests/e2e-mobile/`, CI do `tests/unit/`).
Numeracja P-1…P-44 jest numeracją tego raportu. Znaleziska recenzenta obszaru P (strona komputera) mają tu id
PK-1…PK-5, żeby się z nią nie myliły; w plikach recenzji i testów to P-1…P-5 (np. `docs/przeglad-telefonu-testy/P-1.test.ts`).

## Kto przeglądał

- Obszary (Opus): S, V, A – **max**; H, P, R, T, X – **xhigh**; U, D – **high**.
- Fable 5.2: osobni recenzenci S (FS), V (FV) i X (FX) oraz druga opinia przy każdym znalezisku critical/high.
- Weryfikatorzy: **Opus · xhigh**, każdy próbował obalić znalezisko (kod + test, który ma paść na `fa5417cc`).
- Przebieg: pierwszy przerwała awaria sieci. Z niego zostały pełne przeglądy U, FX, P, X, H, FV, D, A, a ich znaleziska
  critical/high/medium zweryfikowano teraz. Obszary S, V, FS, R, T przejrzano od nowa w drugim przebiegu i od razu
  zweryfikowano.

## Pokrycie – czego recenzenci nie zdążyli albo nie mogli sprawdzić

- **Nic na prawdziwym iPhonie ani koncie OneDrive.** Wszystko sprawdzano na atrapie (`tests/mobile/fakeGraph.ts`,
  `fakeIdb.ts`), w Chromium i zrzutach WebKit. Sprawy zależne od usług – rozdział „Do sprawdzenia”.
- E2E telefonu w WebKit nie uruchamiano własnym specem (tylko zrzuty zestawu). Ok. 22 zrzuty WebKit nieobejrzane
  (Pokój, Szablony, Rutyny, edytory serii i szablonu, konfigurator kosztów, Historia z usuniętymi, `tel6-tydzien*`).
- Nie w całości: `src/main/data/folder.ts` (~4000 linii) i `hub.ts` poza diffem, `dataApi.ts`, `service.ts` i
  `index.ts` poza diffem; `host.ts` i `engine.ts` czytane w całości tylko przez H i S; `TodayPage.tsx`, `DayGrid.tsx`,
  `Timeline.tsx`, `CasesPage.tsx`, `StepsEditor.tsx`, `MonthGrid.tsx`, `WeekPage.tsx`, `Palette.tsx` – diff i fragmenty.
- Testy przejrzane tylko po nazwach: `notice-permission`, `pdf-view`, `phone-screens`, `preview`, `shell-nav`
  (tests/mobile), `tel6.spec`, `smoke.spec`, `screens.spec`, nowe `tests/unit` (altstore-source, leader-phone,
  presence-device…), `tests/web` (press-gesture, tel6-touch, tel4-today).
- Specyfikacja nie ma rozdziału telefonu (D-5). Nie przejrzano po kolei wszystkich T4000–T4375 – tylko numery związane
  ze znaleziskami. D818 i D821 – bez sprawdzenia szczegółów gestów.
- R: zbudowane `out/mobile` niedostępne (uprawnienia), więc CSP po budowie nieoglądane. Zadanie `ios-release` nigdy
  nie działało na GitHubie (uruchamia się tylko po pushu na `main`).
- Bez urządzenia: klawiatura ekranowa, notch i Dynamic Island, VoiceOver, Dynamic Type, zgoda iOS na powiadomienia,
  pomiary pamięci, prawdziwa IndexedDB WebKit, sesja wysyłania > 4 MiB.

## Liczby

| | Surowe | Po scaleniu duplikatów |
|---|---|---|
| Znaleziska razem | 159 (pierwszy przebieg 103: A 9, D 7, FV 13, FX 23, H 14, P 5, U 11, X 21; drugi 56: S 14, V 8, FS 16, R 9, T 9) | – |
| Weryfikowane (critical/high/medium) | 82 | – |
| Potwierdzone | 71 | **46** (1 critical, 5 high, 29 medium, 11 minor – waga po weryfikacji; P-45 i P-46 ze sprawdzenia na koncie 3.12) |
| Sporne (Opus i Fable różnie co do prawdziwości) | 0 | 0 (3 różnice wagi – „Sporne”) |
| Do sprawdzenia na prawdziwej usłudze | 8 (FS-3 – w P-8, rozdział B) | **5** → po sprawdzeniu 3.12 zostały 2 (U-2, H-5 – iPhone) |
| Obalone | 3 | **3** |
| Na później (minor/nit, bez weryfikacji) | 77 | **56** (10 surowych weszło do potwierdzonych pozycji) |
| Brak weryfikacji | 0 | 0 |

## Potwierdzone

Waga – po weryfikacji (gdy Opus i Fable dali różną, rozdział „Sporne”). Wykonawca: `wykonawca-opus` (opus) albo
`wykonawca-sonnet` (sonnet). Sesja napraw: 1 = S+V, 2 = H+A+P, 3 = U+X+R+T+D. Pozycje z oznaczeniem **[pytanie]**
zmieniają zachowanie widoczne dla użytkownika – idą do napraw dopiero po jego odpowiedzi (rozdział „Pytania”).

| P | Obszar | Waga | Zgłosili | Plik:linia | Znalezisko i scenariusz | Test | Wykonawca | Sesja |
|---|---|---|---|---|---|---|---|---|
| P-1 | V | critical | V-1, FV-1, T-3, X-19 | `src/mobile/phone.ts:106-114`; `src/mobile/vfs/idb.ts:28-51`; `src/mobile/vfs/vfs.ts:341-359`; `src/mobile/sync/engine.ts:445` | Utrata połączenia z IndexedDB (WebKit 273827/277615: iOS zabija proces sieciowy WebKit po godzinach w tle). Baza otwierana raz, bez `onclose` i ponownego otwarcia, bez `onPersistError` – błędy zapisu znikają, `quickAdd` zwraca `ok`. Każdy przebieg pada na `state.get('deltaLink')`, więc push nie rusza; linia pokazuje angielskie „…Refresh the page to try again”. Po zamknięciu aplikacji przepada wszystko od powrotu z tła. Nieudane otwarcie przy starcie – ciche lustro w pamięci. **[pytanie]** | `V-1.test.ts`, `FV-1.test.ts`, `T-3.test.ts` | opus | 1 |
| P-2 | S | high | FS-1, S-13, S-8 | `src/mobile/sync/engine.ts:348-377` (takeRemote), `:736-762` (pushFile), `:662`, `:879`; `src/mobile/sync/graph.ts:260-278` (download) | Lustro nie pamięta treści ostatnio zgodnej z OneDrive ani ostatnio wysłanej. (a) PUT rekordu dochodzi, odpowiedź ginie (sieć, 5xx, uśpienie w tle); druga zmiana przed pull – pull bierze własną wersję za cudzą: kopia `-IPHONE-` z najnowszą zmianą, plik cofnięty; scalanie bez bazy pyta o własne edycje i przywraca usunięte bloki. Usunięcie po zgubionej odpowiedzi wraca po cichu. (b) Zapis PC między listą delty a pobraniem: treść v2 ze znacznikiem v1, następna edycja telefonu – fałszywa kopia. | `FS-1.test.ts`, `S-8.test.ts` | opus | 1 |
| P-3 | V | high | FV-2, V-2, T-2, FS-2 | `src/mobile/vfs/vfs.ts:326-354` (queue), `:200-202` (flushed), `:362-368`, `:540-557`; `src/mobile/sync/engine.ts:548`, `:694-696`, `:739-741`; `src/main/data/editQueue.ts:465-496` | Nieudana paczka zapisu do IndexedDB (transakcja przerwana przy uśpieniu – WebKit 202705, QuotaExceeded) nie wraca do `pending`, `flushed()` połyka błąd. Pamięć ma już nową wersję, więc ponowiony pull pomija plik i zapisuje `deltaLink`: po restarcie stara treść, usunięty rekord wraca (po edycji – także na OneDrive). Kolejka edycji czyta pamięć, uznaje wpis za „applied” i czyści się – edycja offline znika po restarcie. Własny log ze starego lustra (bez If-Match) kasuje linie na OneDrive. | `FV-2.test.ts`, `V-2.test.ts`, `T-2.test.ts`, `FS-2.test.ts` | opus | 1 |
| P-4 | H | high | H-1, PK-2, D-1 | `src/mobile/host/host.ts:453-463` (toBackground), `:586` (planNow); `src/main/data/folder.ts:3859-3861`; `src/shared/sync/leader.ts:239-242`; `src/shared/notifyPlan.ts:118`; `src/mobile/platform.ts:101-108` | `toBackground` robi `noteIdle()` przed planem, więc `soundHere()` = false (T4027 wymaga stanu `used`) i cały plan iOS jest cichy. Plan z tła zastępuje plan z dźwiękiem – „za 5 min” przy zablokowanym telefonie i wyłączonym PC przychodzi bez dźwięku i wibracji. Plan z `schedulePlan` w tle też cichy. Łamie D806, D819/T4189, TEL-5.1 (a). | `H-1.test.ts`, `P-2.test.ts`, `D-1.test.ts` | opus | 2 |
| P-5 | A | high | A-1, D-2, U-1, X-2 | `src/mobile/app/Connect.tsx:173-179`; `src/mobile/phone.ts:425-437`, `:449-456`, `:311` | Link „wyloguj” na ekranie folderu (Więcej → Telefon → „Inny folder”) woła `signOut()` od razu. Bez sieci albo przy wygasłym logowaniu ostatni przebieg nic nie wysyła, a `vfs.reset()` kasuje niewysłane zmiany. Ustawienia telefonu pytają („Wyloguj – N zmian przepadnie”), ten link nie – wbrew D825 p. 2 i T4194. Komunikat „inne konto” sam kieruje do „wyloguj”. **[pytanie]** | `A-1.test.ts`, `D-2.test.ts`, `U-1.test.ts`, `X-2.test.ts` | opus | 2 |
| P-6 | X | high | X-1 (FX-10 – uwaga uboczna) | `src/main/data/hub.ts:628-634`; `src/main/data/folder.ts:3826-3831`; `src/mobile/sync/engine.ts:367-373`; `src/renderer/app/Questions.tsx:128-146` | Na telefonie kopia `-IPHONE-` ma zmianę telefonu, a plik – wersję PC; pytanie pokazuje plik jako „tutaj” / „Zostaw moje”. „Zostaw moje” zostawia wersję komputera i usuwa kopię z OneDrive; wersja telefonu zostaje tylko w lokalnej historii telefonu (niesynchronizowanej). Pola różne po obu stronach też są pytaniami z odwróconymi rolami; pytania kolejki mają role poprawne. „Przyjmij nowsze” działa dobrze. **[pytanie]** | `X-1.test.ts` (E2E, `setTimeout(240_000)`) | opus | 3 |
| P-7 | S | medium | S-3, FS-4, T-1 | `src/mobile/sync/engine.ts:789-812` (pushRemoval), por. `:776` (resolveConflict, T4077) | DELETE z If-Match dostaje 412, gdy zmienił się sam eTag (ta sama treść i cTag) – telefon pobiera plik i przywraca rekord; usunięcie przepada bez komunikatu, a notatka `.removed` i tak idzie (PC pokazuje w „Ostatnio usunięte” rekord, który istnieje). Dziś wyścig wewnątrz przebiegu albo opóźniona delta; jeśli OneDrive Personal odrzuca eTag z delty w If-Match – każde pierwsze usunięcie (wtedy high, a przy 412 także dla świeżego eTag – critical). | `S-3.test.ts`, `FS-4.test.ts`, `T-1.test.ts` | opus | 1 |
| P-8 | S | medium | S-4, FS-3 | `src/mobile/sync/engine.ts:539-541`, `:555-561`, `:520`, `:696` | Plik z delty, którego `parentReference.id` nie pasuje do znanego folderu (inna postać id, zero wiodące – zmiany postaci Graph z 2024–2025), jest pomijany przed `seen.add`. Pełna lista (410, ponowiona kopia) usuwa go z lustra, delta przyrostowa gubi zmianę i przesuwa link; folder z obcą postacią rodzica wyrzuca cały podkatalog. Niewysłana zmiana kończy się kopią `-IPHONE-`. | `S-4.test.ts`, `FS-3.test.ts` | opus | 1 |
| P-9 | S | medium | S-1, FS-6 (c) | `src/mobile/host/host.ts:389-392` (applyExternal); `src/main/data/editQueue.ts:319-327`, `:444-490`; `src/main/data/records.ts:72-91` | Zapis synchronizacji idzie poza `queue.exclusive` (A3-03), choć `EngineDeps.apply` obiecuje „the data folder's turn”. Kolejka czyta rekord, czeka na migawkę historii, synchronizacja kładzie wersję PC (nowy eTag), kolejka zapisuje starą treść z nowym eTag – push przechodzi, zmiana komputera ginie bez kopii i pytania. | `S-1.test.ts`, `FS-6.test.ts` (c) | opus | 1 |
| P-10 | S | medium | S-2, FV-3, FS-6 (a, b) | `src/mobile/sync/engine.ts:369-375` (takeRemote), `:396-419` (moveFiles), `:801-811` (pushRemoval); `src/mobile/vfs/vfs.ts:225-235` | `takeRemote` i `moveFiles` czekają na zapis kopii `-IPHONE-` i potem bezwarunkowo kładą wersję OneDrive (`dirty: 0`) – zmiana telefonu zapisana w tej przerwie nie trafia ani do pliku, ani do kopii. `pushRemoval` po 412 (dwa żądania) nadpisuje plik odtworzony w tym czasie. | `S-2.test.ts`, `FV-3.test.ts`, `FS-6.test.ts` (a) | opus | 1 |
| P-11 | S | medium | S-6, V-5, FV-11 | `src/mobile/phone.ts:147-152`, `:386-408`; `src/mobile/host/host.ts:270-272`; `src/mobile/sync/engine.ts:631-669`, `:690-697` | Pierwsza kopia przerwana po partii z `rd.json` (sieć, iOS zabił aplikację). Następny start: `hasFolder()` widzi `rd.json` i otwiera folder na niepełnym lustrze bez słowa; bez sieci – bez końca. Brak `.presence/`, dni, spraw; edycja brakującego rekordu daje fałszywą kopię; po 10 min telefon może prowadzić na niepełnych danych. **[pytanie]** | `S-6.test.ts`, `V-5.test.ts` | opus | 1 |
| P-12 | S | medium | S-5 (FS-13 – pokrewne) | `src/mobile/sync/scheduler.ts:153-154`; `src/mobile/sync/engine.ts:643-649`; `src/mobile/sync/graph.ts:113` | Jeden plik z trwałym 5xx przy pobieraniu wywraca każdy pull (5xx to nie „błąd pliku”), a push rusza tylko po udanym pull – zmiany telefonu nie wychodzą bez końca, linia mówi „chwilowo nie działa”. Ta sama przyczyna blokuje pierwszą kopię. | `S-5.test.ts` | opus | 1 |
| P-13 | S | medium | S-10 (H-5 – pokrewne) | `src/mobile/phone.ts:166-176`; `src/mobile/sync/scheduler.ts:153-154`; `src/mobile/platform.ts:151-152` | Przy zejściu w tło przebieg zaczyna od pull (delta i pobrania; w Personal dwa żądania na plik), push dopiero potem; brak `beginBackgroundTask`. Gdy iOS uśpi aplikację wcześniej, zmiana i obecność „idle” czekają do następnego otwarcia, a PC liczy telefon jako obecny do 10 min. Kolejność nie jest potrzebna (If-Match). | `S-10.test.ts` | opus | 1 |
| P-14 | S | medium | FS-8 | `src/mobile/sync/http.ts:48-57`; `src/mobile/sync/scheduler.ts:95-104`, `:126-146`; `src/mobile/phone.ts:190-199` | `fetch` w WKWebView bez AbortController i limitu (domyślny limit WebKit na iOS = INT_MAX). Półotwarte połączenie: przebieg wisi na „synchronizuję”, `stop()` czeka bez końca – „Inny folder” i „Wyloguj” wiszą z `busy`, pierwsza kopia może utknąć, stan „online” fałszywie trwa. `arrayBuffer()` poza `try` – surowe „Load failed”. | `FS-8.test.ts` | opus | 1 |
| P-15 | S | medium | S-9 | `src/mobile/sync/engine.ts:629-655` (`:651`, `:654`); `src/mobile/phone.ts:398`, `:404-406`; `src/mobile/app/Connect.tsx:188` | Po błędzie jednego pobrania (429/5xx po ponowieniach, zerwane jedno żądanie) pozostałe wątki puli dalej pobierają (do 49 plików) i wołają `progress`, który nadpisuje stan 'error'. Ekran pierwszej kopii wraca do paska „N z M” bez „Spróbuj ponownie” – zostaje zabicie aplikacji. | `S-9.test.ts` | opus | 1 |
| P-16 | S | medium | S-11, X-13 | `src/mobile/phone.ts:218-225`; `src/mobile/sync/scheduler.ts:158`, `:161`; `src/mobile/host/host.ts:233`; `src/mobile/app/PhoneSettings.tsx` | `SyncScheduler` bez `onError`: surowy błąd Graph (status, kod, request-id, plik) nie trafia nigdzie, host loguje tylko do konsoli. Build Release z CI nie ma inspekcji WebView, użytkownik nie ma Maca – błędów z prawdziwego OneDrive nie da się zdiagnozować; „Otwórz logi” z PC zniknęło przy D818. **[pytanie]** (podpięcie `onError` – bez pytania) | `S-11.test.ts` | opus | 1 |
| P-17 | V | medium | FV-5, V-3, FS-5 | `src/mobile/sync/engine.ts:49` (placeOf); `src/main/data/records.ts:153-165` (joinCopy); `src/main/data/hub.ts:1599-1607`; `src/main/data/editQueue.ts:422-426`; `src/main/data/folder.ts:1179-1209`, `:1502-1505` | Telefon nie ma `.history/<rodzaj>/<id>/` (T4002, T4063), a kod `main/data` bierze brak historii za pustą. (a) Kopia konfliktowa rekordu usuniętego celowo na PC – telefon w `joinCopies` przywraca rekord i wysyła go (łamie A3-11). (b) „Przywróć z moją zmianą” przy `removedElsewhere` tworzy rekord bez `id`, `schema`, tytułu – niewidoczny w Sprawach i w „Ostatnio usunięte”. (c) Usunięcia i wersje z telefonu nie istnieją dla PC; PC przywraca z kopii rekord usunięty na telefonie. **[pytanie]** (blokada (a) i (b) – bez pytania) | `FS-5.test.ts`, `V-3.test.ts`, `FV-5.test.ts` | opus | 1 |
| P-18 | V | medium | FV-4, V-4, FS-7 | `src/main/data/folder.ts:3793-3824` (attachmentSweep), `:1604`; `src/main/data/attachments.ts:108-110`; `src/mobile/vfs/vfs.ts:494-513` | Telefon prowadzący (D805) sprząta załączniki po 30 dniach: `removeDir` na lustrze nie zna niepobranego pliku i kończy „sukcesem”, rekord znika z OneDrive, a plik `attachments/<id>/…` zostaje na zawsze (PC nie kasuje folderu bez rekordu – T806; wbrew D410). Przy pliku pobranym zostaje pusty folder. | `FV-4.test.ts`, `V-4.test.ts`, `FS-7.test.ts` | opus | 1 |
| P-19 | V | medium | FV-6, V-7 | `src/mobile/vfs/vfs.ts:171-182`; `src/mobile/vfs/idb.ts:41-44`; `src/mobile/sync/engine.ts:547`, `:819-826`; `src/mobile/host/preview.ts:35` | Raz pobrany załącznik (do 25 MiB) i stare logi zostają w lustrze na zawsze, a start czyta całą bazę jednym `getAll()` do pamięci. Coraz wolniejszy start i rosnące „Dokumenty i dane”; skrajnie – zabicie WebView przy starcie, wyjście tylko przez usunięcie aplikacji (z utratą niewysłanych zmian). **[pytanie]** (bajty w osobnym magazynie – bez pytania) | `FV-6.test.ts` | opus | 1 |
| P-20 | H | medium | H-3 | `src/mobile/host/host.ts:358-381`, `:653-672`, `:715-731`; `src/mobile/phone.ts:190-199`, `:425-437`; `src/mobile/sync/engine.ts:834-841` | `close()` czeka tylko na „Pobierz” (T4191), nie na pobieranie logów dnia i załącznika. Przy zmianie folderu plik starego folderu trafia do lustra nowego po `vfs.reset` (zdarzenia PC z A w dniu i statystykach B), albo `ensureLogs` dopisuje katalog do `fetchedDirs` po wyczyszczeniu – folder B pokazuje dzień bez swoich zdarzeń do restartu. Łamie T4179. | `H-3.test.ts` | opus | 2 |
| P-21 | A | medium | A-4, X-3 (X-16, P-40 – pokrewne) | `src/mobile/phone.ts:337-346` (searchFolders), `:398-408` (firstSync); `src/mobile/app/Connect.tsx:108-111`, `:162-166`, `:185-221`; `src/mobile/sync/auth.ts:144` | Ślepe uliczki pierwszego uruchomienia. (a) Odrzucony token przed ukończeniem pierwszej kopii: `firstSync` daje 'error' zamiast 'auth', ekran ma tylko „Spróbuj ponownie” i „Inny folder”, komunikat odsyła do niedostępnych „Ustawień telefonu”. (b) Nieudane szukanie folderów (bez sieci, błąd Graph) zostawia `found = null`: ekran stoi na „Szukam folderów…” bez „Szukaj ponownie”; wyjście tylko przez „wyloguj” albo zabicie aplikacji. **[pytanie]** | `A-4.test.ts`, `X-3.test.ts` | opus | 2 |
| P-22 | X | medium | FX-8, X-4 | `src/mobile/app/PhoneSettings.tsx:15-22` (syncText); `src/mobile/app/Shell.tsx:86-93`; `src/mobile/sync/scheduler.ts:44-49`, `:157-159` | Plik odrzucony przez OneDrive (przebieg 'idle' z `failed`): `syncText` czyta `message` tylko w 'auth'/'error' – linia i Więcej → Telefon mówią „1 zmian do wysłania.” albo, przy odmowie pobrania, „Zsynchronizowano o HH:MM.”. Komunikat z T4081 nie pojawia się nigdzie. **[pytanie]** | `FX-8.test.ts`, `X-4.test.ts` | sonnet | 3 |
| P-23 | X | medium | X-5 | `src/mobile/app/Shell.tsx:86-94`, `:239`; `src/mobile/sync/engine.ts:172-177`; `src/mobile/sync/graph.ts:84-106` | Długi komunikat w linii synchronizacji (`shrink-0`, jedna linia, np. RootGoneError – 133 znaki) wychodzi poza ekran: `scrollWidth` 640 przy 390, w WebKit cała strona przewija się w bok o 250 px, a rada „co zrobić” jest ucięta. **[pytanie]** (samo usunięcie przewijania w bok – bez pytania) | `X-5.test.ts` (E2E) | sonnet | 3 |
| P-24 | X | medium | FX-2, X-6 | `src/renderer/features/today/TodayPage.tsx:716-722`, `:819-845`, `:1262-1331`; `src/renderer/features/plan/BlockEditor.tsx:262-263` | „+ Blok” w „Dziś” tworzy szkic, który „×”, tło i ściągnięcie arkusza zapisują (D461); odrzucić go można tylko klawiszem Esc, którego iPhone nie ma, a podpowiedź mówi „Esc – odrzuć”. Tydzień ma „Dodaj · Anuluj” i nietknięty szkic zamyka bez zapisu. Łagodzi: dymek „Cofnij” przez 10 s. **[pytanie]** (podpowiedź bez „Esc” – bez pytania, jak T4266) | `X-6.test.ts` (podpowiedź; reszta po decyzji) | sonnet | 3 |
| P-25 | X | medium | FX-3, X-7 | `src/renderer/components/ContextMenu.tsx:236-323` (SheetMenu); `src/renderer/components/sheet.tsx:22`; `tests/e2e-mobile/tel6.spec.ts:249` | Arkusz menu (przytrzymanie bloku, „⋯”) nie ma „×”, „Anuluj” ani uchwytu – zamyka go tylko dotknięcie tła. Długie menu (trwający blok) zajmuje 92 % ekranu: pod paskiem stanu zostaje 8–20 pt (iPhone 13–16 Pro), 33 pt na SE. Test E2E zamyka menu klikiem w y=30, czyli na urządzeniu w pasku stanu. **[pytanie]** | zarys: `tel6.spec` – „×” ≥ 44 pt zamyka arkusz zamiast kliku w y=30 | sonnet | 3 |
| P-26 | X | medium | FX-5, X-10 (część) | `src/renderer/widget/QuickApp.tsx:115-138`; `src/mobile/app/Shell.tsx:193-219`; `src/shared/quickList.ts:56` | Szybki wpis „+” ma tylko pole: zapis klawiszem return, placeholder „Enter zapisuje, Esc zamyka”, brak przycisku. „×”, tło i Esc odmontowują `QuickApp` – wpisany tekst przepada (na PC zostaje). Pytanie po wklejeniu listy („· Enter · Esc – jeden tytuł”) ma wybór nieosiągalny na iPhonie. **[pytanie]** | zarys: `phone-quick-save` zapisuje; tekst przeżywa zamknięcie | sonnet | 3 |
| P-27 | X | medium | FX-12, X-12 | `src/mobile/app/PhoneSettings.tsx:75-81`; `src/mobile/host/host.ts:171`, `:213`, `:346-355`, `:509-549`; `src/mobile/platform.ts:87-92`, `:101-105` | Przełącznik powiadomień jest domyślnie włączony, iOS pyta o zgodę bez kontekstu ok. 1,5 s po pierwszej kopii. Po odmowie host zna stan (`noticesBlocked`), ale ekran nic nie mówi – przełącznik dalej „włączony”, „za 5 min” po cichu nie przychodzi. Instrukcja (`iphone.md:120`, TEL-5.1) mówi „włącz, a iOS zapyta”. **[pytanie]** | zarys: `phone-screens.test.ts` z atrapą hosta 'denied' | sonnet | 3 |
| P-28 | X | medium | FX-1, X-8 | `src/renderer/features/today/TodayPage.tsx:870-940` (`:888`, `:891-892`, `:915`) | Nagłówek dnia na telefonie to dwa stałe wiersze nad osią – 129 pt, w tym 16 pt pustych odstępów z dwóch zerowych wierszy flex i nieczynne „Dziś” (rolę pełni dolne menu). Przewijana treść: ok. 50 % ekranu iPhone'a 13, 46 % SE; po D827/D830 nagłówek zostaje największym stałym elementem. **[pytanie]** (usunięcie pustych odstępów – bez pytania) | zarys: `tel4.spec` – `day-head` ≤ 60 pt na 390×664; zmienić `tel4.spec:364-388` | sonnet | 3 |
| P-29 | X | medium | FX-13 | `src/renderer/lib/undoKey.ts:19`, `:35`; `src/renderer/store/undo.ts:312`, `:322`; `src/renderer/store/ui.ts:336`; `docs/iphone.md:136-137` | Stos cofania (N23, 20 zmian) działa na telefonie, ale po zniknięciu dymku (10 s) nic go nie wywołuje – `undoLast` tylko z Ctrl+Z (Cmd+Z odrzucane). Brak części funkcji PC (D802); instrukcja wymienia „cofanie” wśród gestów. **[pytanie]** | zarys: menu „⋯” → „Cofnij: …” woła `undoLast()` | sonnet | 3 |
| P-30 | X | medium | FX-14, X-14 | `src/mobile/index.html:6`; `capacitor.config.json` (brak `ios.zoomEnabled`); `src/renderer/styles/index.css:120`; `src/renderer/features/settings/MachineSections.tsx:165`; `settingsIndex.ts:62` | Tekst 10–13 px (Kalendarz 10 px – poniżej 11 pt z HIG), rozmiary w px, więc iOS „Większy tekst” nic nie zmienia; powiększanie palcami zablokowane w dwóch miejscach (`maximum-scale=1` i Capacitor `zoomEnabled` = NO); „Skala interfejsu” tylko na PC. Brak jakiejkolwiek drogi do większego tekstu. **[pytanie]** | zarys po decyzji (`zoom` przy `html[data-phone]` + przeliczenie współrzędnych gestów) | opus | 3 |
| P-31 | X | medium | FX-15, X-15 | `src/renderer/features/calendar/MonthGrid.tsx:202`, `:210-233`, `:267`, `:281` | Kalendarz na 375 pt: dwucyfrowy numer dnia nachodzi na kropkę energii (22 z 31 dni, oba silniki); „+2 sesje”, „święto UK”, „skrócona sesja UK” ucięte do „świ…” – pełne nazwy tylko w `title`, który na dotyku nie działa. **[pytanie]** (nachodzenie – bez pytania) | `FX-15.test.ts` (E2E) | sonnet | 3 |
| P-32 | X | medium | FX-16 | `src/renderer/features/steps/StepsEditor.tsx:194-234` | Wiersz kroku na telefonie: ↑, ↓, pole wyboru, nazwa, czas, „×” – na nazwę zostaje 77–85 pt (ok. 9 znaków, „Drugi kr”). Dotyczy też Spraw, Szablonów i Serii; strzałki weszły w T4266. **[pytanie]** | `FX-16.test.ts` (E2E) | sonnet | 3 |
| P-33 | D | medium | D-3 | `src/shared/sync/versions.ts:22-25` (FRESH_MS); `src/shared/phoneVersion.ts:31-41`; `src/main/data/presenceStore.ts:135`; `src/mobile/host/host.ts:486` | Ostrzeżenie D810 („na PC nowsza wersja”) tylko dla urządzenia aktywnego w ostatnich 10 min (T4019). Telefon uruchomiony rano widzi obecność PC z wieczora jako starą – baneru nie ma; po 10 min od zamknięcia PC baner znika. D810 nie ma warunku obecności, `iphone.md:143` obiecuje „stały baner”, TEL-7.1 ma to jako błąd blokujący. **[pytanie]** | `D-3.test.ts` | sonnet | 3 |
| P-34 | S | minor | T-5, S-12, FS-10 | `src/mobile/sync/engine.ts:464`, `:532-553` | Ten sam element dwa razy w jednej delcie (Graph: „use the last occurrence”) – oba wystąpienia idą do pobrań; plik przemianowany i zmieniony zostawia ducha pod starą nazwą, którego pełna lista nie usuwa; edycja ducha wskrzesza rekord na OneDrive. Wyzwalacz: zmiana i przemianowanie w trakcie stronicowania jednego pull. | `T-5.test.ts` | opus | 1 |
| P-35 | H | minor | H-2 | `src/mobile/host/host.ts:653-672`, `:926-929`; `src/mobile/sync/engine.ts:547` | Bez sieci dzień sprzed ponad 98 dni odmawia („Logi dnia … są tylko na OneDrive”), choć jego logi są w lustrze; tydzień ten sam dzień pokazuje. Tylko po świeżym starcie przy działającym silniku. **[pytanie]** | `H-2.test.ts` | sonnet | 2 |
| P-36 | H | minor | H-4 | `src/mobile/main.tsx:22-27`; `src/mobile/phone.ts:117-125`, `:276-277` | Nieudany odczyt IndexedDB przy starcie (po udanym otwarciu) daje fazę 'signin' bez `clientReady`: ekran bez żadnego przycisku z fałszywym „Ta wersja aplikacji nie ma jeszcze rejestracji w Azure…” – może skłonić do reinstalacji (utrata kopii). **[pytanie]** | `H-4.test.ts` | sonnet | 2 |
| P-37 | A | minor | A-3 | `src/mobile/phone.ts:88-103`; `src/mobile/platform.ts:76-80`; `src/mobile/sync/config.ts:19` | Token odświeżania (`Files.ReadWrite` – cały OneDrive, do 90 dni) leży jawnym tekstem w Preferences (UserDefaults, `CapacitorStorage.rd.phone.auth`), który trafia do kopii iCloud/iTunes. Ekspozycja głównie przez nieszyfrowaną kopię iTunes przeniesioną poza profil Windows. | `A-3.test.ts` | opus | 2 |
| P-38 | P | minor | PK-1 | `src/shared/sync/presence.ts:97`; w 1.47: `origin/main:src/shared/nightInstall.ts:109`, `origin/main:src/main/index.ts:1478` | Telefon zapisuje obecność z `appVersion` i `versions: []`; PC 1.47 (nie zna `device`) uznaje, że ta wersja działa „na innym komputerze krócej niż 24 h” i co noc wstrzymuje instalację nocną. Instaluje dopiero przy autostarcie, wyjściu albo ręcznie; przejściowe (PC ≤ 1.47 przy telefonie ≥ 1.48). | `P-1.test.ts` | opus | 2 |
| P-39 | X | minor | FX-6, U-3, X-10 (część) | `src/renderer/features/search/Palette.tsx:57`, `:92`; `records.ts:80`; `features/help/HelpDialog.tsx:80`; `BlockEditor.tsx:263`; `TodayPage.tsx:1335`; `QuickApp.tsx:122`; `DeleteDialog.tsx:31`; `UnsavedRuleDialog.tsx:25` | Teksty klawiatury i myszy na telefonie: pusta paleta „Szukaj” pokazuje „Ctrl+N…” i „Skróty klawiszowe · F1” (bierze surowe `COMMANDS` – wbrew T4258), „Jak to działa” mówi „Ctrl+K” (T4259), „Esc – odrzuć”, „Enter dodaje kolejny”, „Kliknij”. **[pytanie]** (paleta i pomoc – dokończenie T4258/T4259) | `FX-6.test.ts` | sonnet | 3 |
| P-40 | X | minor | FX-11 | `src/mobile/app/Shell.tsx:86-94`; `src/mobile/app/PhoneSettings.tsx:18`, `:64-69`; `src/mobile/sync/auth.ts:144` | Wygasłe logowanie po konfiguracji: jedyny sygnał na „Dziś” to linia 11 px; dotknięcie prowadzi do ustawień z „Zaloguj ponownie” (dwa dotknięcia). Linia w 'auth' nie podaje liczby czekających zmian; komunikat w ustawieniach odsyła do „(Ustawienia telefonu)”, w których użytkownik już jest. **[pytanie]** | zarys po decyzji | sonnet | 3 |
| P-41 | X | minor | FX-7 | `src/shared/sync/syncLines.ts:64`; `src/main/widget.ts:710`; `src/mobile/host/host.ts:300`; `src/mobile/phone.ts:222` | Bez sieci, przy wygasłym logowaniu albo błędzie pasek „Teraz” na telefonie mówi „OneDrive nie działa na tym komputerze” (stan podaje już linia synchronizacji; telefon to „ten telefon” – D816). Podobnie `sync:clock` („…sprawdź czas w Windows”). **[pytanie]** | zarys: `tests/mobile/host.test.ts` – host offline bez linii „na tym komputerze” | sonnet | 3 |
| P-42 | X | minor | FX-4 | `src/renderer/features/plan/BlockEditor.tsx:404`; `src/renderer/features/today/TodayPage.tsx:1186-1210` (BlockSheet ok. 1280-1330) | „Start”, „Przenieś na…”, „Usuń” są na końcu przewijanego arkusza bloku (treść 1,9–2,6 wysokości widocznego arkusza – jedno–półtora przewinięcia); menu po przytrzymaniu nie ma „Start” (menu wspólne z PC – D528). **[pytanie]** | zarys po decyzji | sonnet | 3 |
| P-43 | R | minor | R-1 | `.github/workflows/ci.yml:266-275` | Krok „Build the .ipa” bez `shell: bash` = `bash -e` bez pipefail: `xcodebuild … \| tail -n 40` ukrywa kod 65, a `test -d App.app` przepuszcza paczkę bez pliku wykonywalnego. Błąd tylko dla Release/iphoneos trafia do wydania i źródła AltStore bez możliwości podmiany. | `R-1.test.ts` | sonnet | 3 |
| P-44 | R | minor | R-2 | `docs/iphone.md:83-91`, `:96-104`, `:167` | Instrukcja poleca najpierw AltServer „Sideload .ipa” – takiej aplikacji nie ma w My Apps, AltStore jej nie odnawia ani nie aktualizuje (notatki AltServer 1.5). Ryzyko dla każdego, kto tak zainstaluje (u użytkownika 3.12 licznik w My Apps jest – aplikacja odnawiana). | `R-2.test.ts` | sonnet | 3 |
| P-45 | S | medium | sprawdzenie na koncie 3.12 | `src/mobile/sync/folders.ts:78-90` (findDataFolders); `src/mobile/sync/graph.ts:238` (search); `src/mobile/phone.ts:337-346` | Prawdziwe wyszukiwanie OneDrive zwróciło **500** `generalException` „Error Calling Substrate Search”; ta sama prośba w następnym uruchomieniu, kilka minut później – 200 z wynikiem (jedna odpowiedź 500, więc częstość nieznana). Telefon szuka folderów danych wyłącznie wyszukiwaniem, bez ponowienia przy 5xx: pierwsze łączenie kończy się błędem (a dziś – P-21 (b) – ekranem bez wyjścia). Poprawka: ponowienie 5xx w `search` (jak inne GET) i „Szukaj ponownie” z P-21. | zarys: `folders.test.ts` – `FakeDrive` odpowiada 500 na pierwsze `search`, `findDataFolders` znajduje folder | sonnet | 2 |
| P-46 | S | medium | T-6 (sprawdzenie na koncie 3.12) | `src/mobile/sync/engine.ts:473-560` (applyChanges), `:444-470` (listChanges) | Delta folderu na OneDrive Personal: plik przeniesiony **poza** folder danych nie przychodzi wcale (ani `deleted`, ani z obcym rodzicem); folder przeniesiony **do środka** przychodzi bez swoich plików. Telefon trzyma ducha (edycja wskrzesza plik na OneDrive) albo nie widzi przeniesionych plików – aż do 410 albo ponownej kopii (pełna lista je wyrównuje). Folder przywrócony z Kosza przychodzi z plikami. Rzadkie w RD (ręczne przenoszenie w OneDrive). Poprawka: folder nowy dla lustra z delty → `fetchDir` jego zawartości; pełna lista bez linku raz na dobę. | zarys: `sync.test.ts` – `FakeDrive` przenosi folder z plikiem do środka; po pull plik w lustrze | opus | 1 |

### Critical i high – dowód i propozycja poprawki

**P-1 (critical) – utrata połączenia z IndexedDB.** Dowód: test na prawdziwym `startPhone` nad `FakeIdb`, w którym od
chwili `dead = true` każda transakcja starego połączenia rzuca `UnknownError`. Zmiana po powrocie z tła zwraca `ok`,
`sync = { state: 'error', pending: 1, message: 'Connection to Indexed Database server lost…' }`, na OneDrive nic, po
restarcie nic. Kontrola bez zerwania przechodzi. WebKit 277615 (iOS 17.6–18.4, aplikacje Capacitor, godziny w tle)
zamknięto jako duplikat 309386 (III 2026): poprawka pozwala tylko na **nowe** `indexedDB.open()`, stare połączenie
zostaje martwe – aplikacja, która nigdy nie otwiera bazy ponownie, traci dane na każdej wersji iOS. Poprawka:
(1) wspólny, wymienialny uchwyt połączenia dla `IdbVfsPersistence` i `IdbSyncPersistence`; przy `onclose`,
`UnknownError`/`InvalidStateError` – jedno ponowne `openPhoneDb()` z limitem czasu, zapis całego lustra i stanu
silnika z pamięci; (2) `onPersistError` w `storage()`; (3) mała transakcja kontrolna w `foreground(true)` przed
`scheduler.start()`; (4) push nie może zależeć od odczytu stanu z bazy (`deltaLink` i foldery w pamięci silnika po
`init()`), a odrzucenie `markSynced` po udanym wysłaniu nie przerywa pętli; (5) polski komunikat zamiast tekstu
WebKit; (6) lustro w pamięci przy starcie tylko z widocznym komunikatem. Sposób powiadomienia użytkownika – odpowiedź 3.12: naprawa sama.

**P-2 (high) – fałszywe kopie `-IPHONE-` przy zgubionej odpowiedzi i nieaktualnym znaczniku.** Dowód: Opus i Fable
– 8 przypadków na `SyncEngine` + `FakeDrive`, 6 pada (zgubiona odpowiedź PUT + druga zmiana; 503 po wykonanym PUT;
zgubiona odpowiedź + usunięcie – rekord wraca bez kopii; trzy warianty zapisu PC między listą a pobraniem – Personal
bez linku, link nieaktualny, link z bieżącą treścią). `merge3(undefined, …)` z wyborem jak w `joinCopy` przywraca blok
usunięty w drugiej zmianie. Poprawka: w `StoredEntry` skrót treści ostatnio zgodnej z OneDrive (`base`, z
`applyRemote`/`markSynced`) i skrót ostatnio wysyłanej (`sent`, utrwalony przed PUT). W `takeRemote` przy
`dirty > 0`, tym samym `meta.id` i skrócie równym `base` albo `sent` – tylko `setMeta`, zmiana idzie z nowym eTag;
ta sama reguła w `moveFiles`, `pushRemoval` i dla nagrobka. `GraphClient.download()` oddaje element przeczytany razem
z linkiem, a `applyChanges`/`fetchItems`/`resolveConflict` zapisują jego meta. Zamyka też FS-9.

**P-3 (high) – nieudany zapis do IndexedDB nie jest ponawiany.** Dowód: cztery niezależne zestawy testów (FV-2 –
nowy plik i usunięcie; V-2 – kolejka edycji po restarcie `{ note: 'a', dirty: false }`; T-2 – zmiana z PC, usunięcie
i wskrzeszenie na OneDrive; FS-2 – log komputera i własny log, linia `{n:2}` skasowana z OneDrive). Komentarz w
`pull()` („the same changes come again … and are applied whole”) jest fałszywy: drugi pull pomija plik na podstawie
pamięci (`engine.ts:548`). Poprawka: ścieżki nieudanej paczki wracają do `pending` (wpis brany z pamięci w chwili
zapisu); `unpersisted()` albo ścisłe `flushed()`; `saveFolders`, `RETRY_KEY`, `deltaLink`, `lastPush` dopiero po
potwierdzeniu pełnego zapisu, inaczej pull odrzuca; własne pliki ze znanym meta wysyłane z If-Match, przy 412
`joinOwn` (nowa T zastępująca część T4064). Utrata połączenia całkiem – P-1.

**P-4 (high) – ciche powiadomienia z tła.** Dowód: trzy zestawy (H-1, PK-2, D-1; Opus i Fable): na pierwszym planie
`start5:s1` ma `silent: false`, po `toBackground()` ostatni plan dany iOS – `silent: true`, także bez żadnego PC i po
tło → pierwszy plan → tło; przy obecnym PC `used` cisza zostaje (zgodnie z D806). `@capacitor/local-notifications`
8.3.1 ustawia `content.sound` tylko przy niepustym `sound`, więc iOS nie gra i nie wibruje. Poprawka: dźwięk planu iOS
liczony tak, jakby telefon był w użyciu (`soundHere(…, { asUsed: true })` → `soundComputer` z `self.state: 'used'`)
tylko w `planNow`; `notifyNow` i dźwięki paska bez zmian (T4027). Sama zmiana kolejności w `toBackground` nie
wystarczy – `schedulePlan` w tle też planuje. Nowa T uzupełniająca T4027, T4163, T4165, T4189. Bez pytania: przywraca
zachowanie z D806/D819.

**P-5 (high) – „wyloguj” bez pytania.** Dowód: cztery zestawy, w tym przepływ na prawdziwym `phone.ts` nad
`FakeDrive` w stanie offline i 'auth': jedno dotknięcie `phone-signout` – `location.reload`, brak kopii, brak konta,
0 plików na OneDrive. Kontrola w ustawieniach telefonu przechodzi („Wyloguj – 1 zmian przepadnie”). Poprawka: wspólny
dwuetapowy przycisk (`SignOutButton`) dla `PhoneSettings` i `FolderScreen`, liczba z `pendingChanges()` w chwili
pytania (i ponownie po ostatnim przebiegu – jak `chooseFolder`), przy 'auth' najpierw „Zaloguj ponownie” (T4194);
bez kopii (pierwsze łączenie) – jedno dotknięcie; osobny test id dla linku na ekranie folderu; liczba zmian w
komunikacie `phone.ts:311`; `iphone.md:160`, `:172`. Przy okazji: liczba powinna obejmować dziennik i kolejkę
(FV-12 + H-7 w „Na później”). Wariant – odpowiedź 3.12: pytanie jak w ustawieniach.

**P-6 (high) – odwrócone role w pytaniu o konflikt na telefonie.** Dowód: E2E (Chromium) i test jednostkowy Fable:
`copyConflicts = { mine: 'Wymienić filtr wody', theirs: 'Wymienić filtr w kuchni' }` – „tutaj” to wersja PC, po
„Zostaw moje” OneDrive ma wersję PC, kopia usunięta, wersja telefonu tylko w `/rd/.history/…_conflict_…` telefonu.
Poprawka: dla kopii ze znacznikiem `PHONE_COPY_MARK` na urządzeniu `phone` odwrócić role spójnie w `hub.questions()`
(`mine`/`theirs` i `at`/`theirsAt`, inaczej „Przyjmij nowsze” zacznie wybierać odwrotnie) i w `hub.resolve()` (choice);
rozpoznanie znacznika do `@shared/data/paths`; gałęzie bez pytania w `records.joinCopy` bez zmian. Podpisy wersji
(nazwy urządzeń) – odpowiedź 3.12: tak. Rozważyć zostawienie kopii komputerowi do migawki. Ujednolicić `iphone.md:155` i `:176`.

## Sporne

Żadne znalezisko nie jest sporne co do prawdziwości: tam, gdzie były dwie opinie, Opus i Fable potwierdzili je
oboje. Do rozstrzygnięcia przez koordynatora zostają **trzy różnice wagi** (przyjęto wagę wyższą):

| P | Opinie | Przyjęto |
|---|---|---|
| P-1 | V-1: Opus i Fable – critical (cicha, nieodwracalna utrata wszystkich zmian od powrotu z tła; wyzwalacz udokumentowany dla Capacitora). FV-1: Opus i Fable – high (częstość na iOS 26 nieznana, linia pokazuje błąd). T-3: obaj high. | critical; obniżyć do high, jeśli realCheck pokaże, że WebView zawsze przeładowuje się razem z procesem sieciowym |
| P-3 | FV-2, T-2: obaj high. V-2: Opus medium (wymaga zbiegu warunków, z siecią naprawia się samo), Fable high (wyzwalacz przy każdym zejściu w tło – WebKit 202705). FS-2: Opus medium (wariant (b) wymaga niesymetrycznej awarii), Fable high (złamany niezmiennik delty, brak samonaprawy). | high |
| P-5 | D-2, U-1: obaj high. A-1, X-2: Opus high, Fable medium (strata tylko bez sieci lub przy 'auth', ścieżka poboczna, główna droga pyta). | high (wbrew D825, nieodwracalne) |

## Do sprawdzenia na prawdziwym OneDrive / iPhonie

Użytkownik nie ma Maca, więc Safari Web Inspector odpada. Do części kroków wystarczy przeglądarka na PC
(Graph Explorer: <https://developer.microsoft.com/graph/graph-explorer>, zalogowany kontem z folderem danych, zgoda
`Files.ReadWrite`). **W folderze danych tylko odczyty; zapisy wyłącznie w nowym folderze `rd-test` poza nim**, na
koniec go usunąć. Wyniki (bez treści plików) – do `docs/postep.md` i do T-decyzji.

### Wyniki sprawdzenia na prawdziwym koncie (3.12, kroki 1–8)

Zamiast Graph Explorera – skrypt `docs/przeglad-telefonu-testy/graph-sprawdz.mjs`, uruchomiony z Claude Code:
logowanie kodem urządzenia na kliencie telefonu (`RD_CLIENT_ID`, tenant `consumers`, te same zakresy), te same postacie
żądań co `graph.ts` (id małymi literami w adresie, `If-Match` z eTagiem w postaci, w jakiej przyszedł). W folderze
danych – tylko odczyty; zapisy wyłącznie w dwóch folderach testowych, potem do Kosza. Poniżej wnioski, bez wartości
identyfikatorów.

- **Postać id (S-7, T-4, FS-9 – rozstrzygnięte, bez naprawy na tym koncie).** Konto ma id nowej postaci:
  `<16 hex dysku, WIELKIE>!s<32 hex>`, bez zera na początku; eTag `"{GUID},n"`, cTag `"c:{GUID},n"`. W wyszukiwaniu,
  GET po id, GET po ścieżce, delcie (615 pozycji, 3 strony) i odpowiedzi PUT – id, `parentReference.id`, eTag i cTag są
  **identyczne znak po znaku**. Id małymi literami Graph przyjmuje w GET, delcie, PUT `items/{id}:/…:/content`,
  DELETE, PATCH i `restore` (założenie T4373 potwierdzone). Fałszywych kopii `-IPHONE-` z postaci znaczników na tym
  koncie nie będzie. Gałąź `tagKey` dla base64 (`"a…"`) – nie do sprawdzenia tutaj (konta starej postaci).
- **If-Match (P-7).** eTag z delty, z odpowiedzi PUT i z GET – przyjęte (200); stary eTag – 412; cTag jako If-Match
  w PUT też przyjęty. DELETE z eTagiem z delty – **204**, więc wariant „usunięcie z telefonu nie działa nigdy” odpada;
  P-7 zostaje medium. Zmiana nazwy zmienia eTag, cTag zostaje (jak zakłada kod); DELETE z eTagiem sprzed zmiany nazwy
  – 412, czyli scenariusz P-7 (412 przy tej samej treści) jest prawdziwy; poprawka jak T4077 (porównanie cTag).
- **Usunięcia w delcie** przychodzą **bez nazwy** (tylko `id`, `parentReference`, `deleted`, `file`/`folder`); folder
  usunięty razem z plikiem – dwa wpisy. Silnik rozpoznaje usunięcia po id (`engine.ts:482`, `:534`) – w porządku;
  atrapa robi to samo (z jednym wpisem na folder).
- **Przeniesienia (T-6 → P-46).** Plik wyniesiony z folderu – delta milczy (sprawdzone na surowych odpowiedziach bez
  filtra nazw: w czterech kolejnych deltach po przeniesieniu tylko sam folder testowy, żadnego wpisu `deleted`); folder wniesiony – przychodzi sam folder;
  folder przywrócony z Kosza – folder i plik. Atrapa zachowuje się tak samo, więc testy tego nie złapały.
- **Delta powtarza foldery:** 23 z 590 folderów/plików w pełnej liście przyszło 2–3 razy (zawsze foldery, identyczne:
  nazwa, rodzic, eTag). Atrapa nie powtarza – do P-34 (atrapa Personal: powtarzać foldery między stronami).
- **`@microsoft.graph.downloadUrl`:** w delcie 0 z 481 plików; GET po id go daje. Pierwsza kopia idzie drogą T4374
  (`/content` albo GET po id) – dwa żądania na plik; to już opisuje P-13.
- **Wyszukiwanie** – w pierwszej próbie 500 „Error Calling Substrate Search”, w drugiej 200 → **P-45**.
- **`/me.id` (A-2).** 16 hex małymi, ta sama wartość w 4 odpowiedziach i ta sama postać w dwóch logowaniach; to id
  dysku małymi literami. Ryzyko zmiany postaci małe – obronne `idOf` przy porównaniu (`phone.ts:308`) zostaje jako minor.

### A. Znaleziska nierozstrzygnięte (status „do sprawdzenia”)

Po sprawdzeniu 3.12 zostają tylko U-2 i H-5 (kroki 9–10 na iPhonie); S-7, T-4, FS-9, A-2 i T-6 – wyżej.

| Zgłosili | Pytanie | Rozstrzyga |
|---|---|---|
| ~~S-7, T-4, FS-9~~ – rozstrzygnięte 3.12 (wyżej) | Czy Graph przyjmuje id małymi literami w żądaniach (T4373 założył to bez sprawdzenia, poprawiona `.ipa` jeszcze nie działała na koncie); czy id, eTag i cTag mają różną postać w delcie, elemencie i odpowiedzi PUT (zero wiodące, wielkość liter wewnątrz base64, GUID kontra `a`+base64). Jeśli tak – fałszywe kopie `-IPHONE-` przy każdej drugiej edycji (poprawka razem z P-2) albo stop synchronizacji. | Graph Explorer, kroki 1–6 niżej |
| ~~A-2~~ – rozstrzygnięte 3.12 (wyżej) | Czy `/me.id` zmienia postać (wielkość liter, zero wiodące) między logowaniami – wtedy ponowne logowanie tym samym kontem jest odrzucane jako „inne konto” (`phone.ts:308`). Kod porównuje tylko dwie odpowiedzi `/me`. Poprawka obronna jest tania (`idOf` po obu stronach). | Graph Explorer, krok 7 |
| ~~T-6~~ – rozstrzygnięte 3.12 (wyżej) | Czy delta podaje pliki folderu przywróconego z Kosza albo przeniesionego do środka, i jak podaje plik przeniesiony poza folder danych. Jeśli tylko sam folder – pliki nie przychodzą aż do 410; plik wyniesiony zostaje jako duch. Wynik decyduje też o kształcie poprawki P-8 („nieznany rodzic = błąd” mógłby zablokować pull). | Graph Explorer, krok 8 |
| U-2 | Czy WebKit/iOS daje klikowi współrzędne końca dotknięcia – wtedy dotknięcie bloku z drżeniem palca 4–8 px nic nie otwiera (`Timeline.tsx:902`). Chromium z prawdziwym dotykiem daje współrzędne początku (blok się otwiera). | iPhone, krok 9 |
| H-5 | Czy po zablokowaniu ekranu zmiana i obecność „idle” dochodzą na OneDrive (brak `beginBackgroundTask`). Teza „push czeka na plan powiadomień” obalona (`kick()` rusza ≤ 1,5 s); zostaje czas w tle – razem z P-13. | iPhone + PC, krok 10 |

**Graph Explorer (PC, ok. 30 min)** – kroki 1–8 zrobione 3.12 skryptem (wyniki wyżej); zostają jako opis, co sprawdza `graph-sprawdz.mjs`:

1. `GET /me/drive?$select=id` – czy id dysku ma 16 znaków i zaczyna się od `0` (jeśli nie, sprawa zera wiodącego
   tego konta nie dotyczy).
2. `GET /me/drive/root/search(q='rd.json')` – przy `rd.json` folderu danych zapisać `parentReference.id` (FOLDER)
   dokładnie tak, jak przyszło.
3. `GET /me/drive/items/{FOLDER małymi literami}` i `GET /me/drive/items/{FOLDER małymi}/delta` – 200 czy 404
   (404 = Graph nie przyjmuje małych liter, synchronizacja z nowej `.ipa` stanie).
4. W odpowiedzi delty przy `rd.json` i kilku plikach `requests/`: `id`, `parentReference.id`, `eTag`, `cTag`,
   obecność `@microsoft.graph.downloadUrl`; porównać z `GET /me/drive/items/{id pliku}` i
   `GET /me/drive/items/{FOLDER}:/rd.json` (znak po znaku i po zdekodowaniu base64 po literze `a`).
5. W `rd-test`: `PUT /me/drive/root:/rd-test/a.txt:/content` (treść „1”) – zapisać `id`, `eTag`, `cTag`; delta
   `rd-test` – eTag `a.txt` z delty (E_d); `PUT /me/drive/items/{rd-test małymi}:/a.txt:/content` z
   `If-Match: E_d` – 200 czy 412.
6. Ponownie delta; `DELETE /me/drive/items/{id a.txt małymi}` z `If-Match: E_d` – 204 czy 412. Przy 412 powtórzyć na
   drugim pliku z eTag z `GET` po id (jeśli też 412 – P-7 jest critical: usunięcie z telefonu nie działa nigdy), potem
   z `If-Match` = cTag. Przemianować plik tam i z powrotem w onedrive.live.com i sprawdzić, czy zmienia się tylko eTag
   (krok rozstrzyga wagę P-7 i kształt poprawki – eTag kontra cTag).
7. `GET /me?$select=id` kilka razy, po kilku godzinach i po pełnym wylogowaniu i zalogowaniu (A-2).
8. W `rd-test`: podfolder `sub` z plikiem; zapisać deltaLink; usunąć `sub` i przywrócić z Kosza (w przeglądarce) –
   czy plik jest w delcie; przenieść plik z `rd-test` do innego folderu – czy przychodzi jako `deleted`, z obcym
   rodzicem, czy wcale; przenieść folder z zewnątrz do środka – czy przychodzą jego pliki (T-6).

**iPhone:**

9. U-2: na „Dziś” 10 stuknięć w kafelek bloku z lekkim (ok. 1 mm) przesunięciem palca; policzyć, ile razy panel
   bloku się nie otworzył.
10. H-5 / P-13: PC z RD włączony i aktywny; pięć razy zmiana w „Dziś” i blokada ekranu w ciągu 1 s; po 1–2 min na
    PC sprawdzić, czy zmiana dotarła i czy lista komputerów pokazuje telefon „w tle”. Powtórzyć na sieci komórkowej.

### B. Potwierdzone, ale waga albo kształt poprawki zależy od sprawdzenia

- **P-44 – sprawdzone 3.12:** u użytkownika licznik dni jest (aplikacja odnawiana przez AltStore), więc nic pilnego; zostaje poprawka instrukcji. Pierwotnie: AltStore → My Apps – czy jest tam „Regulated Day” z licznikiem dni. Jeśli nie, aplikacja z
  3.12 przestanie się uruchamiać ok. 10.12; zainstalować `.ipa` przez My Apps → + na starą aplikację, bez usuwania
  (dane zostają) i sprawdzić, że na ekranie jest jedna ikona i otwiera się „Dziś” bez ponownej pierwszej kopii.
- **P-1:** wersja iOS (czy zawiera poprawkę WebKit 309386); częstość – dopiero z dziennikiem P-16 (wpisy przy
  `onclose`, nieudanym zapisie, błędzie `state.get`, starcie strony) przez kilka nocy z aplikacją w tle.
- **P-7:** sprawdzone 3.12 – medium (DELETE z eTagiem z delty działa; 412 po zmianie samego eTag – prawdziwe).
- **P-8:** sprawdzone 3.12 – na tym koncie żaden rodzic w delcie nie jest nieznany (postacie zgodne), więc medium.
- **P-14:** Network Link Conditioner („100% Loss”; menu Deweloper może wymagać Maca) albo router odcinający WAN bez
  rozłączania Wi-Fi – czy linia wychodzi z „synchronizuję” w 1–2 min i czy „Inny folder” i „Wyloguj” odpowiadają.
- **P-25:** na iPhonie z notchem / Dynamic Island – czy dotknięcie w pasku stanu zamyka menu bloku (jeśli tak, waga
  minor).
- **P-27:** świeża instalacja – kiedy iOS pyta o zgodę; po „Nie pozwalaj” przełącznik dalej włączony bez informacji.
- **P-28:** z klawiaturą na SE – czy nagłówki zostają nad klawiaturą i ile treści widać.
- **P-30 (opcjonalnie):** „Większy tekst” na maksimum – nic nie rośnie; dwa palce – nie powiększa.
- **P-4 (po poprawce):** bez włączonego PC stała sesja za ok. 10 min, telefon zablokowany – „za 5 min” z dźwiękiem;
  przy obecnym PC bez dźwięku (TEL-5.1 a i b). Przy tym H-12 (dźwięk `'default'`).

## Pytania do użytkownika (zachowanie widoczne)

Odpowiedzi zbiera koordynator – klikalnymi pytaniami z rekomendacją, każde osobno (bez zgody hurtem). Pierwsza
szesnastka poszła w klikalnym zapytaniu 3.12 (odpowiedzi niżej); reszta – przy naprawach danego ekranu, **do tego
czasu te zadania nie idą do napraw** (poza częściami technicznymi oznaczonymi jako „bez pytania”).

### Odpowiedzi użytkownika (3.12.2026)

Wszystkie 16 pytań z tabeli niżej – **wariant rekomendowany** (pierwszy w kolumnie „Warianty”), każde pytanie osobno:
P-1 naprawa sama · P-5 pytanie jak w ustawieniach · P-6 odwrócić role i nazwy urządzeń · P-17 wspólna historia ·
P-11 dokończyć przed „Dziś” · P-22 ostrzeżenie w linii i przyczyna w Więcej → Telefon · P-16 dziennik z „Kopiuj” ·
P-21 przyciski na ekranach i samoczynne ponowienie · P-27 karta i linia odmowy · P-33 zawsze, każde niezapomniane
urządzenie (jak D810) · P-19 usuwać z telefonu po 30 dniach bez otwierania · P-24 „Dodaj”/„Odrzuć”, nietknięty szkic
znika (zmienia D461 na telefonie) · P-25 „×” i ściągnięcie · P-26 „Dodaj” i tekst zostaje · P-28 jeden stały wiersz,
reszta przewija się z treścią · P-23 krótki stan w linii i pełny tekst z przyciskiem pod nią.
Wpisane jako **D834–D849** (`docs/decyzje.md`, przy scalaniu do `claude/telefon` 3.12): P-1 D834, P-5 D835, P-6 D836, P-17 D837,
P-11 D838, P-22 D839, P-16 D840, P-21 D841, P-27 D842, P-33 D843, P-19 D844, P-24 D845 (zastępuje D461 na telefonie), P-25 D846,
P-26 D847, P-28 D848, P-23 D849.

### W klikalnym zapytaniu (waga ≥ medium)

| # | P | Pytanie | Warianty (pierwszy – rekomendowany) |
|---|---|---|---|
| 1 | P-1 | Co ma zrobić telefon, gdy iOS zerwie dostęp do jego pamięci i zmiany przestają się zapisywać? | **Naprawa sama:** ponowne otwarcie pamięci i zapis z pamięci; gdy się nie da – wysłanie zmian na OneDrive i czerwony pasek z prośbą o ponowne uruchomienie, gdy nic nie czeka · tylko czerwony pasek „Zamknij i otwórz aplikację” · samoczynne przeładowanie po wysłaniu zmian |
| 2 | P-5 | Co ma robić „wyloguj” na ekranie folderu, gdy czekają niewysłane zmiany? | **Pytanie jak w ustawieniach telefonu** („Wyloguj – N zmian przepadnie”, przy 'auth' najpierw „Zaloguj ponownie”; zgodne z D825) · ukryć link, gdy folder jest otwarty |
| 3 | P-6 | Jak telefon ma pytać o konflikt z własną kopią `-IPHONE-`? | **Odwrócić role i podpisać wersje nazwą urządzenia** („ten telefon” / nazwa komputera) · telefon nie pyta, tylko „Odpowiedz na komputerze” · nazwy urządzeń na obu urządzeniach zamiast „tutaj/tam” |
| 4 | P-17 | Czy historia zmian ma być wspólna dla telefonu i komputerów? | **Wspólna historia:** telefon wysyła swoje migawki i pobiera historię rekordu na żądanie, bez sieci kopia czeka · tylko blokada wskrzeszania + linia „na telefonie tylko wersje z tego telefonu” · lustro z najnowszą wersją historii każdego rekordu |
| 5 | P-11 | Co po restarcie, gdy pierwsza kopia folderu była przerwana? | **Dokończyć przed „Dziś”** (ekran postępu, bez sieci „Spróbuj ponownie”) · otworzyć z banerem „Pierwsza kopia niepełna”, bez prowadzenia dnia do końca |
| 6 | P-22 | Jak pokazać plik, którego OneDrive nie przyjął albo nie dał pobrać? | **Ostrzeżenie w linii („· 1 plik nie przeszedł – dotknij”) i pełna przyczyna w Więcej → Telefon** · czerwona linia „N zmian nie wychodzi – dotknij” · przyczyna tylko w ustawieniach |
| 7 | P-16 | Czy telefon ma prowadzić dziennik błędów synchronizacji? | **Zwijany „Dziennik synchronizacji” z „Kopiuj”** (ok. 200 wpisów, bez tokenów i treści) · dziennik w folderze danych na OneDrive · bez dziennika |
| 8 | P-21 | Jakie wyjście przy wygasłym logowaniu przed pierwszą kopią i nieudanym szukaniu folderów? | **„Zaloguj ponownie” i „Szukaj ponownie” na ekranach + samoczynne ponowienie przy powrocie** · tylko przyciski · tylko poprawiony komunikat |
| 9 | P-27 | Jak prosić o zgodę na powiadomienia i co pokazać po odmowie iOS? | **Karta z wyjaśnieniem + zdanie o odmowie pod przełącznikiem** · tylko zdanie o odmowie · zdanie + przełącznik wyłączony, dopóki iOS odmawia (zmienia znaczenie D806) |
| 10 | P-33 | Kiedy ostrzegać, że komputer ma nowszą wersję RD? | **Zawsze, dla każdego niezapomnianego urządzenia** (jak D810) · urządzenia widziane w 30 dniach · zostawić 10 min i dopisać do D810 |
| 11 | P-19 | Co z raz pobranymi załącznikami i starymi dniami? | **Usuwać z telefonu po 30 dniach bez otwierania** (pobiorą się znowu) · trzymać, duże pliki czytane z bazy na żądanie · rozmiar kopii i „Zwolnij miejsce” w ustawieniach |
| 12 | P-24 | Jak odrzucić nowy blok z „+ Blok” w „Dziś”? | **„Dodaj” i „Odrzuć”; „×”/tło odrzucają nietknięty szkic, zmieniony zapisują** (jak Tydzień; zmienia D461 na telefonie) · „Dodaj” i „Odrzuć”, „×” zawsze zapisuje · sam przycisk „Odrzuć” |
| 13 | P-25 | Jak zamykać arkusz menu po przytrzymaniu bloku? | **„×” w nagłówku i ściągnięcie w dół, nad arkuszem ≥ 44 pt tła** · tylko „×” · wiersz „Anuluj” na końcu |
| 14 | P-26 | Czy szybki wpis „+” ma mieć „Dodaj” i zachowywać tekst po zamknięciu? | **„Dodaj”, klawisz „Wyślij”, tekst przeżywa zamknięcie, przyciski w pytaniu po wklejeniu** · tylko klawisz i nowa podpowiedź · bez zmian |
| 15 | P-28 | Jak zmniejszyć nagłówek dnia w „Dziś”? | **Jeden stały wiersz „‹ data › ⋯”; typ, pobudka i „+ Blok” przewijają się z treścią** · jeden wiersz, pobudka i „+ Blok” w „⋯” · nagłówek chowa się przy przewijaniu (rozszerza D830) · tylko puste odstępy i nieczynne „Dziś” |
| 16 | P-23 | Jak pokazywać długi komunikat synchronizacji? | **Krótki stan w linii + pełny tekst z przyciskiem pod nią** (zgrać z „×” z D828) · linia w 2–3 wierszach · wielokropek, pełny tekst w Więcej → Telefon |

### Odpowiedzi użytkownika na pozostałe pytania (3.12 ok. 17:15)

Zadane klikalnie, każde osobno; do wpisania jako D od D850 przez sesję napraw na PC (koordynuje TELN1–TELN3). Wariant
rekomendowany, chyba że zaznaczono **inaczej**:
FV-12 + H-7 – liczyć też edycje czekające na odpowiedź i dziennik · V-8/FV-10/H-13 – prośba o trwałą pamięć + komunikat
o zniknięciu kopii · P-36 – ekran błędu z „Spróbuj ponownie” (bez kasowania) · FV-9 – polski komunikat z przyczyną ·
P-35 – stary dzień z kopii, gdy logi są (bez dopisku) · X-16 – samoczynne wznowienie pierwszej kopii · **A-7 – zostawić
krok 4** (przepływy klienta publicznego włączone) · A-8 – ASWebAuthenticationSession po 1.48.0 · **PK-4 – jak na PC
(pomijać w zajęciach i dojeździe)** · **H-10 – tylko zapis zobaczenia** · H-11 – mailto w Poczcie iOS · X-18 – „Podpis
ważny do …” + powiadomienie dzień wcześniej · P-29 – „Cofnij ostatnią zmianę” w „⋯” + dymek 20 s · P-30 – „Rozmiar
tekstu” 100/115/130 % · P-31 – komórka jak Kalendarz iOS, lista dnia pod siatką · P-32 – nazwa kroku na całą szerokość ·
P-39 – usunąć wzmianki o klawiszach i myszy, ukryć „Skróty klawiszowe” · P-40 – baner „Zaloguj ponownie” do zalogowania ·
**P-41 – linia zostaje: „Telefon nie łączy się teraz z OneDrive” z „×”** · **P-42 – „Start” i „Usuń” na górze menu po
przytrzymaniu (menu wspólne – zmienia też PC, D528)** · U-4 – przytrzymanie dodaje do zaznaczenia, menu całości · U-5 –
wyjście z okna kończy „Zaznacz” · **U-6 – auto-fokus tylko w oknach do wpisywania** · FX-9/X-11 – poprawna odmiana ·
FX-17 – nazwa, pod nią podkategoria · FX-18 – cele w linii, legenda pod „?”, „Skopiuj tydzień do…” w „⋯” · FX-19/U-11/X-20 –
„Telefon i synchronizacja” + „Anuluj” · FX-20 – dotknięcie rozwija sprawę · X-17 – pole „zrobione” w wierszu · X-9 –
zwinięta linia „Plan poranny” · FX-21 – klawiatura cyfr dla godzin i długości · X-21 – „Synchronizacja…” po 1 s ·
FX-23 – poprawić oba drobiazgi.

### Pozostałe pytania (przy naprawie danego ekranu)

| P / id | Pytanie | Warianty (pierwszy – rekomendowany) |
|---|---|---|
| P-4 | Dźwięk planu iOS bez obecnego PC | Bez pytania: przywraca D806/D819 (D-1 proponował też „zostawić ciche i zmienić D806” – nie rekomendowane) |
| P-29 | Cofanie po zniknięciu dymku | „Cofnij ostatnią zmianę” w „⋯” + dymek 20 s · tylko dłuższy dymek · potrząśnięcie · bez zmian |
| P-30 | Większy tekst na telefonie | pole „Rozmiar tekstu” 100/115/130 % (FX-14) · „Skala interfejsu” na telefonie (X-14) · Dynamic Type · odblokować dwa palce (niezalecane) |
| P-31 | Treść komórki Kalendarza | numer + kolor + kropki, lista dnia pod siatką · numer + kropki, dotknięcie otwiera dzień · tylko nachodzenie · bez zmian |
| P-32 | Wiersz kroku | nazwa na całą szerokość, czas/↑↓/„×” przy dotkniętym kroku (FX-16) · dwie linie w każdym wierszu (prostsze – weryfikator) · bez zmian |
| P-35 | Stary dzień bez sieci | z kopii, gdy logi są · to samo z dopiskiem „może brakować najnowszych zmian” · bez zmian (T4168) |
| P-36 | Błąd odczytu kopii przy starcie | ekran błędu z „Spróbuj ponownie” · + „Usuń kopię i pobierz od nowa” · bez zmian |
| P-39 | Teksty klawiatury i myszy | usunąć wzmianki, ukryć „Skróty klawiszowe” (paleta i pomoc to dokończenie T4258/T4259) · tylko paleta · bez zmian |
| P-40 | Wygasłe logowanie na „Dziś” | baner „Zaloguj ponownie” do zalogowania · baner z „×” · linia, dotknięcie od razu loguje · bez zmian |
| P-41 | Linia „na tym komputerze” na telefonie | bez tej linii na telefonie · „Telefon nie łączy się teraz z OneDrive” · bez zmian |
| P-42 | Działania w arkuszu bloku | przyklejony dolny wiersz „Start · Przenieś na… · Usuń” · działania pod nazwą · „Start”/„Usuń” w menu (zmienia PC, D528) · bez zmian |
| FV-12 + H-7 | Liczba „N zmian przepadnie” | liczyć też dziennik i kolejkę edycji · bez zmian |
| V-8, FV-10, H-13 | Zniknięcie kopii przez iOS | prośba o trwałą pamięć + komunikat o możliwej utracie · tylko prośba · bez zmian |
| FV-9 | Treść błędu zapisu | polski komunikat z przyczyną („brak miejsca…”) · ogólny komunikat |
| H-10 | Dotknięcie powiadomienia | jak na PC: linia pokazana, zobaczenie zapisane · tylko zapis zobaczenia · bez zmian |
| H-11 | Link `mailto:` | otwierać w Poczcie iOS · „otworzysz na komputerze” · bez zmian |
| PK-4 | Powiadomienia w czasie zajęć | ciche, ale widoczne; dojazd bez zmian · jak PC (pomijać zajęcia i dojazd) · pomijać tylko zajęcia · bez zmian |
| A-7 | „Przepływy klienta publicznego” w rejestracji | usunąć krok 4 i wyłączyć po sprawdzeniu na iPhonie · zostawić |
| A-8 | Sposób logowania | SFSafariViewController w 1.48.0, ASWebAuthenticationSession później · zmiana przed 1.48.0 · bez zmian |
| U-4 | Przytrzymanie w trybie „Zaznacz” | dodaje blok i otwiera menu całości · menu dla obecnego zaznaczenia · reguła PC |
| U-5 | Pasek „Zaznacz” nad ustawieniami | wyjście z okna kończy tryb · pasek chowa się i wraca · bez zmian |
| U-6 | Fokus w arkuszach | bez auto-fokusu na telefonie · tylko w oknach do wpisywania · jak PC |
| FX-9 + X-11 | Odmiana „1 zmian” | `plural` (1 zmiana, 2 zmiany, 5 zmian) · „Zmiany do wysłania: 1” |
| FX-17 | Agenda | nazwa na całą szerokość, podkategoria pod nią · bez podkategorii · bez zmian |
| FX-18 | Tydzień – miejsce na siatkę | cele w jednej linii, legenda pod „?”, „Skopiuj tydzień…” w „⋯” · tylko legenda · bez zmian |
| FX-19 + U-11 + X-20 | Nazwa „Więcej → Telefon” i „Anuluj” przy wylogowaniu | „Telefon i synchronizacja” + „Anuluj” (FX-19) · „Ustawienia telefonu” + poprawiona instrukcja (X-20) · tylko „Anuluj” · bez zmian |
| FX-20 | Dotknięcie sprawy | rozwija sprawę, tytuł edytowany w rozwinięciu · wiersz poza polem rozwija · bez zmian |
| FX-21 | Klawiatura ekranowa | klawiatura cyfr dla godzin teraz, reszta po odbiorze · tylko sprawdzić · bez zmian |
| FX-23 | Drobne usterki rysunku | poprawić oba · bez zmian |
| X-9 | Plan poranny na telefonie | zwinięta linia „do zrobienia ▸” · rozwinięty do pierwszego zwinięcia w dniu · bez zmian |
| X-16 | Przerwana pierwsza kopia | samoczynne wznowienie przy powrocie i po powrocie sieci · tylko tekst · bez zmian |
| X-17 | Odhaczenie sprawy | pole „zrobione” w wierszu · „Zrobione” jako pierwszy przycisk · bez zmian |
| X-18 | Podpis AltStore | „Podpis ważny do …” + powiadomienie dzień wcześniej · tylko linia · bez zmian |
| X-21 | Mruganie linii co 30 s | „Synchronizacja…” dopiero po 1 s · bez zmian |

## Obalone

- **FX-10** – „telefon nic nie mówi o kopii `-IPHONE-`”: `DataFolder` telefonu łączy kopie co 60 s i `QuestionsBanner`
  pyta o pola sporne (T4064, test `folder.test.ts:164`). Przy okazji wyszło P-6 (odwrócone role).
- **FV-7** – „`setTimeout(0)` w `Vfs.queue` wyrównywany albo wstrzymywany w tle”: WebKit wyrównuje zegary ukrytej
  strony dopiero od 10. poziomu zagnieżdżenia, a zapisy kończą się w osobnych zadaniach (poziom 0–1); test z modelem
  zagnieżdżenia przechodzi. Prawdziwe ryzyko (czas w tle bez `beginBackgroundTask`) – P-13 i H-5.
- **T-7** – „CORS ukrywa Retry-After, adres sesji wysyłania niesprawdzony”: odpowiedzi Graph mają `Retry-After` w
  `Access-Control-Expose-Headers`, hosty sesji wysyłania przepuszczają PUT z `Content-Range` z `capacitor://localhost`,
  a `/content` z przekierowaniem obsługuje T4374. Na później zostaje tylko tryb krzyżowego źródła w `server.ts` E2E.

## Uwagi na później

Minor/nit bez weryfikacji (po scaleniu); „uv” – zmiana widoczna (pytanie w tabeli wyżej), „spr.” – zależy od usługi.

**Synchronizacja (S, FS, T)**
- S-14 + T-8 – atrapa `FakeDrive` nie odtwarza prawdziwej delty (foldery nadrzędne, powtórzenia, stronicowanie
  tokenem, postać eTag/cTag Personal) i domyślnie działa w trybie „biznesowym”; E2E nigdy nie szło na Personal.
  Pokrętła `personalTags`, `ancestors`, `duplicates`, `tokenPaging`; tryb Personal domyślny – według wyników sprawdzenia 3.12 (wyżej).
- FS-11 – stare powiązanie id → ścieżka po 412 bez elementu: spóźnione usunięcie starego elementu zabiera z lustra plik
  wysłany jako nowy (`engine.ts:771-775`, `:594-601`).
- FS-12 + PK-5 – obecność telefonu idzie na OneDrive mimo odrzuconego w tym przebiegu logu, który wskazuje (T4045); PC
  wstrzymuje odcinki i zamrażanie (`engine.ts:717-730`).
- FS-13 (spr.) – zapamiętany link delty odrzucony kodem innym niż 410 (400/404): trwały błąd, mylący RootGoneError,
  push stoi (`engine.ts:452-462`; pokrewne P-12).
- FS-14 – `forgetMirror` robi jeden przebieg i nie patrzy na wynik: kopia `-IPHONE-` z ostatniego przebiegu i ostatnie
  linie logu z zamknięcia giną (`phone.ts:425-437`; pokrewne P-5).
- FS-15 (spr.) – 401 z hosta plików przy `/content` brane za odrzucony token: stan 'auth', synchronizacja stoi
  (`graph.ts:171-176`, `:285-295`).
- FS-16 (nit) – Retry-After obcinane do 120 s i pomijane przez harmonogram; `status.copies` nieużywane; powtórzone
  przypisania w `startSync`.
- T-9 – stałe opóźnienia 300 i 500 ms w `screens.spec.ts:155`, `:356` (wbrew T4321) – pomocnik `settled(page)`.

**Lustro (V, FV)**
- V-6 – lustro rozróżnia wielkość liter, OneDrive i Windows nie: folder `Requests/` niewidoczny dla kodu, nowy plik
  „przenosi się” (`vfs.ts:110-119`, `:152`).
- V-8 + FV-10 + H-13 (uv, spr.) – brak `navigator.storage.persist()`; baza usunięta przez iOS daje cichą pierwszą
  kopię od nowa, niewysłane zmiany przepadają bez słowa.
- FV-8 (spr.) – element bez eTag zapisany jako pusty znacznik, czyli wysłanie i usunięcie bez If-Match
  (`engine.ts:130`, `:740`, `:795`).
- FV-9 (uv) – błąd IndexedDB dociera jako samo „IndexedDB” (`idb.ts:20-26`: w `onerror` `tx.error` jest jeszcze null)
  – przy okazji P-1.
- FV-12 + H-7 (uv) – „N zmian przepadnie” pomija dziennik i kolejkę edycji (`phone.ts:444-446`, `vfs.ts:185-192`) –
  przy okazji P-5.
- FV-13 (nit) – różnice wobec Node: odczyt utf8 zjada BOM; `path.extname('..')`, `path.dirname('//a')`.

**Gospodarz (H)**
- H-6 – plan zapamiętany jako „dany iOS” bez zgody; silnik zapisuje „pokazane” bez pokazania (`host.ts:607-618`).
- H-8 – po powrocie telefon może przejąć prowadzenie obok obecnego PC, gdy pierwszy pull trwa > 3 min ('syncing' =
  online).
- H-9 – słuchacz pierwszego planu rejestrowany po wczytaniu lustra, bez stanu początkowego (`phone.ts:117-137`).
- H-10 (uv) – dotknięcie powiadomienia otwiera tylko „Dziś”, bez linii i zapisu zobaczenia (`host.ts:235`).
- H-11 (uv) – załącznik `mailto:` – angielski błąd wtyczki Browser (tylko http/https).
- H-12 (spr.) – dźwięk przez nazwę `'default'` – sprawdzić przy odbiorze P-4 (`platform.ts:69`, `:98`, `:107`).

**Logowanie (A)**
- A-5 – `regulatedday://auth` otwarty poza logowaniem czeka i kończy następną próbę; błąd z adresu czytany przed `state`
  (`platform.ts:143`).
- A-6 – pierwsze logowanie bez odpowiedzi `/me` zapisuje konto bez id; późniejsze logowanie innym kontem przejmuje
  folder (`phone.ts:308`).
- A-7 (uv, spr.) – instrukcja każe włączyć „Zezwalaj na przepływy klienta publicznego”; PKCE tego nie potrzebuje, a
  przełącznik umożliwia phishing kodem urządzenia (`iphone.md:25`).
- A-8 (uv) – SFSafariViewController + własny schemat: przekierowanie może przejąć inna aplikacja (PKCE chroni token),
  iOS pyta „Otworzyć w…?”.
- A-9 – „Prywatność” w instrukcji: token „w pamięci aplikacji” (zob. P-37), brak rady, jak odebrać dostęp po zgubieniu
  telefonu; „Wyloguj” nie unieważnia tokenu (`iphone.md:160`).

**Strona komputera (P)**
- PK-3 – PC 1.47 bierze telefon „idle” za obecny komputer (do 10 min bez prowadzenia, wstrzymane minuty, zamrażanie
  czeka) – przejściowe, jak P-38.
- PK-4 (uv) – plan powiadomień telefonu nie pomija zajęć i dojazdu (D236), w których PC milczy (`notifyPlan.ts:74-95`).

**Interfejs (U)**
- U-4 (uv) – w trybie „Zaznacz” przytrzymanie niezaznaczonego bloku po cichu zastępuje zaznaczenie
  (`useAxisGroup.tsx:140`).
- U-5 (uv) – pasek „Zaznacz” zostaje nad ustawieniami telefonu i działa na niewidocznym ekranie (`touchBars.tsx:76`).
- U-6 (uv, spr.) – okno-arkusz ustawia fokus w pierwszym polu – możliwa klawiatura przy każdym otwarciu
  (`Dialog.tsx:47`).
- U-7 (spr.) – naciśnięcie bez `pointerup`/`pointercancel` blokuje przytrzymanie do odmontowania
  (`usePressGesture.ts:256`).
- U-8 (spr.) – `PdfView` nie zwalnia płótna – limit pamięci płócien WebKit (`PdfView.tsx:115`).
- U-9 – arkusze bez roli okna i przeniesienia fokusu (VoiceOver) (`TodayPage.tsx:1274`).
- U-10 (nit) – wyłączone pole wyboru wygląda jak czynne (`phone.css:138`).

**UX telefonu (X, FX)**
- FX-9 + X-11 (uv) – odmiana „1 zmian do wysłania / czeka / przepadnie” (`PhoneSettings.tsx:17`, `:20`, `:49`;
  `Connect.tsx:136`, `:145`, `:152`).
- FX-17 (uv) – Agenda: nazwa bloku ucięta, podkategoria ma stałe 150 pt.
- FX-18 (uv) – Tydzień: siatka zaczyna się w dolnej trzeciej ekranu (cele, legenda).
- FX-19 + U-11 (uv) – nazwa „Więcej → Telefon” nie mówi o synchronizacji; uzbrojone „Wyloguj” bez „Anuluj”.
- FX-20 (uv, spr.) – Sprawy: tytuł to pole edycji, dotknięcie wiersza otwiera klawiaturę.
- FX-21 (uv, spr.) – brak obsługi klawiatury ekranowej (`@capacitor/keyboard`); pola godzin otwierają klawiaturę liter.
- FX-23 (nit, uv) – „Usunięte · 30 dni” przy krawędzi; „przyjęte” między literami G E B C (`EnergyLanes.tsx:155`).
- X-9 (uv) – rozwinięty „Plan poranny” zasłania oś po otwarciu „Dziś” (`MorningPlan.tsx:94`).
- X-16 (uv, spr.) – przerwana pierwsza kopia nie wznawia się sama i zawsze mówi „brak internetu” (pokrewne P-11, P-21).
- X-17 (uv) – odhaczenie sprawy to 2–3 dotknięcia, w „Dzień” w ogóle się nie da.
- X-18 (uv, spr.) – brak ostrzeżenia przed wygaśnięciem podpisu AltStore (7 dni).
- X-21 (nit, uv) – linia synchronizacji mruga co 30 s na „Synchronizacja…” (`scheduler.ts:150`).

**Budowa i wydanie (R)**
- R-3 – znacznik `client-id-ok` nie przycina spacji, aplikacja przycina – fałszywa odmowa wydania (`ci.yml:260`).
- R-4 (spr.) – źródło AltStore bez `buildVersion`: dwie budowy tej samej wersji nierozróżnialne, brak „Update” po
  instalacji z artefaktu PR.
- R-5 – zadanie `ios` bez `timeout-minutes`: zawieszony symulator trzyma kolejkę `main` do 6 h.
- R-6 – nieprzypięte narzędzia: `macos-latest`, „najnowszy Xcode”, SwiftPM bez `Package.resolved` (T391).
- R-7 (spr.) – źródła AltStore danej wersji nie da się naprawić ponownym przebiegiem; ścieżka źródła nigdy nie działała
  – sprawdzić na żywo (tymczasowy prerelease) przed scaleniem PR 1.48.0.
- R-8 (nit) – `/$CLIENT_ID/` w `altstore-source.test.ts:158` nigdy nie pasuje.
- R-9 (nit) – komentarz `ci.yml:263` („optional – the user can type it”) przeczy D807/T4170.

**Dokumenty i decyzje (D)**
- D-4 + D-7 + FX-22 + H-14 + X-20 (uv) – `docs/iphone.md` nieaktualny: menu (D822, D823; `:134-135`), zgoda na
  powiadomienia (`:120`), D814 (`:126-127`), konflikty „na komputerze” (`:155`, `:176`), „(Ustawienia telefonu)” w
  `auth.ts:144` wobec pozycji „Telefon”; `odbior.md` TEL-2.1 i TEL-5.1. Nazwa pozycji – pytanie FX-19.
- D-5 – specyfikacja (v29) bez reguł telefonu i sprzeczna z D804 („bez sieci poza aktualizacjami”, telefon „nie w 1.0”).
- D-6 (nit) – rejestr T: decyzje sprzeczne z nowszymi bez „zmienia/zastępuje” (T4011/T4165 wobec T4188; T4202 wobec
  T4213).

## Podział napraw

Trzy sesje równolegle, każda na osobnej gałęzi od `claude/telefon` w osobnym drzewie (bez junction, własne `npm ci`),
np. `claude/telefon-n1` (`.claude/worktrees/wtel-n1`), `-n2`, `-n3`. Każda poprawka z testem, który na `fa5417cc` pada
(pliki z `docs/przeglad-telefonu-testy/` przenieść do `tests/` i usunąć z `docs/` po scaleniu). Koordynator sprawdza,
commituje i scala do `claude/telefon`; zadania **[pytanie]** – dopiero po odpowiedzi użytkownika.

**T-decyzje:** w bloku T4000–T4399 wolne są tylko T4390–T4399, a potrzeba ok. 25–30 (sesja 1 ok. 14, sesja 2 ok. 6,
sesja 3 ok. 8). Rezerwacja (koordynator przeglądu, 3.12; żadna gałąź nie używa T44xx): **T4390–T4399** – koordynator
scalania; **T4400–T4439** – sesja 1; **T4440–T4459** – sesja 2; **T4460–T4489** – sesja 3; T4490–T4499 – zapas.
Pierwsza sesja, która pisze do `docs/decyzje-techniczne.md`, dopisuje tę rezerwację przy T4000. Odpowiedzi użytkownika
(wyżej) – jako nowe D; P-24 zastępuje D461 na telefonie.

**Przed sesjami – koordynator scalania (jedna sesja, scalenie po zgodzie użytkownika)** – zrobione 3.12: scalenie, D834–D849,
podział rejestru T (T4390, `docs/decyzje-techniczne-T3000-T3999.md`); `docs/postep.md` zarchiwizowała wcześniej sesja D826–D832:
1. scalić `claude/przeglad-telefonu` do `claude/telefon` – bez tego gałęzie sesji nie mają raportu, testów ani wpisów
   TELN w `docs/plan.md`;
2. wpisać 16 odpowiedzi jako D (kolejne wolne) i rezerwację T4390–T4499 przy T4000 w `docs/decyzje-techniczne.md` –
   raz, w jednej sesji, żeby numery się nie zdublowały; sesje napraw używają tylko swoich zakresów T i nie dopisują D
   bez pytania;
3. `docs/decyzje-techniczne.md` ma 189 / 200 KB – przenieść T3000–T3999 do `docs/decyzje-techniczne-T3000-T3999.md`
   (jak T1997–T2999) i dopisać plik w CLAUDE.md, inaczej ok. 28 nowych T przekroczy limit `check-context`;
4. `docs/postep.md` ma 19,9 / 20 KB – zakończone wpisy do `docs/archiwum/postep-*.md`.

Testy w `docs/przeglad-telefonu-testy/` mają nazwy według id recenzenta (kolumna „Test” w tabeli), nie P; gdzie raport
podaje tylko zarys testu (np. P-25…P-30, P-40, P-42), sesja pisze test, który na `fa5417cc` pada.

**Stan bazy:** przegląd dotyczy `fa5417cc`. Po nim `claude/telefon` dostał zmiany D826–D832 (chowanie góry, banery z ×,
T4376–T4389). Każda sesja napraw zaczyna od najnowszego `claude/telefon`; sesja 3 przed P-23 i P-28 sprawdza, co z
linii synchronizacji i nagłówka zmieniły D826–D832 (P-23 ma być zgrane z „×” z D828).

### Sesja 1 – S+V (synchronizacja i lustro)

Wykonawca: `wykonawca-opus` (wszystkie). `/code-review` xhigh (synchronizacja i folder danych). Szacunek: ok. 16–22 h
pracy z testami i rundami przeglądu (najcięższe: P-1, P-2, P-3, P-17 – ok. połowa).

Kolejność:
1. P-3 – `Vfs`: ponawianie nieudanych paczek, `unpersisted()`, `deltaLink`/foldery/`lastPush` tylko po pełnym zapisie,
   If-Match dla własnych plików (fundament dla P-1 i P-2).
2. P-1 – część techniczna (ponowne otwarcie bazy, `onPersistError`, transakcja kontrolna, push bez odczytu z bazy);
   komunikat dla użytkownika według odpowiedzi 3.12.
3. P-2 – skróty `base`/`sent` w `StoredEntry`, `download()` oddaje meta (zamyka też FS-9 i wariant usunięcia).
4. P-10 – `takeRemote`/`moveFiles`/`pushRemoval` bez `await` między odczytem a nadpisaniem.
5. P-9 – `applyExternal` przez `queue.exclusive` (sprawdzić zakleszczenie z `fetchDir`/`fetchFile`).
6. P-7 – odpowiednik T4077 dla usunięć (porównanie cTag – sprawdzone 3.12).
7. P-8 + P-34 – `applyChanges`: `seen` przed ścieżką, ostatnie wystąpienie id; P-46 – folder nowy
   dla lustra → `fetchDir`, pełna lista raz na dobę (sprawdzone 3.12).
8. P-12 + P-13 – harmonogram: push po nieudanym pull, przy zejściu w tło push najpierw (opcjonalnie
   `beginBackgroundTask` – osobna T).
9. P-14, P-15 – limity czasu `fetchHttp`, przerwanie puli pobrań.
10. P-18 – `attachmentSweep` tylko na komputerze (albo `removeDir` przez Graph).
11. P-17 – najpierw blokada bez pytania (bez wskrzeszania, bez rekordu z `{}`), wspólna historia (odpowiedź 3.12).
12. P-16 – `onError` od razu (potrzebne też P-22), dziennik i „Kopiuj” (odpowiedź 3.12).
13. P-19 (usuwanie po 30 dniach – odpowiedź 3.12; „bajty w osobnym magazynie” – bez pytania), P-11 (dokończyć przed „Dziś” – odpowiedź 3.12).

Opcjonalnie, jeśli zostanie czas: atrapa Personal (S-14 + T-8) według wyników 3.12 (id nowej postaci, powtarzane foldery w delcie, usunięcia bez nazwy, brak `downloadUrl` w delcie).

**Gotowe, gdy:** testy z `docs/przeglad-telefonu-testy/` dla P-1, P-2, P-3, P-7…P-19, P-34, P-46 przeniesione do `tests/` i
zielone; `npm test` i `npm run typecheck` zielone lokalnie; `/code-review` na poprawkach (najwyżej 3 rundy); gałąź
scalona do `claude/telefon`.

### Sesja 2 – H+A+P (gospodarz, logowanie, strona komputera)

Wykonawca: `wykonawca-opus` – P-4, P-5, P-20, P-21, P-37, P-38; `wykonawca-sonnet` – P-35, P-36. `/code-review` xhigh
(host, prowadzenie, powiadomienia), high reszta. Szacunek: ok. 7–10 h (P-37 – własna wtyczka Swift do pęku kluczy,
ok. 2–3 h).

Kolejność:
1. P-4 – plan iOS z dźwiękiem „jak w użyciu” (bez pytania – D806/D819), test tła w `host.test.ts`.
2. P-20 – `close()` czeka na pobrania, `gen` w `ensureLogs`, flaga zatrzymania silnika.
3. P-38 – wpis `versions` w obecności telefonu dla PC 1.47 (T uzupełniająca T4020/T4032).
4. P-37 – token w pęku kluczy iOS, migracja z Preferences, czyszczenie po reinstalacji.
5. P-5, P-21 + P-45 (odpowiedzi 3.12; P-45 – ponowienie 5xx wyszukiwania), P-36 i P-35 – dopiero po odpowiedzi na pytania z tabeli „Pozostałe pytania”.

**Gotowe, gdy:** jak w sesji 1 (testy P-4, P-5, P-20, P-21, P-35…P-38, P-45 w `tests/` i zielone, `/code-review` ≤ 3 rundy,
scalone do `claude/telefon`).

### Sesja 3 – U+X+R+T+D (interfejs, UX, wydanie, testy, decyzje)

Pozycje X z 16 pytań – odpowiedzi 3.12; reszta X dopiero po pytaniach z tabeli „Pozostałe pytania”. U i T nie mają potwierdzonych pozycji (U-1 → P-5; T-1, T-2, T-3, T-5 → sesja 1;
U-2, T-4, T-6 – do sprawdzenia). Wykonawca: `wykonawca-sonnet`, poza P-6 i P-30 (`wykonawca-opus`). `/code-review` high
(xhigh dla P-6). Szacunek: ok. 12–18 h, w tym ok. 3 h bez czekania na odpowiedzi.

Kolejność:
1. Bez pytania: P-44 (instrukcja; u użytkownika licznik jest – nie pilne), P-43 (`shell: bash`, `test -x App`), części techniczne
   P-23 (bez przewijania strony w bok), P-31 (nachodzenie numeru na kropkę), P-24 (podpowiedź bez „Esc”), P-28 (puste
   odstępy 16 pt), P-39 (pusta paleta i pomoc – T4258/T4259).
2. Według odpowiedzi 3.12: P-6, P-22, P-23, P-24, P-25, P-26, P-27, P-28, P-33.
3. Dopiero po pytaniach z tabeli „Pozostałe pytania”: P-29…P-32, P-39…P-42.

**Gotowe, gdy:** jak w sesji 1 (testy E2E telefonu w Chromium i WebKit dla zmienionych ekranów, `/code-review` ≤ 3 rundy,
scalone do `claude/telefon`).

### Miejsca styku sesji (ryzyko konfliktów przy scalaniu)

- `src/mobile/phone.ts` – P-1, P-11, P-13, P-16 (sesja 1) wobec P-5, P-21, P-36 (sesja 2) i P-22 (sesja 3): `onError`
  podpina sesja 1, sesja 3 zmienia tylko `syncText`/`SyncLine`.
- `src/mobile/app/PhoneSettings.tsx` – P-16 (sesja 1) wobec P-5 (sesja 2) i P-22, P-27, P-40 (sesja 3).
- `src/mobile/host/host.ts` – P-4, P-20, P-35 (sesja 2) wobec P-9 (sesja 1) i P-27, P-41 (sesja 3).
- `src/main/data/hub.ts` – P-17 (sesja 1) wobec P-6 (sesja 3).
- `src/mobile/app/Connect.tsx` – P-5, P-21 (sesja 2) wobec P-15 (sesja 1, ekran pierwszej kopii).
- Kolejność scalania: sesja 1 → sesja 2 → sesja 3; każda kolejna przed scaleniem łączy `claude/telefon` do siebie.
