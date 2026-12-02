// @vitest-environment jsdom
/**
 * „Pokaż na skali” (D735 p. 3): the one small button beside four fields of a cost – in the window of a tile's cost (the numbers the window shows go
 * with a block or a form, an item has its own), in the fields of a form (`CostFields` – the window's numbers come back through `onChange`), in „Koszt…”
 * of the tree (only for one selected element). The click closes the tile's window and opens „Na skali”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView } from '@shared/api'
import { wizardItems, wizardSourcesOf } from '@shared/engine/costWizard'
import type { TileCost as TileCostInfo } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { closeOnScale, useOnScale } from '@renderer/features/costWizard/onScaleStore'
import { blockScale } from '@renderer/features/plan/blockScale'
import { CostFields } from '@renderer/features/plan/NewThingDialogs'
import { scaled, TileCost } from '@renderer/features/plan/TileCost'
import { VariantRows } from '@renderer/features/settings/VariantRows'
import { TreeCostDialog } from '@renderer/features/settings/TreeCostDialog'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
})

const c = (head: number, emotions = 0, senses = 0, body = 0): Costs => ({ head, emotions, senses, body })
const rd = rdFrom(undefined)
const first = wizardItems(wizardSourcesOf(settingsOn(rd.settings, '2026-12-03'), rd, [])).find((i) => i.kind === 'category')!

let root: Root | null = null
let host: HTMLElement | null = null
const q = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)
const flush = async () => {
  for (let i = 0; i < 3; i++) await act(async () => undefined)
}
const click = async (el: Element | null) => {
  expect(el).not.toBeNull()
  await act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await flush()
}
const render = async (el: ReturnType<typeof createElement>) => {
  await act(async () => root!.render(el))
  await flush()
}

beforeEach(() => {
  closeOnScale()
  useData.setState({ view: { status: 'open', today: '2026-12-02', folder: 'C:\\Dane' } as DataView, rd, routines: [] })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  closeOnScale()
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

const info: TileCostInfo = { costs: c(9, 3, 3), base: c(9, 3, 3), own: false, edit: true }
const tile = (scale?: Parameters<typeof TileCost>[0]['scale']) => createElement(TileCost, { cost: info, id: 'tile:a', testId: 'block-a-cost', onChange: () => undefined, scale })

describe('okienko kosztu kafelka', () => {
  it('bez `scale` nie ma przycisku', async () => {
    await render(tile())
    await click(q('block-a-cost'))
    expect(q('cost-pop')).not.toBeNull()
    expect(q('on-scale-open')).toBeNull()
  })

  it('przycisk „Pokaż na skali” w okienku: klik zamyka okienko i otwiera okno z liczbami blok z okienka', async () => {
    const open = blockScale({ where: 'day', ref: '2026-12-02', version: null, block: { id: 'a', durationMin: 90 }, named: { categoryId: first.key.slice(2), variantId: null, routine: null, requests: [], note: '' }, names: { rd, settings: settingsOn(rd.settings, '2026-12-02'), routines: [], requests: [] } })
    await render(tile(() => open))
    await click(q('block-a-cost'))
    expect(q('on-scale-open')!.textContent).toBe('Pokaż na skali')
    // Krok puli w okienku: liczby bloku w oknie to te z okienka (też czekające).
    await click(q('cost-pop-head-plus'))
    await click(q('on-scale-open'))
    expect(q('cost-pop')).toBeNull()
    const target = useOnScale.getState().open!.target
    expect(target).toMatchObject({ kind: 'block', where: 'day', ref: '2026-12-02', blockId: 'a', typicalMin: 90, sourceKey: first.key, own: true })
    expect((target as { costs: Costs }).costs).toEqual(c(10, 3, 3))
  })

  it('`scaled`: pozycja zostaje, formularz bierze liczby z okienka, blok – liczby i „własny”', () => {
    const item = { target: { kind: 'item' as const, key: 'c:x' } }
    expect(scaled(item, { costs: c(1), own: true })).toBe(item)
    const form = { target: { kind: 'form' as const, name: 'N', costs: c(0), sourceKey: null, typicalMin: 60 } }
    expect(scaled(form, { costs: c(4), own: false })!.target).toMatchObject({ kind: 'form', costs: c(4) })
    expect(scaled(undefined, { costs: c(1), own: true })).toBeUndefined()
  })
})

describe('pola formularza (`CostFields`)', () => {
  it('przycisk oddaje do okna nazwę i liczby formularza; `onPick` okna wraca do formularza', async () => {
    const got: Array<Partial<Costs>> = []
    await render(createElement(CostFields, { costs: c(7, 1), onChange: (x: Partial<Costs>) => got.push(x), scale: { name: 'Nowy wariant', sourceKey: null, typicalMin: 30 } }))
    await click(q('new-cost-on-scale'))
    const open = useOnScale.getState().open!
    expect(open.target).toEqual({ kind: 'form', name: 'Nowy wariant', costs: c(7, 1), sourceKey: null, typicalMin: 30 })
    open.onPick!(c(8, 1))
    expect(got).toEqual([c(8, 1)])
  })

  it('bez `scale` (inne miejsca używające pól) – bez przycisku', async () => {
    await render(createElement(CostFields, { costs: c(7), onChange: () => undefined }))
    expect(q('new-cost-on-scale')).toBeNull()
  })
})

describe('„Koszt…” drzewa Ustawień', () => {
  it('jedna zaznaczona pozycja – przycisk (liczby okna, klucz pozycji); kilka – bez przycisku; pula ruszona w oknie skali trafia do pól okna', async () => {
    const dialog = (scaleKey?: string) => createElement(TreeCostDialog, { title: 'Koszt bloku – 1 podkategoria', costs: [first.current], scaleKey, onClose: () => undefined, onApply: () => undefined })
    await render(dialog())
    expect(q('tree-cost-on-scale')).toBeNull()
    await render(dialog(first.key))
    await click(q('tree-cost-on-scale'))
    const open = useOnScale.getState().open!
    expect(open.target).toMatchObject({ kind: 'form', name: first.name, costs: first.current, sourceKey: first.key })
    await act(async () => open.onPick!({ ...first.current, head: first.current.head + 3 }))
    expect((q('tree-cost-head-value') as HTMLInputElement).value).toBe(String(first.current.head + 3))
    // Zdjęta z listy (archiwum) – bez przycisku.
    await render(dialog('c:nie-ma-takiej'))
    expect(q('tree-cost-on-scale')).toBeNull()
  })
})

describe('wiersz wariantu w Ustawieniach (T3598)', () => {
  const rules = settingsOn(rd.settings, '2026-12-03').categories.sprawy!

  it('wariant „jak podkategoria” (bez czterech pól) też ma „Pokaż na skali” – cel to pozycja z kluczem wariantu', async () => {
    const own = rules.variants.find((v) => v.costs)
    const same = rules.variants.find((v) => !v.costs)!
    await render(createElement(VariantRows, { categoryId: 'sprawy', rules, showArchived: false }))
    const row = (id: string) => document.querySelector<HTMLElement>(`[data-testid="variant-row"][data-variant="${id}"]`)!
    expect(row(same.id).querySelector('[data-testid="variant-costs-same"]')).not.toBeNull()
    await click(row(same.id).querySelector('[data-testid="variant-on-scale"]'))
    expect(useOnScale.getState().open!.target).toEqual({ kind: 'item', key: `v:sprawy/${same.id}` })
    if (own) expect(row(own.id).querySelector('[data-testid="variant-on-scale"]')).not.toBeNull()
  })
})

describe('okienko bez celu (T3602)', () => {
  it('`scale` dające undefined (blok poza planem) – bez przycisku, okienko jak dotąd', async () => {
    await render(createElement(TileCost, { cost: info, id: 'tile:a', testId: 'block-a-cost', onChange: () => undefined, scale: () => undefined }))
    await click(q('block-a-cost'))
    expect(q('cost-pop')).not.toBeNull()
    expect(q('on-scale-open')).toBeNull()
  })
})

describe('nowy wariant (T3575)', () => {
  it('pola wariantu oddają oknu podkategorię, której lista wariantów zostanie zapisana (`variantsOf`)', async () => {
    const { VariantFields } = await import('@renderer/features/plan/NewThingDialogs')
    const form = { name: 'Nowy', same: false, costs: c(3), place: 'same', defaultMin: null } as never
    await render(createElement(VariantFields, { form, set: () => undefined, onEnter: () => undefined, variantsOf: 'c:sprawy' }))
    await click(q('new-cost-on-scale'))
    expect(useOnScale.getState().open!.target).toMatchObject({ kind: 'form', name: 'Nowy', sourceKey: null, variantsOf: 'c:sprawy' })
  })
})
