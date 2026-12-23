---
paths:
  - "src/renderer/features/note/**"
  - "src/shared/noteLink.ts"
  - "src/shared/model/note.ts"
  - "src/renderer/features/plan/BlockEditor.tsx"
  - "src/renderer/features/allday/AllDayCard.tsx"
  - "tests/web/note-*.test.ts"
  - "tests/unit/note-limit.test.ts"
  - "tests/e2e/note.spec.ts"
---

# Notatka bloku

Wydzielone z `interfejs.md` (reszta okna – tam).

- Notatka bloku (D388, T660–T673) – `features/note/`: `NoteEditor` (TipTap w polu: zapis przy opuszczeniu / Ctrl S / `commitActiveField`
  – blur też contenteditable; `dirty` tylko po zmianie tekstu, `setEditable` i podobne ogłaszają `update` bez niej, więc samo otwarcie
  niczego nie zapisuje; klik w pole wyboru – zapis od razu; „Powiększ” = ta sama klasa `fixed inset-x-0 top-0 bottom-[var(--kb-inset,0px)]` (telefon: nad klawiaturą), bez przenoszenia DOM;
  `onCommit` zwraca `SaveAnswer` (`store/data.ts`: `saveAnswer`, `storedAnswer`, `SendState` dla wyniku nieznanego po wysłaniu): `false` cofa pokazany tekst, `'asked' – pytanie po
  konflikcie – zostawia go; Esc wraca do najnowszej wartości z zewnątrz) i `noteMarkdown` (rozszerzenia: `\n` = twarde łamanie, puste
  linie = puste akapity, HTML/tabele/`PS.` jako tekst, własne ucieczki, `_x_`/`__x__` wraca z `_` (`delimiter`, SNT3.2), `bareAddress` – jedna reguła adresu dla odczytu, ucieczki
  dwukropka i autolinku; płot bloku kodu i adres linku zapisywane tak, by wracały; `NoteManager` – podklasa, biblioteka bez mutacji).
  Strażnik round-trip (`noteMarkdown`) biegnie tylko przy zapisie; filtr limitu `NOTE_MAX`, licznik i sprawdzenie przy zapisie liczą `noteLength` (= `plainNote`, bez strażnika),
  gdy zapis strażnika przekracza limit, `commit` zapisuje `plainNote` (log `console.warn`). Round-trip `tests/web/note-markdown.test.ts`, `note-property.test.ts` (przy
  podniesieniu wersji TipTap przejdź te testy). Link: `safeLinkUrl` (`shared/noteLink.ts`) w oknie i w main (`openLink`).
  Limit i ostrzeżenie o starszym komputerze: `shared/model/note.ts` (`LONG_NOTE_FROM`), wersje z `DataView.computers[].appVersion`.
