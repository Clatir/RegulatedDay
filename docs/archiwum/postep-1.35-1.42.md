# Postęp – 1.35.0–1.42.0 (przeniesione z docs/postep.md 3.12)

13. **1.35.0 – „Przelicz koszty ×N” (D566, D567)** i **1.36.0 – własny mnożnik, energia przed check-inem (T2430, T2431):** wydane 22.11
    (PR #110, #111; `v1.36.0` 21:01 UTC); wpisy i uwagi na później – `docs/archiwum/postep-1.31-1.36.md`; odbiór SK1–SK2, EA1 w `docs/odbior.md`.

14. **1.37.0 – koszt na godzinę −100…100 (D568, T2440, T2441):** wydane 23.11 (PR #112, `main` dedfae2, `v1.37.0` 03:00 UTC); wpis, przeglądy r1–r3 i uwagi na później – `docs/archiwum/postep-1.31-1.36.md`; odbiór KZ1.1–KZ1.2 w `docs/odbior.md`.

16. **1.39.0 – WYDANE** 30.11 21:46 UTC (PR #117, `main` c56f0bfc; poprawka testu CI T3252). Wpis i uwagi na później – w historii gałęzi `claude/1.39.0`; odbiór 1.39.0-A/B/C w `docs/odbior.md`.
17. **1.42.0 – WYDANE** 1.12 12:56 UTC (PR #119, run 46636776681 zielony; poprawka testu „Koszt ▸” 752a588b). Zawiera 1.41 „Zaplanuj…” z mini-„Dziś” (D694, D698; numer
    1.41.0 nie wydany – T3348), energię (koszt całego bloku D695–D697, D702; jedna energia dziś D688–D691), sztywną oś (D708, D701), R1 (D699, D705) i paczkę KO (D700, D706, D707).
    Decyzje 30.11: D694–D709; T3252–T3355. Przebieg przeglądów – w historii gałęzi `claude/1.42.0`.
    **Do potwierdzenia przez użytkownika (rekomendacje przyjęte nocą wg upoważnienia 30.11):** T3293 (stały wg planu po końcu R1; film bez wejścia → „Dalej?”), T3297/T3298 (prowadzący cofa
    koniec R1, gdy inny komputer zapisał pauzę/„Przedłuż”), T3319 („Rozłóż w luki” bez bufora przejścia), T3334 (wstawianie rusza tylko bloki, na które wstawiony nachodzi), T3346 (elastyczny po
    planowanym końcu przy starcie stałego – pauza), T3327 (stały zaczęty po oknie biegnie planowaną długość), T3283 (typowe długości kosztów wbudowanych; regeneracja 20 min), T-e3 (dni minione z obwódką),
    najniższa energia do końca osi (N3, N22, „Ułóż”, N19), T3349–T3355 (szczegóły KO), sesja/wykład/zjazd poza przeciąganiem minionych, wygląd „Odcinam się” (D702 – propozycje w artefakcie).
    **Uwagi na później:** `confirmWindows` z `fixedEndOf` bez testu (T3343); blok przesuwany usunięty przed „Rozsuń” (T3344); próg bufora 3 przy kosztach całości – bufor proponowany po większości bloków ≥ 45 min (T3289).
