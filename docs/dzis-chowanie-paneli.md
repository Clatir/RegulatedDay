# „Dziś” – chowanie paneli (decyzja użytkownika 3.12.2026)

Makiety (zatwierdzone przez użytkownika 3.12 – „zgadzam się na wszystkie propozycje i taki design”):
https://claude.ai/artifact/6upLBzi533Pa33LSWcxY6J – telefon: wszystko widoczne, góra schowana, skupienie, gesty;
PC: wszystko widoczne, panel „Dzień” schowany, skupienie. Do wpisania jako decyzja D (kolejny wolny numer na
`claude/telefon`) i zadanie **TELN4** (po TELN1–TELN3, przed zamknięciem ciągu i wydaniem 1.48.0).

## Decyzja

1. W widoku „Dziś” wszystko poza osią dnia da się schować. Telefon: góra (linia synchronizacji, pasek „Teraz”), pas pul
   energii G E B C, dolne menu. PC: góra okna (nazwa i pasek „Teraz”), menu boczne, panel „Dzień” (`SidePanel`). Nie
   chowają się: wiersz dnia (data; na telefonie jedna linia – D848) i karty, które o coś pytają (plan poranny, rytuał,
   „Wstałeś później?”, niezamknięte dni, pytania o konflikt). Chowanie dotyczy tylko „Dziś” – inne ekrany bez zmian.
2. Chowanie: uchwyt ze strzałką na krawędzi panelu (na telefonie pole dotyku ≥ 44 pt) albo przeciągnięcie panelu w stronę
   najbliższej krawędzi urządzenia. Powrót: uchwyt przy krawędzi – dotknięcie albo przeciągnięcie do środka.
3. Schowane zostaje schowane, aż użytkownik je pokaże – stan pamiętany na tym urządzeniu (nie w folderze danych).
   Niezależne od D830 (chowanie góry przy przewijaniu dotyczy góry widocznej).
4. Uchwyt schowanego panelu niesie ważną wiadomość: kropka różowa – błąd synchronizacji, bursztynowa – zmiany czekają;
   liczba – ostrzeżenia dnia; kropka bursztynowa na szynie „Dzień” – rutyna czeka na kroki; uchwyt pul – cztery kolorowe
   kropki pul.
5. Gest chowania zaczyna się tylko na panelu albo uchwycie, nigdy na osi – przewijanie, przytrzymanie i przeciąganie
   bloków bez zmian (TEL6). Dolny uchwyt telefonu stoi nad wskaźnikiem „do domu” iOS.
6. PC: skrót Ctrl+\ – schowaj albo pokaż wszystko naraz. Pasek pulpitu (D229) bez zmian.

## Wygląd (z makiet)

- Uchwyt: bursztynowa ramka i strzałka (`--color-lamp` #f2b66d) na `--color-lamp-soft` (#3c2f2a); telefon – pigułka
  44×22 (góra, dół) albo 22×44 (pule), PC – kwadrat 22 px na krawędzi panelu.
- Schowane na telefonie: góra – uchwyt pod wycięciem ekranu z kropką stanu; pule – uchwyt 26×64 przy prawej krawędzi
  z czterema kropkami; dolne menu – uchwyt nad wskaźnikiem „do domu”.
- Schowane na PC: góra okna – pasek 16 px z uchwytem pośrodku; menu boczne – szyna 16 px z uchwytem; panel „Dzień” –
  szyna 34 px: uchwyt, pionowy napis „Dzień”, liczba ostrzeżeń (róż), kropka rutyny.

## Gotowe, gdy

Testy (jsdom: stan schowania, uchwyty, kropki, pamięć stanu; E2E telefonu w Chromium i WebKit: gest na panelu chowa,
na osi nie; E2E PC: strzałki i Ctrl+\), `/code-review` high (xhigh, jeśli zmienia gesty osi), wpis w `docs/odbior.md`
(telefon i PC), specyfikacja „Konwencje interfejsu” i reguły `telefon.md` / `dzis-lzej.md`.
