# Postęp – wpisy 1.43.0–1.47.0 (przeniesione z docs/postep.md 5.12.2026)

18. **1.43.0 – PR do `main` (1.12):** gałąź `claude/1.43-bufory` (drzewo `E:\CC-Projekty\RD-144`, scalone z 1.42.0). Decyzje 1.12: D710 („Odcinam się” – wariant A),
    D711–D713 (progi regeneracji G/E/B/C, „Regeneracja po bloku: auto / zawsze / nigdy”, bufor = blok Regeneracji, bez przejścia po regeneracji), D714 (Pauza w panelu
    i menu kafelka; Zaparkuj = koniec + wiersz w rytuale), D715 (pasek po 04:00 – wczorajszy blok w tle nie trzyma paska; pytanie rano o zawieszony blok); poprawki
    odświeżania „Dziś” po Usuń/Skończyłem/Zaparkuj/Pauza (ponowny odczyt, odmowa w oknie). T3363–T3412 (T3412 – rejestr T1997–T2999 wydzielony). Przeglądy xhigh r1–r3
    + przegląd i kontrola końcowa (T3403–T3411). Testy na c1269d95: unit/web 7440, E2E 189/0 (17 pominiętych – tylko Windows CI). Lokalny instalator 1.43.0 w Pobranych (1.12 13:18).
    **Dalej:** CI Linux+Windows → scalenie → sprawdzić wydanie `v1.43.0` → odbiór; potem usunąć drzewa RD-139c, RD-141a, RD-142s, RD-142r, RD-143, RD-142, RD-144.
    **Do potwierdzenia:** wybory widoczne z przeglądów 1.43 (T3363–T3411) – lista w raporcie nocy/dnia.
19. **1.44.0 – zamiana przeciągnięciem (D720, D721, T3450–T3472) – sesja równoległa 1.12.** Gałąź `claude/zamiana-blokow` (drzewo `E:\CC-Projekty\RD-zamiana`, scalone z `main` 1.43.0):
    chwyt w prawej połowie bloku + upuszczenie na inny blok = zamiana (para trzyma brzegi); „Dziś”, „Szablony”, „Tydzień”, „3 dni” (także między dniami), minione zaczęte jak D706;
    D721 – „po bloku” zostaje na godzinie także w „Szablonach” (przeciąganie, zamiana, „Przesuń o”); przy okazji T3467 (łańcuch „po bloku” przy „Przesuń o” w „Dziś”), T3468 (grupa w szablonie).
    Przeglądy xhigh r1–r3 (r3 poprawione bez 4. rundy – D551). Lokalne instalatory `1.44.0-zamiana.1` / `.2` (`RD-zamiana\release`; `.2` bez poprawek r2–r3).
    **Dalej:** po wydaniu `v1.43.0` – PR 1.44.0 z pełnym CI → scalenie → sprawdzić `v1.44.0` → odbiór ZB1–ZB4 w `docs/odbior.md`; potem usunąć drzewo RD-zamiana.
    **Uwagi na później:** `unrunAfter` gubi tekst `back()` przy odmowie `unrun` (zamiana/przeniesienie zaczętego – częściowe cofnięcie bez słowa); `swappedDays` między dniami liczy nakładanie
    dziś z przebiegiem zaczętego (bez `withoutRun`); panel bloku szablonu (start/długość) nie trzyma „po bloku” (D721 mówi o przeciąganiu); łańcuch „po bloku” (T3467) przy przeniesieniu na inny dzień – „zakotwiczony”.

19. **1.45.0 – konfigurator kosztów (D722–D735, T3480–T3554): WYDANE** 2.12 10:38 UTC (PR #122, `main` 266e6bb2). Przeglądy xhigh r1–r4. Odbiór 1.45.0-KK.1–KK.6.
20. **1.46.0 – „Pokaż na skali” i podpowiedź z kalibracji (D734, D735; T3560–T3616): WYDANE** 2.12 14:13 UTC (PR #123, `main` 6a6667bd). Przeglądy xhigh r1–r3. Odbiór 1.46.0-NS.1–NS.3.
    Drzewa `wkoszt`, `wskala` usunięte. **Do Ciebie:** odbiór i potwierdzenie decyzji przyjętych nocą bez pytania (raport 2.12 rano: T3483, T3484, T3486, T3502, T3524, T3530, T3543, T3546,
    T3554, T3561, T3566, T3570, T3571, T3575, T3592, T3593, T3598, T3599). **Uwagi na później:** `tests/fs/attachments.test.ts` niestabilny pod obciążeniem; `quick.spec.ts:93` niestabilny;
    E2E `allday.spec.ts:70`, `decompress.spec.ts:129` padają uruchomione 00:00–04:00; kopia konfliktowa z nowszą podpowiedzią przywraca stary szkic; asymetria osi ±100; `package-lock.json` – wersja
    głównego pakietu 1.44.0 (T3552); „Pokaż na skali” przy jednym bloku w menu grupy (1.47?); `where: 'series'` gotowe, nieużywane.

21. **1.47.0 – „Przesuń resztę dnia” przesuwa wszystkie bloki (D736–D744; T3700–T3751): WYDANE** 2.12 22:25 UTC (PR #125, `main` d5da1e52, run 46961790079) – sesja równoległa 2.12. Gałąź `claude/1.47-przesun-wszystko` (od `claude/1.46-na-skali`),
    drzewo `E:\CC-Projekty\RD-147`. Wykonawca `wykonawca-opus`; przeglądy xhigh r1–r14 (D740, zakończone D744 po poprawkach r14). Testy: unit 7834; E2E lokalnie 192/1 (1 – `quick.spec.ts:201`, okienko straciło fokus na pulpicie w trakcie), CI PR #125 zielone (Linux + Windows).
    Lokalny instalator w Pobranych: `1.47.0-przesun.14` (starsze usunięte). Odbiór 1.47.0-PR.1, PR.2 w `docs/odbior.md`. **Dalej:** usunąć drzewo `RD-147`.
    **Uwagi na później:** sen rozpoznawany jako chroniona kategoria życia rodzaju „inne” (T3715 – osobny rodzaj „sen”?); „Przesuń o” nie liczy do dopisku o seriach bloków zapisanych z godziną przez `anchorsToHours` (przed 1.47); „Przesuń o” przy grupie z buforem – blok zostający poza grupą z `plannedStart` (bez `stayAt`); `.claude/rules/zmiany-grupowe.md` 20,0 / 20 KB – przy następnej zmianie podzielić.
