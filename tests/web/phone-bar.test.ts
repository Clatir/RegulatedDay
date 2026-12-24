// @vitest-environment jsdom
/**
 * The phone's bar „Teraz” (D827, D831): folded to one line – what runs, its time and one button (`phoneMain`: a cost waiting for its second
 * click, „Wracam”, a request's „Koniec”, with a block running in front „Skończyłem” – „Dalej: <nazwa>” only in the unfolded bar; otherwise the
 * full bar's order: the answer of „Dalej?”, then the row's Dalej · Pauza · Koniec pracy · Start/Wznów · Rytuał); a tap of the line unfolds the
 * full bar, its „Zwiń” folds it. It starts folded; the unfolded state is the phone's memory only (`usePhoneChrome`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar } from '@renderer/widget/Bar'
import { phoneMain, phoneRow } from '@renderer/widget/phoneLine'
import { setBarOpen, usePhoneChrome } from '@renderer/store/phoneChrome'
import { WindowHead } from '@renderer/app/App'
import { ALL_BUTTONS, noFolderView, type BarPending, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const END = Date.UTC(2026, 10, 21, 11, 0)
const base = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  lines: [],
  requests: { people: [{ id: 'mama', name: 'Mama' }], running: null, interrupted: null },
  ...over
})
/** A block of work in front: Dalej begins „Nauka”, „Skończyłem: Pisanie” stands (D666). */
const work = (over: Partial<WidgetView> = {}) => base({ block: { name: 'Pisanie', className: 'praca', endsAt: END }, buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true }, ...over })
/** Nothing in front: the row has neither Dalej nor Pauza. */
const idle = (buttons: Partial<WidgetView['buttons']> = {}, over: Partial<WidgetView> = {}) => base({ block: null, buttons: { ...ALL_BUTTONS, next: false, pause: false, extend: false, workEnd: false, finished: false, ...buttons }, ...over })
const PENDING: BarPending = { button: 'next', text: 'Koszt: −12 G', left: 10_000 }

