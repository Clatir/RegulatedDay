// @vitest-environment jsdom
/**
 * D1130: the places of the window where a function put away shows nothing of itself – the block's panel, the menu of the blocks, the buttons „Zapisz na stałe
 * w…”, the cards „odhacz kroki” of „Dziś” and the steps' counter of a tile („Rutyny”). The block itself stays as it is: its name, its cost and its length.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { sourceDiff, sourceDiffText } from '@shared/engine/costSource'
import { ALL_FEATURES } from '@shared/model/features'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom, type RdFile } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import type { MenuEntry } from '@renderer/components/ContextMenu'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { tileSource } from '@renderer/features/plan/costSourceSave'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { blockMenu, menuCtxOf } from '@renderer/features/plan/groupMenu'
import { blockLengthSource } from '@renderer/features/plan/lengthSourceSave'
import { TileCost } from '@renderer/features/plan/TileCost'
import { RoutineCards } from '@renderer/features/today/RoutineCard'
import { installEscape } from '@renderer/lib/escape'
import { fieldText } from '@renderer/lib/recordText'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { block, Scenario } from '../unit/engine/dsl'

const TODAY = '2026-11-18'
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }], worse: [], archived: false, costs: { head: 4, emotions: 1, senses: 1, body: 0 } }
const ON = rdFrom({})
const OFF = rdFrom({ general: { features: { routines: false } } })
const names = (rd: RdFile) => ({ rd, settings: DEFAULT_SETTINGS, routines: [routine], requests: [] })
const mine = (more: Partial<PlanBlock> = {}): PlanBlock => ({ ...planBlock({ id: 'rut', categoryId: 'rutyny', startMin: 480, durationMin: 45, fixed: false, origin: 'user', routine: 'r1' })!, ...more })

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
})
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = new Proxy({}, { get: () => async () => null })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useData.setState({ rd: ON, routines: [], view: null })
})
async function mount(el: Parameters<Root['render']>[0]): Promise<HTMLElement> {
  act(() => root?.unmount())
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
  return host
}
const store = (rd: RdFile) => useData.setState({ rd, routines: [routine], view: { today: TODAY, computers: [], problems: [] } as unknown as DataView })
const ids = (entries: readonly MenuEntry[]): string[] => entries.flatMap((e) => (e.kind === 'separator' ? [] : [e.testId ?? '', ...('submenu' in e && e.submenu ? ids(e.submenu) : [])]))

/** Today with a routine's block begun at 8:00 and ended – its steps not ticked off. */
function dayModel(): DayModel {
  const s = new Scenario({ date: TODAY, plan: [{ ...block({ id: 'rut', cat: 'rutyny', at: '08:00', min: 30, origin: 'user' }), routine: 'r1' }], wake: '07:00' })
  s.presence('07:00').start('rut', '08:00').end('rut', '08:30')
  const ctx = s.contextAt(s.at('09:00'))
  const state = computeDay(ctx)
  return { date: TODAY, ctx, state, snapshot: s.snapshot, dayFile: null, data: { date: TODAY, dayFile: null, nextFile: null, prevFile: null, events: s.events, complete: true, unknown: false, away: false }, energy: computeEnergy(ctx, state) } as unknown as DayModel
}

