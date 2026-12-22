// @vitest-environment jsdom
/**
 * D657 on the axis of „Dziś” (przegląd 2, uwagi 1 i 3): the menu of the selection reads a block of a template with how its day got it (`planSource` – its block
 * in the day's snapshot, `useAxisGroup snapshot`), so one changed in the day goes to its template; the entry is off („Zapisuję…”) while a write of the sources
 * is on its way.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { SourceBlock } from '@shared/engine/costSource'
import { templateBlockId } from '@shared/engine/createDay'
import type { TileCost } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import { planBlock, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { installEscape } from '@renderer/lib/escape'
import { SOURCES_SAVING_TEXT } from '@renderer/features/plan/BlockGroupMenu'
import { menuCtxOf } from '@renderer/features/plan/groupMenu'
import { saveGroupSources } from '@renderer/features/plan/groupSources'
import { useAxisGroup, type AxisTile } from '@renderer/features/plan/useAxisGroup'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

vi.mock('@renderer/features/plan/groupSources', async (orig) => ({ ...(await orig<typeof import('@renderer/features/plan/groupSources')>()), saveGroupSources: vi.fn() }))

const TODAY = '2026-11-18'
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const rd = rdFrom({})
const tpl: Template = { id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-11-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', costs: C(2) })], budgetMin: null, maxMin: null }] }
const id = templateBlockId(TODAY, 'zwykly', 'b1')
/** The day's block of the template – changed in the day to 5·1·1·0 (its snapshot: the template's 2·1·1·0). */
const dayBlock: PlanBlock = { ...planBlock({ id, categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template', sourceId: 'b1' }), costs: C(5) }
const made: PlanBlock = { ...dayBlock, costs: C(2) }
const cost: TileCost = { costs: C(5), base: C(3), own: true, edit: true }
const tiles: AxisTile[] = [{ id, startMin: 600, endMin: 660, cost, title: 'Analiza', categoryId: 'analiza' }]

function Harness({ snapshot }: { snapshot?: readonly PlanBlock[] }) {
  const group = useAxisGroup({ view: 'today', tiles, plan: [dayBlock], present: [id], scope: TODAY, today: TODAY, moveFrom: TODAY, energy: true, ctx: menuCtxOf({ rd, settings: { categories: {} } as never, routines: [] }), where: { date: TODAY }, ...(snapshot ? { snapshot } : {}) })
  return createElement('div', null, createElement('button', { 'data-testid': 'open', onClick: () => group.onContext(id, { x: 10, y: 10 }) }), group.overlay)
}

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  offEsc = installEscape()
  useUi.setState({ toasts: [] })
  useData.setState({ rd, templates: [tpl], routines: [], view: { today: TODAY } as unknown as DataView })
  vi.mocked(saveGroupSources).mockReset()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  offEsc()
})
const q = (testId: string) => document.body.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
const click = (el: HTMLElement | null) => act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const mount = async (snapshot?: readonly PlanBlock[]) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Harness, snapshot ? { snapshot } : {})))
}

describe('D657 w „Dziś” (przegląd 2)', () => {
  it('uwaga 1: blok szablonu zmieniony w dniu – pozycja czynna, zapis dostaje blok z migawką dnia (koszt i długość)', async () => {
    vi.mocked(saveGroupSources).mockResolvedValue({ saved: 1 })
    await mount([made])
    await click(q('open'))
    const entry = q('block-menu-cost-sources')!
    expect(entry.getAttribute('aria-disabled')).not.toBe('true')
    await click(entry)
    expect(saveGroupSources).toHaveBeenCalledTimes(1)
    const [view, picks] = vi.mocked(saveGroupSources).mock.calls[0]! as [string, SourceBlock[]]
    expect(view).toBe('today')
    expect(picks[0]!.block).toMatchObject({ id, made: { costs: C(2), durationMin: 60 } })
  })

  it('uwaga 1: bez migawki dnia (dawny `sources`) blok szablonu nie ma czego porównać – pozycja wyłączona', async () => {
    await mount()
    await click(q('open'))
    expect(q('block-menu-cost-sources')!.getAttribute('aria-disabled')).toBe('true')
  })

  it('uwaga 3: w trakcie zapisu źródeł pozycja wyłączona – „Zapisuję…”; po nim znów czynna', async () => {
    let done: (v: { saved: number }) => void = () => undefined
    vi.mocked(saveGroupSources).mockImplementation(() => new Promise((r) => (done = r)))
    await mount([made])
    await click(q('open'))
    await click(q('block-menu-cost-sources'))
    await click(q('open'))
    const entry = q('block-menu-cost-sources')!
    expect(entry.getAttribute('aria-disabled')).toBe('true')
    expect(entry.getAttribute('title')).toBe(SOURCES_SAVING_TEXT)
    await click(entry)
    expect(saveGroupSources).toHaveBeenCalledTimes(1)
    await act(async () => done({ saved: 1 }))
    await click(q('open'))
    expect(q('block-menu-cost-sources')!.getAttribute('aria-disabled')).not.toBe('true')
  })
})
