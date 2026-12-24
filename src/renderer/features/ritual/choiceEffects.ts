/**
 * What each answer of a day not closed does (UX-PC-9, D1000, D1108): one short sentence – the tooltip of the answer in the morning plan's list –, in the
 * words of the glossary („co się zmieni”, `glossary.ts` – „Co się zmieni”). The answers and what they do stay as they are; the sentence
 * only says it. Plan, ratings and streak as the specification says them (Rytuał zamknięcia, Statusy dni i passa, Wolne – dzień poza grą).
 */
export const CHOICE_EFFECTS = {
  asWritten: 'Jak zapisano – potwierdza koniec pracy (gdy praca ani prośba już nie trwa) i wiersze rytuału tak, jak zapisano.',
  fix: 'Popraw – otwiera rytuał tego dnia; oceny i passa liczą się po Twoich zmianach.',
  free: 'Wolne – plan zostaje; dzień poza grą (bez nut i statusu), passa się nie zmienia.',
  unknown: 'Nie pamiętam – nic nie potwierdza; dzień zwykle bez danych i passę trzyma (do 2 takich dni w tygodniu); minuty pracy po granicy liczą się jak zwykle.'
} as const
