---
paths:
  - "src/main/update/**"
  - "src/shared/update*.ts"
  - "helper/**"
  - "resources/installer.nsh"
  - "scripts/manifest.cjs"
  - "tests/update/**"
  - "scripts/altstore-source.mjs"
  - "scripts/phone-web*.mjs"
---

# Aktualizacje, strażnik, pomocnik instalacji (E0)

Źródło prawdy: specyfikacja, rozdział „Instalacja, aktualizacje i log” (Grep „guard.lock”, „plik zadania”) i „Pomocnik”.
Poniżej formaty i podział ról, żeby nie czytać całości przy każdej zmianie.

## Programy (helper/src, C# 5, csc.exe; Linux: Roslyn net472)
- `rd-helper.exe` – pomocnik w tle (proces potomny aplikacji, linie JSON, `alive` co 2 s). Kolejność okien (BarKeeper),
  pierwszy plan, stan powiadomień, puszczenie lewego przycisku przy przeciąganiu paska (`mouse.watch`, T1500), ToastNotifier.Setting (WinRT przez COM, bez winmd), sesja (klucz ulotny
  `HKCU\Software\RegulatedDay\<tożsamość>` z RunId i LogonId), żądania zasilania (zwalnia po 30 tyknięciach co 1 s bez stanu
  z aplikacji, przerwa > 5 s zeruje – `AppSilence`, samotest `silenceWrong`), OneDrive, atrybuty plików.
- `rd-guard.exe` – strażnik: właściciel zadania przy starcie Windows (wpis Run „Regulated Day Guard”) i tryby z jednym
  wierszem JSON (`--query …`, `--run-entry set|remove`, `--process …`); wyjątek w trybie = `{"ok": false}`.
- `rd-install.exe` – pomocnik instalacji: właściciel zadania przy wyjściu, „Zainstaluj teraz” i w nocy; okno postępu.
- Wspólny kod właściciela: `helper/src/Owner`. Czasy: ms UTC (`Native.NowMs`), czuwanie: `AwakeClock` (tyknięcia 1 s,
  przerwa > 5 s się nie liczy). Kultura niezmienna. Pliki wspólne: `SharedFile` (tymczasowy + rename POSIX / MoveFileEx).

