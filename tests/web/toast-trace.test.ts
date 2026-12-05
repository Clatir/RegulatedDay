// @vitest-environment jsdom
/**
 * T5208 (round 2 of the review): a red toast that names things without quotes – blocks by their names, a folder by its path – gives main.log a
 * trace in words of its own (`tracedToast`); the toast itself says the names. The window's console never hears them.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { ERROR_TOAST_MARK } from '@shared/errorToast'
import type { LateWake } from '@shared/engine/lateWake'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import type { DataView } from '@shared/api'
import { Banners } from '@renderer/app/Banners'
import { LateWakeCard } from '@renderer/features/today/LateWakeCard'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'
import { block } from '../unit/engine/dsl'

const ANNA = { ...block({ id: 'a', cat: 'analiza', at: '07:30', min: 60 }), name: 'Spotkanie z Anną' }
const KOWALSKI = { ...block({ id: 'b', cat: 'analiza', at: '09:00', min: 60 }), name: 'Raport dla Kowalskiego' }
vi.mock('@renderer/features/today/lateWakeApply', () => ({
  applyLateWake: vi.fn(async () => ({ saved: true, kept: [ANNA, KOWALSKI], why: 'blok już biegnie' }))
}))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let host: HTMLDivElement
let root: Root
let warn: MockInstance<typeof console.warn>
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  useUi.setState({ page: 'today', toasts: [] })
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  for (const t of useUi.getState().toasts) closeToast(t.id)
  warn.mockRestore()
  useData.setState({ view: undefined })
})

const traces = () => warn.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith(ERROR_TOAST_MARK))
const errors = () => useUi.getState().toasts.filter((t) => t.kind === 'error').map((t) => t.text)
const click = (testId: string) => act(async () => void document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click())

describe('ślad czerwonego dymka bez nazw spoza cudzysłowów (T5208)', () => {
  it('„Wstałeś później?” – starty nie cofnięte: dymek z nazwami bloków, ślad „2 bloki”', async () => {
    const lw = { first: ANNA, plannedMin: 450, movedMin: 495, wakeMin: 420, delayMin: 45, waitUntilMin: null, shifts: [], shortens: [], parks: [], passed: [] } as unknown as LateWake
    const model = { date: '2026-12-04', ctx: {}, state: {}, data: { dayFile: null } } as unknown as DayModel
    const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
    await act(async () => root.render(createElement(LateWakeCard, { model, lw, names })))
    await click('late-wake-yes')
    await click('late-wake-apply')
    expect(errors()).toEqual(['Nie cofnięto startu: Spotkanie z Anną, Raport dla Kowalskiego – blok już biegnie'])
    expect(traces()).toEqual([`${ERROR_TOAST_MARK} today: Nie cofnięto startu: 2 bloki – blok już biegnie`])
  })

  it('przeniesione dane – folder się nie otworzył: dymek ze ścieżką, ślad „Folder <ścieżka> nie otworzył się: <błąd>”', async () => {
    const to = 'C:\\Users\\Jan Kowalski\\OneDrive - Firma\\RD'
    useData.setState({ view: { status: 'open', moved: { to, at: Date.parse('2026-12-04T08:00:00Z'), by: 'pc-2' }, computers: [] } as unknown as DataView })
    ;(window as unknown as { rd: unknown }).rd = { moveTo: vi.fn(async () => ({ ok: false, error: 'brak dostępu' })) }
    await act(async () => root.render(createElement(Banners)))
    await click('banner-moved-go')
    expect(errors()).toEqual([`Folder ${to} nie otworzył się: brak dostępu – zostaję przy obecnym.`])
    expect(traces()).toEqual([`${ERROR_TOAST_MARK} today: Folder <ścieżka> nie otworzył się: brak dostępu – zostaję przy obecnym.`])
  })
})
