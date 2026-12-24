// @vitest-environment jsdom
/**
 * D1120: the new block is offered what was added before – in the panel of „Dziś” / „Szablony” (`BlockEditor suggest`) and in the small window
 * of „Tydzień”. Before typing the six most frequent; from two letters the matching ones; a click or ↓ and Enter takes one and the letters typed
 * are no name; Enter without a choice adds what was typed, as before; a range dragged keeps its length.
 */
import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import type { PastBlock } from '@shared/similar'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { NewBlockPopover } from '@renderer/features/week/NewBlockPopover'
import { addWeekBlocks } from '@renderer/features/week/weekActions'
import { installEscape } from '@renderer/lib/escape'
import { closeToast, useUi } from '@renderer/store/ui'

vi.mock('@renderer/features/week/weekActions', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekActions')>()), addWeekBlocks: vi.fn(async () => ({ saved: ['2026-11-19'], failed: [], pending: [], unknown: false, push: null })) }))

const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const past = (name: string, categoryId: string, durationMin: number, count: number): PastBlock => ({ name, categoryId, variantId: null, routine: null, durationMin, count, last: '2026-11-18' })
const PAST = [past('Spacer', 'regeneracja', 20, 9), past('Zakupy', 'inne', 45, 5), past('Telefon', 'inne', 15, 4), past('Obiad', 'inne', 45, 3), past('Analiza SPX', 'analiza', 60, 3), past('Pranie', 'inne', 20, 2), past('Sprzątanie', 'inne', 40, 1)]

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  installEscape()
  Element.prototype.scrollIntoView ??= () => undefined
})
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  ;(window as unknown as { rd: unknown }).rd = { pastBlocks: async () => PAST, pathForFile: () => '' }
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  vi.mocked(addWeekBlocks).mockClear()
})

async function render(el: React.ReactElement): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const items = () => [...host!.querySelectorAll<HTMLElement>('[data-testid="block-suggestion"]')]
const texts = () => items().map((i) => i.textContent)
const list = () => host!.querySelector('[data-testid="block-suggestions"]')
async function type(input: HTMLInputElement, text: string): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function press(el: Element, key: string): Promise<KeyboardEvent> {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  await act(async () => void el.dispatchEvent(e))
  return e
}
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })))

describe('panel nowego bloku', () => {
  const draft = planBlock({ id: 'n1', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, origin: 'user' })
  async function panel(suggest: { lengthYours: boolean; noSession?: boolean } | undefined) {
    const onChange = vi.fn()
    const add = vi.fn()
    await render(createElement(BlockEditor, { block: draft, plan: [], names, computers: [], onChange, onClose: () => undefined, newBlock: { add }, suggest }))
    return { onChange, add, input: host!.querySelector<HTMLInputElement>('[data-testid="block-name"]')! }
  }

  it('przed pisaniem sześć najczęstszych; dotknięcie daje nazwę, podkategorię i długość; chipy znikają', async () => {
    const { onChange, input } = await panel({ lengthYours: false })
    expect(texts()).toEqual(['Spacer 20', 'Zakupy 45', 'Telefon 15', 'Obiad 45', 'Analiza SPX 60', 'Pranie 20'])
    expect(document.activeElement).toBe(input)
    await click(items()[0]!)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'Spacer', categoryId: 'regeneracja', durationMin: 20 }))
    expect(list()).toBeNull()
  })

  it('od dwóch liter lista z podkategorią i długością; wybór strzałką i Enterem – wpisane litery nie zostają nazwą', async () => {
    const { onChange, add, input } = await panel({ lengthYours: false })
    await type(input, 'sp')
    expect(list()!.getAttribute('data-mode')).toBe('list')
    expect(texts()).toEqual(['Spacer · Regeneracja · 20 min', 'Analiza SPX · Analiza · 1 h', 'Sprzątanie · Inne obowiązki · 40 min'])
    await press(input, 'ArrowDown')
    expect(items()[0]!.getAttribute('aria-selected')).toBe('true')
    await press(input, 'Enter')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'Spacer', categoryId: 'regeneracja' }))
    expect(add).not.toHaveBeenCalled()
    await act(async () => input.blur())
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('Enter bez wyboru – jak dotąd: nazwa z tym, co wpisane; Tab przechodzi dalej', async () => {
    const { onChange, add, input } = await panel({ lengthYours: false })
    expect((await press(input, 'Tab')).defaultPrevented).toBe(false)
    await type(input, 'sp')
    await press(input, 'Enter')
    expect(onChange).toHaveBeenCalledWith({ name: 'sp' })
    expect(add).toHaveBeenCalledWith('sp')
  })

  /** The panel as the phone has it (D845): the block stays a draft that takes every change. */
  async function heldPanel(suggest: { lengthYours: boolean } = { lengthYours: false }) {
    let block = draft
    const Held = () => {
      const [b, setB] = useState<PlanBlock>(draft)
      block = b
      return createElement(BlockEditor, { block: b, plan: [], names, computers: [], onChange: (patch: Partial<PlanBlock>) => setB({ ...b, ...patch }), onClose: () => undefined, newBlock: { add: vi.fn() }, suggest })
    }
    await render(createElement(Held))
    return { block: () => block, input: host!.querySelector<HTMLInputElement>('[data-testid="block-name"]')! }
  }

  it('pomyłka przy wyborze: po wyczyszczeniu nazwy chipy wracają, po „sp” lista, a drugi wybór daje swoją długość', async () => {
    const { block, input } = await heldPanel()
    await click(items()[2]!)
    expect(block()).toMatchObject({ name: 'Telefon', durationMin: 15 })
    expect(list()).toBeNull()
    await type(input, '')
    expect(texts()).toEqual(['Spacer 20', 'Zakupy 45', 'Telefon 15', 'Obiad 45', 'Analiza SPX 60', 'Pranie 20'])
    await type(input, 'sp')
    expect(texts()[0]).toBe('Spacer · Regeneracja · 20 min')
    await click(items()[0]!)
    expect(block()).toMatchObject({ name: 'Spacer', categoryId: 'regeneracja', durationMin: 20 })
    expect(input.value).toBe('Spacer')
    expect(list()).toBeNull()
  })

  it('długość zmieniona po wyborze jest Twoja: następna podpowiedź jej nie rusza i jej nie obiecuje', async () => {
    const { block, input } = await heldPanel()
    await click(items()[2]!)
    const length = host!.querySelector<HTMLInputElement>('[data-testid="block-duration"]')!
    await act(async () => length.focus())
    await type(length, '35')
    await press(length, 'Enter')
    expect(block()).toMatchObject({ name: 'Telefon', durationMin: 35 })
    await type(input, 'sp')
    expect(texts()[0]).toBe('Spacer · Regeneracja')
    await click(items()[0]!)
    expect(block()).toMatchObject({ name: 'Spacer', durationMin: 35 })
  })

  it('zakres przeciągnięty zachowuje swoją długość (bez długości w podpowiedzi); blok już zapisany – bez podpowiedzi', async () => {
    const { onChange } = await panel({ lengthYours: true })
    expect(texts()[0]).toBe('Spacer')
    await click(items()[0]!)
    expect(onChange.mock.calls[0]![0]).not.toHaveProperty('durationMin')
    act(() => root!.unmount())
    host!.remove()
    await panel(undefined)
    expect(list()).toBeNull()
  })
})

