# Ciąg N – CI końcowe (T2852)

PR #113, bieg 46256284014 (29.11, gałąź `claude/1.38.0` = a2f016c5). Czerwone: „Testy (Linux, Node 24)” i „E2E (Linux, Xvfb)”;
Node 22.12 i 26, pomocnik C# – zielone; Windows pominięty (czeka na Linux). Właściciel poprawia, scala do `claude/ciag-n`, odhacza.

- [ ] **B2 (N22)** – `tests/web/cheapest-swap.test.ts` › „T2633: nowy klucz dnia – linia trzyma ostatnią zamianę tego dnia
  z „Zamień” wyłączonym, aż policzy; inny dzień – bez starej”: `AssertionError: expected false to be true` – tylko na Node 24
  (Node 22.12, 26 i lokalnie zielony) – najpewniej wyścig/czas w teście.
- [ ] **B2 (N21/N18 – komórka miesiąca)** – `tests/e2e/zjazdy.spec.ts:72` › „zjazdy z PDF…”, linia 133:
  `expect(day-<s3>).not.toContainText('zjazd')` – komórka dnia pominiętego w imporcie zawiera „zjazd” (nowy tekst w komórce
  miesiąca? kropka energii / zaznaczanie). Jeśli to nie Twoje – napisz koordynatorowi, czyje.
- [x] **D (N23)** – dwa testy z przeglądu poprawek r4 (26f2350b).
