# Ciąg telefonu – RD na iPhone'a (1.48.0)

Wpis z `docs/postep.md` (punkt 22) przeniesiony po wydaniu v1.48.0 (4.12.2026). Zamknięcie – na końcu.

22. **Ciąg telefonu – RD na iPhone'a (D800–D813, T4000+) – W TOKU od 2.12 22:15.** Gałąź `claude/telefon` (drzewo `.claude/worktrees/wtel`, od `main` d5da1e52),
    plan i podział – `docs/plan.md` „Ciąg telefonu”. Użytkownik nieobecny do ok. 7:00 3.12 (D813): pytania według rekomendacji, sprawy wyglądu – graficzne
    podsumowanie (artefakt) na powrót. Jeden PR i jedno wydanie na końcu (D802). Rano użytkownik: rejestracja Azure (D807), AltServer + AltStore na PC i iPhonie.
    Stan 3.12 ok. 7:40: cały port gotowy na `claude/telefon`; CI zielone na wszystkich systemach (run 47038418743: Linux, Windows, macOS –
    WebKit, `.ipa`, start w symulatorze). Użytkownik (3.12 rano): D822 (działanie na telefonie = obecność w dniu), D823 (Szukaj jako szósta pozycja
    menu), D824 (nocne decyzje zatwierdzone), D825 (rezerwa i licznik zmian). Podsumowanie: https://claude.ai/artifact/DgguCSLkdxcfVEszHjp7w7.
    Stan 3.12 ok. 11:00: rejestracja Azure zrobiona (katalog „Default Directory”, konta osobiste; `RD_CLIENT_ID` ustawione), AltServer + AltStore
    zainstalowane, `.ipa` na iPhonie. Pierwsza kopia z prawdziwego OneDrive padła („nie ma pliku rd.json”) – identyfikatory OneDrive Personal
    w dwóch wielkościach liter; poprawka T4373–T4375 (commity aae8a71e → 75cd346a, `/code-review` xhigh cztery rundy – runda 4 dozwolona po
    ważnych uwagach rundy 3; otwarte sprawy zer wiodących i znaczników wersji → `docs/przeglad-telefonu.md`). CI: run 47082492450 (workflow_dispatch,
    75cd346a). `.ipa` w Pobranych zbudowana lokalnie: natywna część z CI f8db87ad + `public/` z 75cd346a (skrypt w notatkach sesji – podmiana
    `Payload/App.app/public/` w zipie; natywny kod się nie zmienił). Pierwsza kopia na prawdziwym OneDrive przeszła (3.12 ok. 12:30).
    Uwagi użytkownika z telefonu (3.12): D826–D832 – „×” na banerach (wersja, komunikat), „Co nowego” zwinięte, pasek „Teraz” w jednej linii
    („Skończyłem”), chowanie góry przy przewijaniu (też rozpęd); T4376–T4389, commity 4d0dcf33 → 8c9034a3, `/code-review` xhigh cztery rundy
    (limit), `.ipa` w Pobranych z najnowszym kodem. Plan przeglądu dostał obszar X (UX i UI funkcjonalnie, Opus + Fable); przegląd – osobna sesja
    na gałęzi `claude/przeglad-telefonu` (drzewo `wprzeglad`), naprawy od T4390.
    **Przegląd 3.12 zrobiony** (`fa5417cc`, gałąź `claude/przeglad-telefonu` scalona tutaj): raport `docs/przeglad-telefonu-wyniki.md` – 46 potwierdzone
    (P-1 critical, P-2…P-6 high), testy w `docs/przeglad-telefonu-testy/`, odpowiedzi użytkownika – D834–D849, OneDrive sprawdzony skryptem; P-44 – licznik AltStore jest.
    Pozostałe pytania – D850–D882 (3.12 17:15); chowanie paneli „Dziś” – D883, zadanie TELN4 (`docs/dzis-chowanie-paneli.md`).
    **Naprawy TELN1–TELN4 ZROBIONE (4.12 ok. 2:00):** wszystkie scalone do `claude/telefon` (n2 a9b38571, n3 59f1e761, n1 b97ae672,
    n4 b916436d), przeglądy scaleń xhigh trzy rundy (T4745–T4825), TELN4 trzy rundy. Wersja 1.48.0 (d0c0f89b), CHANGELOG i odbiór TEL-8/TEL-9.
    Odpowiedzi: D885–D895; przyjęte bez pytania: D896, D897 + lista nocna (raport poranny – cron 6:12 4.12, artefakt na 7:00).
    **Dalej:** CI run 47241050561 (workflow_dispatch, d0c0f89b) → lokalny `Setup.exe` i `.ipa` do Pobranych → PR `claude/telefon` → `main`,
    scalenie przy zielonym CI, wydanie 1.48.0 (źródło AltStore) – **użytkownik zgodził się wydać bez czekania** (3.12 20:05); potem usunąć
    drzewa wn1–wn5 i cron strażnika.
    Użytkownik – odbiór D826–D832 na iPhonie (T4388), TEL-x (`docs/odbior.md`), kroki 9–10 raportu.
    Uwagi na później: logowanie przez ASWebAuthenticationSession (A-8, D857); kopia, która przy starcie nigdy nie odpowiada – po kilku startach z rzędu dać drogę wyjścia (T4821); `keydown` jako działanie (T4046), PC `noteInput` – `firstPresence` przed zapisem; „Kopiuj tutaj” po upuszczeniu (TEL6); `tests/fs/attachments.test.ts` i `tests/mobile/host.test.ts` (ponowienie powiadomienia) niestabilne pod obciążeniem.

**Zamknięcie (4.12):** PR #127 scalony (`main` c011230f); CI wydania raz ponowione po niestabilnym teście T4776 (poprawka T4850) – `v1.48.0`
opublikowane 4.12 ok. 10:35 z `Regulated-Day-Setup.exe`, `Regulated-Day.ipa`, sumami i źródłem AltStore 1.48.0
(`https://github.com/Clatir/RegulatedDay/releases/download/altstore/altstore.json`). Niestabilne testy przy scaleniu: T4831 (E2E regeneracji w piątek – sobotni szablon),
T4832 (D855 – wyścig z harmonogramem). Lokalnie w Pobranych: `Regulated-Day-Setup-1.48.0.exe`, `Regulated-Day-1.48.0.ipa`. Raport poranny:
https://claude.ai/artifact/FAQumcUxUvTzJCDVSYrYYs. Drzewa wn1–wn5, wtel1–wtel7b usunięte, cron strażnika usunięty.
