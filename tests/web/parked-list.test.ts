// @vitest-environment jsdom
/**
 * D1040, D1046, D1047: the list „Zaparkowane” beside the axis of „Dziś” (and in the phone's fold „Dzień”) – a row per block parked, begun or not: its name,
 * „reszta 40 min”, „przez Koniec pracy”, „przeniesiony 3× · Odwołać?”; „Zacznij” (today only), „Przenieś na…”, „Odwołaj” call the actions of the list;
 * nothing parked – no list at all. The names of the menu entries and the F1 words agree (D1042).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { ParkedList } from '@renderer/features/today/ParkedList'
import { foldSummary, SidePanel } from '@renderer/features/today/TodayPage'
import { cancelParked, startParked } from '@renderer/features/today/parkedActions'
import type { DayModel } from '@renderer/store/day'
import { PARKED_DATE, parkedModel, parkedNames } from './parkedModel'

vi.mock('@renderer/features/today/parkedActions', async (orig) => ({
  ...(await orig<typeof import('@renderer/features/today/parkedActions')>()),
  startParked: vi.fn(async () => true),
  cancelParked: vi.fn(async () => true)
}))

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.mocked(startParked).mockClear()
  vi.mocked(cancelParked).mockClear()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

const onSelect = vi.fn()
const onMove = vi.fn()
async function mount(model: DayModel, today: string = PARKED_DATE, grab?: (id: string) => void) {
  onSelect.mockClear()
  onMove.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(ParkedList, { model, names: parkedNames, today, onSelect, onMove, ...(grab ? { grab } : {}) })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(async () => void (el as HTMLElement).click())

describe('lista „Zaparkowane” (D1040)', () => {
  it('wiersz na zaparkowany blok – zaczęty (reszta z minut, które zostały) i niezaczęty; nie zaparkowany nie ma wiersza; kolejność parkowania', async () => {
    await mount(parkedModel())
    const rows = [...host!.querySelectorAll('[data-testid^="parked-"][data-how]')].map((r) => (r as HTMLElement).dataset.testid)
    expect(rows).toEqual(['parked-a', 'parked-b'])
    expect(q('parked-a')!.dataset.how).toBe('begun')
    expect(q('parked-b')!.dataset.how).toBe('unstarted')
    expect(q('parked-name-a')!.textContent).toBe('Raport')
    expect(q('parked-detail-a')!.textContent).toBe('reszta 40 min')
    expect(q('parked-name-b')!.textContent).toBe('Spacer')
    expect(q('parked-detail-b')!.textContent).toBe('reszta 1 h')
    expect(q('parked-c')).toBeNull()
    expect(host!.querySelector('h4')!.textContent).toBe('Zaparkowane')
  })

  it('nic zaparkowanego – listy nie ma wcale (ani nagłówka)', async () => {
    await mount(parkedModel({ parkBegun: false, parkUnstarted: false }))
    expect(q('parked-list')).toBeNull()
    expect(host!.textContent).toBe('')
  })

  it('„przez Koniec pracy” (D1047) i licznik przeniesień w tej samej linii pod nazwą', async () => {
    await mount(parkedModel({ workEnd: true, moves: 2 }))
    expect(q('parked-detail-b')!.textContent).toBe('reszta 1 h · przez Koniec pracy · przeniesiony 2×')
    expect(q('parked-ask-b')).toBeNull()
  })

  it('trzeci raz z dnia na dzień (D1046): linia kończy się „Odwołać?”, „Odwołaj” jest wyróżnione; wcześniej – bez pytania', async () => {
    await mount(parkedModel({ moves: 3 }))
    expect(q('parked-detail-b')!.textContent).toBe('reszta 1 h · przeniesiony 3× · Odwołać?')
    expect(q('parked-ask-b')!.textContent).toBe(' · Odwołać?')
    expect(q('parked-cancel-b')!.className).toContain('text-warn')
    expect(q('parked-cancel-a')!.className).not.toContain('text-warn')
    expect(q('parked-ask-a')).toBeNull()
  })

  it('„Zacznij” – akcja listy z dniem, id i nazwą bloku; „Odwołaj” – tak samo; „Przenieś na…” otwiera okno z blokiem', async () => {
    const m = parkedModel()
    await mount(m)
    await click(q('parked-start-a')!)
    expect(startParked).toHaveBeenCalledWith(PARKED_DATE, 'a', 'Raport')
    await click(q('parked-cancel-b')!)
    expect(cancelParked).toHaveBeenCalledWith(PARKED_DATE, 'b', 'Spacer')
    await click(q('parked-move-b')!)
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onMove.mock.calls[0]![0]).toMatchObject({ id: 'b', name: 'Spacer' })
    // A begun block's rest: the block of the plan itself (the window recognises it by the list – `MoveDialog`).
    await click(q('parked-move-a')!)
    expect(onMove.mock.calls[1]![0]).toMatchObject({ id: 'a', name: 'Raport' })
  })

  it('dzień inny niż dziś: bez „Zacznij” (start to dzisiejsza akcja), „Przenieś na…” i „Odwołaj” zostają', async () => {
    await mount(parkedModel(), '2026-11-19')
    expect(q('parked-start-a')).toBeNull()
    expect(q('parked-start-b')).toBeNull()
    expect(q('parked-move-a')).not.toBeNull()
    expect(q('parked-cancel-a')).not.toBeNull()
  })

  it('klawiatura: nazwa z Enter zaznacza blok, wszystkie akcje to przyciski do Tab', async () => {
    await mount(parkedModel())
    const name = q('parked-name-b')!
    expect(name.tabIndex).toBe(0)
    await act(async () => void name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
    expect(onSelect).toHaveBeenCalledWith('b')
    for (const id of ['parked-start-a', 'parked-move-a', 'parked-cancel-a']) expect(q(id)!.tagName).toBe('BUTTON')
  })

  it('przeciąganie (komputer): wciśnięcie nazwy daje uchwyt z id; telefon (bez uchwytu) – nazwa nie jest chwytana', async () => {
    const grab = vi.fn()
    await mount(parkedModel(), PARKED_DATE, grab)
    await act(async () => void q('parked-name-a')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })))
    expect(grab).toHaveBeenCalledWith('a', expect.anything())
    expect(q('parked-name-a')!.title).toBe('Przeciągnij na oś, żeby wrócił na tę godzinę')
    await act(async () => root!.unmount())
    host!.remove()
    await mount(parkedModel())
    expect(q('parked-name-a')!.title).toBe('')
  })
})

describe('panel „Dzień” z listą – komputer i telefon (D1040)', () => {
  const side = async (compact: boolean) => {
    const model = parkedModel()
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(SidePanel, { model, names: parkedNames, routines: false, past: false, onSelect, onMove, compact, today: PARKED_DATE }))))
  }

  it('komputer: lista „Zaparkowane” w panelu bocznym, od razu', async () => {
    await side(false)
    expect(q('parked-list')).not.toBeNull()
    expect(q('parked-start-a')).not.toBeNull()
  })

  it('telefon: zwinięty „Dzień” mówi „zaparkowane: 2”, po rozwinięciu ta sama lista z tymi samymi trzema akcjami', async () => {
    await side(true)
    expect(q('parked-list')).toBeNull()
    expect(q('day-fold-summary')!.textContent).toContain('zaparkowane: 2')
    await click(q('day-fold')!)
    expect(q('parked-list')).not.toBeNull()
    for (const id of ['parked-start-a', 'parked-move-a', 'parked-cancel-a', 'parked-start-b', 'parked-move-b', 'parked-cancel-b']) expect(q(id), id).not.toBeNull()
    await click(q('parked-cancel-a')!)
    expect(cancelParked).toHaveBeenCalledWith(PARKED_DATE, 'a', 'Raport')
    expect(foldSummary(0, 2)).toBe('bez ostrzeżeń · zaparkowane: 2')
  })
})
