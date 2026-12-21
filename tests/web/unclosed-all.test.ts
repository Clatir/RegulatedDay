// @vitest-environment jsdom
/**
 * D1074 (A9) – „Niezamknięte dni”: „Wszystkie jak zapisano (N)” on top from two days waiting; each day closed by the same `closeDay(date, 'asWritten')`
 * as its own „Jak zapisano”, in the order of the list; one toast „Zamknięto N dni · Cofnij” that takes back each close it wrote; the sentences of what a
 * choice changes once above the list.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { CloseResult, TimerResult, UnclosedDay } from '@shared/api'
import { CHOICE_EFFECTS } from '@renderer/features/ritual/choiceEffects'
import { closedAllText, UnclosedDays } from '@renderer/features/ritual/UnclosedDays'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAYS = ['2026-11-11', '2026-11-12', '2026-11-13']
const unclosed = (date: string, closed = false): UnclosedDay => ({ date, presence: true, closed, ritual: { rows: [], effects: {}, asWritten: { changes: [], forecast: false }, closed: null, feel: { day: null, items: [] } } })

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useUi.setState({ toasts: [], unclosedSkipped: null })
  useData.setState({ view: undefined })
})

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))

/** The section over a folder with `list` open; `close` answers each `closeDay` (default – ok, written ids „w-<date>”), `undo` each `undoClose`. */
async function mount(list: UnclosedDay[], opts: { close?: (date: string, how: string) => CloseResult | Promise<CloseResult>; undo?: (date: string) => TimerResult } = {}) {
  let open = list
  const rd = {
    unclosedDays: vi.fn(async () => open),
    closeDay: vi.fn(async (date: string, how: string): Promise<CloseResult> => {
      const r = opts.close ? await opts.close(date, how) : { ok: true, why: null, confirm: null, written: [`w-${date}`] }
      if (r.ok) open = open.filter((d) => d.date !== date)
      return r
    }),
    undoClose: vi.fn(async (date: string): Promise<TimerResult> => {
      const r = opts.undo ? opts.undo(date) : { ok: true, why: null, confirm: null }
      if (r.ok) open = list.filter((d) => d.date === date || open.some((o) => o.date === d.date))
      return r
    })
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(UnclosedDays)))
  await flush()
  return rd
}
const el = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (id: string) => {
  await act(async () => void el(id)!.click())
  await flush()
}
const last = () => useUi.getState().toasts.at(-1)!

