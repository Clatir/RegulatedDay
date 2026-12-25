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
const NONE = { light: null, heavy: null, regen: null }
const draftPatterns = () => ({ head: NONE, emotions: NONE, senses: NONE, body: NONE })
/** The hint the mocked `useWizardStored` gives (the last run's places). */
let storedHint: unknown = null
vi.mock('@renderer/features/costWizard/costWizardSave', async (orig) => ({
  ...(await orig<typeof import('@renderer/features/costWizard/costWizardSave')>()),
  useWizardStored: () => ({ draft: null, scale: null, hint: storedHint }),
  saveDraft: async (d: unknown) => {
    savedDrafts.push(d)
    return true
  }
}))

const { SettingsPage } = await import('@renderer/features/settings/SettingsPage')
const { changeDraft, finishWizard, freezeDraft, openWizard, useWizard } = await import('@renderer/features/costWizard/wizardStore')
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
  storedHint = null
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
      barShortcuts: () => Promise.resolve(null),
      onBarShortcuts: () => () => undefined,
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
  vi.restoreAllMocks()
  // The test's own „hidden” is gone: `visibilityState` is the document's again.
  delete (document as { visibilityState?: unknown }).visibilityState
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

  it('wybór z Ctrl K w trakcie „Zapisz N wydarzeń” nie przepada: czeka na koniec zapisu; zapis zamknął okno – wykonuje się zaraz po nim (T3551)', async () => {
    freezeDraft(true)
    await pick({ kind: 'command', id: COST_SCALE_COMMAND })
    // Zapis kosztów trwa: okno stoi, polecenie czeka.
    expect(q('cost-wizard')).not.toBeNull()
    expect(q('cost-scale-dialog')).toBeNull()
    expect(useUi.getState().pick).not.toBeNull()
    await act(async () => finishWizard())
    await act(async () => undefined)
    expect(q('cost-wizard')).toBeNull()
    expect(q('cost-scale-dialog')).not.toBeNull()
    expect(useUi.getState().pick).toBeNull()
    expect(savedDrafts).toHaveLength(0)
  })

  it('zapis kosztów nic nie zapisał: po jego końcu szkic zapisany, okno zamknięte i polecenie wykonane (T3551)', async () => {
    freezeDraft(true)
    await pick({ kind: 'command', id: COST_SCALE_COMMAND })
    expect(q('cost-wizard')).not.toBeNull()
    await act(async () => freezeDraft(false))
    await act(async () => undefined)
    expect(savedDrafts).toHaveLength(1)
    expect(q('cost-wizard')).toBeNull()
    expect(q('cost-scale-dialog')).not.toBeNull()
  })

  it('okno traci fokus albo jest ukryte: niezapisane odpowiedzi od razu (T3546)', async () => {
    act(() => changeDraft((d) => ({ ...d, unticked: ['x'] })))
    expect(savedDrafts).toHaveLength(0)
    await act(async () => void window.dispatchEvent(new Event('blur')))
    expect(savedDrafts).toHaveLength(1)
    // Nic nowego – bez drugiego zapisu.
    await act(async () => void window.dispatchEvent(new Event('blur')))
    expect(savedDrafts).toHaveLength(1)
    act(() => changeDraft((d) => ({ ...d, unticked: ['x', 'y'] })))
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(savedDrafts).toHaveLength(2)
  })

  it('wyjście ze strony Ustawień z otwartym oknem zapisuje szkic; okno żyje dalej i zapisuje przy utracie fokusu bez zamontowanej strony (T3551)', async () => {
    act(() => changeDraft((d) => ({ ...d, unticked: ['x'] })))
    expect(savedDrafts).toHaveLength(0)
    await act(async () => root!.render(createElement('div')))
    expect(savedDrafts).toHaveLength(1)
    expect(useWizard.getState().open).toBe(true)
    act(() => changeDraft((d) => ({ ...d, unticked: ['x', 'y'] })))
    await act(async () => void window.dispatchEvent(new Event('blur')))
    expect(savedDrafts).toHaveLength(2)
    // Zamknięte okno nie nasłuchuje już utraty fokusu.
    await act(async () => finishWizard())
    await act(async () => void window.dispatchEvent(new Event('blur')))
    expect(savedDrafts).toHaveLength(2)
  })

  describe('lista puli przy filtrze „nieustawione” (T3540)', () => {
    /** „Analiza” z kosztem innym niż startowy – ręczna: pyta „Zostaw” / „Ustal od nowa”. */
    const manual = [{ id: 'z1', from: '2026-01-01', at: null, made: 1, patch: { categories: { analiza: { costs: { head: 20, emotions: 3, senses: 3, body: 0 } } } } }]
    const row = () => q('cost-wizard-list')!.querySelector('[data-testid="cost-row"][data-key="c:analiza"]')
    const unsetFilter = async () => {
      const radio = [...q('cost-wizard-filter')!.querySelectorAll('button')].find((b) => b.textContent === 'nieustawione')!
      await act(async () => void radio.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    }
    beforeEach(async () => {
      useData.setState({ rd: rdFrom({ settings: manual }) })
      act(() => useWizard.setState({ draft: { ...useWizard.getState().draft!, step: 1 } }))
      await act(async () => undefined)
      await unsetFilter()
    })

    it('„Zostaw”: wiersz zostaje, fokus na jego osi (przycisk znika), ↑ ↓ dalej działają; po opuszczeniu wiersza znika z listy', async () => {
      expect(row()).not.toBeNull()
      const keep = row()!.querySelector<HTMLElement>('[data-testid="cost-keep"]')!
      act(() => keep.focus())
      await act(async () => void keep.dispatchEvent(new MouseEvent('click', { bubbles: true })))
      expect(row()).not.toBeNull()
      expect(row()!.getAttribute('data-state')).toBe('kept')
      expect(document.activeElement).toBe(q('axis-c:analiza'))
      // Fokus poza wiersz: wiersz „Zostaw” nie jest już „nieustawiony” – znika.
      const search = q('cost-wizard-search') as HTMLElement
      await act(async () => search.focus())
      expect(row()).toBeNull()
    })

    it('Alt+Tab (fokus ucieka z oknem): wiersz zostaje przypięty; zwykłe opuszczenie – znika', async () => {
      const keep = row()!.querySelector<HTMLElement>('[data-testid="cost-keep"]')!
      act(() => keep.focus())
      await act(async () => void keep.dispatchEvent(new MouseEvent('click', { bubbles: true })))
      const axis = q('axis-c:analiza') as HTMLElement
      expect(document.activeElement).toBe(axis)
      const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
      await act(async () => axis.blur())
      expect(row()).not.toBeNull()
      focused.mockReturnValue(true)
      act(() => axis.focus())
      await act(async () => axis.blur())
      expect(row()).toBeNull()
    })

    it('„Ustal od nowa”: przycisk znika z fokusem – fokus na osi wiersza, wiersz zostaje (T3540)', async () => {
      const redo = row()!.querySelector<HTMLElement>('[data-testid="cost-redo"]')!
      act(() => redo.focus())
      await act(async () => void redo.dispatchEvent(new MouseEvent('click', { bubbles: true })))
      expect(row()).not.toBeNull()
      expect(row()!.querySelector('[data-testid="cost-redo"]')).toBeNull()
      expect(document.activeElement).toBe(q('axis-c:analiza'))
    })

    it('znak podpowiedzi: klik ustawia liczbę, fokus na osi, wiersz przypięty mimo że przestał być „nieustawiony” (T3531, T3540)', async () => {
      storedHint = { saved: '2026-11-12T09:00:00.000Z', patterns: draftPatterns(), values: { 'c:inne': { head: 7 } } }
      // Tak ustawiona podpowiedź jest czytana przy następnym renderze okna.
      act(() => useWizard.setState({ draft: { ...useWizard.getState().draft! } }))
      await act(async () => undefined)
      const inne = () => q('cost-wizard-list')!.querySelector('[data-testid="cost-row"][data-key="c:inne"]')
      const mark = inne()!.querySelector<HTMLElement>('[data-testid="axis-hint"]')!
      expect(mark.getAttribute('title')).toBe('ostatnio 7')
      act(() => mark.focus())
      await act(async () => void mark.dispatchEvent(new MouseEvent('click', { bubbles: true })))
      expect(inne()).not.toBeNull()
      expect(inne()!.querySelector('[data-testid="cost-value"]')!.textContent).toBe('7')
      expect(document.activeElement).toBe(q('axis-c:inne'))
    })
  })
})
