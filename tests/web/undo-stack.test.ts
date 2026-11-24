/**
 * N23 (D635–D639): the window's stack of „Cofnij” – its order (the newest change first), at most 20 changes (the oldest go), what can be done
 * again (the change taken back last first; a new change ends it, a redo does not), a change back in its place after a failed undo, the short
 * words of its messages, and the one rule of going back over a file (`snapBack`): only while the file stands as the step left it.
 */
import { describe, expect, it } from 'vitest'
import type { RawRecord } from '@shared/api'
import { EMPTY_STACK, pushChange, putDone, putRedone, putUndone, snapBack, takeDone, takeUndone, UNDO_MAX, undoLabel, type UndoEntry, type UndoState } from '@renderer/lib/undoStack'

const entry = (id: number, at = id * 1000): UndoEntry => ({ id, text: `zmiana ${id}`, at, undo: () => undefined, redo: true })
const stackOf = (...ids: number[]): UndoState => ids.reduce((s, id) => pushChange(s, entry(id)), EMPTY_STACK)
const ids = (list: readonly UndoEntry[]) => list.map((e) => e.id)

describe('stos „Cofnij” okna', () => {
  it('kolejność: Ctrl+Z bierze najnowszą zmianę, potem starszą; zmianę po id – tę jedną', () => {
    let s = stackOf(1, 2, 3)
    const a = takeDone(s)!
    expect(a.entry.id).toBe(3)
    s = a.state
    expect(takeDone(s)!.entry.id).toBe(2)
    const one = takeDone(stackOf(1, 2, 3), 1)!
    expect(one.entry.id).toBe(1)
    expect(ids(one.state.done)).toEqual([2, 3])
    expect(takeDone(EMPTY_STACK)).toBeNull()
    expect(takeDone(s, 99)).toBeNull()
  })

  it('najwyżej 20 zmian – najstarsze odpadają', () => {
    const s = stackOf(...Array.from({ length: 25 }, (_, i) => i + 1))
    expect(UNDO_MAX).toBe(20)
    expect(s.done).toHaveLength(20)
    expect(ids(s.done)[0]).toBe(6)
    expect(ids(s.done).at(-1)).toBe(25)
  })

  it('ponawianie: Ctrl+Y bierze zmianę cofniętą ostatnio; ponowiona wraca na górę, a reszta cofniętych zostaje', () => {
    let s = stackOf(1, 2, 3)
    for (let i = 0; i < 3; i++) {
      const t = takeDone(s)!
      s = putUndone(t.state, t.entry)
    }
    expect(ids(s.undone)).toEqual([3, 2, 1])
    const r = takeUndone(s)!
    expect(r.entry.id).toBe(1)
    s = putRedone(r.state, { ...r.entry, id: 4 })
    expect(ids(s.done)).toEqual([4])
    expect(ids(s.undone)).toEqual([3, 2])
    expect(takeUndone(s)!.entry.id).toBe(2)
  })

  it('nowa zmiana czyści ponawianie (zwykła reguła stosu)', () => {
    const t = takeDone(stackOf(1, 2))!
    const s = putUndone(t.state, t.entry)
    expect(ids(s.undone)).toEqual([2])
    const after = pushChange(s, entry(3))
    expect(after.undone).toEqual([])
    expect(ids(after.done)).toEqual([1, 3])
  })

  it('zmiana, której cofnięcie się nie udało, wraca na swoje miejsce po czasie (nowsze zostają nad nią)', () => {
    const t = takeDone(stackOf(1, 2))!
    const s = putDone(pushChange(t.state, entry(3)), t.entry)
    expect(ids(s.done)).toEqual([1, 2, 3])
    expect(takeDone(s)!.entry.id).toBe(3)
  })

  it('słowa dymku: tekst do pierwszego „ · ”, bez kropki na końcu, krótko', () => {
    expect(undoLabel('Zmieniono 4 bloki · najniższa energia 52 → 44')).toBe('Zmieniono 4 bloki')
    expect(undoLabel('Usunięto kalendarz „Praca”.')).toBe('Usunięto kalendarz „Praca”')
    expect(undoLabel('x'.repeat(120))).toHaveLength(80)
  })
})

describe('snapBack – powrót po pliku tylko, gdy stoi jak go zostawiono', () => {
  const rel = 'days/2026/2026-11-24.json'
  const day = (fields: Record<string, unknown>): RawRecord => ({ schema: 1, date: '2026-11-24', ...fields })

  it('plik stoi jak po kroku: odwrotna zmiana pól (wartości sprzed, baza – po)', () => {
    const e = snapBack({ rel, before: day({ dayType: 'zwykly' }), after: day({ dayType: 'wolne' }) }, day({ dayType: 'wolne', wakeMin: 420 }))!
    expect(e.edits).toEqual([{ path: ['dayType'], base: 'wolne', value: 'zwykly' }])
  })

  it('pole zmienione od tego czasu (konflikt) – nic do zapisu: undefined', () => {
    expect(snapBack({ rel, before: day({ dayType: 'zwykly' }), after: day({ dayType: 'wolne' }) }, day({ dayType: 'regeneracyjny' }))).toBeUndefined()
  })

  it('plik, który krok utworzył: znika tylko przy tej samej treści; plik, który krok usunął: wraca tylko, gdy go nie ma', () => {
    const made = day({ dayType: 'wolne' })
    expect(snapBack({ rel, before: null, after: made }, { ...made })!.remove).toBe(true)
    expect(snapBack({ rel, before: null, after: made }, day({ dayType: 'zwykly' }))).toBeUndefined()
    expect(snapBack({ rel, before: made, after: null }, null)!.create).toBe(true)
    expect(snapBack({ rel, before: made, after: null }, made)).toBeUndefined()
    expect(snapBack({ rel, before: made, after: made }, made)).toBeNull()
  })
})
