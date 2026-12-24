// @vitest-environment jsdom
/**
 * D1112: jutro w jednej linii karty rytuału – dzień, typ, pobudka, pierwszy stały blok i liczba bloków takie, jak policzy je „Otwórz jutro”; pobudka
 * i typ zmieniane na miejscu, w pliku jutra, z „Cofnij”. Rytuał dnia minionego linii nie ma (dzień po nim już trwa albo minął).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, RawRecord, RdApi } from '@shared/api'
import type { RitualView } from '@shared/engine/ritual'
import { templateFrom } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { firstFixedAt } from '@renderer/features/ritual/TomorrowLine'
import { installEscape } from '@renderer/lib/escape'
import { laidOn } from '@renderer/lib/undoStack'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { block } from '../unit/engine/dsl'

/** A Wednesday and its Thursday. */
const DAY = '2026-10-21'
const NEXT = '2026-10-22'
const blockOf = (id: string, startMin: number, more: object = {}) => ({ id, categoryId: 'inne', startMin, durationMin: 30, fixed: false, origin: 'template', ...more })
const template = (dayType: string, blocks: object[]) => ({ id: dayType, name: dayType, dayType, weekdays: [], versions: [{ from: '2026-01-01', blocks }] })
/** With the two sessions of an ordinary day: 6 blocks. */
const TEMPLATES = [
  template('zwykly', [blockOf('ru', 6 * 60), blockOf('sn', 6 * 60 + 30), blockOf('st', 8 * 60, { fixed: true }), blockOf('po', 12 * 60)]),
  template('regeneracyjny', [blockOf('sp', 10 * 60, { categoryId: 'posilek' })])
]
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let host: HTMLDivElement
let root: Root
let offEscape: () => void
let files: Record<string, RawRecord | null>
let readable: boolean
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(placeLogical(DAY, 20 * 60))
  files = {}
  readable = true
  offEscape = installEscape()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  offEscape()
  vi.useRealTimers()
  useUi.setState({ toasts: [] })
})

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`)
const words = () => el('ritual-tomorrow-line')!.textContent!.replace(/\s+/g, ' ')

async function mount(o: { day?: string; compact?: boolean; closed?: boolean } = {}) {
  const day = o.day ?? DAY
  const view = (): DataView => ({ status: 'open', rd: null, templates: TEMPLATES, lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [], today: DAY }) as unknown as DataView
  const ritual = { rows: [], effects: {}, asWritten: { changes: [], forecast: false }, closed: o.closed ? { at: 900, how: 'ritual' } : null, feel: { day: null, items: [] } } as unknown as RitualView
  const rd: Partial<RdApi> = {
    ritual: vi.fn(async () => ritual),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })) as unknown as RdApi['casesRitual'],
    closeDay: vi.fn(async () => ({ ok: true, why: null, confirm: null, written: ['x'] })) as unknown as RdApi['closeDay'],
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date): Promise<DayData> => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: [], complete: readable, unknown: !readable, away: false }),
    edit: vi.fn(async (entries: EditEntry[]) =>
      entries.map((e) => {
        files[NEXT] = laidOn(files[NEXT] ?? null, e)
        return { status: 'applied' as const }
      })
    ),
    dataView: async () => view()
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: view(), rd: rdFrom({}), templates: TEMPLATES.map((t) => templateFrom(t)!), lectures: [], seriesPlans: [], routines: [], stamp: useData.getState().stamp + 1 })
  const model = { date: day, ctx: { date: day, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } }, state: { facts: { blocks: new Map() }, now: 0 } } as unknown as DayModel
  await act(async () => root.render(createElement(CompactContext.Provider, { value: o.compact ?? false }, createElement(RitualPanel, { model, names }))))
  await flush()
  await flush()
  return rd
}
/** The window reads the files again (`dataView` of a change). */
const reread = async () => {
  await act(async () => useData.setState({ stamp: useData.getState().stamp + 1 }))
  await flush()
}
const click = async (id: string) => {
  await act(async () => void el(id)!.click())
  await flush()
}
async function type(id: string, text: string) {
  const input = el<HTMLInputElement>(id)!
  await act(async () => {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => void input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
  await flush()
}
const toast = (text: string) => useUi.getState().toasts.find((t) => t.text === text)
const undo = async (text: string) => {
  await act(async () => void toast(text)!.action!.run())
  await flush()
  await reread()
}

describe('D1112: linia jutra w rytuale', () => {
  it('komputer: dzień, typ, pobudka, pierwszy stały blok i liczba bloków bez otwierania jutra; „Otwórz jutro” zostaje', async () => {
    const rd = await mount()
    expect(words()).toBe('Jutro cz 22.10Zwykły ▾pobudkapierwszy stały blok 08:00 · 6 blokówOtwórz jutro')
    expect(el<HTMLInputElement>('ritual-tomorrow-wake')!.value).toBe('06:00')
    expect(document.body.textContent).not.toContain('Szkic jutra')
    expect(rd.edit).not.toHaveBeenCalled()
    await click('ritual-tomorrow')
    expect(useUi.getState().day).toBe(NEXT)
  })

  it('pobudka zmieniona na miejscu: zapis w pliku jutra, linia od razu nowa, „Cofnij” oddaje poprzednią – także bez Twoich bloków; Enter nie zamyka dnia', async () => {
    const rd = await mount()
    await type('ritual-tomorrow-wake', '7:30')
    expect(files[NEXT]).toMatchObject({ wakeMin: 450 })
    expect(toast('Pobudka jutro 07:30')?.action?.label).toBe('Cofnij')
    expect(rd.closeDay).not.toHaveBeenCalled()
    // The keys of the card go on: the focus is back on it.
    expect(document.activeElement).toBe(el('ritual'))
    await reread()
    expect(el<HTMLInputElement>('ritual-tomorrow-wake')!.value).toBe('07:30')
    await undo('Pobudka jutro 07:30')
    expect(files[NEXT]?.wakeMin).toBeUndefined()
    expect(el<HTMLInputElement>('ritual-tomorrow-wake')!.value).toBe('06:00')
  })

  it('Twój poranny blok jutra idzie z pobudką i wraca z „Cofnij”', async () => {
    files[NEXT] = { schema: 1, date: NEXT, blocks: [{ ...blockOf('moj', 7 * 60), origin: 'user' }] }
    await mount()
    expect(words()).toContain('7 bloków')
    await type('ritual-tomorrow-wake', '6:20')
    expect((files[NEXT]!.blocks as Array<{ startMin: number }>)[0]!.startMin).toBe(7 * 60 + 20)
    await reread()
    await undo('Pobudka jutro 06:20: przesunięto 1 blok')
    expect((files[NEXT]!.blocks as Array<{ startMin: number }>)[0]!.startMin).toBe(7 * 60)
  })

  it('typ z menu na miejscu: bloki z szablonu nowego typu, ✓ przy obecnym, „Cofnij” oddaje; typ dnia tygodnia zapisuje się jako brak własnego', async () => {
    const rd = await mount()
    await click('ritual-tomorrow-type')
    const items = [...document.querySelectorAll('[data-testid="ritual-tomorrow-types"] [data-testid^="ritual-tomorrow-type-"]')]
    expect(items.map((x) => x.textContent!.replace('✓', ''))).toEqual(['Zwykły', 'Weekend', 'Zjazd stacjonarny', 'Zjazd zdalny', 'Regeneracyjny', 'Wolne'])
    expect(el('ritual-tomorrow-type-zwykly')!.getAttribute('aria-checked')).toBe('true')
    // A digit with the menu open is the menu's – never the answer of the ritual.
    await act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true, cancelable: true })))
    expect(rd.closeDay).not.toHaveBeenCalled()
    await click('ritual-tomorrow-type-regeneracyjny')
    expect(files[NEXT]).toMatchObject({ dayType: 'regeneracyjny' })
    await reread()
    expect(words()).toContain('Regeneracyjny ▾')
    // No fixed block in this plan: nothing is said of one.
    expect(words()).not.toContain('stały')
    expect(words()).toContain('1 blok')
    await undo('Typ dnia jutro: Regeneracyjny')
    expect(files[NEXT]?.dayType).toBeUndefined()
    expect(words()).toContain('Zwykły ▾')
    // Chosen by hand the type of the weekday – the day follows its week again.
    files[NEXT] = { schema: 1, date: NEXT, dayType: 'regeneracyjny' }
    await reread()
    await click('ritual-tomorrow-type')
    await click('ritual-tomorrow-type-zwykly')
    expect(files[NEXT]?.dayType).toBeUndefined()
    // The same type again: nothing written, nothing said.
    await reread()
    const n = vi.mocked(rd.edit!).mock.calls.length
    await click('ritual-tomorrow-type')
    await click('ritual-tomorrow-type-zwykly')
    expect(vi.mocked(rd.edit!).mock.calls.length).toBe(n)
  })

  it('telefon: trzy wiersze, „Zamknij dzień” przyklejone osobno; dzień zamknięty – linia zostaje, paska zamknięcia nie ma', async () => {
    await mount({ compact: true })
    expect(words()).toBe('Jutro cz 22.10 · 6 blokówOtwórz jutroZwykły ▾pobudkapierwszy stały blok 08:00')
    expect(el('ritual-tomorrow-line')!.children).toHaveLength(3)
    const bar = el('ritual-close-bar')!
    expect(bar.contains(el('ritual-tomorrow-line'))).toBe(false)
    expect(bar.className).toContain('sticky')
    act(() => root.unmount())
    root = createRoot(host)
    await mount({ closed: true })
    expect(el('ritual-tomorrow-line')).not.toBeNull()
    expect(el('ritual-close-bar')).toBeNull()
  })

  it('jutro nieczytelne: sam dzień i „Otwórz jutro”, żadnych liczb; rytuał dnia minionego – bez linii', async () => {
    readable = false
    await mount()
    expect(words()).toBe('Jutro cz 22.10Otwórz jutro')
    act(() => root.unmount())
    root = createRoot(host)
    readable = true
    await mount({ day: '2026-10-20' })
    expect(el('ritual-tomorrow-line')).toBeNull()
    expect(el('ritual-close-bar')!.textContent).toMatch(/^Otwórz jutro/)
  })

  it('pierwszy stały blok zakotwiczony za innym: godzina końca tamtego', () => {
    const a = block({ id: 'a', cat: 'inne', at: '09:00', min: 45 })
    const b = { ...block({ id: 'b', cat: 'inne', at: '09:00', min: 30, fixed: true }), startMin: null, anchor: 'a' }
    expect(firstFixedAt([a, b])).toBe(9 * 60 + 45)
    expect(firstFixedAt([a])).toBeNull()
  })
})
