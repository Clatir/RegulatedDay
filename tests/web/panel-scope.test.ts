// @vitest-environment jsdom
/**
 * D1078: the scope of a block of a series is asked once for the open panel – the first answer holds for every field (and the steps) until the panel
 * closes or shows another block; the heading says „Zmieniasz: tylko ten dzień · zmień”, „zmień” lets the answer go.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { planBlock } from '@shared/model/plan'
import type { Series } from '@shared/model/series'
import { seriesScopeNowText } from '@shared/seriesText'
import { askScope } from '@renderer/features/series/scopeAsk'
import { PanelScopeLine, usePanelScope, type PanelScope, type PanelScopes } from '@renderer/features/series/panelScope'
import { changeScope } from '@renderer/features/series/seriesScope'

vi.mock('@renderer/features/series/scopeAsk', async (orig) => ({ ...(await orig<typeof import('@renderer/features/series/scopeAsk')>()), askScope: vi.fn() }))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const series = { id: 's1', root: 's1', versions: [{ from: '2026-11-01', block: { categoryId: 'inne', variantId: null, startMin: 600, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: null, steps: [] }, rule: { kind: 'weekly', every: 1, days: [0, 1, 2, 3, 4, 5, 6] }, special: 'normal' }] } as unknown as Series
const occurrence = planBlock({ id: 'occ', categoryId: 'inne', startMin: 600, durationMin: 60, origin: 'series', sourceId: 's1' })
const base = { series: [series], block: occurrence, date: '2026-11-18', today: '2026-11-18', name: 'X' }

beforeEach(() => vi.mocked(askScope).mockReset())

describe('zakres serii raz na otwarty panel (D1078)', () => {
  it('pierwsza zmiana pola pyta, następne (nazwa, długość…) biorą odpowiedź z pudełka panelu', async () => {
    vi.mocked(askScope).mockResolvedValue('only')
    const remember: PanelScope = { current: null }
    expect(await changeScope({ ...base, patch: { name: 'Nowa' }, remember })).toBe('only')
    expect(remember.current).toBe('only')
    expect(await changeScope({ ...base, patch: { durationMin: 30 }, remember })).toBe('only')
    expect(await changeScope({ ...base, patch: { startMin: 660 }, remember })).toBe('only')
    expect(askScope).toHaveBeenCalledTimes(1)
  })

  it('zakres wybrany raz obowiązuje też dla „To i następne” / „Cała seria”; zamknięte pytanie niczego nie zapamiętuje', async () => {
    vi.mocked(askScope).mockResolvedValueOnce(null)
    const remember: PanelScope = { current: null }
    expect(await changeScope({ ...base, patch: { name: 'A' }, remember })).toBeNull()
    expect(remember.current).toBeNull()
    vi.mocked(askScope).mockResolvedValueOnce('all')
    expect(await changeScope({ ...base, patch: { name: 'A' }, remember })).toBe('all')
    expect(await changeScope({ ...base, patch: { durationMin: 45 }, remember })).toBe('all')
    expect(askScope).toHaveBeenCalledTimes(2)
  })

  it('bez pudełka (okno kosztu kafelka, dawne wywołania) – pyta każdą zmianę, jak dotąd; zmiana, której seria nie trzyma – bez pytania', async () => {
    vi.mocked(askScope).mockResolvedValue('only')
    expect(await changeScope({ ...base, patch: { name: 'A' } })).toBe('only')
    expect(await changeScope({ ...base, patch: { durationMin: 30 } })).toBe('only')
    expect(askScope).toHaveBeenCalledTimes(2)
    vi.mocked(askScope).mockClear()
    expect(await changeScope({ ...base, patch: { anchor: null } as never, remember: { current: null } })).toBe('only')
    expect(askScope).not.toHaveBeenCalled()
  })

  it('okno kosztu (`picked`) ma pierwszeństwo przed zakresem panelu', async () => {
    const remember: PanelScope = { current: 'only' }
    expect(await changeScope({ ...base, patch: { name: 'A' }, picked: 'all', remember })).toBe('all')
    expect(askScope).not.toHaveBeenCalled()
  })
})

describe('pudełko zakresu panelu i linia nagłówka (D1078)', () => {
  let root: Root | null = null
  let host: HTMLElement | null = null
  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
    root = null
  })
  let box: PanelScopes | null = null
  function Panel({ blockId }: { blockId: string | undefined }) {
    const scope = usePanelScope(blockId)
    box = scope
    return createElement(PanelScopeLine, { scope: scope.shown, onChange: () => void (scope.of(blockId!).current = null) })
  }
  const render = (blockId: string | undefined) => act(async () => root!.render(createElement(Panel, { blockId })))
  const line = () => document.querySelector<HTMLElement>('[data-testid="block-scope"]')

  beforeEach(() => {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  })

  it('słowa: tylko ten dzień / ten i następne / całą serię', () => {
    expect(seriesScopeNowText('only')).toBe('Zmieniasz: tylko ten dzień')
    expect(seriesScopeNowText('following')).toBe('Zmieniasz: ten i następne')
    expect(seriesScopeNowText('all')).toBe('Zmieniasz: całą serię')
  })

  it('linia pojawia się po odpowiedzi, „zmień” zdejmuje wybór, inny blok albo zamknięcie panelu – też', async () => {
    await render('a')
    expect(line()).toBeNull()
    await act(async () => void (box!.of('a').current = 'following'))
    expect(line()!.textContent).toBe('Zmieniasz: ten i następne · zmień')
    await act(async () => void document.querySelector<HTMLElement>('[data-testid="block-scope-change"]')!.click())
    expect(box!.of('a').current).toBeNull()
    expect(line()).toBeNull()
    await act(async () => void (box!.of('a').current = 'all'))
    await render('b')
    expect(box!.of('b').current).toBeNull()
    expect(line()).toBeNull()
    await act(async () => void (box!.of('b').current = 'only'))
    await render(undefined)
    expect(box!.of('b').current).toBeNull()
  })

  it('T6195: odpowiedź na pytanie o blok A, gdy panel pokazuje już B, nie trafia do B (ani nie pokazuje się na B); powrót do A pyta znowu', async () => {
    await render('a')
    const forA = box!.of('a')
    await render('b')
    // The question of „a” is answered after the panel moved to „b”.
    await act(async () => void (forA.current = 'all'))
    expect(forA.current).toBeNull()
    expect(box!.of('b').current).toBeNull()
    expect(box!.shown).toBeNull()
    expect(line()).toBeNull()
    await render('a')
    expect(box!.of('a').current).toBeNull()
  })
})
