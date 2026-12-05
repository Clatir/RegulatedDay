// @vitest-environment jsdom
/**
 * Ocena z biegu w panelu bloku „Dziś” (D911, T5064): a block that ran and ended has „Jak poszło? lżej · jak zwykle · ciężej” – switches with
 * `aria-pressed`, „z paska HH:MM” beside a rating given in the bar; a click writes `block.felt` `src: 'panel'` through `logEvents`, a click of the one
 * chosen takes it off (`feel: null`). Not for a block running, parked or under a minute, a frozen day, the energy module off. The phone – the same row in
 * the sheet of the block (`phone-block-panel`): its switches plain buttons (`btn`, the touch area of D898 – no `data-dense`, not `w-full`), `gap-2`.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { PlanBlock } from '@shared/model/plan'
import { CompactContext } from '@renderer/components/compact'
import { BlockFelt, blockFeltOf, feltAfterClick } from '@renderer/features/today/blockFelt'
import { CompactPanel } from '@renderer/features/today/TodayPage'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { block, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-30'
const plan: PlanBlock[] = [{ ...block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), origin: 'user' }, { ...block({ id: 'b', cat: 'inne', at: '10:00', min: 60 }), origin: 'user' }]

/** A close of the day (`ritual.close`): how, with the default's marker (`felt`), undone. */
interface Close {
  how: 'ritual' | 'asWritten' | 'free'
  felt?: true
  undone?: true
}

/** `a` ran 08:00–08:40 and ended; `b` runs from 10:00 (or was parked at 10:30). */
function model(now: string, o: { energy?: boolean; felt?: { feel: string | null; src: string; at: string }; parked?: boolean; frozen?: boolean; day?: string | null; byDefault?: boolean; legacy?: string; close?: Close } = {}): DayModel {
  const s = new Scenario({ date: DATE, plan, wake: '06:30' }).observe('06:30', null)
  s.ran('a', '08:00', '08:40').start('b', '10:00')
  if (o.parked) s.raw({ k: 'block.end', block: 'b', at: s.at('10:30'), done: false, rule: 'park' }, '10:30')
  if (o.felt) s.raw({ k: 'block.felt', at: s.at(o.felt.at), ids: ['a'], feel: o.felt.feel, src: o.felt.src }, o.felt.at)
  if (o.legacy) s.raw({ k: 'cost.felt', dom: 'energy', at: s.at('09:00'), category: 'inne', feel: o.legacy }, '09:00')
  if (o.day !== undefined) s.raw({ k: 'day.felt', dom: 'energy', at: s.at('09:01'), feel: o.day, ...(o.byDefault ? { byDefault: true } : {}) }, '09:01')
  // „Zamknij dzień” at 21:00 (T5160: `felt` – the marker of a close of the ritual with the energy module on); `undone` – its „Cofnij” at 21:10.
  if (o.close) {
    s.raw({ k: 'ritual.close', at: s.at('21:00'), how: o.close.how, ...(o.close.felt ? { felt: true } : {}) }, '21:00')
    if (o.close.undone) s.raw({ k: 'undo', at: s.at('21:10'), target: s.events.at(-1)!.id, reason: 'close' }, '21:10')
  }
  // Frozen the next morning – a day gone by.
  if (o.frozen) s.raw({ k: 'day.freeze', at: s.at('07:30+1'), how: 'ready', know: {}, missing: [], grade: {} }, '07:30+1')
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn: o.energy !== false })
  return { date: DATE, ctx, state, energy, events: ctx.events } as unknown as DayModel
}

let root: Root | null = null
let host: HTMLElement | null = null
const rd = { logEvents: vi.fn(async () => ['e1']), dataView: vi.fn(async () => { throw new Error('bez widoku') }) }
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  rd.logEvents.mockClear()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd as unknown as Partial<RdApi>
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
})
async function mount(node: Parameters<Root['render']>[0], compact = false) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const sent = () => (rd.logEvents.mock.calls.at(-1) as unknown as [Array<Record<string, unknown>>] | undefined)?.[0]

