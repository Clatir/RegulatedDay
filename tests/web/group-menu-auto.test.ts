/**
 * D1058: „Zaczyna się sam” / „Kończy się sam” in the menu „Zmień N bloków” – the two entries with „Jak podkategoria · Tak · Nie” (✓ for the value all the
 * selected blocks have – only where their own values are known; „Tydzień” knows none), the note of „Tak” of the start, the actions they pick, the engine's
 * reasons when no block fits, and the action's way to the engine (`engineAction`).
 */
import { describe, expect, it } from 'vitest'
import type { MenuEntry } from '@renderer/components/ContextMenu'
import { AUTO_START_YES_NOTE, blockMenu, type BlockMenuOn, type GroupAction, type MenuBlock, type MenuCtx } from '@renderer/features/plan/groupMenu'
import { engineAction } from '@renderer/features/plan/groupRun'

const CTX: MenuCtx = { groups: [{ group: 'praca', label: 'Praca', options: [{ value: 'analiza', label: 'Analiza' }] }], variantsOf: () => [], kindOf: () => 'other', routines: [] }
const b = (id: string, o: Partial<MenuBlock> = {}): MenuBlock => ({ id, categoryId: 'analiza', variantId: null, routine: null, costs: null, state: 'open', movable: true, ...o })
const picked: GroupAction[] = []
const ON: BlockMenuOn = { action: (a) => void picked.push(a), cost: () => undefined, moveTo: () => undefined }

const find = (entries: readonly MenuEntry[], testId: string): MenuEntry | undefined => {
  for (const e of entries) {
    if (e.kind === 'separator' || e.kind === 'field') continue
    if (e.testId === testId) return e
    const inner = e.submenu ? find(e.submenu, testId) : undefined
    if (inner) return inner
  }
  return undefined
}
const item = (entries: readonly MenuEntry[], testId: string) => find(entries, testId) as Extract<MenuEntry, { label: string }> & { check?: string; disabled?: string; note?: string; onPick?: () => void; submenu?: MenuEntry[] }

describe('wpisy menu zmiany grupowej', () => {
  it('dwa wpisy z podmenu „Jak podkategoria · Tak · Nie”, każde wybiera swoje działanie (null / true / false)', () => {
    const m = blockMenu([b('a', { autoStart: null, autoEnd: null })], CTX, ON)
    expect(item(m, 'block-menu-auto-start').label).toBe('Zaczyna się sam')
    expect(item(m, 'block-menu-auto-end').label).toBe('Kończy się sam')
    expect(item(m, 'block-menu-auto-start').submenu!.map((e) => (e as { label: string }).label)).toEqual(['Jak podkategoria', 'Tak', 'Nie'])
    picked.length = 0
    item(m, 'block-menu-auto-start-yes').onPick!()
    item(m, 'block-menu-auto-start-no').onPick!()
    item(m, 'block-menu-auto-start-inherit').onPick!()
    item(m, 'block-menu-auto-end-yes').onPick!()
    item(m, 'block-menu-auto-end-no').onPick!()
    item(m, 'block-menu-auto-end-inherit').onPick!()
    expect(picked).toEqual([
      { kind: 'autoStart', value: true },
      { kind: 'autoStart', value: false },
      { kind: 'autoStart', value: null },
      { kind: 'autoEnd', value: true },
      { kind: 'autoEnd', value: false },
      { kind: 'autoEnd', value: null }
    ])
  })

  it('„Tak” przy starcie mówi, że włącza też koniec; przy końcu – bez notki', () => {
    const m = blockMenu([b('a', { autoStart: null, autoEnd: null })], CTX, ON)
    expect(item(m, 'block-menu-auto-start-yes').note).toBe(AUTO_START_YES_NOTE)
    expect(AUTO_START_YES_NOTE).toBe('Włącza też „Kończy się sam”')
    expect(item(m, 'block-menu-auto-end-yes').note).toBeUndefined()
  })

  it('✓ dla wartości wspólnej, „—” dla części; bloki bez znanych wartości („Tydzień”) – bez ✓', () => {
    const m = blockMenu([b('a', { autoStart: true, autoEnd: null }), b('c', { autoStart: true, autoEnd: false })], CTX, ON)
    expect(item(m, 'block-menu-auto-start-yes').check).toBe('all')
    expect(item(m, 'block-menu-auto-start-no').check).toBeUndefined()
    expect(item(m, 'block-menu-auto-end-inherit').check).toBe('some')
    expect(item(m, 'block-menu-auto-end-no').check).toBe('some')
    const week = blockMenu([b('a'), b('c')], CTX, ON)
    for (const id of ['block-menu-auto-start', 'block-menu-auto-end']) for (const v of ['inherit', 'yes', 'no']) expect(item(week, `${id}-${v}`).check, `${id}-${v}`).toBeUndefined()
  })

  it('żaden blok nie przyjmie – wpis wyłączony z powodem silnika; inaczej czynny', () => {
    const judge: MenuCtx['judge'] = () => ({ autoStart: { take: 0, skipped: ['zaczęty', 'zaczęty'] }, autoEnd: { take: 1, skipped: ['skończony'] } })
    const m = blockMenu([b('a'), b('c')], { ...CTX, judge }, ON)
    expect(item(m, 'block-menu-auto-start').disabled).toBeTruthy()
    expect(item(m, 'block-menu-auto-start').submenu).toBeUndefined()
    expect(item(m, 'block-menu-auto-end').disabled).toBeUndefined()
    expect(item(m, 'block-menu-auto-end').submenu).toHaveLength(3)
  })
})

describe('droga do silnika', () => {
  it('`engineAction` niesie pole i wartość', () => {
    expect(engineAction({ kind: 'autoStart', value: true })).toEqual({ k: 'autoStart', value: true })
    expect(engineAction({ kind: 'autoEnd', value: null })).toEqual({ k: 'autoEnd', value: null })
  })
})

describe('D1041 w menu: wszystkie wybrane bloki zaczynają się same', () => {
  it('„Kończy się sam” wyłączony z powodem spójnym z panelem; „Zaczyna się sam” czynny', () => {
    const judge: MenuCtx['judge'] = () => ({ autoStart: { take: 2, skipped: [] }, autoEnd: { take: 0, skipped: ['zaczyna się sam', 'zaczyna się sam'] } })
    const m = blockMenu([b('a'), b('c')], { ...CTX, judge }, ON)
    expect(item(m, 'block-menu-auto-end').disabled).toBe('Wybrane bloki zaczynają się same, więc kończą się też same')
    expect(item(m, 'block-menu-auto-end').submenu).toBeUndefined()
    expect(item(m, 'block-menu-auto-start').disabled).toBeUndefined()
  })
})
