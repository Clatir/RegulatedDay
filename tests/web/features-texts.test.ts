/**
 * D1130: no text keeps the word of a function put away. Every phrase of the table (`awayWords.ts`) still stands in its text – a text changed later without
 * its phrase would keep the name – and with everything put away none of those texts names „Pokój” or a routine any more.
 */
import { describe, expect, it } from 'vitest'
import { ALL_FEATURES, FEATURES, type Features } from '@shared/model/features'
import { NUMBER_FIELDS, TOGGLE_FIELDS } from '@shared/model/fields'
import { GLOSSARY, glossaryOf, glossaryRecords } from '@renderer/features/help/glossary'
import { AWAY_WORDS, withoutAway } from '@renderer/lib/awayWords'
import { FIELD_HINTS } from '@renderer/lib/fieldHints'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import { THING_KINDS_HINT } from '@renderer/lib/thingKinds'
import { readFileSync } from 'node:fs'

const NONE = Object.fromEntries(FEATURES.map((id) => [id, false])) as Features
/** The texts of the settings, the concepts, the list of shortcuts and the empty states. */
const TEXTS = [
  ...Object.values(FIELD_HINTS),
  ...[...NUMBER_FIELDS, ...TOGGLE_FIELDS].flatMap((f) => (f.hint ? [f.hint] : [])),
  ...GLOSSARY.flatMap((t) => [t.text, ...(t.keys ? [t.keys] : [])]),
  ...SHORTCUTS.map(([, what]) => what),
  THING_KINDS_HINT
]
/** Phrases of the places that hold their words themselves. */
const PLACES = ['src/renderer/features/today/WorseDay.tsx', 'src/renderer/features/week/DayGrid.tsx', 'src/renderer/features/search/Palette.tsx'].map((p) => readFileSync(p, 'utf8'))

describe('słowa schowanej funkcji', () => {
  it('każde słowo z tabeli stoi w swoim tekście, a bez funkcji – w żadnym', () => {
    for (const [, words] of AWAY_WORDS) expect([...TEXTS, ...PLACES].some((t) => t.includes(words)), words).toBe(true)
    // Funkcja włączona: teksty bez zmian.
    for (const t of TEXTS) expect(withoutAway(t, ALL_FEATURES)).toBe(t)
    // „Rutyna” w nawiasie z posiłkiem i spacerem to rodzaj bloku (kategoria „Rutyny i opieka…”), a ten zostaje.
    const left = TEXTS.map((t) => withoutAway(t, NONE).replace('(posiłek, rutyna, sprawy domowe, spacer…)', ''))
    expect(left.filter((t) => /\brutyn|\bpok[oó]j(?!n)|\bpokoju/i.test(t))).toEqual([])
  })

  it('słowniczek i jego wyniki w Ctrl K bez „Pokoju”: hasło „Nuty” zostaje', () => {
    const notes = glossaryOf(NONE).find((t) => t.id === 'notes')!
    expect(notes.text).toContain('wymianę zamiast dokładania. Do zamrożenia dnia')
    expect(glossaryRecords(NONE).filter((r) => r.keys?.includes('pokój'))).toEqual([])
    expect(glossaryRecords(ALL_FEATURES).filter((r) => r.keys?.includes('pokój')).map((r) => r.id)).toEqual(['notes'])
    expect(glossaryOf(NONE)).toHaveLength(GLOSSARY.length)
  })
})
