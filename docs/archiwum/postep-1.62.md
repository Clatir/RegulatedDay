# 1.62.0 – bloki równoległe na telefonie

Wpis z `docs/postep.md` (punkt 32) przeniesiony po wydaniu v1.62.0 (6.12.2026).

32. **1.62.0 – bloki równoległe na telefonie (D1020–D1029, T5600–T5649; 6.12) – WYDANE.** Makiety B+D: https://claude.ai/artifact/5hpKJraqsyuEBHk5aoyM8D.
    PR #155 (`main` 44068548), wydanie v1.62.0 13:31 (run 47655067750). Części równolegle: logika grupy + arkusz + „Dziś” (`wykonawca-opus`, drzewo w162),
    „3 dni”/„Tydzień” (`wykonawca-sonnet`, w162b), Agenda D1026 + pasek D1024 (`wykonawca-sonnet`, w162c); scalone w `claude/1.62-rownolegle`.
    Przeglądy: Agenda high 2 rundy, pasek xhigh 3, „3 dni” high 4 (r3 important), „Dziś” high 4 (r3 important; r4 – cofnięte „grupy przy krawędzi”).
    CI: 3 przebiegi (test arkusza „3 dni” po zmianie reguły „z przodu” T5611; WebKit 130 % – kafelek 21 px bez kosztu, T5649).
    Decyzje użytkownika po budowie: D1027 („Tydzień” – „+N”), D1028 („↑ przód” w wierszach), D1029 (przeciąganie bez grup; przytrzymanie w arkuszu z paska – później).
    Przyjęte bez pytania (według rekomendacji): Agenda – blok pominięty (`missed`) bez dopisku także dziś (T5622); dopisek tylko przy bezpośrednim
    nakładaniu (łańcuch A–B–C: C nazywa B); zwykła kolizja bez „z przodu” (T5611); „Na pierwszy plan” znika w nocy i przy „Odcinam się” jak w pasku.
    Czas: ok. 9:30–14:35 (makiety, decyzje, budowa w trzech drzewach, przeglądy, CI, wydanie).

## Uwagi na później
- „Dziś”: wiersz założony (D644) i czekający na potwierdzenie – 41 px treści na 42, ostatni piksel ucięty.
- Pasek „Teraz”: strażniki podwójnego dotknięcia opierają się na `MouseEvent.detail` – na iPhonie dotyk może dawać zawsze 1 (sprawdzić w TEL-21.4; też `BarButton`, pre_existing); okno 500 ms od otwarcia arkusza.
- „3 dni”: arkusz trzyma id bloku z przodu, nie grupę – po przeniesieniu bloku arkusz znika albo przeskakuje.
- `phoneGroups`: godziny i `fits` z prawdziwych czasów, grupowanie po narysowanych (`minMin`) – krótki rozciągnięty blok daje krótszy kafelek niż zajęte miejsce.
- `ParallelSheet`: `aria-label` listy = tytuł arkusza – czytnik czyta dwa razy.
- Agenda: filtr kalendarzy – dopisek z bloków po filtrze; odstęp przed dopiskiem na komputerze; `title` bez „· stan”; „· stan” bez spacji (pre_existing); nagłówek `agenda-parallel.test.ts` – stara reguła klastrów.
- Do zrobienia osobno (D1029): menu bloku z przytrzymania wiersza arkusza otwartego z paska „Teraz” (~1–2 h).