describe('D1074: „Wszystkie jak zapisano (N)” w niezamkniętych dniach', () => {
  it('od dwóch dni bez rozstrzygnięcia: przycisk z liczbą; jeden dzień – bez przycisku; dzień zamknięty (po zamknięciu) nie liczy się', async () => {
    await mount([unclosed(DAYS[0]!), unclosed(DAYS[1]!), unclosed(DAYS[2]!, true)])
    expect(el('unclosed-all-aswritten')!.textContent).toBe('Wszystkie jak zapisano (2)')
    act(() => root!.unmount())
    host!.remove()
    await mount([unclosed(DAYS[0]!)])
    expect(el('unclosed-all-aswritten')).toBeNull()
    act(() => root!.unmount())
    host!.remove()
    await mount([unclosed(DAYS[0]!, true), unclosed(DAYS[1]!)])
    expect(el('unclosed-all-aswritten')).toBeNull()
  })

  it('zdania o skutkach stoją raz nad listą (też przy jednym dniu), nie przy każdym dniu', async () => {
    await mount(DAYS.map((d) => unclosed(d)))
    expect(host!.querySelectorAll('[data-testid^="unclosed-effects"]')).toHaveLength(1)
    expect([...el('unclosed-effects')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(Object.values(CHOICE_EFFECTS))
    // Above the first day.
    const all = [...host!.querySelectorAll('[data-testid="unclosed-effects"], [data-testid^="unclosed-2026"]')]
    expect(all[0]!.getAttribute('data-testid')).toBe('unclosed-effects')
    act(() => root!.unmount())
    host!.remove()
    await mount([unclosed(DAYS[0]!)])
    expect(host!.querySelectorAll('[data-testid="unclosed-effects"]')).toHaveLength(1)
  })

  it('klik: każdy dzień przez closeDay(data, „asWritten”) – jak pojedynczy „Jak zapisano” – po kolei, jedna linia „Zamknięto 3 dni” z „Cofnij”', async () => {
    const rd = await mount(DAYS.map((d) => unclosed(d)))
    await click('unclosed-all-aswritten')
    expect(rd.closeDay.mock.calls).toEqual(DAYS.map((d) => [d, 'asWritten']))
    expect(DAYS.every((d) => el(`unclosed-${d}`) === null)).toBe(true)
    expect(useUi.getState().toasts.filter((t) => t.action?.label === 'Cofnij')).toHaveLength(1)
    expect(last()).toMatchObject({ text: 'Zamknięto 3 dni', kind: 'info', action: { label: 'Cofnij' } })
  })

  it('wynik hurtem = suma pojedynczych: to samo wywołanie closeDay co przycisk dnia', async () => {
    const one = await mount([unclosed(DAYS[0]!), unclosed(DAYS[1]!)])
    await click(`unclosed-aswritten-${DAYS[0]}`)
    const single = one.closeDay.mock.calls[0]
    act(() => root!.unmount())
    host!.remove()
    const bulk = await mount([unclosed(DAYS[0]!), unclosed(DAYS[1]!)])
    await click('unclosed-all-aswritten')
    expect(bulk.closeDay.mock.calls[0]).toEqual(single)
  })

  it('„Cofnij” cofa zamknięcia z tego kliknięcia: undoClose dla każdego dnia z jego zdarzeniami, od najnowszego; dni wracają na listę', async () => {
    const rd = await mount(DAYS.map((d) => unclosed(d)))
    await click('unclosed-all-aswritten')
    await act(async () => void (await last().action!.run()))
    await flush()
    expect(rd.undoClose.mock.calls).toEqual([...DAYS].reverse().map((d) => [d, [`w-${d}`]]))
    expect(DAYS.every((d) => el(`unclosed-${d}`) !== null)).toBe(true)
  })

  it('odmowa jednego dnia: powiedziana jak przy pojedynczym, reszta zamknięta, „Zamknięto 2 z 3 dni”; „Cofnij” cofa tylko te 2', async () => {
    const rd = await mount(
      DAYS.map((d) => unclosed(d)),
      { close: (date) => (date === DAYS[1] ? { ok: false, why: 'dzień zamrożony', confirm: null, written: [] } : { ok: true, why: null, confirm: null, written: [`w-${date}`] }) }
    )
    await click('unclosed-all-aswritten')
    expect(rd.closeDay).toHaveBeenCalledTimes(3)
    const said = useUi.getState().toasts
    expect(said.some((t) => t.text === 'dzień zamrożony' && t.kind === 'error')).toBe(true)
    expect(last()).toMatchObject({ text: 'Zamknięto 2 z 3 dni', action: { label: 'Cofnij' } })
    expect(el(`unclosed-${DAYS[1]}`)).not.toBeNull()
    await act(async () => void (await last().action!.run()))
    expect(rd.undoClose.mock.calls.map((c) => c[0])).toEqual([DAYS[2], DAYS[0]])
  })

  it('dzień zamknięty już gdzie indziej (kod „closed”): szara informacja jak przy pojedynczym; reszta zamknięta', async () => {
    await mount(DAYS.map((d) => unclosed(d)), { close: (date) => (date === DAYS[0] ? { ok: false, why: 'x', code: 'closed', confirm: null, written: [] } : { ok: true, why: null, confirm: null, written: [`w-${date}`] }) })
    await click('unclosed-all-aswritten')
    expect(useUi.getState().toasts.some((t) => t.text === 'Ten dzień jest już zamknięty.' && t.kind === 'info')).toBe(true)
    expect(last().text).toBe('Zamknięto 2 z 3 dni')
  })

  it('wywołanie, które rzuciło (folder niedostępny): przerywa, mówi powód, nic nie udaje sukcesu', async () => {
    let n = 0
    const rd = await mount(
      DAYS.map((d) => unclosed(d)),
      {
        close: (date) => {
          if (++n === 2) throw new Error('folder niedostępny')
          return { ok: true, why: null, confirm: null, written: [`w-${date}`] }
        }
      }
    )
    await click('unclosed-all-aswritten')
    expect(rd.closeDay).toHaveBeenCalledTimes(2)
    const texts = useUi.getState().toasts.map((t) => t.text)
    expect(texts).toContain('Nie zapisano: folder niedostępny')
    expect(texts).toContain('Zamknięto 1 z 3 dni')
  })

  it('tekst: odmiana „dzień / dni”, cały i częściowy', () => {
    expect(closedAllText(2, 2)).toBe('Zamknięto 2 dni')
    expect(closedAllText(5, 5)).toBe('Zamknięto 5 dni')
    expect(closedAllText(22, 22)).toBe('Zamknięto 22 dni')
    expect(closedAllText(1, 3)).toBe('Zamknięto 1 z 3 dni')
    expect(closedAllText(2, 5)).toBe('Zamknięto 2 z 5 dni')
  })
})

describe('DZ-2 (D946): „Wszystkie jak zapisano” i akcja jednego dnia – jedna naraz, druga pominięta po cichu', () => {
  it('„Wolne” przy dniu kliknięte, gdy trwa zamykanie wszystkich – pominięte (nie idzie drugie closeDay), pętla zamyka wszystkie', async () => {
    let release: () => void = () => undefined
    const first = new Promise<void>((r) => (release = r))
    const rd = await mount(DAYS.map((d) => unclosed(d)), {
      close: async (date, how) => {
        // The first close of „Wszystkie” takes long (each day's ritual is counted).
        if (date === DAYS[0] && how === 'asWritten') await first
        return { ok: true, why: null, confirm: null, written: [`w-${date}-${how}`] }
      }
    })
    await act(async () => void el('unclosed-all-aswritten')!.click())
    await flush()
    expect(rd.closeDay).toHaveBeenCalledWith(DAYS[0], 'asWritten')
    await act(async () => void el(`unclosed-free-${DAYS[0]}`)!.click())
    await act(async () => void el(`unclosed-free-${DAYS[2]}`)!.click())
    await flush()
    release()
    await flush()
    await flush()
    expect(rd.closeDay.mock.calls).toEqual(DAYS.map((d) => [d, 'asWritten']))
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Zamknięto 3 dni'])
  })

  it('„Wszystkie jak zapisano” kliknięte, gdy zapisuje się akcja dnia – pominięte; po odczycie listy znów działa', async () => {
    let release: () => void = () => undefined
    const first = new Promise<void>((r) => (release = r))
    const rd = await mount(DAYS.map((d) => unclosed(d)), {
      close: async (date, how) => {
        if (how === 'free') await first
        return { ok: true, why: null, confirm: null, written: [`w-${date}-${how}`] }
      }
    })
    await act(async () => void el(`unclosed-free-${DAYS[0]}`)!.click())
    await flush()
    await act(async () => void el('unclosed-all-aswritten')!.click())
    await flush()
    expect(rd.closeDay.mock.calls).toEqual([[DAYS[0], 'free']])
    release()
    await flush()
    await flush()
    await act(async () => void el('unclosed-all-aswritten')!.click())
    await flush()
    await flush()
    expect(rd.closeDay.mock.calls).toEqual([[DAYS[0], 'free'], [DAYS[1], 'asWritten'], [DAYS[2], 'asWritten']])
  })
})
