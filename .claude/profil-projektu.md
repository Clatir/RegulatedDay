# Profil decyzji – część RegulatedDay

Uzupełnia skill `profil-decyzji` (wspólny dla RD, FI i ICTTJ; D1084). Repozytorium publiczne (D279): tu tylko zasady
decydowania, bez osobistych treści.

## Zapis
- Decyzja według profilu (klasa b) → `docs/decyzje.md`, wiersz D z dopiskiem „wg profilu R… (precedensy) – do
  przejrzenia” (zastępuje dawne „Przyjęte bez pytania … do przeglądu”).
- Ta sama pozycja w `docs/postep.md`, sekcja `## Do przejrzenia`. Po „zostaw” (jawnie albo bez odpowiedzi do startu
  następnej paczki) dopisek w rejestrze zmienia się na „wg profilu R… – zostawione <data>”, pozycja wypada z listy.
  Zaległe grupy sprzed D1084 (wiersze „Przyjęte bez pytania … do przeglądu”) – zamiast zmiany wierszy jedna T-decyzja
  z listą zostawionych grup.

## Strefy „zawsze pytaj” – dodatkowe w RD
- Każdy wyjątek od D72 (aplikacja nigdy nie kontroluje, nic twardo nie blokuje) i od D229 (nic nad oknami innych
  aplikacji poza „Zawsze na wierzchu”, D291).
- Model obecności: co liczy się jako obecność, zamrażanie dnia (D809, D822).
- Model energii: koszty, pule, rezerwa, kalibracja i jej stałe (D695, D703, D241).
- Co aplikacja liczy jako pracę, odpoczynek i regenerację (D142, D187) – także przy nowej kategorii.

## Reguły tylko RD
- **RD-1** Nowe okno, pasek, dymek – zawsze pod oknami innych aplikacji (D229).
- **RD-2** Komputer może być regeneracją (D142); czasu otwartej pozycji nie mierzysz ani nie nazywasz pracą (D187).
- **RD-3** Przesuwanie dnia: bloki sesji giełdowych zostają (D737), blok zaczęty przez użytkownika zostaje (D736),
  zaczęty sam i nieruszany przesuwa się z resztą (D1082).
- **RD-4** Aplikacja pyta tylko wtedy, gdy odpowiedź czegoś uczy (D1071, D939) – R8 w RD.
- **RD-5** Czas na reakcję liczy się od zobaczenia komunikatu, nie od jego wysłania (D241).

## Jawna odpowiedź wymagana
- Ponad wspólne (rozdz. 7 skilla): nic.

## Dziennik korekt (rozdz. 8 skilla)
| Data | Obszar | Reguła | Co wybrał użytkownik | Wniosek |
|---|---|---|---|---|

## Liczniki obszarów (ostatnie 10 decyzji klasy b)
| Obszar | Decyzje (b) | Zmienione | Stan |
|---|---|---|---|
| Plan dnia i bloki | 1 (D1086 „Zaplanuj…”) | 0 | (b) |
| Timer i automaty | 0 | 0 | (b), nowy automat – strefa 2 |
| Pasek, okna, powiadomienia | 0 | 0 | (b) |
| Telefon | 0 | 0 | (b) |
| Wygląd i słowa | 0 | 0 | (b), warianty – strefa 4 |
| Rytuał, statystyki, sprawy | 0 | 0 | (b) |
| Energia i kalibracja | – | – | pytaj (strefa RD) |

Próba: trzy paczki od 1.70.0 (pierwsza po 17.12.2026); po trzeciej – podsumowanie liczników.