describe('„Rutyny” schowane w oknie', () => {
  it('panel bloku rutyny: bez pola „Rutyna”, nazwa, długość i koszt zostają; zapis rutyny w bloku nietknięty', async () => {
    const change = vi.fn()
    const panel = (rd: RdFile) => (store(rd), mount(createElement(BlockEditor, { block: mine(), plan: [mine()], names: names(rd), computers: [], onChange: change, onClose: () => undefined })))
    expect((await panel(ON)).textContent).toMatch(/Rutyna/)
    const off = await panel(OFF)
    expect(off.querySelector('[data-testid="block-editor"]')).not.toBeNull()
    expect(off.textContent).not.toMatch(/\bRutyna\b|rutyny „|z rutyny/)
    expect(off.textContent).toContain('Poranek')
    expect(change).not.toHaveBeenCalled()
  })

  it('menu bloku: bez „Rutyna” i „Zapisz jako rutynę…”, reszta ta sama', () => {
    const menu = (rd: RdFile) =>
      ids(blockMenu([{ id: 'rut', categoryId: 'rutyny', variantId: null, routine: 'r1', costs: null, state: 'open', movable: true }], menuCtxOf(names(rd)), { action: () => undefined, cost: () => undefined, moveTo: () => undefined, saveAs: { pick: () => undefined } } as never)).filter(
        (x) => !x.startsWith('block-menu-routine-')
      )
    const on = menu(ON)
    expect(on).toEqual(expect.arrayContaining(['block-menu-routine', 'block-menu-save-routine', 'block-menu-save-template']))
    expect(menu(OFF)).toEqual(on.filter((x) => x !== 'block-menu-routine' && x !== 'block-menu-save-routine'))
  })

  it('„Zapisz na stałe w rutynie”: koszt i długość bloku rutyny bez przycisku – także bez podkategorii w jego miejscu', () => {
    const src = (rd: RdFile) => tileSource(mine(), TODAY, TODAY, { templates: [], routines: [routine], rd })
    const len = (rd: RdFile) => blockLengthSource(mine(), TODAY, TODAY, { templates: [], routines: [routine], categories: DEFAULT_SETTINGS.categories, rd })
    expect(src(ON)).toBeTruthy()
    expect(src(OFF)).toBeUndefined()
    expect(len(ON)).not.toBeNull()
    expect(len(OFF)).toBeNull()
    // A block without a routine keeps its button.
    expect(tileSource(mine({ routine: null }), TODAY, TODAY, { templates: [], routines: [routine], rd: OFF })).toBeTruthy()
  })

  it('okienko kosztu i znak „zmieniony” bloku z własnym kosztem: droga powrotu zostaje, bez słowa o rutynie – w oknie i pod „Koszt ▸” paska', async () => {
    const own = mine({ costs: { head: 7, emotions: 1, senses: 1, body: 0 } })
    const cost = { costs: own.costs!, base: routine.costs!, own: true, edit: true, baseFrom: 'routine' as const }
    const label = async (rd: RdFile) => {
      store(rd)
      await mount(createElement(TileCost, { cost, id: 'rut', testId: 'koszt', onChange: () => undefined }))
      await act(async () => host!.querySelector<HTMLElement>('[data-testid="koszt"]')!.click())
      const reset = document.querySelector('[data-testid="cost-pop-reset"]')!
      return reset.textContent
    }
    expect(await label(ON)).toBe('Jak rutyna (4·1·1·0)')
    expect(await label(OFF)).toBe('Bez własnego kosztu (4·1·1·0)')
    const diff = sourceDiff(own, cost, TODAY, { templates: [], routines: [routine], categories: DEFAULT_SETTINGS.categories, rd: ON })!
    expect(sourceDiffText(diff)).toBe('Zmieniony – koszt inny niż w rutynie „Poranek” (4 · 1 · 1 · 0)')
    expect(sourceDiffText(diff, false)).toBe('Zmieniony – własny koszt bloku (bez niego 4 · 1 · 1 · 0)')
  })

  it('„Dziś”: bez karty „odhacz kroki” i bez licznika kroków na kafelku; po włączeniu karta wraca', async () => {
    const model = dayModel()
    const counter = (rd: RdFile) => dayAxis(model, names(rd), model.ctx.now, TODAY).items.find((i) => i.id === 'rut')!.steps
    store(OFF)
    const el = () => createElement(RoutineCards, { model, names: names(useData.getState().rd) })
    expect((await mount(el())).querySelector('[data-testid="routine-card"]')).toBeNull()
    expect(counter(ON)).toBe('✓ 0/2')
    expect(counter(OFF)).toBeUndefined()
    await act(async () => store(ON))
    expect(host!.querySelector('[data-testid="routine-card"]')).not.toBeNull()
  })
})

describe('historia i pytania o konflikt (`recordText`)', () => {
  it('pole nazywa funkcję po ludzku, w tym samym kierunku co wartość „tak” / „nie”', () => {
    for (const id of Object.keys(ALL_FEATURES)) expect(fieldText('rd.json', ['general', 'features', id], names(ON) as never)).toMatch(/^używasz: /)
    expect(fieldText('rd.json', ['general', 'features', 'matrix'], names(ON) as never)).toBe('używasz: Macierz')
  })
})
