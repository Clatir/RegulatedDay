// @vitest-environment jsdom
/**
 * Nothing of the full bar is lost on the phone (D1127): in every state the clicks that can be sent from the full bar with everything unfolded can be sent from the phone too – from the line,
 * the row under it or the sheet „Teraz”. Each button of both is really clicked (what it opens too), so a button added to the bar alone fails here.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { WindowHead } from '@renderer/app/App'
import { installEscape } from '@renderer/lib/escape'
import { closeNow, openNow, usePhoneChrome } from '@renderer/store/phoneChrome'
import { useUi } from '@renderer/store/ui'
import { Bar, ROW_GUARD_MS } from '@renderer/widget/Bar'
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
const ROUTINE = l(`routine:${DAY}:p`, 'Poranek: 1 z 3', [['all', '✓ Wszystkie'], ['steps', 'Kroki ▸'], ['worse', 'Gorszy dzień']])
const TASK = l(`task:${DAY}:b`, 'Zadanie zrobione: Raport?', [['done', 'Tak'], ['back', 'Wraca na listę']])
const GAP = l(`gap:${DAY}:e1`, 'Luka 20 min', [['close', 'Przesuń resztę wcześniej'], ['leave', 'Zostaw']])
const RETURN = l(`return:${DAY}:a:1`, 'Nauka – po powrocie:', [['endedAt', 'Skończył się o …'], ['ran', 'Trwał']], { at: END - 30 * MIN })
const MOVED = l('moved:push', 'Przesunięto 2 bloki', [['undo', 'Cofnij']])
const QUESTION = l(`next:${DAY}:a:1`, 'Dalej?', [['next', 'Dalej: Nauka'], ['extend', 'Przedłuż +15'], ['workEnd', 'Koniec pracy']], { dot: true, at: END })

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
const costs = { head: 1, emotions: 1, senses: 1, body: 1 }
const front = (over: Partial<WidgetView> = {}): WidgetView =>
  base({
    block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: END, startsAt: END - 60 * MIN, lengthMs: 60 * MIN },
    buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true },
    background: [
      { id: 'c', name: 'Muzyka', endsAt: END + 90 * MIN, group: true },
      { id: 's', name: 'Sesja NY', endsAt: END + 120 * MIN }
    ],
    steps: { block: 'a', step: { id: 's1', title: 'Szkic', n: 1 }, total: 4 },
    cost: { block: 'a', name: 'Pisanie', costs, base: costs, own: true },
    autos: { groups: [{ id: 'plan', text: 'bloki stałe według planu: 1', items: [{ id: 'e1', text: 'Obiad', undo: true }] }], items: [{ id: 'e2', text: 'Pauza: Pisanie', undo: true }] },
    wokeNow: 'Pobudka 08:10',
    variants: { marker: true, open: null },
    routines: [{ line: ROUTINE.id, block: 'p', name: 'Poranek', normal: [{ id: 'r1', name: 'woda', min: 5 }], worse: [{ id: 'r1', name: 'woda', min: 5 }] }],
    ...over
  })
const quiet = { ...ALL_BUTTONS, nextName: 'Nauka', finished: false, pause: false }
const running = { id: 'r1', day: DAY, mode: 'now' as const, person: 'Osoba A', from: END - 40 * MIN, estimateMin: null }

const STATES: Record<string, WidgetView> = {
  'blok trwa': front({ lines: [GAP, RETURN, ROUTINE, TASK, MOVED] }),
  'blok trwa – „Dalej?”': front({ question: QUESTION, lines: [GAP, ROUTINE] }),
  'blok trwa – kropla i „mniej pytań”': front({ drop: true, fewer: true, lines: [TASK] }),
  'pauza (linia „Wznów · Zaparkuj”)': base({ paused: { block: 'a', name: 'Pisanie', since: END - 40 * MIN, resumes: true }, buttons: { ...base().buttons, start: 'Wznów: Pisanie', startBlock: 'a' }, lines: [l('paused:a', 'Pisanie', [['start', 'Wznów'], ['park', 'Zaparkuj']]), TASK] }),
  'pauza bez swojej linii': base({ paused: { block: 'a', name: 'Pisanie', since: null, resumes: true }, buttons: { ...base().buttons, start: 'Wznów: Pisanie', startBlock: 'a' } }),
  'bez bloku': base({ buttons: { ...base().buttons, start: 'Start: Nauka', startBlock: 'b', workEnd: true }, lines: [GAP] }),
  'przed pierwszym blokiem': base({
    buttons: { ...base().buttons, start: 'Start: Nauka', startBlock: 'b' },
    wokeNow: 'Pobudka 08:10',
    lines: [ROUTINE, l(`remind:${DAY}:checkin`, 'Jak się czujesz?', [['usual', 'jak zwykle'], ['questions', 'pytania ▸']]), l(`remind:${DAY}:morning`, 'Plan poranny czeka', [['approve', 'Zatwierdź'], ['open', 'Otwórz']])],
    routines: front().routines
  }),
  'trwa prośba, blok przerwany': base({ requests: { people: base().requests.people, running, interrupted: 'Pisanie czeka' } }),
  'trwa prośba obok bloku': front({ requests: { people: base().requests.people, running, interrupted: null } }),
  'sesja, zajęcia (cicho)': front({ quiet: true, session: true, buttons: quiet, lines: [ROUTINE, TASK, GAP] }),
  'koszt czeka': front({ pending: { button: 'extend', text: 'Koszt: −12 G', left: 10_000, steps: true } }),
  'koszt „Dalej” czeka': front({ pending: { button: 'next', text: 'Koszt: −12 G', left: 10_000 } }),
  'warianty otwarte': front({ variants: { marker: true, open: [{ id: 'v1', label: 'Zamień' }, { id: 'keep', label: 'Zostaw' }], by: 'main' } }),
  '„Odcinam się”': base({ hidden: true, stateLine: 'Odcinam się od 11:00', ritual: true, requests: { people: base().requests.people, running, interrupted: null }, lines: [l('clickUndo:request:b1', 'Dodano prośbę: Osoba A – raport', [['undo', 'Cofnij']])] }),
  '„Odcinam się” – po dotknięciu „Koniec”': base({ hidden: true, stateLine: 'Odcinam się od 11:00', lines: [l('clickUndo:answer:1', 'Skończono: prośba (Osoba A)', [['undo', 'Cofnij']], { said: 1 })] }),
  'dzień po pracy – rytuał': base({ ritual: true, lines: [l(`dayFelt:${DAY}`, 'Jak minął dzień?', [['usual', 'jak zwykle'], ['heavier', 'ciężej']])] }),
  'dzień zamknięty': base({ lines: [l(`dayClosed:${DAY}`, 'Dzień zamknięty', [['undo', 'Cofnij']]), l(`dayCases:${DAY}`, '2 sprawy bez terminu', [['casesTomorrow', 'Wszystkie jutro'], ['cases', 'Pokaż ▸']])] }),
  'cisza nocna': front({ night: true, buttons: { ...quiet, cutOff: false }, lines: [TASK], wokeNow: undefined }),
  'brak folderu': noFolderView()
}

let root: Root | null = null
let host: HTMLElement | null = null
let calls: string[] = []

/** The full bar names no block („Pauza” – the one shown, D621), the sheet names the one it shows; the minutes of „Przedłuż” – 15 both. */
const NAMED = new Set(['finished', 'next', 'pause', 'park', 'start', 'requestEnd'])
const word = (action: string, arg?: string | null): string => (NAMED.has(action) ? action : action === 'extend' ? `extend ${arg ? arg.split('|')[0] : 15}` : `${action} ${arg ?? ''}`)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(END - 30 * MIN))
  const api: Partial<RdApi> = {
    widgetAction: vi.fn<RdApi['widgetAction']>((action, arg) => {
      calls.push(word(action, arg))
      return Promise.resolve({ ok: true, why: null })
    }),
    showMain: vi.fn(),
    seen: vi.fn(),
    barAction: vi.fn(() => Promise.resolve()),
    barLayout: vi.fn(),
    panelTouch: () => undefined,
    quickToday: () => Promise.resolve({ today: DAY, nowMin: null })
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  useUi.setState({ page: 'today', day: null, pick: null, from: null })
  usePhoneChrome.setState({ now: null, hidden: false })
})
afterEach(async () => {
  await unmount()
  vi.useRealTimers()
  delete (window as unknown as { rd?: unknown }).rd
})
async function unmount(): Promise<void> {
  act(() => root?.unmount())
  // What closes with its window („warianty” of a sheet) is no click.
  await act(async () => undefined)
  host?.remove()
  root = host = null
}

