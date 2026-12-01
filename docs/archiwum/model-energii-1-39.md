# Przykład „Modelu energii” sprzed 1.40.0 (koszt na godzinę)

Przykład specyfikacji (rozdział „Model energii”) w regułach sprzed D695/D696: koszt na godzinę (k zjada 3·k jednostek na godzinę),
przełączenie −2 głowy i kontakt prośby −2 emocji, czas bez bloku będący regeneracją jak „gra, film”. Dzień zapisany przez wersję
sprzed 1.40.0 (reguły < 26, `WHOLE_COST_FROM`) liczy się tak dalej – test `tests/unit/engine/model-energii.test.ts` (dzień z `v: 25`).

**Przykład** (stan po kroku: poznawcza / psychiczna / sensoryczna / fizyczna; bufor przejścia ustawiony na 0, żeby godziny były okrągłe)

| Krok | Stan |
| --- | --- |
| 07:40 check-in po porannej rutynie: głowa trochę i trochę (wynik 2), emocje trochę i trochę (2), bodźce trochę i nie (1), ciało trochę i nie (1) | 65 / 65 / 85 / 85 |
| 08:00–11:00 sesja Londyn po „Zacznij” o 08:00, z obecnością do końca, pierwszy blok po check-inie, bez kosztu przełączenia | 47 / 47 / 67 / 85 |
| 11:00–11:35 samotny spacer, bez kosztu przełączenia (D205) | 49 / 52 / 71 / 83 |
| 11:35–12:05 prośba z kolejki (jeden kontakt), −2 psychiczne zamiast przełączenia | 47 / 46 / 68 / 82 |
| 12:05–12:35 obiad | 47 / 44 / 66 / 82 |
| 12:35–13:00 opieka nad zwierzętami | 46 / 44 / 65 / 81 |
| 13:00–14:00 nauka; wykład online 13:00–14:00, zaplanowany w tle, biegnie w tle (pełny koszt, D651); jedno przełączenie −2 | 32 / 44 / 59 / 81 |
| 14:00–16:30 sesja NY po „Zacznij” o 14:00, z obecnością do końca, przełączenie −2; o 16:30 pula poznawcza schodzi do rezerwy, pasek zmienia kolor, komunikat czeka do końca sesji | 15 / 29 / 44 / 81 |
| 17:00 koniec sesji NY, ostatniego bloku pracy; tryb sesji kończy się o planowanym końcu (D227), a komunikat proponuje leżenie, bo wyczerpana jest pula poznawcza | 12 / 26 / 41 / 81 |
| 17:00–17:30 leżenie z propozycji, bez kosztu przełączenia; nagroda „Reakcja na rezerwę” zostaje: leżenie zaczęło się po zejściu o 16:30 i przed upływem 60 min od zobaczenia komunikatu, który czekał na koniec sesji (D241, D244) | 17 / 28 / 44 / 85 |
| 17:30–17:35 czas bez bloku po końcu pracy (+0,25 / +0,25 / 0 / 0); 17:35 sygnał „Zatyczki”: bodźce −10, pasek raz proponuje tryb „mniej pytań” | 17 / 28 / 34 / 85 |
