# Postęp – 1.52.0–1.53.2 (5.12.2026)

Przeniesione z `docs/postep.md` 11.12.2026.

27. **1.52.0 – lżejsze zamknięcie dnia (D907–D927, T5000–T5140) – sesja A, noc 4→5.12: WYDANE** 5.12 02:26 (PR #134, `main` 5898e7d1). Gałąź `claude/1.52-zamkniecie`
    (część paska z `claude/1.52-pasek`, drzewo `w152p` usunięte). Wykonawcy `wykonawca-opus`:
    silnik i kalibracja (`felt.ts`, `block.felt`/`day.felt`), karta rytuału (`FeltCard`, klawiatura, „Wszystkie zrobione”),
    pasek i panel bloku (`feltAsk.ts`, `FeltMemory`, `blockFelt.tsx`). Przeglądy: pasek xhigh r1 (3 ważne) → r2 (nit) → r3 (nit);
    karta high r1 (3 ważne) → r2 (1 ważna) → r3 (własny). Unit/web 9151 zielone. Decyzje przyjęte bez pytania D913–D927 –
    **potwierdzone 5.12**; raport: https://claude.ai/artifact/ASRskzkL45ZjzEovzKL8cG, skrót `docs/noc-5-12/sesja-a.md`.
    Odbiór 1.52.0-ZD.1–ZD.8. **Do Ciebie:** odbiór. Nocny E2E telefonu naprawiony (T5140).
    **Uwagi na później:** blok „odbył się wg planu” z poprawionym startem (`block.fix` → `startHow` `given`) może zabrać
    pytanie paska (D655); testy stanów zamknięcia w `felt-bar` – wczoraj/dziś tylko jednostkowo.
    **1.53.0 – domyślne „jak zwykle” (prośba ok. 3:00; D928–D939, T5141–T5174): WYDANE** 5.12 06:22 (PR #140, `main` 139dbe18;
    instalator `Pobrane\Regulated-Day-Setup-1.53.0.exe`); odbiór 1.53.0-DJ.1–DJ.6: wariant A wszędzie (rytuał,
    panel bloku, pasek), domyślna liczy się, gdy stoi `ritual.close` ze znacznikiem `felt` (T5160, T5164), „Wszystkie domyślnie”, linia paska
    znika po 10 min, kalibracja i Statystyki – domyślne w połowie, wiarygodność z kliknięć. Przeglądy xhigh: pasek r1–r2, rytuał r1–r4 (r4: 1 ważna –
    poprawiona). D933–D939 i widoczne T5160/T5162/T5163 – **potwierdzone 5.12**. **1.53.1 WYDANE** 5.12 08:16 (PR #142) – panel bloku na dniu
    zamkniętym bez znacznika (T5175); **1.53.2 WYDANE** 5.12 09:15 (PR #143) – „Zdejmij oceny” (D950, T5230); instalatory w `Pobrane`. Odbiór 1.53.1-DJ.7, 1.53.2-DJ.8.
    Przegląd intuicyjności PC i telefonu – osobna, nowa sesja (prompt u użytkownika, Fable 5.2 · high).
    **Uwagi na później:** znacznik zależy od modułu energii w chwili zamknięcia, nie w dniu (`moduleStates`);
    10 min paska liczone zegarem komputera, który zapisał koniec; `tests/fs/attachments.test.ts:537` bywa niestabilny na Windows NTFS.

28. **1.52.1 – błąd „tego bloku już nie ma” (punkt 26a; D942–D947, T5200–T5221) – sesja B, noc 4→5.12: WYDANE** 5.12 03:46 (PR #136, `main` b3dcec0d;
    wydanie `v1.52.1` z instalatorem, manifestem i plikami telefonu). Przyczyna: okno pokazywało stan sprzed chwili, drugie kliknięcie w to samo
    (wiersz rytuału, „Zamknij dzień”, „Potwierdź minione”) dostawało odmowę pokazywaną jako przypięty czerwony błąd. Poprawki: jedno kliknięcie naraz
    (drugie po cichu pomijane, D946), odmowa „już nie ma” po cichu (D947), `closed` / `itemGone` jako szare dymki (D942, D945), `confirmPast` bez
    błędu na blokach już potwierdzonych (D943), dwuklik nie zamyka dnia bez pytania i nie zapisuje domyślnej godziny (D944), ślad każdego czerwonego
    dymka i każdej odmowy działania dnia w `main.log`. Trzy rundy `/code-review` xhigh (D551); `main` z 1.52.0 scalony przed PR (strażnik kliknięć
    obok `useWrites`). Decyzje rozstrzygnięte 5.12 w nocy: D940 i D941 w wariancie cichym (→ D946, D947), D942–D945 potwierdzone.
    Raport z makietami: https://claude.ai/artifact/39PE7FPBgF7nPh386tCPS5; skrót i **uwagi na później** – `docs/noc-5-12/sesja-b.md`.
    **Do Ciebie:** odbiór 1.52.1-DK.1–DK.4 (`docs/odbior.md`); gdyby czerwony dymek „… już nie ma” wrócił gdzie indziej – godzina i wiersz
    „okno: czerwony dymek – …” z `main.log`. Punkt 26a zamknięty.
    **1.52.2 (ta sama sesja, D948, D949, T5222–T5228): WYDANE** 5.12 05:44 (PR #138, `main` 66c88f7; wydanie `v1.52.2`) – drugi audyt po wydaniu znalazł jeszcze cztery miejsca drugiego kliknięcia,
    każde odtworzone testem: „Usuń” sprawy (czerwone „Tej sprawy już nie ma.”), karta wczorajszego bloku w planie porannym (czerwone „Nie
    zakończono: ten blok już się skończył”; drugi klik mógł zakończyć blok z następnej karty), „Zastosuj” w „Wstałeś później?” (drugie cofnięcie
    startów i parkowanie), dwuklik „Zaznacz odcinek” w rytuale (zapis całego odpoczynku jako „nie był odpoczynkiem”). Nowy hak `useHeldBusy`
    (przyciski czekają na nowy odczyt dnia, ≤ 5 s), strażnik kliknięć w `lib/pressGuard.ts`. Dwie rundy `/code-review` high. Przy okazji dwa
    testy zależne od pory / wyścigu poprawione (T5222 – telefon „Potwierdź (N)”, T5228 – E2E „Ctrl+V na jutro”, T5229 – telefon „jedno ponowienie”).
    **Do Ciebie:** potwierdzić D948 i D949 (przyjęte bez pytania; makiety w raporcie), odbiór 1.52.2-DK.1–DK.3.