## Pliki w danych aplikacji (`%APPDATA%\Regulated Day`)
- `update\<X>\download\` – pobrane wydanie (instalator, manifest); nie jest usuwane przed instalacją.
- `update\<X>\` – kopie `rd-*.exe`, instalatora i manifestu (przez nazwę tymczasową), `task.json`, `guard.lock`,
  `handover.jsonl` (jednej próby: właściciel usuwa go po starcie aplikacji, nowa próba na starcie).
- `launched.json` – „uruchomiono wersję X” (wersja, attemptId) poza update; liczy się tylko z attemptId bieżącej próby.
- `closed-by-installer.json` – znacznik skryptu NSIS (czas ms UTC); `plan-blocks.json` – bloki sesji i zajęć na 7 dni.
- `logs\installer-check.log` – skrypt NSIS przed „appCannotBeClosed”: procesy spod folderu instalacji (nazwa, PID,
  rodzic, start UTC, wiersz poleceń, profil jako `%USERPROFILE%`); ręcznie to samo listuje `docs/vm/procesy.ps1`.

## task.json (format 1; nieznane pola zachowywane)
`version`, `attemptId`, `state` (`scheduled` | `installing` | `postponed` | `done` | `failed` | `fi`), `trigger`
(`exit` | `now` | `night` | `logon`), `start` (`visible` | `hidden` | `none`), `url`, `autostart`, `guid`,
`uninstallKey`, `installDir`, `appExe`, `installer`, `manifest`, `attempts` (starty instalatora), `starts` (starty
właściciela bez czystego końca), `cleanEnd`, `installerStartedAt`, `installerPid` (ścieżka FI), `createdAt`, `updatedAt`.
- „Zainstalowano X”: DisplayVersion z `HKCU\…\Uninstall\<guid>` > X albo = X przy zgodnych rozmiarach (SHA-256 raz).
- Brak wpisu deinstalacji = brak instalacji. O sukcesie nigdy nie decyduje kod wyjścia instalatora.

## guard.lock
Trzymany przez właściciela do zapisu, inni tylko czytają. Treść: rola, pid, czas startu procesu, licznik sygnału
(rośnie tylko przy postępie kroku; kroki mają terminy: instalator 10 min czuwania, inne 60 s). Żywy = licznik zmienił się
między dwoma odczytami w odstępie 6 s; zawieszony = plik zajęty i licznik stoi 30 s (odczyty co 10 s).

## Ścieżki
- Wyjście / „Zainstaluj teraz” / noc: aplikacja kopiuje programy, pisze zadanie i wpis Run strażnika, zapis zamknięcia,
  startuje `rd-install.exe` odłączony i kończy się; właściciel czeka na koniec jej procesu.
- Start Windows: strażnik z Run; plik planu z sesją lub zajęciami w ciągu 30 min → `postponed`. Wtedy (poza „Odcinam
  się” – `disconnectedUntil` w pliku planu) trzyma też ekran i przed zwolnieniem czeka na mutex potwierdzenia pomocnika
  aplikacji (`PowerConfirm`, nazwa z folderu danych), najwyżej 60 s od uruchomienia aplikacji (T523) – czeka już bez
  guard.lock i mutexu właściciela: przy żywym właścicielu uruchomiona aplikacja oddaje start i się kończy.
- Noc (E4a, D162, T469, T516): `shared/nightInstall.ts` (warunki nocy i reguła kolejnych komputerów z obecności:
  `versions`, `installing`; wstrzymują tylko stany powiadomień gry, prezentacji, zajętości i aplikacji na cały ekran –
  „notPresent” to sama blokada; nowoczesne czuwanie – od razu) + `main/update/night.ts` (co minutę i przy blokadzie,
  wersja z `automaticReady`) → `install('night', 'hidden')`. Wyjście i logowanie w sesji albo zajęciach (`planBlocking`
  z `plan-blocks.json`, ten sam warunek co strażnik) – bez instalacji. Pusty plan przy starcie tylko bez folderu danych.
- Bez pomocnika (niedostępny): ścieżka FI – instalator odłączony `--updated /S` (+`--force-run` tylko przy „teraz”),
  stan `fi` z `installerPid`, okno stanu w PowerShell (WPF bez aktywacji).
- Start aplikacji (`src/main/update/startup.ts`): przed blokadą jednej kopii, bez pomocnika, czyta tylko task.json – po
  każdym czekaniu na blokadę i przed zapisem „nieudane” od nowa (`unchanged`, A5-04); licznik `starts` ≥ 4 przy wolnej
  blokadzie – „nieudane” od razu. Pliki zadania i `versions.json` tylko przez `writeSyncAtomic`.

## Pułapki
- Instalator electron-buildera w trybie cichym po 5 próbach podmiany zablokowanego pliku kończy się sukcesem – zawsze
  porównanie z manifestem. Kod 2 w 5 s nie jest próbą tylko przy istniejącym mutexie instalatora (nazwa = nsis.guid).
- Manifest powstaje w `afterSign` (rcedit i podpis zmieniają exe, elevate.exe dochodzi później).
- Szablon NSIS pokazuje „uninstallFailed” bez `/SD` – cichy instalator czekał na kliknięcie; własny `customUnInstallCheck`.
  Przy `--updated` znacznik `rd-installed` przenosi atomicRMDir razem z plikami (T407).
- Zamykanie w `customCheckAppRunning` (E4a.13): `KILL_PROCESS … 0` electron-buildera z PowerShellem to `Stop-Process`
  (TerminateProcess), a `FIND_PROCESS` nie widzi jednego procesu (pojedynczy CimInstance bez `.Count` w PS 5.1) – stąd
  własne `rdFindProcess` (0 = proces główny, 3 = tylko inne, 1 = nic; błąd → tasklist, niepewne = działa) /
  `rdCloseApp` (taskkill bez /F do procesu głównego, do 15 s ≥ `QUIT_BUDGET_MS`; same inne procesy – 2 s) /
  `rdKillProcess` / `rdListProcesses`, bez własnego PID. W LogicLib `==` to StrCmp (bez wielkości liter), `=` to IntCmp,
  `S==` dokładny tekst – wyniki przez `S==`/`S!=`. Znacznik instalatora tylko przy procesie głównym. Tekst PowerShella
  w `RD_PS_*` (tylko `$$`, bez `"` i `` ` ``), wartości przez `RD_SETUP_*`; `tests/unit/installer-close.test.ts`
  uruchamia go na procesach zastępczych. Świeży znacznik i zamknięcie z zewnątrz albo znacznik po początku wyjścia
  (`closedByInstaller`; okna kończącej się aplikacji zamykają się bez sygnału): bez instalacji pobranej wersji, zapis
  „installer” (`rd-install` przy muteksie instalatora nie kończy się: okno postępu, do 60 s); taskkill użytkownika – jak dotąd.
