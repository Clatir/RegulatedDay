# Postęp – 1.67.0 i 1.68.0 (17.12.2026)

Wpisy przeniesione z `docs/postep.md` po scaleniu PR #172 i #173.

34. **1.67.0 – „Mniej klikania”: ocena i pytania (D1068–D1076, T6090–T6092, T6100–T6117, T6130–T6141, T6160–T6169; 17.12, autonomicznie):** P1 (opus) check-in
    „jak zwykle” w karcie i na pasku, „Zatwierdź” planu porannego „bez zmian” (`RULES_VERSION` 31 – cofnięty check-in nie jest kotwicą energii, T6104); P2 (opus) sygnały
    na górze „⋯”, „Ocena puli ▸”, „Jak poszło?” tylko dla kategorii uczących się (historia 28 dni z folderu, T6133), „mniej pytań” bez pytań; P3 (sonnet) hurtem w kalibracji,
    niezamkniętych dniach i rytuale. Testy: `npm test` zielone poza znanym `config.test.ts` (root), E2E PC 213 / 53 pominięte (pora dnia). `/code-review` xhigh runda 1 –
    4 ważne (cofanie kalibracji hurtem ×2 – T6168, T6169; `feltQuiet` zapisywał pytanie pokazane jako minione; „Zatwierdź” nadpisywał świeżą odpowiedź karty – T6118);
    runda 2 – pamięć „Jak poszło?” za wyborem tylko do przodu (T6135); wpis „Cofnij” kosztu wstecz z rundy 2 wycofany po rundzie 3 (T6170). Niestabilny test D1073
    naprawiony (T6091); `checkin-bar.spec.ts` padał po 05:00 – ułamkowa pobudka w pliku dnia (T6119). Testy końcowe: `npm test` 10367 / 1 znany `config.test.ts`,
    E2E PC 215 + `checkin-bar` po poprawce, 50 pominiętych; CI telefonu padało w czwartek na teście „3 dni” zależnym od dnia tygodnia (T6093). PR #172 scalony 17.12.
    Do odbioru: 1.67.0-MK.1–7, TEL.1. `package-lock.json` bez podbicia wersji (T6092).
35. **1.68.0 – „Mniej klikania”: planowanie (D1077–D1081, T6190–T6199, T6220–T6224; 17.12, autonomicznie):** P4 (sonnet) nowy blok z ostatnią podkategorią także
    w „Szablonach” (D1042, T6191), zakres serii raz na panel, Del bez pytania dla jednego bloku, pole „zrobione” spraw na PC; P5 (sonnet) „Działania” w Ctrl K.
    `/code-review` high: r1 – 3 ważne (zakres serii innego bloku, lista sprawy po pytaniu o powtarzanie, długość nowego bloku po zapisie szkicu), r2 – 2 („Szablony”:
    sesja, pamięć po zapisie), r3 – pominięcie sesji tylko w „Szablonach” (T6198). Do odbioru: 1.68.0-MK.1–5, TEL.1.