describe('phoneMain – jeden przycisk (D827, D831)', () => {
  it('blok trwa z przodu: „Skończyłem” (samo słowo, pełna nazwa w aria-label), nie „Dalej: <nazwa>” – także przy „Dalej?”', () => {
    expect(phoneMain(work(), null)).toEqual({ kind: 'act', id: 'finished', label: 'Skończyłem', aria: 'Skończyłem: Pisanie', action: 'finished', accent: false })
    const question = { id: 'next:2026-11-21:a:1', text: 'Dalej?', actions: [{ id: 'next', label: 'Dalej: Nauka' }, { id: 'extend', label: 'Przedłuż +15' }], dot: true, at: END }
    expect(phoneMain(work({ question }), null)).toMatchObject({ id: 'finished', label: 'Skończyłem' })
  })

  it('cisza nocna (pasek bez „Skończyłem”, D346): kolejność wiersza – „Dalej: <nazwa>”, bez „Dalej” – Pauza, potem „Kończę pracę na dziś” (D987)', () => {
    const night = (b: Partial<WidgetView['buttons']>) => work({ night: true, buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: false, ...b } })
    expect(phoneMain(night({}), null)).toEqual({ kind: 'act', id: 'next', label: 'Dalej: Nauka', action: 'next', accent: false })
    expect(phoneMain(night({ next: false }), null)).toMatchObject({ id: 'pause', label: 'Pauza', action: 'pause' })
    expect(phoneMain(night({ next: false, pause: false }), null)).toMatchObject({ id: 'workEnd', label: 'Kończę pracę na dziś', action: 'endWork' })
  })

  it('„Przedłuż +15” nie jest głównym (D1100: linia z „+15 · +30 · Cofnij” stoi w pełnym pasku)', () => {
    expect(phoneMain(work({ buttons: { ...ALL_BUTTONS, next: false, pause: false, workEnd: false, finished: false } }), null)).toBeNull()
  })

  it('bez bloku: Start/Wznów, „Koniec pracy” przed nim, „Rytuał”; nic – bez przycisku', () => {
    expect(phoneMain(idle({ start: 'Start: Nauka' }), null)).toEqual({ kind: 'act', id: 'start', label: 'Start: Nauka', action: 'start', accent: false })
    // D987: the line's one button says the end of the day's work as „⋯” of the full bar does (D960).
    expect(phoneMain(idle({ workEnd: true, start: 'Start: Nauka' }), null)).toMatchObject({ id: 'workEnd', label: 'Kończę pracę na dziś', action: 'endWork' })
    expect(phoneMain(idle({}, { ritual: true }), null)).toEqual({ kind: 'act', id: 'ritual', label: 'Rytuał', action: 'openMain', arg: 'ritual', accent: false })
    expect(phoneMain(idle(), null)).toBeNull()
    expect(phoneMain(idle({}, { night: true }), null)).toBeNull()
  })

  it('„Dalej?” bez „Skończyłem” (noc): jego pierwsza odpowiedź (bez „Przedłuż”) – ta sama akcja linii co w pełnym pasku; „Skończył się o…” z chwilą', () => {
    const question = { id: 'next:2026-11-21:a:1', text: 'Dalej?', actions: [{ id: 'next', label: 'Dalej: Nauka' }, { id: 'extend', label: 'Przedłuż +15' }], dot: true, at: END }
    const night = { night: true, buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: false } }
    expect(phoneMain(work({ ...night, question }), null)).toEqual({ kind: 'act', id: 'q:next', label: 'Dalej: Nauka', action: 'line', arg: 'next:2026-11-21:a:1|next', accent: true })
    const late = { ...question, actions: [{ id: 'extend', label: 'Przedłuż +15' }, { id: 'endedAt', label: 'Skończył się o 11:00' }] }
    expect(phoneMain(work({ ...night, question: late }), null)).toMatchObject({ id: 'q:endedAt', arg: `next:2026-11-21:a:1|endedAt|${END}` })
  })

  it('prośba trwa: jej „Koniec” – linia mówi o prośbie, także przy bloku z przodu', () => {
    const running = { id: 'r1', day: '2026-11-21', mode: 'now' as const, person: 'Mama', from: END - 600_000, estimateMin: null }
    expect(phoneMain(idle({}, { requests: { people: [], running, interrupted: null } }), null)).toEqual({ kind: 'act', id: 'requestEnd', label: 'Koniec', action: 'requestEnd', accent: true })
    expect(phoneMain(work({ requests: { people: [], running, interrupted: null } }), null)).toMatchObject({ id: 'requestEnd' })
  })

  it('koszt czeka na drugi klik: „<koszt> · Potwierdź” przed wszystkim; „Odcinam się” – „Wracam”; bez dnia – nic', () => {
    expect(phoneMain(work(), PENDING)).toEqual({ kind: 'confirm', text: 'Koszt: −12 G' })
    expect(phoneMain(base({ hidden: true, stateLine: 'Odcinam się od 11:00' }), null)).toEqual({ kind: 'act', id: 'back', label: 'Wracam', action: 'back', accent: true })
    expect(phoneMain(noFolderView(), null)).toBeNull()
  })
})

let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:30:00Z'))
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  const api: Partial<RdApi> = { widgetAction, showMain: vi.fn(), seen: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barLayout: vi.fn(), panelTouch: () => undefined, quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  usePhoneChrome.setState({ barOpen: false, hidden: false })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  vi.useRealTimers()
  delete (window as unknown as { rd?: unknown }).rd
})

async function render(node: Parameters<Root['render']>[0]): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail: 1 })))
const acts = () => widgetAction.mock.calls.map(([a, arg]) => (arg == null ? a : `${a}|${arg}`))

