// @vitest-environment jsdom
/**
 * The one row under the phone's folded bar (D1126): one question at a time in the bar's own order (what stands for hours last, T6450) with the bar's answers, the result of a click with its „Cofnij” in
 * the same place, nothing while the line itself asks; a routine's „Kroki ▸” opens the sheet „Teraz” on its steps (D1127); the finger is held off for a moment when the row comes or goes.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, ROW_GUARD_MS } from '@renderer/widget/Bar'
import { phoneDot, phoneMain, phoneQuestions, phoneRow } from '@renderer/widget/phoneLine'
import { ALL_BUTTONS, answeredText, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

const DAY = '2026-11-21'
const l = (id: string, more: Partial<BarLine> = {}): BarLine => ({ id, text: `Pytanie ${id}?`, actions: [{ id: 'yes', label: 'Tak' }], dot: false, ...more })
const FELT = l(`felt:${DAY}:a`, {
  text: 'Jak poszło: Spotkanie?',
  actions: [
    { id: 'lighter', label: 'lżej' },
    { id: 'usual', label: 'jak zwykle', chosen: 'default', aria: 'jak zwykle (domyślnie)' },
    { id: 'heavier', label: 'ciężej' },
    { id: 'skip', label: '×', aria: 'Pomiń' }
  ]
})
const ROUTINE = l(`routine:${DAY}:p`, { text: 'Poranek: 1 z 3', actions: [{ id: 'all', label: '✓ Wszystkie' }, { id: 'steps', label: 'Kroki ▸' }] })
const said = (id: string, at: number, text = id): BarLine => l(id, { text, said: at, actions: [{ id: 'undo', label: 'Cofnij' }] })
const NEXT: BarLine = l(`next:${DAY}:a`, { text: 'Dalej?', actions: [{ id: 'next', label: 'Dalej', accent: true }, { id: 'extend', label: '+15' }, { id: 'workEnd', label: 'Koniec pracy' }], dot: true })
const PLAN: BarLine = l(`remind:${DAY}:morning`, { text: 'Plan poranny czeka', detail: 'Zapisze: check-in jak zwykle, wczoraj jak zapisano, granica 17:45.', actions: [{ id: 'approve', label: 'Zatwierdź', accent: true }, { id: 'open', label: 'Otwórz' }, { id: 'notToday', label: 'nie dziś' }] })
const BLOCK: WidgetView['block'] = { id: 'a', name: 'Obiad', className: 'Regeneracja', endsAt: 0 }
const view = (lines: BarLine[], over: Partial<WidgetView> = {}): WidgetView => ({ ...noFolderView(), day: DAY, lines, block: null, buttons: { ...ALL_BUTTONS, next: false, pause: false, extend: false, workEnd: false, finished: false }, requests: { people: [], running: null, interrupted: null }, ...over })
const running = (lines: BarLine[], over: Partial<WidgetView> = {}): WidgetView => view(lines, { block: BLOCK, buttons: { ...ALL_BUTTONS, finished: true }, ...over })
const ids = (row: ReturnType<typeof phoneRow>) => row && [row.kind, ...row.lines.map((x) => x.id)]

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>
let seen: ReturnType<typeof vi.fn<RdApi['seen']>>
let open: ReturnType<typeof vi.fn<(steps?: string) => void>>
beforeEach(() => {
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  seen = vi.fn<RdApi['seen']>()
  const api: Partial<RdApi> = { widgetAction, seen, showMain: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barLayout: vi.fn(), barDrag: () => undefined, onBarDragOver: () => () => undefined, panelTouch: () => undefined, quickToday: () => Promise.resolve({ today: DAY, nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  open = vi.fn<(steps?: string) => void>()
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  delete (window as unknown as { rd?: unknown }).rd
  vi.useRealTimers()
  vi.restoreAllMocks()
})
/** `full` – the computer's bar of the same view (the phone's line has none of it). */
async function render(v: WidgetView, full = false) {
  if (!host) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(createElement(Bar, { view: v, mode: 'main', ...(full ? {} : { fold: { opened: false, open } }) })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const tap = (id: string) => act(async () => q(id)!.click())
const sent = () => widgetAction.mock.calls.map((c) => c.slice(0, 2))

describe('co stoi w wierszu (phoneRow)', () => {
  it('jedno pytanie naraz, w kolejności paska; na końcu to, co stoi godzinami i nie ma „×”: rutyna, „Zadanie zrobione?”, samo „Jak minął dzień?” (T6450)', () => {
    // As the bar has them (`engineView`, `gapView`, `dayFeltView`, `linesLast`).
    const long = [ROUTINE, l(`task:${DAY}:a`)]
    const first = ['wait:ses', `next2:${DAY}:b:1`, `workEnd:${DAY}:-:1020`, `return:${DAY}:a:1`, `request:${DAY}:r`, `break:${DAY}:95`, `solitude:${DAY}:80`, `reserve:${DAY}:cialo:600`, 'anchor:c'].map((id) => l(id))
    const gap = l(`gap:${DAY}:e1`)
    const evening = l(`dayPlan:${DAY}`)
    const checkin = l(`remind:${DAY}:checkin`)
    const lines = [...first, ...long, gap, FELT, evening, checkin]
    const order = [...first, gap, FELT, evening, checkin, ...long]
    expect(phoneQuestions(view(lines)).map((x) => x.id)).toEqual(order.map((x) => x.id))
    order.forEach((x, i) => expect(ids(phoneRow(running(lines.filter((y) => order.indexOf(y) >= i)), null))).toEqual(['question', x.id]))
    const alone = l(`dayFelt:${DAY}`)
    expect(phoneQuestions(view([...long, FELT, alone]))).toEqual([FELT, ...long, alone])
    // „Dalej?” (its fixed place at the start) before the lines, while the line's button says „Skończyłem”.
    expect(ids(phoneRow(running(lines, { question: NEXT }), null))).toEqual(['question', NEXT.id])
  })

  it('D1115: „Nachodzi na „X” · Przesuń resztę o N min” stoi w wierszu po pytaniach, które mijają, a przed rutyną; stuknięcie wysyła minuty z przycisku; potem wynik z „Cofnij”', async () => {
    const overlap = l('overlap:b', { text: 'Nachodzi na „Obiad”', actions: [{ id: 'shift', label: 'Przesuń resztę o 15 min', value: 15 }] })
    expect(phoneQuestions(view([overlap, ROUTINE, FELT])).map((x) => x.id)).toEqual([FELT.id, 'overlap:b', ROUTINE.id])
    expect(ids(phoneRow(running([overlap], { question: NEXT }), null))).toEqual(['question', NEXT.id])
    // In a quiet mode it stays, as the engine's own questions do.
    expect(ids(phoneRow(running([overlap], { quiet: true }), null))).toEqual(['question', 'overlap:b'])
    vi.useFakeTimers()
    await render(running([overlap]))
    await act(async () => vi.advanceTimersByTime(ROW_GUARD_MS + 1))
    expect(q('bar-line-overlap:b')!.textContent).toBe('Nachodzi na „Obiad”Przesuń resztę o 15 min')
    await tap('bar-act-overlap-shift')
    expect(sent()).toEqual([['line', 'overlap:b|shift|15']])
    const done = said(`restLate:${DAY}`, 9_000, 'Przesunięto 3 bloki')
    expect(ids(phoneRow(running([overlap, done]), null))).toEqual(['result', `restLate:${DAY}`])
  })

  it('o co pyta sama linia, o to wiersz nie pyta: „Dalej?” bez bloku z przodu, check-in, koszt do potwierdzenia', () => {
    expect(phoneRow(view([FELT], { question: NEXT }), null)).toBeNull()
    const checkin = l(`remind:${DAY}:checkin`, { text: 'Jak się czujesz?', actions: [{ id: 'usual', label: 'jak zwykle' }, { id: 'form', label: 'pytania ▸' }] })
    expect(phoneRow(view([checkin]), null)).toBeNull()
    // A routine to tick off or a task never takes the line's „jak zwykle” (D1069) – they ask after it; a block waiting for „Zacznij” goes first.
    expect(phoneMain(view([ROUTINE, l(`task:${DAY}:a`), checkin]), null)).toMatchObject({ id: 'checkin:usual', text: 'Jak się czujesz?' })
    expect(phoneRow(view([ROUTINE, l(`task:${DAY}:a`), checkin]), null)).toBeNull()
    expect(phoneMain(view([l('wait:ses'), checkin]), null)).toBeNull()
    expect(ids(phoneRow(view([l('wait:ses'), checkin]), null))).toEqual(['question', 'wait:ses'])
    // With a block in front the line's button is „Skończyłem” – the row asks it in its turn.
    expect(ids(phoneRow(running([FELT, checkin]), null))).toEqual(['question', FELT.id])
    expect(ids(phoneRow(running([checkin]), null))).toEqual(['question', checkin.id])
    expect(phoneRow(running([FELT]), { button: 'start', text: 'koszt −31', left: 5_000 })).toBeNull()
  })

  it('„Plan poranny czeka” z „Zatwierdź” (D1109) stoi pod linią, która pyta o check-in – kliknięcie zapisuje oba; bez „Zatwierdź” zostaje w arkuszu „Teraz”', () => {
    const checkin = l(`remind:${DAY}:checkin`, { text: 'Jak się czujesz?', actions: [{ id: 'usual', label: 'jak zwykle' }, { id: 'questions', label: 'pytania ▸' }] })
    expect(phoneMain(view([checkin, PLAN]), null)).toMatchObject({ id: 'checkin:usual' })
    expect(ids(phoneRow(view([checkin, PLAN]), null))).toEqual(['question', PLAN.id])
    // A question that stands for hours never comes before it, one of the day does.
    expect(ids(phoneRow(view([ROUTINE, PLAN]), null))).toEqual(['question', PLAN.id])
    expect(ids(phoneRow(running([FELT, PLAN]), null))).toEqual(['question', FELT.id])
    expect(ids(phoneRow(running([checkin, PLAN]), null))).toEqual(['question', checkin.id])
    // While „Dalej?” or a cost waits for the line's button, nothing more is asked.
    expect(phoneRow(view([PLAN], { question: NEXT }), null)).toBeNull()
    expect(phoneRow(running([PLAN]), { button: 'start', text: 'koszt −31', left: 5_000 })).toBeNull()
    const writing = { ...PLAN, actions: [{ id: 'writing', label: 'Zapisuję…' }] }
    expect(ids(phoneRow(running([writing]), null))).toEqual(['question', PLAN.id])
    expect(phoneRow(running([{ ...PLAN, actions: PLAN.actions.slice(1) }]), null)).toBeNull()
    const done = said(`morningDone:${DAY}`, 7_000, 'Zapisano 5 odpowiedzi')
    expect(ids(phoneRow(view([checkin, done]), null))).toEqual(['result', done.id])
  })

  it('linie, które tylko mówią, i te o komputerach zostają w arkuszu „Teraz”', () => {
    for (const id of ['restart:a', 'paused:a', 'autoStart:a', 'overrun:a', 'fixedLeft:a', 'notExtended:a', 'hardEnd:a', 'moved:push', 'quick:1', 'deskChain:a', 'sync:onedrive', `remind:${DAY}:morning`, 'regenPlan:a'])
      expect(phoneRow(running([l(id)]), null), id).toBeNull()
    expect(phoneRow(running([{ ...FELT, actions: [] }]), null)).toBeNull()
  })

  it('wynik przed pytaniami i tylko najnowszy; po zamknięciu dnia obie jego linie; bez „said” linia pełnego paska wierszem nie jest', () => {
    const [older, newer] = [said('clickUndo:finished:1', 1_000), said(`feltSaid:${DAY}:a`, 4_000)]
    expect(ids(phoneRow(running([older, FELT, newer]), null))).toEqual(['result', newer.id])
    const closed = [said(`dayClosed:${DAY}`, 5_000), said(`dayCases:${DAY}`, 5_000)]
    expect(ids(phoneRow(view([older, ...closed]), null))).toEqual(['result', `dayClosed:${DAY}`, `dayCases:${DAY}`])
    const push = said('moved:push', 6_000)
    expect(ids(phoneRow(running([push]), null))).toEqual(['result', 'moved:push'])
    const { said: _at, ...after } = push
    expect(phoneRow(running([after]), null)).toBeNull()
  })

  it('tryb cichy: rutyna, „Zadanie zrobione?” i „Jak poszło?” czekają w „⋯”; pytanie silnika zostaje', () => {
    expect(phoneRow(running([ROUTINE, l(`task:${DAY}:a`), FELT], { quiet: true }), null)).toBeNull()
    expect(ids(phoneRow(running([ROUTINE, l(`workEnd:${DAY}:-:1020`)], { quiet: true }), null))).toEqual(['question', `workEnd:${DAY}:-:1020`])
    expect(phoneRow(running([FELT], { hidden: true }), null)).toBeNull()
  })

  it('„Odcinam się”: o nic nie pyta, a prośba dodana właśnie z pola ma swój wiersz z „Cofnij” (D1122)', () => {
    const added = said('clickUndo:request:b1', 1_000)
    expect(ids(phoneRow(running([added, FELT], { hidden: true }), null))).toEqual(['result', added.id])
    expect(phoneRow(running([FELT], { hidden: true }), null)).toBeNull()
  })

  it('kropka linii mówi tylko o tym, czego nie widać: pytanie stojące w wierszu jej nie zapala', () => {
    const asks = l(`workEnd:${DAY}:-:1020`, { dot: true })
    const one = running([asks], { dot: true })
    expect(phoneDot(one, phoneRow(one, null))).toBe(false)
    const two = running([asks, l(`return:${DAY}:a:1`, { dot: true })], { dot: true })
    expect(phoneDot(two, phoneRow(two, null))).toBe(true)
    expect(phoneDot(one, null)).toBe(true)
  })
})

describe('plan poranny w wierszu i w pasku (D1109)', () => {
  it('wiersz mówi, co zapisze „Zatwierdź”; kliknięcie idzie do paska', async () => {
    await render(view([PLAN]))
    expect(q('bar-phone-row')!.textContent).toBe('Plan poranny czekaZapisze: check-in jak zwykle, wczoraj jak zapisano, granica 17:45.ZatwierdźOtwórznie dziś')
    await tap('bar-act-remind-approve')
    expect(sent()).toEqual([['line', `${PLAN.id}|approve`]])
  })

  it('pełny pasek ma tę samą listę pod linią, bez podpowiedzi (D229: byłaby osobnym oknem)', async () => {
    await render(view([PLAN]), true)
    expect(q('bar-detail-remind')!.textContent).toBe(PLAN.detail)
    expect(q('bar-detail-remind')!.hasAttribute('title')).toBe(false)
  })
})

describe('słowa wyniku (answeredText)', () => {
  it('pytanie do „?” i odpowiedź słowami przycisku; bez „?” – po dwukropku; godzina wybrana w linii w miejscu „…”', () => {
    const w = (text: string, ...labels: string[]) => ({ text, actions: labels.map((label, i) => ({ id: String(i), label })) })
    expect(answeredText(w('Przerwa? 95 min pracy', 'Przerwa', 'Kontynuuję'), '1')).toBe('Przerwa? Kontynuuję')
    expect(answeredText(w('Luka 20 min', 'Przesuń resztę wcześniej', 'Zostaw'), '1')).toBe('Luka 20 min: Zostaw')
    expect(answeredText(w('Nauka – po powrocie:', 'Skończył się o …'), '0', '11:05')).toBe('Nauka – po powrocie: Skończył się o 11:05')
    expect(answeredText(w('Nauka – po powrocie:', 'Skończył się o 10:50'), '0', '11:05')).toBe('Nauka – po powrocie: Skończył się o 11:05')
  })
})

describe('wiersz na ekranie', () => {
  it('„Jak poszło?”: słowa z „×” w osobnym rzędzie, trzy odpowiedzi równej szerokości pod nimi; dotknięcie wysyła to co pasek i nie otwiera arkusza', async () => {
    await render(running([FELT, ROUTINE]))
    expect(host!.querySelectorAll('[data-testid^="bar-line-"]')).toHaveLength(1)
    expect(q('bar-phone-row')!.dataset.kind).toBe('question')
    const row = q(`bar-line-${FELT.id}`)!
    expect(row.firstElementChild!.textContent).toBe('Jak poszło: Spotkanie?')
    const answers = [...row.querySelectorAll('[data-row="answers"] > button')]
    expect(answers.map((b) => b.textContent)).toEqual(['lżej', 'jak zwykle', 'ciężej'])
    expect(new Set(answers.map((b) => /flex-\[[^\]]+\]/.exec(b.className)?.[0]))).toEqual(new Set(['flex-[1_1_4.75rem]']))
    expect(q('bar-act-felt-usual')!.dataset.chosen).toBe('default')
    expect(q('bar-act-felt-skip')!.getAttribute('aria-label')).toBe('Pomiń')
    await tap('bar-act-felt-heavier')
    expect(sent()).toEqual([['line', `${FELT.id}|heavier`]])
    expect(open).not.toHaveBeenCalled()
  })

  it('wynik: słowa i „Cofnij” w tym samym miejscu; potem wiersza nie ma', async () => {
    await render(running([said('clickUndo:answer:3', 1, 'Spotkanie: jak zwykle')]))
    expect(q('bar-phone-row')!.dataset.kind).toBe('result')
    expect(q('bar-phone-row')!.textContent).toBe('Spotkanie: jak zwykleCofnij')
    await tap('bar-act-clickUndo-undo')
    expect(sent()).toEqual([['line', 'clickUndo:answer:3|undo']])
    await render(running([]))
    expect(q('bar-phone-row')).toBeNull()
  })

  it('pytanie na widoku liczy się za zobaczone – tylko to jedno, także „Dalej?”', async () => {
    const [first, second] = [l(`workEnd:${DAY}:-:1020`), l(`return:${DAY}:a:1`)]
    await render(running([first, second]))
    expect(seen.mock.calls.flatMap((c) => c[0])).toEqual([first.id])
    seen.mockClear()
    await render(running([first, second], { question: NEXT }))
    expect(new Set(seen.mock.calls.flatMap((c) => c[0]))).toEqual(new Set([NEXT.id]))
  })

  it('rutyna: „✓ Wszystkie” z wiersza, „Kroki ▸” otwiera arkusz „Teraz” na jej krokach – linia i wiersz stoją dalej (D1127)', async () => {
    const v = running([ROUTINE], { routines: [{ line: ROUTINE.id, block: 'p', name: 'Poranek', normal: [{ id: 's1', name: 'woda', min: 5 }], worse: [] }] })
    await render(v)
    await tap('bar-act-routine-all')
    expect(sent()).toEqual([['line', `${ROUTINE.id}|all`]])
    await tap('bar-act-routine-steps')
    expect(open).toHaveBeenLastCalledWith(ROUTINE.id)
    expect(widgetAction).toHaveBeenCalledTimes(1)
    expect(q('bar-routine-steps')).toBeNull()
    expect(q('bar-phone-row')!.textContent).toContain('Poranek: 1 z 3')
  })

  it('gdy wiersz się pojawia, zmienia albo znika, palec przez chwilę niczego nie trafia; pierwsze narysowanie i nowa treść tego samego wiersza – bez tego', async () => {
    vi.useFakeTimers()
    const held = () => document.documentElement.dataset.rowFresh === 'on'
    const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms))
    await render(running([FELT]))
    expect(held()).toBe(false)
    await render(running([{ ...FELT, text: 'Jak poszło: Obiad?' }]))
    expect(held()).toBe(false)
    await render(running([]))
    expect(held()).toBe(true)
    await wait(ROW_GUARD_MS - 1)
    expect(held()).toBe(true)
    await wait(1)
    expect(held()).toBe(false)
    await render(running([said('clickUndo:answer:3', 1)]))
    expect(held()).toBe(true)
    // The full bar (the computer's) holds nothing.
    await render(running([said('clickUndo:answer:3', 1)]), true)
    expect(held()).toBe(false)
  })
})
