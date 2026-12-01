// @vitest-environment jsdom
/**
 * Konfigurator kosztów na stronie Ustawień (D722, D733): okno zajmuje stronę; polecenie albo wybór ze strony Ustawień (Ctrl K) przy otwartym
 * oknie zapisuje szkic, zamyka okno i wykonuje się od razu – żadne nie czeka na później; „Konfigurator kosztów” przy otwartym oknie nic nie robi.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import { DEFAULT_SCALE, newDraft } from '@shared/engine/costWizard'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { rdFrom } from '@shared/model/rd'

const savedDrafts: unknown[] = []
vi.mock('@renderer/features/costWizard/costWizardSave', async (orig) => ({
  ...(await orig<typeof import('@renderer/features/costWizard/costWizardSave')>()),
  useWizardStored: () => ({ draft: null, scale: null, hint: null }),
  saveDraft: async (d: unknown) => {
    savedDrafts.push(d)
    return true
  }
}))

const { SettingsPage } = await import('@renderer/features/settings/SettingsPage')
const { openWizard, useWizard } = await import('@renderer/features/costWizard/wizardStore')
const { COST_SCALE_COMMAND, COST_WIZARD_COMMAND } = await import('@renderer/features/search/records')
const { useData } = await import('@renderer/store/data')
const { useMachine } = await import('@renderer/store/machine')
const { openPick, useUi } = await import('@renderer/store/ui')

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
const q = (testid: string) => document.querySelector(`[data-testid="${testid}"]`)

beforeEach(async () => {
  savedDrafts.length = 0
  Element.prototype.scrollIntoView = () => undefined
  useUi.setState({ page: 'settings', day: null, focus: null, pick: null, toasts: [] })
  useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS, desktopBar: true }, loaded: true })
  const api = new Proxy(
    {
      appInfo: () => Promise.resolve({ version: '1.45.0', electron: '44', identity: 'test', name: 'RD', userData: 'C:/x', computerId: 'c1', helper: { state: 'running' }, platform: 'win32', nightInstall: true }),
      autostart: () => Promise.resolve({ supported: false, willStart: false, disabledInTaskManager: false }),
      update: () => Promise.resolve(null),
      onUpdate: () => () => undefined,
      barScreens: () => Promise.resolve({ displays: [] }),
      quickShortcut: () => Promise.resolve(null),
      onQuickShortcut: () => () => undefined,
      backups: () => Promise.resolve([]),
      computerList: () => Promise.resolve([]),
      dayDatesFrom: () => Promise.resolve([])
    } as Record<string, unknown>,
    { get: (t, k: string) => t[k] ?? (() => Promise.resolve(null)) }
  )
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api as never
  useData.setState({ view: { status: 'open', today: '2026-11-21', folder: 'C:\Dane' } as DataView, rd: rdFrom(undefined) })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(SettingsPage)))
  act(() => openWizard(newDraft(DEFAULT_SCALE, null, '2026-11-21T10:00:00.000Z')))
  await act(async () => undefined)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  act(() => useWizard.setState({ open: false, draft: null }))
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

const pick = async (p: Parameters<typeof openPick>[1]) => {
  await act(async () => openPick({ page: 'settings' }, p))
  await act(async () => undefined)
}

describe('okno konfiguratora i polecenia Ctrl K strony Ustawień', () => {
  it('otwarte okno zajmuje stronę Ustawień', () => {
    expect(q('cost-wizard')).not.toBeNull()
    expect(q('settings')).toBeNull()
  })

  it('„Przelicz koszty ×N” przy otwartym oknie: szkic zapisany, okno zamknięte, okno przeliczania otwarte od razu', async () => {
    await pick({ kind: 'command', id: COST_SCALE_COMMAND })
    expect(savedDrafts).toHaveLength(1)
    expect(q('cost-wizard')).toBeNull()
    expect(q('settings')).not.toBeNull()
    expect(q('cost-scale-dialog')).not.toBeNull()
    expect(useUi.getState().pick).toBeNull()
  })

  it('ustawienie wybrane z Ctrl K: szkic zapisany, okno zamknięte, ustawienie przywołane', async () => {
    await pick({ kind: 'setting', id: 'settings-energy' })
    expect(savedDrafts).toHaveLength(1)
    expect(q('cost-wizard')).toBeNull()
    expect(useUi.getState().pick).toBeNull()
  })

  it('„Konfigurator kosztów” przy otwartym oknie: okno zostaje, polecenie zużyte', async () => {
    await pick({ kind: 'command', id: COST_WIZARD_COMMAND })
    expect(q('cost-wizard')).not.toBeNull()
    expect(useUi.getState().pick).toBeNull()
    expect(savedDrafts).toHaveLength(0)
  })
})