describe('„Jak się czujesz?” w zwiniętym pasku telefonu (D1069)', () => {
  const checkinLine = (actions: Array<{ id: string; label: string }>) => ({ id: 'remind:2026-11-21:checkin', text: 'Jak się czujesz?', actions, dot: false })
  const usual = [{ id: 'usual', label: 'jak zwykle' }, { id: 'questions', label: 'pytania ▸' }]

  it('nic z przodu: przycisk „jak zwykle” linii, jej słowa zamiast „Bez bloku”; przed „Start”; po krótkiej nocy – „pytania ▸”', () => {
    expect(phoneMain(idle({ start: 'Start: Nauka' }, { lines: [checkinLine(usual)] }), null)).toEqual({ kind: 'act', id: 'checkin:usual', label: 'jak zwykle', action: 'line', arg: 'remind:2026-11-21:checkin|usual', accent: true, text: 'Jak się czujesz?' })
    expect(phoneMain(idle({}, { lines: [checkinLine(usual.slice(1))] }), null)).toMatchObject({ id: 'checkin:questions', label: 'pytania ▸', arg: 'remind:2026-11-21:checkin|questions' })
    // „Check-in: jak zwykle · Cofnij” for its 10 s: under the line (D1126 – what a click did stands in one place), the line's button is the next one again.
    const done = { id: 'checkinDone:2026-11-21', text: 'Check-in: jak zwykle', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    expect(phoneRow(idle({ start: 'Start: Nauka' }, { lines: [done] }), null)).toEqual({ kind: 'result', lines: [done] })
    expect(phoneMain(idle({ start: 'Start: Nauka' }, { lines: [done] }), null)).toMatchObject({ id: 'start', label: 'Start: Nauka' })
    // A block in front keeps its own button – the row under the line asks (D1126).
    expect(phoneMain(work({ lines: [checkinLine(usual)] }), null)).toMatchObject({ id: 'finished' })
    expect(phoneRow(work({ lines: [checkinLine(usual)] }), null)).toEqual({ kind: 'question', lines: [checkinLine(usual)] })
    // The morning plan's line is no check-in.
    expect(phoneMain(idle({ start: 'Start: Nauka' }, { lines: [{ id: 'remind:2026-11-21:morning', text: 'Plan poranny czeka', actions: [{ id: 'open', label: 'Otwórz' }], dot: false }] }), null)).toMatchObject({ id: 'start' })
  })

  it('linia: „Jak się czujesz?” i „jak zwykle”; dotknięcie pisze przez akcję paska', async () => {
    await render(createElement(Bar, { view: idle({}, { lines: [checkinLine(usual)] }), mode: 'main', fold: { open: false, toggle: () => undefined } }))
    expect(q('bar-phone-text')!.textContent).toBe('Jak się czujesz?')
    expect(q('bar-phone-main')!.textContent).toBe('jak zwykle')
    click(q('bar-phone-main')!)
    expect(acts()).toEqual(['line|remind:2026-11-21:checkin|usual'])
  })
})

describe('zwinięty pasek telefonu (D827)', () => {
  it('„Kończę pracę na dziś” (D987) całe – stałe słowa nie ucinają się (bez `fit`, shrink-0); nazwa obok tnie się zamiast nich', async () => {
    await render(createElement(Bar, { view: idle({ workEnd: true }), mode: 'main', grows: 'down', fold: { open: false, toggle: vi.fn() } }))
    const main = q('bar-phone-main')!
    expect(main.textContent).toBe('Kończę pracę na dziś')
    expect(main.className).toContain('shrink-0')
    expect(main.className).not.toContain('overflow-hidden')
    expect(main.querySelector('.truncate')).toBeNull()
    expect(q('bar-phone-text')!.className).toContain('truncate')
    // A name in the button („Start: <nazwa>”) still fits the room it has (C4).
    act(() => root!.render(createElement(Bar, { view: idle({ start: 'Start: Przegląd tygodnia i planowanie' }), mode: 'main', grows: 'down', fold: { open: false, toggle: vi.fn() } })))
    expect(q('bar-phone-main')!.querySelector('.truncate')).not.toBeNull()
  })

  it('jedna linia: nazwa, odliczanie paska, jeden przycisk; bez wiersza przycisków; przycisk działa, linia rozwija', async () => {
    const toggle = vi.fn()
    await render(createElement(Bar, { view: work(), mode: 'main', grows: 'down', fold: { open: false, toggle } }))
    expect(q('bar-main')).toBeNull()
    expect(q('bar-buttons')).toBeNull()
    expect(q('bar-phone-text')!.textContent).toBe('Pisanie')
    expect(q('bar-phone-time')!.textContent).toBe('30:00')
    const line = q('bar-phone-line')!
    expect(line.querySelectorAll('button')).toHaveLength(2)
    const open = q('bar-phone-open')!
    expect(open.getAttribute('aria-expanded')).toBe('false')
    // D898: the line and its button 30 px – the bar „Teraz” 40 px (the hit area of 44 pt is the phone's styles', `phone.css`).
    expect(open.className).toContain('min-h-[30px]')
    const main = q('bar-phone-main')!
    expect(main.className).toContain('min-h-[30px]')
    // D831: „Skończyłem” of the block in front – the name stands beside it, the whole name for a reader of the screen.
    expect(main.getAttribute('data-main')).toBe('finished')
    expect(main.textContent).toBe('Skończyłem')
    expect(main.getAttribute('aria-label')).toBe('Skończyłem: Pisanie')
    click(main)
    expect(acts()).toEqual(['finished'])
    expect(toggle).not.toHaveBeenCalled()
    click(open)
    expect(toggle).toHaveBeenCalledWith(true)
  })

  it('po planowanym końcu: „+N min” jak w pasku; koszt czeka – „<koszt> · Potwierdź” i „Anuluj”', async () => {
    vi.setSystemTime(new Date('2026-11-21T11:07:30Z'))
    await render(createElement(Bar, { view: work({ pending: PENDING }), mode: 'main', fold: { open: false, toggle: () => undefined } }))
    // 6a (D1031): number and unit in one piece – a no-break space.
    expect(q('bar-phone-time')!.textContent).toBe('+7 min')
    expect(q('bar-phone-time')!.className).toContain('text-rose')
    expect(q('bar-phone-main')).toBeNull()
    expect(q('bar-phone-confirm')!.textContent).toBe('Koszt: −12 G · Potwierdź')
    click(q('bar-phone-confirm')!)
    click(q('bar-phone-cancel')!)
    expect(acts()).toEqual(['confirm', 'cancelPending'])
  })

  it('bez bloku: napis pełnego paska („Bez bloku”) i bez odliczania; prośba – „Prośba: <osoba> · 0:12” z „Koniec”', async () => {
    await render(createElement(Bar, { view: idle(), mode: 'main', fold: { open: false, toggle: () => undefined } }))
    expect(q('bar-phone-text')!.textContent).toBe('Bez bloku')
    expect(q('bar-phone-time')).toBeNull()
    expect(q('bar-phone-main')).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    const running = { id: 'r1', day: '2026-11-21', mode: 'now' as const, person: 'Mama', from: Date.UTC(2026, 10, 21, 10, 18), estimateMin: null }
    await render(createElement(Bar, { view: work({ requests: { people: [], running, interrupted: null } }), mode: 'main', fold: { open: false, toggle: () => undefined } }))
    expect(q('bar-phone-text')!.textContent).toBe('Prośba: Mama · 0:12')
    expect(q('bar-phone-main')!.textContent).toBe('Koniec')
  })

  it('powód odmowy kliknięcia stoi w linii zamiast nazwy, póki trwa', async () => {
    await render(createElement(Bar, { view: work({ note: { text: 'Nie zapisano: folder zamknięty', left: 5_000 } }), mode: 'main', fold: { open: false, toggle: () => undefined } }))
    expect(q('bar-phone-text')!.textContent).toBe('Nie zapisano: folder zamknięty')
    expect(q('bar-phone-text')!.className).toContain('text-rose')
  })

  it('rozwinięty: pełny pasek i „Zwiń” (aria-expanded) – zwija', async () => {
    const toggle = vi.fn()
    await render(createElement(Bar, { view: work(), mode: 'main', grows: 'down', fold: { open: true, toggle } }))
    expect(q('bar-phone-line')).toBeNull()
    expect(q('bar-main')).not.toBeNull()
    expect(q('bar-next')).not.toBeNull()
    const fold = q('bar-phone-close')!
    expect(fold.textContent).toContain('Zwiń')
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(fold.className).toContain('min-h-[44px]')
    click(fold)
    expect(toggle).toHaveBeenCalledWith(false)
  })

  it('koszt czeka 10 s od dotarcia widoku – rozwinięcie i zwinięcie nie liczą tych 10 s od nowa (przegląd D827, runda 1)', async () => {
    // The window's monotonic clock: the view reaches it at 0.
    let mono = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => mono)
    try {
      const view = work({ pending: { button: 'next', text: 'Koszt: −12 G', left: 10_000 } })
      const draw = (open: boolean) => act(() => root!.render(createElement(Bar, { view, mode: 'main', grows: 'down', fold: { open, toggle: () => undefined } })))
      await render(createElement(Bar, { view, mode: 'main', grows: 'down', fold: { open: false, toggle: () => undefined } }))
      expect(q('bar-phone-confirm')).not.toBeNull()
      // Unfolded after 6 s: the cost still waits there, in place of „Dalej”.
      mono = 6_000
      draw(true)
      expect(q('bar-next-confirm')).not.toBeNull()
      // 11 s after the view came: the main process takes no „Potwierdź” any more – neither the full bar nor the line shows it.
      mono = 11_000
      draw(true)
      expect(q('bar-next-confirm')).toBeNull()
      expect(q('bar-next')).not.toBeNull()
      draw(false)
      expect(q('bar-phone-confirm')).toBeNull()
      expect(q('bar-phone-main')).not.toBeNull()
    } finally {
      clock.mockRestore()
    }
  })
})

