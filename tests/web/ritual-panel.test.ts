/**
 * The ritual's card (D318): what a ✓ changes in words, and which rows still wait for a choice (the close says how many
 * stay as written).
 */
import { describe, expect, it } from 'vitest'
import type { RitualRow } from '@shared/engine/ritual'
import { closedText, effectText, restText, rowAt, untouched } from '@renderer/features/ritual/RitualPanel'

describe('karta rytuału', () => {
  it('co się zmieni (dawniej „skutek”) słowami: każda nagroda i pula, którą zmienia; „bez zmian”; wieczorem „(prognoza)”', () => {
    expect(effectText({ changes: [{ kind: 'boundary', before: 'noData', after: 'kept' }], forecast: false })).toBe('co się zmieni: granica dotrzymana zamiast bez danych')
    expect(effectText({ changes: [{ kind: 'projects', deltaMin: 70, limitMin: 240 }, { kind: 'pool', deltaMin: -30 }], forecast: true })).toBe('co się zmieni: projekty +1 h 10 min z limitu 4 h, pula −30 min (prognoza)')
    expect(effectText({ changes: [], forecast: false })).toBe('co się zmieni: bez zmian')
    expect(effectText(undefined)).toBeNull()
  })

  it('wiersze bez wyboru: niepotwierdzony koniec pracy, granica, pominięty blok, prośba bez osoby, wiersz bez odpowiedzi', () => {
    const base = { id: 'x', afterClose: false }
    const rows: RitualRow[] = [
      { ...base, kind: 'workEnd', end: 600, confirmed: false, explain: null },
      { ...base, kind: 'workEnd', end: 600, confirmed: true, explain: null },
      { ...base, kind: 'boundary', proposal: 700, approved: null },
      { ...base, kind: 'skipped', block: 'b', fixed: true, from: 0, to: 60, used: null },
      { ...base, kind: 'person', request: 'r', from: 100, to: 120 },
      { ...base, kind: 'rest', from: 800, to: 900, marked: [], answered: false, noWork: false },
      { ...base, kind: 'rest', from: 800, to: 900, marked: [], answered: true, noWork: false }
    ]
    expect(rows.map(untouched)).toEqual([true, false, true, true, true, true, false])
  })

  it('godzina zamknięcia dnia z minuty dnia (19:00 to 900 minut od 04:00), także po 00:00 z „+1”', () => {
    expect(closedText('2026-10-28', 900)).toBe('dzień zamknięty o 19:00')
    expect(closedText('2026-10-28', 1230)).toBe('dzień zamknięty o 00:30 +1')
  })

  it('przegląd xhigh r4: wiersz „zaparkowany w trakcie” stoi na liście w godzinie swojego startu (`rowAt`)', () => {
    const row: RitualRow = { id: 'p', kind: 'parkedBegun', block: 'w', from: 360, to: 400, answered: false, afterClose: false }
    expect(rowAt(row)).toBe(360)
  })

  it('dzień bez pracy: wiersz „Dzień bez pracy · odpoczynek” bez godziny, na końcu listy (D1038)', () => {
    const rest = (noWork: boolean): Extract<RitualRow, { kind: 'rest' }> => ({ id: 'r', kind: 'rest', from: 120, to: 900, marked: [{ from: 600, to: 660 }], answered: false, noWork, afterClose: false })
    const t = (m: number) => `${m}`
    expect(restText(rest(true), t)).toBe('Dzień bez pracy · odpoczynek · nie był odpoczynkiem: 600–660')
    expect(restText(rest(false), t)).toBe('Po końcu pracy · odpoczynek · nie był odpoczynkiem: 600–660')
    expect(rowAt(rest(true))).toBe(Number.MAX_SAFE_INTEGER)
    expect(rowAt(rest(false))).toBe(120)
  })
})