describe('okienko „Nowy blok” w „Tygodniu”', () => {
  async function popover(over: { dragged?: boolean } = {}) {
    await render(createElement(NewBlockPopover, { dates: ['2026-11-19'], startMin: 9 * 60, durationMin: 90, today: '2026-11-18', namesOf: () => names, place: { left: 0, top: 0 }, onClose: () => undefined, onDates: () => undefined, onMore: () => undefined, ...over }))
    return host!.querySelector<HTMLInputElement>('[data-testid="week-new-name"]')!
  }
  const added = () => vi.mocked(addWeekBlocks).mock.calls[0]![0][0]!.block

  it('częsty blok jednym kliknięciem: dodany od razu, z nazwą, podkategorią i długością', async () => {
    await popover()
    await click(items()[0]!)
    expect(addWeekBlocks).toHaveBeenCalledTimes(1)
    expect(added()).toMatchObject({ name: 'Spacer', categoryId: 'regeneracja', durationMin: 20, startMin: 9 * 60 })
  })

  it('zakres przeciągnięty zostaje; strzałki i Enter dodają wybrany blok, sam Enter – wpisaną nazwę', async () => {
    const input = await popover({ dragged: true })
    await type(input, 'za')
    await press(input, 'ArrowDown')
    await press(input, 'Enter')
    expect(added()).toMatchObject({ name: 'Zakupy', categoryId: 'inne', durationMin: 90 })
    vi.mocked(addWeekBlocks).mockClear()
    act(() => root!.unmount())
    host!.remove()
    const again = await popover()
    await type(again, 'Za')
    await press(again, 'Enter')
    expect(added()).toMatchObject({ name: 'Za', categoryId: 'inne' })
  })

  it('T6771: kliknięcie przycisku pod listą od razu po pisaniu – lista stoi do puszczenia myszy, potem znika', async () => {
    const input = await popover()
    await type(input, 'sp')
    expect(list()!.getAttribute('data-mode')).toBe('list')
    const more = host!.querySelector<HTMLElement>('[data-testid="week-new-more"]')!
    const mouse = (type: string, buttons = 0) => act(async () => void more.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, buttons })))
    vi.useFakeTimers()
    try {
      await mouse('mousedown', 1)
      // What the browser does next: the cursor leaves „Nazwa” and the letters become the name.
      await act(async () => input.blur())
      expect(input.value).toBe('sp')
      expect(texts().length).toBeGreaterThan(0)
      await mouse('mousemove', 1)
      expect(list()).not.toBeNull()
      await mouse('mouseup')
      await act(async () => void vi.runAllTimers())
      expect(list()).toBeNull()
      // A release the page never heard of (outside the window): the next move without a button.
      input.focus()
      await type(input, 'spa')
      await mouse('mousedown', 1)
      await act(async () => input.blur())
      expect(list()).not.toBeNull()
      await mouse('mousemove')
      await act(async () => void vi.runAllTimers())
      expect(list()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
  it('T6771: wciśnięta „Podkategoria” otwiera swoją listę już na miejscu – podpowiedzi znikają przed nią', async () => {
    const input = await popover()
    await type(input, 'sp')
    const select = host!.querySelector<HTMLSelectElement>('select[data-testid="week-new-category"]')!
    await act(async () => void select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, buttons: 1 })))
    await act(async () => input.blur())
    expect(list()).toBeNull()
  })
  it('T6771: wyjście z pola klawiszem chowa listę od razu, także po wcześniejszym kliknięciu w pole', async () => {
    const input = await popover()
    await type(input, 'sp')
    await act(async () => void input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, buttons: 1 })))
    await act(async () => void input.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })))
    await act(async () => new Promise((r) => setTimeout(r)))
    expect(list()).not.toBeNull()
    await act(async () => input.blur())
    expect(list()).toBeNull()
  })
})