- `taskkill` bez /F wysyła jeden WM_CLOSE do jednego okna procesu (najwyższego w kolejności Z): pokazane okno główne
  chowa się wtedy do zasobnika (Twoje zamknięcie to SC_CLOSE, potem WM_CLOSE), ukryte okna kończą aplikację – także okno
  dźwięku. Dlatego `RD_PS_CLOSE` i ścieżka bez PowerShella proszą ponownie co 3 s. `IS_POWERSHELL_AVAILABLE`
  electron-buildera nie jest pytany: w CI (instalator spod pwsh 7) mówił „brak” – o PowerShellu decyduje własna
  odpowiedź `rdFindProcess` (`$rdPs`), kroki biegną bez odziedziczonego `PSModulePath`.
- `app.quit()` rozpoczęte wewnątrz zdarzenia `close` z `preventDefault` Electron anuluje po powrocie zdarzenia (okna się
  zamykają, aplikacja zostaje bez nich) – wyjście po zamknięciu z zewnątrz idzie przez `afterOutsideClose` (następny
  obrót pętli). Playwright na Windows uruchamia Electrona przez powłokę: `app.process()` to `cmd.exe` – PID aplikacji
  z `app.evaluate(() => process.pid)`.
- Kliknięcie aktywnego okna nie podnosi go nad okno pokazane bez aktywacji – okna właściciela kładzie pod kliknięte hak
  myszy (T408). W `fs` Electrona `app.asar` to folder 0 B – rozmiary z `process.noAsar`.
- Testy: „close” Playwrighta czeka na wszystkie kopie potoków aplikacji, a odłączony właściciel je dziedziczy – czekaj na
  koniec procesu (`processEnd`). Okno właściciela klikaj kursorem: Invoke z UI Automation to BM_CLICK, a nieaktywne okno
  go ignoruje.
- Żadne okno pomocnika, strażnika ani skryptu nie pokazuje się pierwszy raz przez SW_SHOW / SW_SHOWNORMAL /
  SW_SHOWDEFAULT (Node startuje procesy ze STARTF_USESHOWWINDOW): `ShowWithoutActivation` (SW_SHOWNOACTIVATE).
- Narzędzia Claude Code na komputerze użytkownika działają poza pulpitem: kolejność okien, powłoka, OneDrive
  i powiadomienia sprawdza tylko CI na Windows.
- Okna pulpitu (`WindowOrder.IsDesktopWindow`): Progman i WorkerW – z SHELLDLL\_DefView albo widoczne, nieukryte przez
  system i z powierzchnią (ukryte WorkerW Eksploratora bywają na szczycie, G4; stary dialog pliku `#32770` też ma DefView).
  Dla paska liczą się Progman, okno ikon i te, które na niego nachodzą (`Counts`); pod najniższym nic się nie liczy, pod
  oknem pulpitu zakrywającym pasek też nie – chyba że pierwszy plan (nie klasy pulpitu) leży pod nim. Reguły (`BarKeeper`
  przez `IWindowDesk`, zapis też przez nie) sprawdza bez pulpitu samotest (`SelfTestWindows`, `windowOrderWrong`).

