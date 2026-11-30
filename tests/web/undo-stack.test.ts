/**
 * N23 (D635–D639): the window's stack of „Cofnij” – its order (the newest change first), at most 20 changes (the oldest go), what can be done
 * again (the change taken back last first; a new change ends it, a redo does not), a change back in its place after a failed undo, the short
 * words of its messages, and the one rule of going back over a step (`entryBack`, `stepBack`): exactly the entries it sent, only while each file
 * stands as the step left it, with their owners.
 */
import { describe, expect, it } from 'vitest'
import type { EditEntry, RawRecord } from '@shared/api'
import { recordEdit } from '@shared/data/merge'
import { EMPTY_STACK, entryBack, pushChange, putDone, putRedone, putUndone, stepBack, takeDone, takeUndone, UNDO_MAX, undoLabel, type UndoEntry, type UndoState } from '@renderer/lib/undoStack'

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

describe('entryBack i stepBack – powrót po wysłanych wpisach, tylko gdy plik stoi jak go zostawiono', () => {
  const rel = 'days/2026/2026-11-24.json'
  const rel2 = 'days/2026/2026-11-25.json'
  const day = (fields: Record<string, unknown>): RawRecord => ({ schema: 1, date: '2026-11-24', ...fields })
  const set = (r: string, from: unknown, to: unknown, field = 'dayType'): EditEntry => ({ rel: r, edits: [{ path: [field], base: from, value: to }] })

  it('plik stoi jak po wpisie: odwrotny wpis (wartości sprzed, baza – po); inne pola pliku nie wchodzą', () => {
    expect(entryBack(set(rel, 'zwykly', 'wolne'), day({ dayType: 'wolne', wakeMin: 999 }))!.edits).toEqual([{ path: ['dayType'], base: 'wolne', value: 'zwykly' }])
  })

  it('pole zmienione od tego czasu (konflikt) – undefined', () => {
    expect(entryBack(set(rel, 'zwykly', 'wolne'), day({ dayType: 'regeneracyjny' }))).toBeUndefined()
  })

  it('plik, który wpis utworzył, znika tylko przy tej samej treści; usunięty wraca tylko, gdy go nie ma', () => {
    const made = recordEdit(rel, null, day({ dayType: 'wolne' }))!
    expect(entryBack(made, day({ dayType: 'wolne' }))!.remove).toBe(true)
    expect(entryBack(made, day({ dayType: 'zwykly' }))).toBeUndefined()
    const removed = recordEdit(rel, day({ dayType: 'wolne' }), null)!
    expect(entryBack(removed, null)!.create).toBe(true)
    expect(entryBack(removed, day({}))).toBeUndefined()
  })

  it('stepBack: zapisy od ostatniego, w każdym wpisy w kolejności z właścicielem (`after`); dwa wpisy jednego pliku – po kolei', () => {
    const sends: EditEntry[][] = [[set(rel, 'zwykly', 'wolne')], [set(rel, 'wolne', 'regeneracyjny'), { ...set(rel2, undefined, 'wolne'), after: [0] }]]
    const files = new Map<string, RawRecord | null>([
      [rel, day({ dayType: 'regeneracyjny' })],
      [rel2, { schema: 1, date: '2026-11-25', dayType: 'wolne' }]
    ])
    const back = stepBack(sends, files) as EditEntry[]
    expect(back.map((e) => [e.rel, e.edits[0]!.value, e.after])).toEqual([
      [rel, 'wolne', undefined],
      [rel2, undefined, [0]],
      [rel, 'zwykly', undefined]
    ])
    expect(stepBack(sends, new Map([[rel, day({ dayType: 'regeneracyjny' })]]))).toBe('unreadable')
    expect(stepBack(sends, new Map([...files, [rel, day({ dayType: 'zwykly' })]]))).toBe('changed')
  })

  it('stepBack: łańcuch właścicieli (dzień → zadanie → następne zadanie) – każdy wpis po swoich właścicielach (T2836)', () => {
    const task = 'requests/z1.json'
    const next = 'requests/z2.json'
    const chain: EditEntry[][] = [[set(rel, 'zwykly', 'wolne'), { ...set(task, 'a', 'b', 'title'), after: [0] }, { ...set(next, 'a', 'b', 'title'), after: [1] }]]
    const files = new Map<string, RawRecord | null>([
      [rel, day({ dayType: 'wolne' })],
      [task, { id: 'z1', title: 'b' }],
      [next, { id: 'z2', title: 'b' }]
    ])
    const back = stepBack(chain, files) as EditEntry[]
    expect(back.map((e) => [e.rel, e.after])).toEqual([
      [rel, undefined],
      [task, [0]],
      [next, [1]]
    ])
  })

  it('stepBack: dwa wpisy jednego pliku w jednym zapisie – od ostatniego do pierwszego (T2830), właściciel dalej pierwszy', () => {
    const same: EditEntry[][] = [[set(rel, 'zwykly', 'wolne'), set(rel, 'wolne', 'regeneracyjny', 'dayType')]]
    const back = stepBack(same, new Map([[rel, day({ dayType: 'regeneracyjny' })]])) as EditEntry[]
    expect(back.map((e) => e.edits[0]!.value)).toEqual(['wolne', 'zwykly'])
    const owned: EditEntry[][] = [[set(rel, 'zwykly', 'wolne'), { ...set(rel2, undefined, 'wolne'), after: [0] }]]
    const files = new Map<string, RawRecord | null>([
      [rel, day({ dayType: 'wolne' })],
      [rel2, { schema: 1, date: '2026-11-25', dayType: 'wolne' }]
    ])
    expect((stepBack(owned, files) as EditEntry[]).map((e) => [e.rel, e.after])).toEqual([
      [rel, undefined],
      [rel2, [0]]
    ])
  })
})
