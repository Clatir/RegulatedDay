/**
 * D1058, D1083: „Zaczyna i kończy się sam” in the menu „Zmień N bloków” – one entry with „Jak podkategoria · Tak · Nie” (✓ for the value all the selected
 * blocks have – only where their own values are known; „Tydzień” knows none), the actions it picks, the engine's reasons when no block fits, and the
 * action's way to the engine (`engineAction`).
 */
import { describe, expect, it } from 'vitest'
import type { MenuEntry } from '@renderer/components/ContextMenu'
import { AUTO_RUN_LABEL, blockMenu, type BlockMenuOn, type GroupAction, type MenuBlock, type MenuCtx } from '@renderer/features/plan/groupMenu'
import { AUTO_RUN_NAME } from '@renderer/features/plan/AutoFields'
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

const labels = (entries: readonly MenuEntry[]): string[] => entries.flatMap((e) => (e.kind === 'separator' || e.kind === 'field' ? [] : [e.label, ...(e.submenu ? labels(e.submenu) : [])]))

describe('wpis menu zmiany grupowej', () => {
  it('jeden wpis z podmenu „Jak podkategoria · Tak · Nie” (bez osobnego „Kończy się sam”), wybiera działanie null / true / false', () => {
    const m = blockMenu([b('a', { autoStart: null })], CTX, ON)
    expect(item(m, 'block-menu-auto-start').label).toBe('Zaczyna i kończy się sam')
    expect(AUTO_RUN_LABEL).toBe(AUTO_RUN_NAME)
    expect(find(m, 'block-menu-auto-end')).toBeUndefined()
    expect(labels(m).filter((l) => /się sam/.test(l))).toEqual(['Zaczyna i kończy się sam'])
    expect(item(m, 'block-menu-auto-start').submenu!.map((e) => (e as { label: string }).label)).toEqual(['Jak podkategoria', 'Tak', 'Nie'])
    expect(item(m, 'block-menu-auto-start-yes').note).toBeUndefined()
    picked.length = 0
    item(m, 'block-menu-auto-start-yes').onPick!()
    item(m, 'block-menu-auto-start-no').onPick!()
    item(m, 'block-menu-auto-start-inherit').onPick!()
    expect(picked).toEqual([
      { kind: 'autoStart', value: true },
      { kind: 'autoStart', value: false },
      { kind: 'autoStart', value: null }
    ])
  })

  it('✓ dla wartości wspólnej, „—” dla części; bloki bez znanych wartości („Tydzień”) – bez ✓', () => {
    const m = blockMenu([b('a', { autoStart: true }), b('c', { autoStart: true })], CTX, ON)
    expect(item(m, 'block-menu-auto-start-yes').check).toBe('all')
    expect(item(m, 'block-menu-auto-start-no').check).toBeUndefined()
    const mixed = blockMenu([b('a', { autoStart: null }), b('c', { autoStart: false })], CTX, ON)
    expect(item(mixed, 'block-menu-auto-start-inherit').check).toBe('some')
    expect(item(mixed, 'block-menu-auto-start-no').check).toBe('some')
    const week = blockMenu([b('a'), b('c')], CTX, ON)
    for (const v of ['inherit', 'yes', 'no']) expect(item(week, `block-menu-auto-start-${v}`).check, v).toBeUndefined()
  })

  it('żaden blok nie przyjmie – wpis wyłączony z powodem silnika; zaczęte nie wyłączają (zmienia się ich koniec)', () => {
    const off: MenuCtx['judge'] = () => ({ autoStart: { take: 0, skipped: ['skończony', 'skończony'] } })
    const m = blockMenu([b('a'), b('c')], { ...CTX, judge: off }, ON)
    expect(item(m, 'block-menu-auto-start').disabled).toBe('Wszystkie wybrane bloki już się skończyły')
    expect(item(m, 'block-menu-auto-start').submenu).toBeUndefined()
    const begun: MenuCtx['judge'] = () => ({ autoStart: { take: 2, skipped: [] } })
    const on = blockMenu([b('a', { state: 'begun' }), b('c', { state: 'begun' })], { ...CTX, judge: begun }, ON)
    expect(item(on, 'block-menu-auto-start').disabled).toBeUndefined()
    expect(item(on, 'block-menu-auto-start').submenu).toHaveLength(3)
  })
})

describe('droga do silnika', () => {
  it('`engineAction` niesie pole i wartość', () => {
    expect(engineAction({ kind: 'autoStart', value: true })).toEqual({ k: 'autoStart', value: true })
    expect(engineAction({ kind: 'autoStart', value: null })).toEqual({ k: 'autoStart', value: null })
  })
})
