# Postęp – 1.69.0 (17.12.2026)

Wpis przeniesiony z `docs/postep.md` po wydaniu (PR #174, v1.69.0).

35. **1.69.0 – „Przesuń resztę dnia o…” (zgłoszenie 17.12) i jeden przełącznik „Zaczyna i kończy się sam” (D1082, D1083, T6240–T6246, T6250–T6253; 17.12):**
    dochodzenie (Fable): Medytacja stała po oknie / czekająca nie miała miejsca w prognozie, więc `restIn` jej nie brał (T3705) – teraz jedzie z kafla zakładanego (T6241);
    zaczęty blok zaczęty później niż w planie liczy resztę też od miejsca planu (T6240, „Tydzień” – T6246). D1082 (wybór użytkownika): blok zaczęty sam i nietknięty wraca do
    „niezaczęty” i jedzie (`restStarts.ts`, IPC `restStarts` / `undoRestStarts`, T6242–T6243). `/code-review` xhigh – 5 ważnych, poprawione z testami (T6244: start wraca przy
    pliku niezapisanym, bez Ctrl+Y; T6245: „Cofnij” nie wskrzesza startu bloku zmienionego od tego czasu; 03:59; „Tydzień”). D1083 (agent w drzewie, Opus): jedno pole `autoStart`,
    lustro `autoEnd` dla 1.64–1.68 (`selfRunJson`), jedna akcja grupowa, jedno `AutoFields`; przegląd xhigh po scaleniu – bez ważnych uwag. Testy: `npm test` 10437 / 1 znany
    `config.test.ts` (root), E2E `self-run.spec.ts` zielone, build i lint ok. Do odbioru: 1.69.0-RD.1–3, SS.1–3, TEL.1 (1.64.0-SS.1–2 zastąpione przez 1.69.0-SS.1).
    **Uwagi na później:** łańcuch zmian podkategorii z 1.64–1.68 „Kończy się sam: nie”, potem samo „tak” / „domyślnie” czyta się jako „nie” (T6250 – zmiana z telefonu
    na starych ekranach znaczy to samo; nie da się ich rozróżnić); `docs/plan.md` S2 opisuje dwa pola (zadanie zamknięte w 1.64.0).
