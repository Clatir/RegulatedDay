# „Mniej klikania, runda 2” – plan sześciu paczek (przeniesiony z `docs/plan.md` 25.12.2026)

Wszystkie wydane 24–25.12.2026; wpisy: `docs/archiwum/postep-paczka-1.71.0.md` … `postep-paczka-1.76.0.md`.

## „Mniej klikania, runda 2” – 1.71.0–1.76.0 (D1094–D1131)

Raport z makietami: `docs/przeglad-klikania-2/raport.html` (otwórz w przeglądarce), decyzje D1094–D1130 (37 zmian), D1131 – co zostaje jak jest.
Ciąg bez pauz (D317): sześć paczek po kolei, każda to jedno wydanie i jeden PR z pełnym CI (D413). Strumienie paczki równolegle, każdy we własnym
drzewie, wykonawca bez commitów; sesja główna sprawdza, `/code-review` według kolumny „Przegląd”, scala. Spójność (D1042): każdy strumień wymienia
wszystkie miejsca pojęcia. T od T6351 (zakres na strumień w poleceniu).

| Paczka | Decyzje | Co | Wykonawca | Przegląd | Szacunek | Gotowe, gdy |
|---|---|---|---|---|---|---|
| 1. 1.71.0 krótkie skróty | D1094–D1107, D1126 | D1126 pytanie pod linią „Teraz” (z paczki 5, T6480); A pasek i silnik (D1094, D1095, D1098, D1100); B rytuał i koniec dnia (D1096, D1097, D1106); C menu, szablony, ustawienia (D1099, D1101–D1105, D1107) | A, B `wykonawca-opus`, C `wykonawca-sonnet` | xhigh (A, B), high (C) | 4–6 h | `docs/gotowe.json` |
| 2. 1.72.0 poranek | D1108–D1113 | karta „Do decyzji”, „Zatwierdź” z paska, wczoraj z porankiem, przełącznik check-inu, jutro w rytuale, „Wstałem teraz” | `wykonawca-opus` | xhigh | 5–8 h | jw. |
| 3. 1.73.0 bloki | D1114–D1119 | uchwyty przeszłości i luki, spóźnienie z paska, skróty globalne, Shift + przeciągnięcie, menu dnia, „Na stałe w szablonie” | `wykonawca-opus` | xhigh | 5–8 h | jw. |
| 4. 1.74.0 dodawanie | D1120–D1124 | podpowiedzi bloku i sprawy, prośba z pola, menu sprawy, ustawienia z Ctrl K | `wykonawca-sonnet` | high | 4–6 h | jw. |
| 5. 1.75.0 telefon | D1125, D1127, D1128 | arkusz „Dodaj”, arkusz „Teraz”, własny link | `wykonawca-sonnet` | high | 4–6 h | jw. |
| 6. 1.76.0 tydzień i funkcje | D1129, D1130 | gotowe poprawki w poniedziałek, „Czego nie używasz?” | `wykonawca-opus` | xhigh | 3–5 h | jw. |
