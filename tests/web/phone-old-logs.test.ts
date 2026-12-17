// @vitest-environment jsdom
/**
 * The phone's older days (T4190, review TEL3 round 2): their logs come only when the user asks – „Statystyki” („od początku”) and
 * the search on the phone say what is missing („Dni starsze niż 98 dni: …”, „Pobierz (N dni)”) and read again once they came. A
 * computer (no `window.rd.oldLogs`, no `CompactContext`) never shows the line.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, OldLogs, RdApi } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { Palette } from '@renderer/features/search/Palette'
import { openSearch, useSearch } from '@renderer/features/search/searchStore'
import { StatsPage } from '@renderer/features/stats/StatsPage'
import { useData } from '@renderer/store/data'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const mount = async (node: ReactNode, compact: boolean) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
  await act(async () => undefined)
}
const click = async (el: Element | null) => {
  expect(el).not.toBeNull()
  await act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await act(async () => undefined)
}

const MISSING: OldLogs = { days: 2, windowDays: 98, fetching: false, error: null }
let listeners: Array<(s: OldLogs) => void>
let dataListeners: Array<() => void>
let state: OldLogs
let api: {
  stats: ReturnType<typeof vi.fn>
  searchDays: ReturnType<typeof vi.fn>
  dayData: ReturnType<typeof vi.fn>
  oldLogs: ReturnType<typeof vi.fn>
  fetchOldLogs: ReturnType<typeof vi.fn>
  onOldLogs: (cb: (s: OldLogs) => void) => () => void
  onData: (cb: () => void) => () => void
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
  listeners = []
  dataListeners = []
  state = MISSING
  const emit = (s: OldLogs) => {
    state = s
    for (const cb of [...listeners]) cb(s)
  }
  api = {
    stats: vi.fn(() => new Promise(() => undefined)),
    searchDays: vi.fn(async () => ({ blocks: [], complete: true })),
    // D1081: the computer's palette counts today for its actions – no day is read here.
    dayData: vi.fn(() => new Promise(() => undefined)),
    oldLogs: vi.fn(async () => state),
    // As the host: its start, a day fetched, its end – then the state after.
    fetchOldLogs: vi.fn(async () => {
      emit({ ...state, fetching: true })
      emit({ ...state, days: 1, fetching: true })
      emit({ ...state, days: 0, fetching: false })
      return state
    }),
    onOldLogs: (cb) => {
      listeners.push(cb)
      return () => void (listeners = listeners.filter((x) => x !== cb))
    },
    onData: (cb) => {
      dataListeners.push(cb)
      return () => void (dataListeners = dataListeners.filter((x) => x !== cb))
    }
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api as unknown as Partial<RdApi>
  useData.setState({ view: { status: 'open', today: '2026-11-21', folder: '/rd' } as DataView, rd: rdFrom(undefined) })
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useSearch.setState({ open: false })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

const allPeriod = () => [...document.querySelectorAll('[data-testid="stats-period"] [role="radio"]')].find((b) => b.textContent === 'Od początku') ?? null

describe('T4190: starsze dni telefonu tylko na żądanie', () => {
  it('Statystyki „od początku” na telefonie: linia z „Pobierz (N dni)”; po pobraniu liczą od nowa, linia znika', async () => {
    await mount(createElement(StatsPage), true)
    expect(q('stats-old-logs')).toBeNull()
    await click(allPeriod())
    expect(api.stats).toHaveBeenLastCalledWith('all')
    const calls = api.stats.mock.calls.length
    expect(q('stats-old-logs')?.textContent).toBe('Dni starsze niż 98 dni: dane z komputera nie są jeszcze na telefonie –Pobierz (2 dni)')
    await click(q('stats-old-logs-fetch'))
    expect(api.fetchOldLogs).toHaveBeenCalledOnce()
    expect(api.stats.mock.calls.length).toBe(calls + 1)
    expect(api.stats).toHaveBeenLastCalledWith('all')
    expect(q('stats-old-logs')).toBeNull()
  })

  it('pobieranie nie udało się: powód pod linią, dni zostają do pobrania', async () => {
    api.fetchOldLogs.mockImplementation(async () => {
      const failed = { ...MISSING, error: 'Nie wszystkie dni się pobrały – połącz się z internetem i spróbuj ponownie.' }
      for (const cb of [...listeners]) cb(failed)
      return failed
    })
    await mount(createElement(StatsPage), true)
    await click(allPeriod())
    await click(q('stats-old-logs-fetch'))
    expect(q('stats-old-logs-fetch')?.textContent).toBe('Pobierz (2 dni)')
    expect(q('stats-old-logs-error')?.textContent).toBe('Nie wszystkie dni się pobrały – połącz się z internetem i spróbuj ponownie.')
  })

  it('folder otwarty albo dane zmienione przy otwartym ekranie: linia czyta liczbę dni od nowa (przegląd TEL3, runda 3)', async () => {
    // The folder not open yet: nothing missing to say.
    state = { ...MISSING, days: 0 }
    await mount(createElement(StatsPage), true)
    await click(allPeriod())
    expect(q('stats-old-logs')).toBeNull()
    // The folder opened (the data changed): the older days are counted again.
    state = MISSING
    await act(async () => void [...dataListeners].forEach((cb) => cb()))
    await act(async () => undefined)
    expect(q('stats-old-logs-fetch')?.textContent).toBe('Pobierz (2 dni)')
    // Unmounted – no listener left behind.
    act(() => root?.unmount())
    root = null
    expect(dataListeners).toEqual([])
  })

  it('„Pobierz” odrzucone przez okno telefonu: powód pod linią, nie cisza (przegląd TEL3, runda 3)', async () => {
    api.fetchOldLogs.mockImplementation(async () => Promise.reject(new Error('kanał nie odpowiada')))
    await mount(createElement(StatsPage), true)
    await click(allPeriod())
    await click(q('stats-old-logs-fetch'))
    expect(q('stats-old-logs-fetch')?.textContent).toBe('Pobierz (2 dni)')
    expect(q('stats-old-logs-error')?.textContent).toBe('Pobieranie się nie zaczęło – spróbuj ponownie.')
  })

  it('szukanie na telefonie: ta sama linia; po pobraniu dni czytane od nowa – nic nie pobiera się samo przy otwarciu', async () => {
    openSearch()
    await mount(createElement(Palette), true)
    expect(api.searchDays).toHaveBeenCalledOnce()
    expect(api.fetchOldLogs).not.toHaveBeenCalled()
    expect(q('search-old-logs-fetch')?.textContent).toBe('Pobierz (2 dni)')
    await click(q('search-old-logs-fetch'))
    expect(api.searchDays).toHaveBeenCalledTimes(2)
    expect(q('search-old-logs')).toBeNull()
  })

  it('komputer: ani w Statystykach, ani w szukaniu linii nie ma', async () => {
    await mount(createElement(StatsPage), false)
    await click(allPeriod())
    expect(q('stats-old-logs')).toBeNull()
    act(() => root?.unmount())
    openSearch()
    await mount(createElement(Palette), false)
    expect(q('search-old-logs')).toBeNull()
    expect(api.oldLogs).not.toHaveBeenCalled()
  })
})