describe('nagłówek okna (D827, D830)', () => {
  it('telefon: zawsze startuje zwinięty; rozwinięcie żyje w pamięci do „Zwiń”', async () => {
    expect(usePhoneChrome.getState().barOpen).toBe(false)
    await render(createElement(WindowHead, { compact: true, view: work() }))
    expect(q('bar-phone-line')).not.toBeNull()
    click(q('bar-phone-open')!)
    expect(usePhoneChrome.getState().barOpen).toBe(true)
    expect(q('bar-main')).not.toBeNull()
    click(q('bar-phone-close')!)
    expect(usePhoneChrome.getState().barOpen).toBe(false)
    expect(q('bar-phone-line')).not.toBeNull()
  })

  it('telefon: przewinięcie chowa pasek (D830) – wysokość zwija się, niewidoczny nie bierze dotyku; rozwinięty nigdy się nie chowa', async () => {
    await render(createElement(WindowHead, { compact: true, view: work() }))
    const away = q('phone-header-away')!
    expect(away.getAttribute('data-away')).toBe('off')
    expect(away.className).toContain('grid-rows-[1fr]')
    act(() => usePhoneChrome.setState({ hidden: true }))
    expect(away.getAttribute('data-away')).toBe('on')
    expect(away.className).toContain('grid-rows-[0fr]')
    expect(away.hasAttribute('inert')).toBe(true)
    act(() => setBarOpen(true))
    expect(usePhoneChrome.getState().hidden).toBe(false)
    expect(away.getAttribute('data-away')).toBe('off')
    // Away under „Więcej” with the bar left unfolded (the sync line goes, the window's bar does not – it shows unfolded on return).
    act(() => usePhoneChrome.setState({ hidden: true }))
    expect(away.getAttribute('data-away')).toBe('off')
  })

  it('komputer: nazwa i pełny pasek jak dotąd – bez linii telefonu, bez zwijania', async () => {
    await render(createElement(WindowHead, { compact: false, view: work() }))
    expect(q('app-name')!.textContent).toBe('Regulated Day')
    expect(q('bar-main')).not.toBeNull()
    expect(q('bar-phone-line')).toBeNull()
    expect(q('bar-phone-close')).toBeNull()
    expect(q('phone-header-away')).toBeNull()
    expect(host!.firstElementChild!.tagName).toBe('HEADER')
    expect(host!.firstElementChild!.className).toBe('flex shrink-0 items-center gap-3 border-b border-line bg-panel px-3 py-2')
  })
})
