// @vitest-environment jsdom
// OK-2: the icon's panel counts the questions it shows as seen while it is open (spec „Powiadomienia”, T333, D231) – the
// main process writes it only at the next refresh of the widget (`showWidget`, ≤ 15 s), never at the panel's opening, and
// the panel's bar says nothing itself (`useSeen` – only `mode === 'main'`), though the handler of `CH.seen` takes 'panel'.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { noFolderView, type BarLine, type WidgetView } from '@shared/widget'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const DAY = '2026-10-21'
const q: BarLine = { id: `reserve:${DAY}:c:600`, text: 'Rezerwa', actions: [], dot: true }
const view = (): WidgetView => ({ ...noFolderView(), day: DAY, lines: [q], block: null, requests: { people: [], running: null, interrupted: null } })

const hadObserver = 'ResizeObserver' in globalThis
let root: Root | null = null
let host: HTMLElement | null = null
let seen: ReturnType<typeof vi.fn<RdApi['seen']>>

beforeEach(() => {
  seen = vi.fn<RdApi['seen']>()
  const api: Partial<RdApi> = { seen, barClose: vi.fn(), panelTouch: vi.fn(), panelClose: vi.fn(), onPanelTarget: () => () => undefined, widgetAction: vi.fn(() => Promise.resolve(null as never)), quickToday: () => Promise.resolve({ today: DAY, nowMin: null }), barLayout: () => undefined, barDrag: () => undefined, onBarDragOver: () => () => undefined }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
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

async function render(mode: BarMode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view: view(), mode })))
}

describe('OK-2 – panel ikony a zobaczenie pytań', () => {
  it('OK-2: okno główne zgłasza pokazane pytanie od razu (kontrola)', async () => {
    await render('main')
    expect(seen).toHaveBeenCalledWith([q.id])
  })

  it('OK-2: otwarty panel ikony zgłasza pokazane pytanie od razu – nie dopiero przy odświeżeniu widgetu w procesie głównym', async () => {
    await render('panel')
    expect(seen).toHaveBeenCalledWith([q.id])
  })

  it('OK-2: openPanel w procesie głównym nie zapisuje zobaczenia (tylko showWidget przy kolejnym odświeżeniu)', () => {
    const src = readFileSync(join(__dirname, '../../../src/main/index.ts'), 'utf8')
    const body = /function openPanel\([^)]*\)[^{]*\{([\s\S]*?)\n\}/.exec(src)?.[1] ?? ''
    expect(body).toMatch(/seen|shownQuestions/)
  })
})
