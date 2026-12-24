// @vitest-environment jsdom
/**
 * The phone's sheet „Teraz” (D1127): a tap of the line of the bar opens it from the bottom – the block and its time, the big buttons in two columns, „Przedłuż” +15 · +30 · +60, the people of
 * „Prośba teraz:” and the signals at once, the rest lower. A choice that did something closes it; what needs one more step shows the step and closes after it; a refusal stays with its
 * reason; each click names the block it is shown for and never lands on a button that has just come under the finger. The line under it stays (D827, D830). That nothing of the full bar is
 * lost – `phone-now-parity.test.ts`; the engine's side – `tests/fs/phone-now.test.ts`.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi, WidgetActResult } from '@shared/api'
import { App, WindowHead } from '@renderer/app/App'
import { CompactContext } from '@renderer/components/compact'
import { installEscape } from '@renderer/lib/escape'
import { guardPointer } from '@renderer/lib/pressGuard'
import { openNow, usePhoneChrome } from '@renderer/store/phoneChrome'
import { closeToast, useUi } from '@renderer/store/ui'
import { useWidget } from '@renderer/store/widget'
import { ROW_GUARD_MS } from '@renderer/widget/Bar'
import { ALL_BUTTONS, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

let uninstallEscape: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  uninstallEscape = installEscape()
})
afterAll(() => uninstallEscape())

const DAY = '2026-11-21'
const END = Date.UTC(2026, 10, 21, 11, 0)
const MIN = 60_000
const l = (id: string, text: string, actions: Array<[string, string]>, more: Partial<BarLine> = {}): BarLine => ({ id, text, actions: actions.map(([a, label]) => ({ id: a, label })), dot: false, ...more })
const ROUTINE = l(`routine:${DAY}:p`, 'Poranek: 1 z 3', [['all', '✓ Wszystkie'], ['steps', 'Kroki ▸']])
/** What a click did, in the row under the line – `n`: which click. */
const said = (text: string, n = 1): BarLine => l(`clickUndo:answer:${n}`, text, [['undo', 'Cofnij']], { said: n })

const base = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: DAY,
  lines: [],
  signals: true,
  waterOn: true,
  requests: { people: [{ id: 'p1', name: 'Osoba A' }, { id: 'p2', name: 'Osoba B' }], running: null, interrupted: null },
  buttons: { ...ALL_BUTTONS, next: false, pause: false, park: false, extend: false, workEnd: false },
  ...over
})
const front = (over: Partial<WidgetView> = {}): WidgetView =>
  base({ block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: END, startsAt: END - 60 * MIN, lengthMs: 60 * MIN }, buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true }, ...over })
const RUNNING = { id: 'r1', day: DAY, mode: 'now' as const, person: 'Osoba A', from: END - 42 * MIN, estimateMin: null }

let root: Root | null = null
let host: HTMLElement | null = null
let answer: (action: string, arg?: string) => WidgetActResult | null | Promise<WidgetActResult | null>
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>
let seen: ReturnType<typeof vi.fn<RdApi['seen']>>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'performance'] })
  vi.setSystemTime(new Date(END - 30 * MIN))
  answer = () => ({ ok: true, why: null })
  widgetAction = vi.fn<RdApi['widgetAction']>(async (action, arg) => answer(action, arg))
  seen = vi.fn<RdApi['seen']>()
  const api: Partial<RdApi> = { widgetAction, showMain: vi.fn(), seen, barAction: vi.fn(() => Promise.resolve()), barLayout: vi.fn(), panelTouch: () => undefined, quickToday: () => Promise.resolve({ today: DAY, nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  useUi.setState({ page: 'today', day: null, pick: null, from: null })
  usePhoneChrome.setState({ now: null, hidden: false, quickText: '', quickAsRequest: false })
  guardPointer.last = null
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  act(() => useWidget.setState({ view: null }))
  for (const t of useUi.getState().toasts) closeToast(t.id)
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete (window as unknown as { rd?: unknown }).rd
})

async function draw(view: WidgetView | null): Promise<void> {
  if (!host) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(createElement(WindowHead, { compact: true, view })))
}
/** The sheet is a portal: it stands in the body. */
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const line = () => host!.querySelector<HTMLElement>('[data-testid="bar-phone-open"]')!
const tap = (id: string) => act(async () => q(id)!.click())
const wait = (ms = ROW_GUARD_MS) => act(async () => void vi.advanceTimersByTime(ms))
const esc = () => act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
const sent = () => widgetAction.mock.calls.map(([a, arg]) => (arg == null ? a : `${a} ${arg}`))
const isOpen = () => q('phone-now') != null
/** The line tapped – the first of the two taps. */
async function open(view: WidgetView): Promise<void> {
  await draw(view)
  await act(async () => line().click())
  expect(isOpen()).toBe(true)
}
const screen = () => q('phone-now-body')!.dataset.screen
const field = () => q('bar-quick-title') as HTMLInputElement
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), text)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
const enter = () => act(async () => void field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))