type Place = 'bar' | 'line' | 'sheet'
async function mount(place: Place, view: WidgetView): Promise<void> {
  await unmount()
  usePhoneChrome.setState({ now: null, hidden: false })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(place === 'bar' ? createElement(Bar, { view, mode: 'main' }) : createElement(WindowHead, { compact: true, view })))
  if (place === 'sheet') act(() => openNow())
}
const where = (place: Place): Element => (place === 'sheet' ? (document.querySelector('[data-testid="phone-now"]') ?? document.createElement('i')) : host!)
/** The buttons on view, each by its test id (or its words). `bar-phone-*` that opens the sheet is the way there, not a button of the line. */
const buttons = (place: Place): HTMLButtonElement[] => [...where(place).querySelectorAll('button')].filter((b) => !b.disabled && b.dataset.testid !== 'bar-phone-open' && b.dataset.testid !== 'sheet-close' && b.dataset.testid !== 'sheet-grip')
const keyOf = (b: HTMLButtonElement): string => b.dataset.testid ?? b.textContent ?? ''
const byKey = (place: Place, key: string): HTMLButtonElement | undefined => buttons(place).find((b) => keyOf(b) === key)

/** Everything that can be sent from there: every button clicked once, and – what it opened – its buttons too, to three clicks. */
async function sendable(place: Place, view: WidgetView): Promise<Set<string>> {
  const out = new Set<string>()
  const known = new Set<string>()
  const now = () => buttons(place).map(keyOf).join(' ')
  await mount(place, view)
  const first = now()
  let paths: string[][] = [[]]
  while (paths.length > 0) {
    const next: string[][] = []
    for (const path of paths) {
      // Back at the start: the sheet a click closed opened again; drawn anew only when that click left something else on view.
      if (place === 'sheet') act(() => openNow())
      if (now() !== first) await mount(place, view)
      const press = async (key: string): Promise<boolean> => {
        const b = byKey(place, key)
        if (!b) return false
        calls = []
        await act(async () => b.click())
        // What came under the finger takes no tap for a moment.
        await act(async () => void vi.advanceTimersByTime(ROW_GUARD_MS))
        return true
      }
      let ok = true
      for (const key of path) ok = ok && (await press(key))
      if (!ok) continue
      if (path.length > 0) for (const c of calls) out.add(c)
      if (path.length < 3)
        for (const key of buttons(place).map(keyOf))
          if (!known.has(key)) {
            known.add(key)
            next.push([...path, key])
          }
    }
    paths = next
  }
  await unmount()
  return out
}

