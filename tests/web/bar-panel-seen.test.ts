// @vitest-environment jsdom
// OK-2: the icon's panel counts the questions it shows as seen while it is open (spec „Powiadomienia”, T333, D231) – at once at
// its opening and at an unfolding of „⋯”, not only at the next refresh of the widget in the main process (`showWidget`, ≤ 15 s).
// The main process checks the panel is open (`CH.seen`); the panel needs no focus (Windows may refuse it after a notification's click).
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { noFolderView, type BarLine, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const DAY = '2026-10-21'
const line = (id: string): BarLine => ({ id, text: id, actions: [], dot: false })
const q = line(`reserve:${DAY}:c:600`)
const view = (lines: BarLine[] = [q]): WidgetView => ({ ...noFolderView(), day: DAY, lines, block: null, requests: { people: [], running: null, interrupted: null } })

const hadObserver = 'ResizeObserver' in globalThis
let root: Root | null = null
let host: HTMLElement | null = null
let seen: ReturnType<typeof vi.fn<RdApi['seen']>>
let focused: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  seen = vi.fn<RdApi['seen']>()
  const api: Partial<RdApi> = { seen, barClose: vi.fn(), panelTouch: vi.fn(), panelClose: vi.fn(), onPanelTarget: () => () => undefined, widgetAction: vi.fn(() => Promise.resolve(null as never)), quickToday: () => Promise.resolve({ today: DAY, nowMin: null }), barLayout: () => undefined, barDrag: () => undefined, onBarDragOver: () => () => undefined }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  focused = vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  if (!hadObserver)
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
    }
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  vi.restoreAllMocks()
  delete (window as unknown as { rd?: unknown }).rd
  if (!hadObserver) delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
})

async function render(mode: BarMode, v = view(), opening = 0): Promise<void> {
  if (!host) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(createElement(Bar, { view: v, mode, opening })))
}
const click = (id: string) => act(async () => void host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click())

describe('panel ikony a zobaczenie pytań (OK-2)', () => {
  it('okno główne zgłasza pokazane pytanie od razu (kontrola)', async () => {
    await render('main')
    expect(seen).toHaveBeenCalledWith([q.id])
  })

  it('otwarty panel zgłasza pokazane pytanie od razu – także bez fokusu', async () => {
    focused.mockReturnValue(false)
    await render('panel')
    expect(seen).toHaveBeenCalledWith([q.id])
  })

  it('pasek pulpitu nic sam nie zgłasza (jego kliknięcie liczy proces główny)', async () => {
    await render('desktop')
    expect(seen).not.toHaveBeenCalled()
  })

  it('rozwinięcie „⋯” w panelu zgłasza też linie z „⋯”', async () => {
    const lines = [line(`next:${DAY}:b1:0`), line('water:x'), line(`return:${DAY}:b1:0`)]
    await render('panel', view(lines))
    expect(seen).toHaveBeenLastCalledWith([`next:${DAY}:b1:0`])
    await click('bar-group-more')
    expect(seen).toHaveBeenLastCalledWith([`next:${DAY}:b1:0`, `return:${DAY}:b1:0`])
  })

  it('każde nowe otwarcie panelu (strona zostaje zamontowana) zgłasza pytanie od nowa', async () => {
    await render('panel', view(), 1)
    seen.mockClear()
    await render('panel', view(), 2)
    expect(seen).toHaveBeenCalledWith([q.id])
  })

  it('panel znów widoczny (visibilitychange) zgłasza pytanie', async () => {
    await render('panel')
    seen.mockClear()
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(seen).toHaveBeenCalledWith([q.id])
  })
})