describe('układ (makieta A)', () => {
  it('nagłówek z nazwą i czasem do końca; duże przyciski w dwóch kolumnach w kolejności makiety, „Skończyłem” z pełnym akcentem; „Przedłuż”, osoby i sygnały od razu, reszta niżej', async () => {
    await open(front())
    expect(q('phone-now-head')!.textContent).toContain('Pisanie30:00 do końca')
    expect([...q('bar-buttons')!.children].map((b) => b.textContent)).toEqual(['Skończyłem', 'Dalej: Nauka', 'Pauza', 'Zaparkuj'])
    expect(q('bar-buttons')!.className).toContain('grid-cols-2')
    expect(q('bar-finished')!.className).toContain('bg-accent')
    expect(q('bar-finished')!.getAttribute('aria-label')).toBe('Skończyłem: Pisanie')
    expect(q('phone-now-extend')!.textContent).toBe('Przedłuż+15+30+60')
    expect(q('bar-extend-30')!.getAttribute('aria-label')).toBe('Przedłuż +30')
    const body = q('phone-now-body')!
    expect(body.textContent).toContain('Prośba teraz:Osoba AOsoba Binna…')
    expect(q('bar-signals')!.textContent).toMatch(/^Sygnał:.*wypite$/)
    // The rest stands under all of it.
    const order = ['bar-buttons', 'phone-now-extend', 'bar-request-now-p1', 'bar-signals', 'phone-now-rest'].map((id) => q(id)!)
    for (let k = 1; k < order.length; k++) expect(order[k - 1]!.compareDocumentPosition(order[k]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The line and its button stay over it (D827).
    expect(line().textContent).toContain('Pisanie')
    expect(host!.querySelector('[data-testid="bar-phone-main"]')!.textContent).toBe('Skończyłem')
  })

  it('po planowanym końcu czas jak na linii („+7 min”); bez „Dalej” dalej po dwa, nieparzysty na całą szerokość', async () => {
    vi.setSystemTime(new Date(END + 7 * MIN + 30_000))
    await open(front({ buttons: { ...ALL_BUTTONS, finished: true, next: false } }))
    expect(q('phone-now-time')!.textContent).toBe('+7\u00a0min')
    expect(q('phone-now-time')!.className).toContain('text-rose')
    expect([...q('bar-buttons')!.children].map((b) => b.textContent)).toEqual(['Skończyłem', 'Pauza', 'Zaparkuj'])
    expect(q('bar-buttons')!.className).toContain('[&>button:last-child:nth-child(odd)]:col-span-2')
  })

  it('pauza: „Pauza: …” w nagłówku, „Wznów” i „Zaparkuj” duże, bez drugiego „Wznów: …”; bez bloku – „Start: …”', async () => {
    await open(base({ paused: { block: 'a', name: 'Pisanie', since: END - 42 * MIN, resumes: true }, buttons: { ...base().buttons, start: 'Wznów: Pisanie', startBlock: 'a' }, lines: [l('paused:a', 'Pisanie', [['start', 'Wznów'], ['park', 'Zaparkuj']])] }))
    expect(q('phone-now')!.querySelector('h2')!.textContent).toBe('Pauza: Pisanie · 12 min')
    expect([...q('bar-buttons')!.children].map((b) => b.textContent)).toEqual(['Wznów', 'Zaparkuj'])
    await tap('bar-act-paused-start')
    expect(sent()).toEqual(['line paused:a|start'])
    expect(isOpen()).toBe(false)
    await open(base({ buttons: { ...base().buttons, start: 'Start: Nauka', startBlock: 'b' } }))
    await wait()
    expect(q('phone-now')!.querySelector('h2')!.textContent).toBe('Bez bloku')
    await tap('bar-start')
    expect(sent()).toEqual(['line paused:a|start', 'start b'])
  })

  it('„Dalej?”: jego „Dalej” i „Przedłuż +15” to duże przyciski (jedna rzecz – jeden przycisk), obok pytania pozostałe odpowiedzi', async () => {
    await open(front({ question: l(`next:${DAY}:a:1`, 'Dalej?', [['next', 'Dalej: Nauka'], ['extend', 'Przedłuż +15'], ['workEnd', 'Koniec pracy']], { dot: true, at: END }) }))
    expect(q('bar-question')!.textContent).toBe('Dalej?Koniec pracy')
    expect(document.querySelectorAll('[data-testid="bar-next"]')).toHaveLength(1)
    // The end of the day's work is not said twice.
    expect(q('bar-end-work')).toBeNull()
    await tap('bar-q-workEnd')
    expect(sent()).toEqual([`line next:${DAY}:a:1|workEnd`])
    expect(isOpen()).toBe(false)
  })

  it('linia, którą ma wiersz pod paskiem, nie stoi drugi raz w arkuszu; następne – stoją', async () => {
    const back = l(`return:${DAY}:a:1`, 'Nauka – po powrocie:', [['ran', 'Trwał']])
    const reserve = l(`reserve:${DAY}:body:600`, 'Ciało na rezerwie', [['start', 'Zacznij']])
    await draw(front({ lines: [back, reserve, ROUTINE] }))
    expect(host!.querySelector('[data-testid="bar-phone-row"]')!.textContent).toContain('po powrocie')
    expect(seen.mock.calls.flatMap((c) => c[0])).toEqual([back.id])
    await act(async () => line().click())
    expect(q('phone-now')!.querySelector(`[data-testid="bar-line-${back.id}"]`)).toBeNull()
    for (const x of [reserve, ROUTINE]) expect(q('phone-now')!.querySelector(`[data-testid="bar-line-${x.id}"]`), x.id).not.toBeNull()
    // What the sheet shows counts as seen too.
    expect(new Set(seen.mock.calls.flatMap((c) => c[0]))).toEqual(new Set([back.id, reserve.id]))
  })

  it('pytanie, na które odpowiadasz w arkuszu, zostaje w nim, gdy w wierszu kończy się wynik i pytanie przechodzi tam – ustawiona godzina też; znika dopiero z widoku', async () => {
    const back = l(`return:${DAY}:a:1`, 'Nauka – po powrocie:', [['endedAt', 'Skończył się o …'], ['ran', 'Trwał']], { at: END - 30 * MIN })
    const row = () => host!.querySelector('[data-testid="bar-phone-row"]')?.textContent ?? null
    const inSheet = () => q('phone-now-lines')?.textContent ?? null
    await open(front({ lines: [said('Sygnał: okulary'), back, ROUTINE] }))
    expect(row()).toBe('Sygnał: okularyCofnij')
    await tap('bar-act-return-endedAt')
    const less = () => act(async () => [...q('phone-now-lines')!.querySelectorAll('button')].find((b) => b.textContent === '−5')!.click())
    await less()
    await wait(600)
    await less()
    const set = inSheet()
    expect(set).toContain('11:20')
    // The 10 s of the result are over: the row under the line asks the question now.
    await draw(front({ lines: [back, ROUTINE] }))
    expect(row()).toContain('po powrocie')
    expect(inSheet()).toBe(set)
    // Nothing moved under the finger, so nothing is held.
    expect(q('phone-now-body')!.dataset.held).toBeUndefined()
    // Answered (here or elsewhere) it goes; asked anew later, it is the row's as any.
    await draw(front({ lines: [ROUTINE] }))
    expect(inSheet()).not.toContain('po powrocie')
    await draw(front({ lines: [back, ROUTINE] }))
    expect(row()).toContain('po powrocie')
    expect(inSheet()).not.toContain('po powrocie')
  })

  it('dzień bez folderu: tekst linii i „+ Do Skrzynki” (D402), żadnych działań dnia', async () => {
    await open(noFolderView())
    expect(q('phone-now')!.querySelector('h2')!.textContent).toBe('Teraz')
    expect(q('phone-now-body')!.textContent).toContain('Brak folderu danych')
    expect(q('bar-quick')).not.toBeNull()
    for (const id of ['bar-buttons', 'phone-now-extend', 'bar-signals', 'phone-now-rest']) expect(q(id), id).toBeNull()
  })
})

describe('dwa dotknięcia i arkusz zamyka się sam (D1127)', () => {
  const cases: Array<[string, string, string]> = [
    ['pauza', 'bar-pause', 'pause a'],
    ['przedłużenie', 'bar-extend-30', 'extend 30|a'],
    ['sygnał', 'bar-signal-glasses', 'signal glasses'],
    ['prośba znanej osoby', 'bar-request-now-p2', 'request now|p2|']
  ]
  for (const [name, id, action] of cases)
    it(`${name}: linia i przycisk – zapis z nazwą pokazanego bloku, arkusz zamknięty`, async () => {
      // 1.
      await open(front())
      // 2.
      await tap(id)
      expect(sent()).toEqual([action])
      expect(isOpen()).toBe(false)
      // The focus is back on the line.
      expect(document.activeElement).toBe(line())
    })

  it('każdy wybór niesie blok, przy którym stoi: „Skończyłem”, „Dalej”, „Zaparkuj”, „Koniec” prośby', async () => {
    for (const [id, action] of [['bar-finished', 'finished a'], ['bar-next', 'next a'], ['bar-park', 'park a'], ['bar-request-end', 'requestEnd r1'], ['bar-extend', 'extend 15|a'], ['bar-extend-60', 'extend 60|a']] as const) {
      widgetAction.mockClear()
      await open(front({ requests: { ...front().requests, running: RUNNING } }))
      await tap(id)
      expect(sent(), id).toEqual([action])
      expect(isOpen(), id).toBe(false)
    }
  })

  it('drugie kliknięcie w trakcie zapisu nic nie wysyła; zapis, który trwa, trzyma arkusz', async () => {
    let done: (r: WidgetActResult) => void = () => undefined
    answer = () => new Promise((r) => (done = r))
    await open(front())
    await tap('bar-pause')
    await tap('bar-pause')
    await tap('bar-finished')
    expect(sent()).toEqual(['pause a'])
    expect(isOpen()).toBe(true)
    expect(q('phone-now-body')!.getAttribute('aria-busy')).toBe('true')
    await act(async () => done({ ok: true, why: null }))
    expect(isOpen()).toBe(false)
  })
})

describe('błąd zostaje w arkuszu z powodem', () => {
  it('odmowa: arkusz stoi, powód jej słowami; następny udany wybór zamyka', async () => {
    answer = () => ({ ok: false, why: 'Nie zapisano: folder zamknięty' })
    await open(front())
    await tap('bar-pause')
    expect(isOpen()).toBe(true)
    expect(q('phone-now-failed')!.textContent).toBe('Nie zapisano: folder zamknięty')
    expect(q('phone-now-failed')!.getAttribute('role')).toBe('alert')
    answer = () => ({ ok: true, why: null })
    await tap('bar-pause')
    expect(isOpen()).toBe(false)
  })

  it('wyjątek kliknięcia: „nie udało się”, arkusz stoi; po zamknięciu arkusza w trakcie – dymek', async () => {
    answer = () => Promise.reject(new Error('IPC'))
    await open(front())
    await tap('bar-park')
    expect(q('phone-now-failed')!.textContent).toMatch(/Nie/)
    let fail: (e: Error) => void = () => undefined
    answer = () => new Promise((_, no) => (fail = no))
    await tap('bar-park')
    await esc()
    expect(isOpen()).toBe(false)
    await act(async () => fail(new Error('IPC')))
    expect(useUi.getState().toasts.map((t) => t.kind)).toEqual(['error'])
  })
})

describe('jeszcze jeden krok – w arkuszu, zamknięcie po nim', () => {
  it('koszt za granicą: arkusz czeka na „Potwierdź / Anuluj”; „Anuluj” wraca do przycisków, „Potwierdź” zamyka', async () => {
    answer = (a) => (a === 'extend' ? { ok: true, why: null, waits: true } : { ok: true, why: null })
    await open(front())
    await tap('bar-extend')
    expect(isOpen()).toBe(true)
    const waits = front({ pending: { button: 'extend', text: 'Do 11:15 · koszt −3 G', left: 10_000, steps: true } })
    await draw(waits)
    expect(screen()).toBe('pending')
    expect(q('bar-pending')!.textContent).toContain('koszt −3 G')
    // Just come under the finger: nothing for a moment.
    await tap('bar-confirm')
    expect(sent()).toEqual(['extend 15|a'])
    await wait()
    await tap('bar-cancel')
    expect(isOpen()).toBe(true)
    await draw(front())
    expect(screen()).toBe('main')
    await wait()
    await draw(waits)
    await wait()
    await tap('bar-confirm')
    expect(sent()).toEqual(['extend 15|a', 'cancelPending', 'confirm'])
    expect(isOpen()).toBe(false)
  })

  it('koszt „Dalej” po skończonym bloku: „Anuluj” zostawia wynik w wierszu – arkusz się zamyka', async () => {
    answer = (a) => (a === 'next' ? { ok: true, why: null, waits: true } : { ok: true, why: null })
    await open(front({ lines: [said('Sygnał: okulary', 1)] }))
    await tap('bar-next')
    await draw(base({ lines: [said('Skończono: Pisanie', 2)], pending: { button: 'start', text: 'Koszt: −12 G', left: 10_000 } }))
    expect(screen()).toBe('pending')
    expect(host!.querySelector('[data-testid="bar-phone-row"]')!.textContent).toBe('Skończono: PisanieCofnij')
    await wait()
    await tap('bar-cancel')
    expect(sent()).toEqual(['next a', 'cancelPending'])
    expect(isOpen()).toBe(false)
  })

  it('„Anuluj” kosztu, gdy w wierszu stoi wynik wcześniejszego kliknięcia: arkusz wraca do przycisków', async () => {
    const before = said('Sygnał: okulary')
    answer = (a) => (a === 'extend' ? { ok: true, why: null, waits: true } : { ok: true, why: null })
    await open(front({ lines: [before] }))
    await tap('bar-extend-60')
    await draw(front({ lines: [before], pending: { button: 'extend', text: 'Do 12:00 · koszt −12 G', left: 9_000, steps: true } }))
    expect(screen()).toBe('pending')
    await wait()
    await tap('bar-pending-less')
    await tap('bar-cancel')
    expect(sent()).toEqual(['extend 60|a', 'extendStep -15', 'cancelPending'])
    expect(isOpen()).toBe(true)
    await draw(front({ lines: [before] }))
    expect(screen()).toBe('main')
  })

  it('„Pilne”: szacowany czas w arkuszu, po „Zacznij” zamknięty; „‹ Wstecz” wraca', async () => {
    await open(front())
    await tap('bar-request-urgent-p1')
    expect(screen()).toBe('urgent')
    expect(sent()).toEqual([])
    await wait()
    await tap('bar-more-back')
    expect(screen()).toBe('main')
    await wait()
    await tap('bar-request-urgent-p1')
    await wait()
    await tap('bar-request-estimate-30')
    await tap('bar-request-start')
    expect(sent()).toEqual(['request urgent|p1|30'])
    expect(isOpen()).toBe(false)
  })

  it('„+ Do Skrzynki”: pole w arkuszu; odmowa zostawia tekst i powód, zapis zamyka', async () => {
    await open(front())
    await tap('bar-quick')
    expect(document.activeElement).toBe(field())
    await type('Mleko')
    // „Enter” right after the field came: no tap of a finger, so the short hold does not drop it.
    expect(q('phone-now-body')!.dataset.held).toBe('on')
    answer = () => ({ ok: false, why: 'Nie zapisano: folder zamknięty' })
    await enter()
    expect(isOpen()).toBe(true)
    expect(field().value).toBe('Mleko')
    expect(q('phone-now-failed')!.textContent).toContain('folder zamknięty')
    answer = () => ({ ok: true, why: null })
    await enter()
    expect(sent()).toEqual(['quickAdd Mleko', 'quickAdd Mleko'])
    expect(isOpen()).toBe(false)
    // Saved, it is gone from the field.
    await open(front())
    await tap('bar-quick')
    expect(field().value).toBe('')
  })

  it('wpisany tekst przeżywa zamknięcie arkusza (D847) – tło, „×”, Esc, inny ekran, „‹ Wstecz”; prośba zostaje prośbą, puste pole zaczyna jako zadanie', async () => {
    const away = [() => act(async () => q('phone-now')!.click()), () => tap('sheet-close'), async () => (await esc(), await esc()), () => act(async () => useUi.setState({ page: 'week' }))]
    await open(front())
    await tap('bar-quick')
    await type('Długi tekst')
    for (const [k, close] of away.entries()) {
      await close()
      expect(isOpen(), `${k}`).toBe(false)
      await open(front())
      await tap('bar-quick')
      expect(field().value, `${k}`).toBe('Długi tekst')
      // Not a request's: nothing but the text came back.
      expect(q('quick-people'), `${k}`).toBeNull()
    }
    await wait()
    await tap('bar-more-back')
    await wait()
    await tap('bar-request-queue')
    expect(field().value).toBe('Długi tekst')
    await tap('sheet-close')
    await open(front())
    await tap('bar-quick')
    await enter()
    expect(sent()).toEqual(['quickAsRequest', 'quickAdd Długi tekst'])
    widgetAction.mockClear()
    // An empty field left as a request's is a task's again.
    await open(front())
    await tap('bar-request-queue')
    await tap('sheet-close')
    await open(front())
    await tap('bar-quick')
    await type('Mleko')
    await enter()
    expect(sent()).toEqual(['quickAdd Mleko'])
  })

  it('T6806: drugi „Enter” w trakcie zapisu prośby niczego nie zostawia dla następnego zadania', async () => {
    let done: (r: WidgetActResult) => void = () => undefined
    answer = (action) => (action === 'quickAdd' ? new Promise((r) => (done = r)) : { ok: true, why: null })
    await open(front())
    await tap('bar-request-queue')
    await type('Umowa')
    await enter()
    await enter()
    expect(sent()).toEqual(['quickAsRequest', 'quickAdd Umowa'])
    await act(async () => done({ ok: true, why: null }))
    expect(isOpen()).toBe(false)
    await open(front())
    await tap('bar-quick')
    await type('Mleko')
    await enter()
    expect(sent().slice(2)).toEqual(['quickAdd Mleko'])
  })

  it('arkusz zamknięty w trakcie zapisu tytułu: zapisany znika z pola, odmówiony zostaje; wpisanego w międzyczasie nic nie zabiera', async () => {
    let done: (r: WidgetActResult) => void = () => undefined
    answer = () => new Promise((r) => (done = r))
    const left = async (typed: string, r: WidgetActResult, meanwhile?: string): Promise<string> => {
      await open(front())
      await tap('bar-quick')
      await type(typed)
      await enter()
      if (meanwhile != null) await type(meanwhile)
      await tap('sheet-close')
      await act(async () => done(r))
      return usePhoneChrome.getState().quickText
    }
    expect(await left('Mleko', { ok: true, why: null })).toBe('')
    expect(await left('Chleb', { ok: false, why: 'Nie zapisano: folder zamknięty' })).toBe('Chleb')
    expect(await left('Masło', { ok: true, why: null }, 'Masło i ser')).toBe('Masło i ser')
  })

  it('„Ocena puli” schowana w „Czego nie używasz?” (D1130): nie ma jej w arkuszu, a schowana w trakcie wraca z kroku do przycisków', async () => {
    await open(front({ noAssess: true }))
    expect(q('bar-group-assess')).toBeNull()
    expect(q('bar-more-actions')).not.toBeNull()
    await draw(front())
    await tap('bar-group-assess')
    expect(q('bar-assess-head-10')).not.toBeNull()
    await draw(front({ noAssess: true }))
    expect(q('bar-assess-head-10')).toBeNull()
    expect(q('bar-more-actions')).not.toBeNull()
  })

  it('„Ocena puli”: wybór puli w arkuszu, po nim zamknięty; „Koszt ▸”: ±1 zostawia arkusz, „Gotowe” zamyka', async () => {
    await open(front())
    await tap('bar-group-assess')
    await wait()
    await tap('bar-assess-head-10')
    expect(sent()).toEqual(['relative head|10'])
    expect(isOpen()).toBe(false)
    widgetAction.mockClear()
    const costs = { head: 1, emotions: 1, senses: 1, body: 1 }
    await open(front({ cost: { block: 'a', name: 'Pisanie', costs, base: costs, own: false } }))
    await wait()
    await tap('bar-group-cost')
    await wait()
    await tap('bar-cost-head-plus')
    await tap('bar-cost-head-plus')
    expect(sent()).toEqual(['cost a|head|+1', 'cost a|head|+1'])
    expect(isOpen()).toBe(true)
    await tap('bar-cost-done')
    expect(isOpen()).toBe(false)
  })

  it('warianty: panel w arkuszu, wybór zamyka; „‹ Wstecz” i zamknięcie arkusza składają go w silniku', async () => {
    const opened = front({ variants: { marker: true, open: [{ id: 'v1', label: 'Zamień miejscami' }, { id: 'keep', label: 'Zostaw' }], by: 'main' } })
    await open(front({ variants: { marker: true, open: null } }))
    await tap('bar-replan')
    expect(sent()).toEqual(['variants open'])
    expect(isOpen()).toBe(true)
    await draw(opened)
    expect(screen()).toBe('variants')
    await wait()
    await tap('bar-more-back')
    expect(sent()).toEqual(['variants open', 'variants close'])
    expect(isOpen()).toBe(true)
    widgetAction.mockClear()
    await tap('bar-variant-v1')
    expect(sent()).toEqual(['variants pick|v1'])
    expect(isOpen()).toBe(false)
    widgetAction.mockClear()
    await open(opened)
    await wait()
    await act(async () => q('sheet-close')!.click())
    expect(isOpen()).toBe(false)
    expect(sent()).toEqual(['variants close'])
  })

  it('arkusz zamknięty, zanim warianty przyszły: też je zamyka w silniku; odmowa „Plan się mieści” nie zostawia niczego do zamknięcia', async () => {
    let done: (r: WidgetActResult | null) => void = () => undefined
    answer = (a, arg) => (a === 'variants' && arg === 'open' ? new Promise((r) => (done = r)) : null)
    await open(front())
    await tap('bar-replan')
    await tap('sheet-close')
    expect(isOpen()).toBe(false)
    expect(sent()).toEqual(['variants open', 'variants close'])
    await act(async () => done(null))
    expect(sent()).toEqual(['variants open', 'variants close'])
    widgetAction.mockClear()
    // Answered, the view with them not here yet.
    await open(front())
    await tap('bar-replan')
    await act(async () => done(null))
    await tap('sheet-close')
    expect(sent()).toEqual(['variants open', 'variants close'])
    widgetAction.mockClear()
    await open(front())
    await tap('bar-replan')
    await act(async () => done({ ok: false, why: 'Plan się mieści – nie ma czego przestawiać.' }))
    expect(q('phone-now-failed')!.textContent).toContain('Plan się mieści')
    await tap('sheet-close')
    expect(sent()).toEqual(['variants open'])
  })

  it('„Kroki ▸” z wiersza pod linią otwiera arkusz na krokach; odhaczanie po kolei go nie zamyka, zapis – zamyka', async () => {
    const v = base({ lines: [ROUTINE], routines: [{ line: ROUTINE.id, block: 'p', name: 'Poranek', normal: [{ id: 's1', name: 'woda', min: 5 }, { id: 's2', name: 'okno', min: 0 }], worse: [] }] })
    await draw(v)
    await act(async () => host!.querySelector<HTMLElement>('[data-testid="bar-act-routine-steps"]')!.click())
    expect(screen()).toBe('routine')
    expect(sent()).toEqual([])
    await tap('bar-routine-step-s1')
    await tap('bar-routine-step-s2')
    expect(isOpen()).toBe(true)
    await tap('bar-routine-save')
    // Both steps added (`a` per step), in one write.
    expect(sent()).toEqual(['routine p|normal|aa'])
    expect(isOpen()).toBe(false)
  })

  it('kroki bloku: ptaszek po ptaszku w otwartym arkuszu; ostatni kończy blok – arkusz się zamyka', async () => {
    const steps = (n: number) => ({ block: 'a', step: { id: `s${n}`, title: `Krok ${n}`, n }, total: 2 })
    await open(front({ steps: steps(1) }))
    await tap('bar-step-tick')
    expect(isOpen()).toBe(true)
    await draw(front({ steps: steps(2) }))
    await tap('bar-step-tick')
    expect(sent()).toEqual(['step a|s1', 'step a|s2'])
    expect(isOpen()).toBe(true)
    // „Skończono: Pisanie · Cofnij” stands under the line.
    await draw(base({ lines: [l('stepsFinished:a', 'Skończono: Pisanie', [['undo', 'Cofnij']], { said: 1 })] }))
    expect(isOpen()).toBe(false)
  })
})

describe('blok zmienia się pod otwartym arkuszem', () => {
  it('treść się odświeża, a palec przez chwilę niczego nie trafia; potem przycisk mówi już o nowym bloku', async () => {
    await open(front())
    await draw(front({ block: { id: 'b', name: 'Nauka', className: 'praca', endsAt: END + 60 * MIN }, buttons: { ...ALL_BUTTONS, nextName: 'Obiad', finished: true } }))
    expect(q('phone-now-head')!.textContent).toContain('Nauka')
    expect(q('phone-now-body')!.dataset.held).toBe('on')
    expect(q('phone-now-body')!.className).toContain('pointer-events-none')
    await tap('bar-finished')
    expect(sent()).toEqual([])
    await wait(ROW_GUARD_MS - 1)
    await tap('bar-finished')
    expect(sent()).toEqual([])
    await wait(1)
    expect(q('phone-now-body')!.dataset.held).toBeUndefined()
    await tap('bar-finished')
    expect(sent()).toEqual(['finished b'])
  })

  it('blok skończył się sam: zostaje to, co jest teraz; czas bez zmiany bloku niczego nie wstrzymuje', async () => {
    await open(front())
    await act(async () => void vi.advanceTimersByTime(5_000))
    await draw(front())
    expect(q('phone-now-body')!.dataset.held).toBeUndefined()
    await draw(base({ buttons: { ...base().buttons, start: 'Start: Nauka', startBlock: 'b' } }))
    expect(q('bar-finished')).toBeNull()
    expect(q('bar-start')!.textContent).toBe('Start: Nauka')
    // The focus never falls out of the sheet with the button that went.
    expect(q('phone-now')!.contains(document.activeElement)).toBe(true)
  })

  it('krok o bloku, którego już nie ma, wraca do przycisków („Koszt”)', async () => {
    const costs = { head: 1, emotions: 1, senses: 1, body: 1 }
    await open(front({ cost: { block: 'a', name: 'Pisanie', costs, base: costs, own: false } }))
    await tap('bar-group-cost')
    expect(screen()).toBe('cost')
    await draw(front({ cost: { block: 'b', name: 'Nauka', costs, base: costs, own: false } }))
    expect(screen()).toBe('main')
  })
})

describe('arkusz jak inne', () => {
  it('okno dialogowe z nazwą, fokus w środku; „×”, tło i Esc zamykają, fokus wraca na linię', async () => {
    await draw(front())
    act(() => line().focus())
    for (const close of [() => act(async () => q('sheet-close')!.click()), () => act(async () => q('phone-now')!.click()), esc]) {
      await act(async () => line().click())
      const box = q('phone-now')!.querySelector<HTMLElement>('[role="dialog"]')!
      expect(box.getAttribute('aria-modal')).toBe('true')
      expect(box.getAttribute('aria-label')).toBe('Teraz: Pisanie')
      expect(box.contains(document.activeElement)).toBe(true)
      expect(line().getAttribute('aria-expanded')).toBe('true')
      await close()
      expect(isOpen()).toBe(false)
      expect(document.activeElement).toBe(line())
      expect(line().getAttribute('aria-expanded')).toBe('false')
    }
    expect(widgetAction).not.toHaveBeenCalled()
  })

  it('pociągnięcie uchwytu w dół zamyka; krótkie – nie', async () => {
    await open(front())
    const grip = q('sheet-grip')!
    grip.setPointerCapture = () => undefined
    const pointer = (type: string, y: number) =>
      act(async () => {
        const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 100, clientY: y, button: 0 })
        Object.defineProperties(e, { pointerId: { value: 3 }, pointerType: { value: 'touch' }, isPrimary: { value: true } })
        grip.dispatchEvent(e)
      })
    await pointer('pointerdown', 300)
    await pointer('pointermove', 310)
    await pointer('pointerup', 310)
    expect(isOpen()).toBe(true)
    await pointer('pointerdown', 300)
    await pointer('pointermove', 460)
    await pointer('pointerup', 460)
    expect(isOpen()).toBe(false)
  })

  it('drugie dotknięcie pary nie trafia w to, co weszło pod palec: miejsce dotknięcia zasłonięte na chwilę po otwarciu i po zamknięciu', async () => {
    await draw(front())
    const press = (el: Element, x: number, y: number) =>
      act(async () => {
        const e = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
        Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' } })
        el.dispatchEvent(e)
        ;(el as HTMLElement).click()
      })
    await press(line(), 120, 60)
    const shield = q('tap-shield')!
    expect([shield.style.left, shield.style.top, shield.style.width]).toEqual(['88px', '28px', '64px'])
    await wait()
    expect(q('tap-shield')).toBeNull()
    await press(q('bar-pause')!, 200, 500)
    expect(isOpen()).toBe(false)
    expect([q('tap-shield')!.style.left, q('tap-shield')!.style.top]).toEqual(['168px', '468px'])
    await wait()
    expect(q('tap-shield')).toBeNull()
  })

  it('zmiana ekranu albo dnia i widok, który znika, zamykają arkusz; sam nie wraca', async () => {
    for (const leave of [() => act(async () => useUi.setState({ page: 'week' })), () => act(async () => useUi.setState({ page: 'today', day: '2026-11-22' })), () => draw(null)]) {
      await draw(front())
      await act(async () => openNow())
      expect(isOpen()).toBe(true)
      await leave()
      expect(isOpen()).toBe(false)
      await draw(front())
      expect(isOpen()).toBe(false)
    }
  })

  it('dotknięte powiadomienie, które prowadzi na ekran już otwarty, też zamyka arkusz – pytanie, o którym mówi, stoi w wierszu na widoku', async () => {
    let go: (page: string) => void = () => undefined
    const own: Partial<RdApi> = { ...window.rd, onNavigate: (cb) => ((go = cb), () => undefined) }
    // The rest of the window never answers: its data is not this test's.
    ;(window as unknown as { rd: RdApi }).rd = new Proxy(own as RdApi, { get: (t, name) => (name in t ? t[name as keyof RdApi] : String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    useWidget.setState({ view: front({ lines: [l(`return:${DAY}:a:1`, 'Nauka – po powrocie:', [['ran', 'Trwał']])] }) })
    await act(async () => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(App))))
    await act(async () => line().click())
    expect(isOpen()).toBe(true)
    await act(async () => go('today'))
    expect(useUi.getState().page).toBe('today')
    expect(isOpen()).toBe(false)
    expect(host.querySelector('[data-testid="bar-phone-row"]')!.textContent).toContain('po powrocie')
  })

  it('wyjątek rysowania arkusza zamyka tylko arkusz – linia paska zostaje, komunikat mówi, co się stało', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await draw(front({ autos: null as never }))
    await act(async () => openNow())
    expect(isOpen()).toBe(false)
    expect(host!.querySelector('[data-testid="bar-phone-line"]')).not.toBeNull()
    expect(useUi.getState().toasts.map((t) => t.text).join()).toContain('Arkusz „Teraz” zamknięty')
  })
})