describe('„Jak poszło?” w panelu bloku (D911)', () => {
  it('blockFeltOf: blok, który biegł i się skończył; nie biegnący, nie zaparkowany, nie w dniu zamrożonym, nie bez modułu energii', () => {
    expect(blockFeltOf(model('10:20'), 'a')).toEqual({ feel: null, bar: null, defaultFeel: 'usual' })
    expect(blockFeltOf(model('10:20'), 'b')).toBeNull()
    expect(blockFeltOf(model('10:40', { parked: true }), 'b')).toBeNull()
    expect(blockFeltOf(model('10:20', { energy: false }), 'a')).toBeNull()
    expect(blockFeltOf(model('07:40+1'), 'a')).toEqual({ feel: null, bar: null, defaultFeel: 'usual' })
    expect(blockFeltOf(model('07:40+1', { frozen: true }), 'a')).toBeNull()
    // A rating of the bar carries its instant; of the panel – none; taken off – none.
    const m = model('10:20', { felt: { feel: 'heavier', src: 'bar', at: '08:41' } })
    expect(blockFeltOf(m, 'a')).toEqual({ feel: 'heavier', bar: (m.ctx.events.find((e) => e.k === 'block.felt') as { at: number }).at, defaultFeel: 'usual' })
    expect(blockFeltOf(model('10:20', { felt: { feel: 'usual', src: 'panel', at: '08:41' } }), 'a')).toEqual({ feel: 'usual', bar: null, defaultFeel: 'usual' })
    expect(blockFeltOf(model('10:20', { felt: { feel: null, src: 'bar', at: '08:41' } }), 'a')).toEqual({ feel: null, bar: null, defaultFeel: 'usual' })
    expect(feltAfterClick(null, 'lighter')).toBe('lighter')
    expect(feltAfterClick('lighter', 'heavier')).toBe('heavier')
    expect(feltAfterClick('lighter', 'lighter')).toBeNull()
  })

  it('wiersz z trzema przełącznikami; klik pisze block.felt z panelu, klik w wybraną zdejmuje ocenę', async () => {
    await mount(createElement(BlockFelt, { model: model('10:20'), id: 'a', date: DATE }))
    // D928: not rated – „jak zwykle” looks chosen, „domyślnie” beside it.
    expect(q('block-felt')!.textContent).toBe('Jak poszło?lżejjak zwykleciężejdomyślnie')
    expect(['lighter', 'usual', 'heavier'].map((k) => q(`block-felt-${k}`)!.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(q('block-felt-bar')).toBeNull()
    await act(async () => void q('block-felt-usual')!.click())
    expect(sent()).toEqual([{ k: 'block.felt', day: DATE, at: expect.any(Number), ids: ['a'], feel: 'usual', src: 'panel' }])
    act(() => root!.unmount())
    await mount(createElement(BlockFelt, { model: model('10:20', { felt: { feel: 'heavier', src: 'bar', at: '08:41' } }), id: 'a', date: DATE }))
    expect(q('block-felt-heavier')!.getAttribute('aria-pressed')).toBe('true')
    expect(q('block-felt-bar')!.textContent).toBe('z paska 08:41')
    await act(async () => void q('block-felt-heavier')!.click())
    expect(sent()).toEqual([{ k: 'block.felt', day: DATE, at: expect.any(Number), ids: ['a'], feel: null, src: 'panel' }])
  })

  it('blok biegnący – bez wiersza', async () => {
    await mount(createElement(BlockFelt, { model: model('10:20'), id: 'b', date: DATE }))
    expect(q('block-felt')).toBeNull()
  })

  it('telefon: ten sam wiersz w arkuszu bloku – zwykłe przyciski z polem dotyku (bez data-dense, nie w-full), odstęp gap-2; dotknięcie pisze ocenę', async () => {
    await mount(createElement(CompactPanel, { compact: true, open: true, onClose: () => undefined, children: createElement(BlockFelt, { model: model('10:20'), id: 'a', date: DATE }) }), true)
    const row = q('phone-block-panel')!.querySelector<HTMLElement>('[data-testid="block-felt"]')!
    expect(row.className).toContain('gap-2')
    for (const b of row.querySelectorAll('button')) {
      expect(b.classList.contains('btn')).toBe(true)
      expect(b.hasAttribute('data-dense')).toBe(false)
      expect(b.classList.contains('w-full')).toBe(false)
    }
    await act(async () => void q('block-felt-lighter')!.click())
    expect(sent()).toEqual([{ k: 'block.felt', day: DATE, at: expect.any(Number), ids: ['a'], feel: 'lighter', src: 'panel' }])
  })

  it('D928: domyślna bloku bez własnej oceny – stara ocena kategorii, inaczej odpowiedź dnia (też domyślna z zamknięcia), inaczej „jak zwykle”', () => {
    expect(blockFeltOf(model('10:20', { day: 'heavier' }), 'a')).toMatchObject({ feel: null, defaultFeel: 'heavier' })
    expect(blockFeltOf(model('10:20', { day: 'usual', byDefault: true }), 'a')).toMatchObject({ feel: null, defaultFeel: 'usual' })
    expect(blockFeltOf(model('10:20', { day: null }), 'a')).toMatchObject({ feel: null, defaultFeel: 'usual' })
    expect(blockFeltOf(model('10:20', { day: 'heavier', legacy: 'lighter' }), 'a')).toMatchObject({ feel: null, defaultFeel: 'lighter' })
  })

  it('D928, D933: „domyślnie” opisuje wybrany przycisk (aria-describedby); klik w domyślny zapisuje własną ocenę tej wartości; z własną – bez dopisku', async () => {
    await mount(createElement(BlockFelt, { model: model('10:20', { day: 'heavier' }), id: 'a', date: DATE }))
    const heavier = q('block-felt-heavier')!
    expect(heavier.getAttribute('aria-pressed')).toBe('true')
    expect(q('block-felt-default')!.textContent).toBe('domyślnie')
    expect(document.getElementById(heavier.getAttribute('aria-describedby') ?? '')).toBe(q('block-felt-default'))
    await act(async () => void heavier.click())
    expect(sent()).toEqual([{ k: 'block.felt', day: DATE, at: expect.any(Number), ids: ['a'], feel: 'heavier', src: 'panel' }])
    act(() => root!.unmount())
    await mount(createElement(BlockFelt, { model: model('10:20', { day: 'heavier', felt: { feel: 'lighter', src: 'panel', at: '08:41' } }), id: 'a', date: DATE }))
    expect(q('block-felt-default')).toBeNull()
    expect(q('block-felt-lighter')!.getAttribute('aria-pressed')).toBe('true')
    expect(q('block-felt-heavier')!.getAttribute('aria-pressed')).toBe('false')
  })

  it('telefon: ten sam dopisek „domyślnie” w arkuszu bloku', async () => {
    await mount(createElement(CompactPanel, { compact: true, open: true, onClose: () => undefined, children: createElement(BlockFelt, { model: model('10:20'), id: 'a', date: DATE }) }), true)
    const row = q('phone-block-panel')!.querySelector<HTMLElement>('[data-testid="block-felt"]')!
    expect(row.querySelector('[data-testid="block-felt-default"]')!.textContent).toBe('domyślnie')
    expect(q('block-felt-usual')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('T5175: dzień zamknięty bez znacznika domyślnej – bez wybranej domyślnej; stara ocena kategorii i kliknięta odpowiedź dnia – tak; ze znacznikiem i po „Cofnij” – „jak zwykle”', () => {
    // The morning's closes („Jak zapisano”, „Wolne”), a close with the energy module off or without items to rate, a day closed by 1.52 (its line
    // „jak zwykle” `byDefault`, no marker): nothing counts without a rating – nothing shown chosen (as the ritual's card, T5166).
    for (const close of [{ how: 'asWritten' }, { how: 'free' }, { how: 'ritual' }] as const) expect(blockFeltOf(model('21:30', { close }), 'a')).toEqual({ feel: null, bar: null, defaultFeel: null })
    expect(blockFeltOf(model('21:30', { day: 'usual', byDefault: true, close: { how: 'ritual' } }), 'a')).toMatchObject({ feel: null, defaultFeel: null })
    // What counts there without a rating of its own: its category's answer of before 1.52, else the day's answer you gave.
    expect(blockFeltOf(model('21:30', { legacy: 'lighter', day: 'heavier', close: { how: 'asWritten' } }), 'a')).toMatchObject({ feel: null, defaultFeel: 'lighter' })
    expect(blockFeltOf(model('21:30', { day: 'heavier', close: { how: 'asWritten' } }), 'a')).toMatchObject({ feel: null, defaultFeel: 'heavier' })
    // A close of the ritual with its marker – its default counts; a close undone – a day open again: „jak zwykle” as before.
    expect(blockFeltOf(model('21:30', { day: 'usual', byDefault: true, close: { how: 'ritual', felt: true } }), 'a')).toMatchObject({ feel: null, defaultFeel: 'usual' })
    expect(blockFeltOf(model('21:30', { close: { how: 'asWritten', undone: true } }), 'a')).toMatchObject({ feel: null, defaultFeel: 'usual' })
  })

  it('T5175: na dniu zamkniętym bez znacznika żaden przycisk nie wygląda na wybrany, bez „domyślnie”; klik zapisuje własną ocenę', async () => {
    await mount(createElement(BlockFelt, { model: model('21:30', { close: { how: 'asWritten' } }), id: 'a', date: DATE }))
    expect(q('block-felt')!.textContent).toBe('Jak poszło?lżejjak zwykleciężej')
    expect(['lighter', 'usual', 'heavier'].map((k) => q(`block-felt-${k}`)!.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false'])
    expect(['lighter', 'usual', 'heavier'].map((k) => q(`block-felt-${k}`)!.hasAttribute('aria-describedby'))).toEqual([false, false, false])
    expect(q('block-felt-default')).toBeNull()
    await act(async () => void q('block-felt-usual')!.click())
    expect(sent()).toEqual([{ k: 'block.felt', day: DATE, at: expect.any(Number), ids: ['a'], feel: 'usual', src: 'panel' }])
    act(() => root!.unmount())
    // The day's answer you gave counts there: shown chosen with „domyślnie”, as on the card.
    await mount(createElement(BlockFelt, { model: model('21:30', { day: 'heavier', close: { how: 'asWritten' } }), id: 'a', date: DATE }))
    expect(q('block-felt-heavier')!.getAttribute('aria-pressed')).toBe('true')
    expect(q('block-felt-default')!.textContent).toBe('domyślnie')
  })

  it('T5175: telefon – ten sam wiersz bez wybranej domyślnej na dniu zamkniętym bez znacznika', async () => {
    await mount(createElement(CompactPanel, { compact: true, open: true, onClose: () => undefined, children: createElement(BlockFelt, { model: model('21:30', { day: 'usual', byDefault: true, close: { how: 'ritual' } }), id: 'a', date: DATE }) }), true)
    const row = q('phone-block-panel')!.querySelector<HTMLElement>('[data-testid="block-felt"]')!
    expect(row.querySelector('[data-testid="block-felt-default"]')).toBeNull()
    expect([...row.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false'])
  })
})