## Wydanie telefonu (T4340, D800, D801)
- Wydanie GitHub tworzy zadanie `windows` (instalator, manifest, `SHA256SUMS.txt`). Aktualizacja PC (`parseReleases`: zasoby po nazwie,
  pomija wydania `draft` i `prerelease`; `updater`: sumy po nazwie pliku z `SHA256SUMS.txt`) **nie może się zepsuć nawet na chwilę** (T4344):
  zadanie `ios-release` (po `windows` i `ios`, tylko push na gałąź domyślną) nie zmienia `SHA256SUMS.txt` ani zasobów PC i nie robi na nich
  `--clobber`. Dołącza do wydania `v<wersja>` tylko `SHA256SUMS-ipa.txt` (najpierw) i `Regulated-Day.ipa` (na końcu); strażnik powtórzenia
  liczy dołączenie za pełne dopiero z obiema.
- Dołącza tylko, gdy wydanie istnieje („release not found” = nic do zrobienia, inny błąd `gh` = czerwono), jego tag `v<wersja>` to commit
  tego przebiegu (`gh api …/commits/<tag>` = `GITHUB_SHA`, T4346; tag innego commitu bez `.ipa` w wydaniu – `::warning::` „uruchom ponownie
  przebieg CI commita <sha>”, T4364; `concurrency.cancel-in-progress` tylko dla PR – push na `main` nie przerywa trwającego przebiegu, nowszy
  czeka) i zadanie `ios` oznaczyło budowę znacznikiem `client-id-ok` (`ok`, gdy
  `VITE_RD_CLIENT_ID` był GUID-em; znacznik jest w artefakcie `Regulated-Day-ipa-<sha>`, nie liczy się zmienna z chwili wydania, T4345;
  telefon nie ma pola na identyfikator, D807). Brak znacznika: czerwono z komunikatem „uruchom ponownie WSZYSTKIE zadania”.
- Źródło AltStore (`scripts/altstore-source.mjs`: `downloadURL` do `.ipa` w `v<wersja>`, `size`, `sha256`, notatki z treści wydania) leży
  w osobnym wydaniu o stałym tagu `altstore` (prerelease, nie „latest”; PC je pomija): `releases/download/altstore/altstore.json`.
  Podmieniane po dołączeniu `.ipa`, tylko nowszą wersją niż ta w źródle (`sort -V`). Instrukcja: `docs/iphone.md`.
  Test: `tests/unit/altstore-source.test.ts` (zadanie CI tekstowo i skrypt kroku przeciw atrapie `gh`).
- Paczka ekranów telefonu (D833, T4512): `ios` pakuje `ios/App/App/public` (`phone-web.mjs pack`) do artefaktu; osobny krok `ios-release`
  „Phone web package” po dołączeniu `.ipa` podpisuje ją sekretem `RD_PHONE_WEB_SIGNING_KEY` i dołącza do `v<wersja>` zip, potem
  `phone-web.json`, potem kopię `phone-web.json` w `altstore` (tylko nowszą). Brak sekretu / klucz-zaślepka = `::notice::`, zielono, nic;
  klucz nie do pary albo paczka, której telefon nie przyjmie = czerwono (po `.ipa`). Zasobów PC i `.ipa` nie rusza. Szczegóły: `telefon-aktualizacje.md`.
- „Co nowego” (D1099): zwinięta linia w `app/Banners.tsx` do „×” (jak `NotesBanner` telefonu); `whatsNew()` w main pokazuje ją, póki wersja
  jest nowsza niż `config.updates.notesSeen` (`notesDue`/`notesSeenAt` z `shared/changelogNotes.ts`; przy starcie zapisywane razem z
  `lastRunVersion`, „×” – `notesClosed` kontrolera). Pełne opisy – Ustawienia → `ReleasesSection` (`releases`, CHANGELOG ładowany osobno,
  `?raw`); pogrubienia rysuje `components/ReleaseText.tsx`. Testy: `tests/web/whats-new.test.ts`, `tests/unit/changelog-notes.test.ts`.
