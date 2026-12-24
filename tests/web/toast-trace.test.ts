// @vitest-environment jsdom
/**
 * T5208 (round 2 of the review): a red toast that names things without quotes – a folder by its path – gives main.log a
 * trace in words of its own (`tracedToast`); the toast itself says the names. The window's console never hears them.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { ERROR_TOAST_MARK } from '@shared/errorToast'
import type { DataView } from '@shared/api'
import { Banners } from '@renderer/app/Banners'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'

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