describe('arkusz „Teraz” ma wszystko, co pełny pasek (D1127, D1042)', () => {
  for (const [name, view] of Object.entries(STATES))
    it(`${name}: każde kliknięcie pełnego paska da się wysłać z telefonu`, async () => {
      const bar = await sendable('bar', view)
      const phone = new Set([...(await sendable('line', view)), ...(await sendable('sheet', view))])
      closeNow()
      // A step stands in the sheet alone (a cost waiting for „Potwierdź”, the variants): its own buttons first, the rest after „Anuluj” / „‹ Wstecz”.
      const ofStep = view.pending ? /^(confirm|cancelPending|extendStep)/ : view.variants.open ? /^variants/ : /^/
      expect([...bar].filter((c) => ofStep.test(c) && !phone.has(c))).toEqual([])
      if (view.day != null) expect(bar.size).toBeGreaterThan(1)
    }, 60_000)

  // D1130: the other way round too – what the bar has put away the phone does not have.
  it('„Ocena puli” schowana w „Czego nie używasz?”: nie da się jej wysłać ani z paska, ani z telefonu', async () => {
    const view: WidgetView = { ...Object.values(STATES)[0]!, noAssess: true }
    const all = [...(await sendable('bar', view)), ...(await sendable('sheet', view))]
    closeNow()
    expect(all.length).toBeGreaterThan(2)
    expect(all.filter((c) => c.startsWith('relative'))).toEqual([])
  }, 60_000)
})
