// @vitest-environment jsdom
/**
 * D1124: a setting changed from Ctrl K – „bufor przejścia 10” and Enter. A separate row of action (Enter on the setting itself still leads to
 * it), switches and single numbers in the field's range only, a dated one from tomorrow with „Od dziś” and „Cofnij” in the message.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, EventIn, RawRecord, RdApi } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { DEFAULT_MACHINE_PREFS, type MachinePrefs } from '@shared/machine'
import { rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { noFolderView } from '@shared/widget'
import { CompactContext } from '@renderer/components/compact'
import { Toasts } from '@renderer/components/Toasts'
import { Palette } from '@renderer/features/search/Palette'
import { openSearch, useSearch } from '@renderer/features/search/searchStore'
import { quickMatches, quickQueries, quickSettings } from '@renderer/features/settings/quickSettings'
import { SETTING_FIELDS } from '@renderer/features/settings/settingsIndex'
import { useData } from '@renderer/store/data'
import { useMachine } from '@renderer/store/machine'
import { closeToast, useUi } from '@renderer/store/ui'
import { resetUndoStack } from '@renderer/lib/undoStack'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { useWidget } from '@renderer/store/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const TODAY = '2026-12-02'
const TOMORROW = '2026-12-03'
let root: Root | null = null
let host: HTMLElement | null = null
const data = useData.getState()

/** The window over rd.json: the edits of it are laid as the folder would; the prefs of this computer answer as the main process does. */
function stub(raw: RawRecord = { schema: 1 }) {
  const state = { rd: raw, prefs: { ...DEFAULT_MACHINE_PREFS } as MachinePrefs, events: [] as EventIn[], autostart: false, saves: 0, barClosed: false, unread: false }
  const widget = () => useWidget.setState({ view: { ...noFolderView(), barClosed: state.barClosed && state.prefs.desktopBar } })
  const view = (): DataView => ({ status: 'open', today: TODAY, folder: '/rd', rd: state.rd, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  const api: Partial<RdApi> = {
    searchDays: () => new Promise(() => undefined),
    dayFiles: async () => ({}),
    edit: async (entries: EditEntry[]) => {
      state.saves++
      for (const e of entries) for (const ed of e.edits) state.rd = setAt(state.rd, ed.path, ed.value) as RawRecord
      return entries.map(() => ({ status: 'applied' as const }))
    },
    dataView: async () => view(),
    requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true }),
    dayData: async (date) => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: !state.unread, unknown: state.unread, away: false }),
    logEvents: async (events) => (state.events.push(...events), events.map((_, i) => `e${i}`)),
    // As the main process (`unclosesBar`): the settings' own „on” takes the bar's „×” off, also when the bar was on already.
    setPrefs: async (patch) => {
      if (patch.desktopBar === true) state.barClosed = false
      state.prefs = { ...state.prefs, ...patch }
      widget()
      return state.prefs
    },
    barAction: async (action) => {
      if (action === 'hideAgain' && state.prefs.desktopBar) state.barClosed = true
      widget()
    },
    autostart: async () => ({ supported: true, switchedOn: state.autostart, willStart: state.autostart, disabledInTaskManager: false }),
    setAutostart: async (on) => ((state.autostart = on), { supported: true, switchedOn: on, willStart: on, disabledInTaskManager: false }),
    appInfo: async () => ({ nightInstall: true }) as never,
    widget: () => new Promise(() => undefined)
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  useData.setState({ view: view(), rd: rdFrom(state.rd) })
  useMachine.setState({ prefs: state.prefs, loaded: true })
  return state
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(compact = false) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Palette), createElement(Toasts))))
  await settle()
}
async function type(text: string) {
  if (!q('search-input')) {
    await act(async () => openSearch())
    await settle()
  }
  const el = q('search-input') as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const press = async (key = 'Enter') => {
  await act(async () => void q('search-input')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  await settle()
}
const hits = () => [...document.querySelectorAll<HTMLElement>('[data-testid="search-hit"]')].map((h) => [h.dataset.kind, h.textContent])
const selected = () => document.querySelector('[aria-selected="true"]')?.textContent ?? ''
const toast = () => useUi.getState().toasts.at(-1)
const button = async (testId: string) => {
  await act(async () => q(testId)!.click())
  await settle()
}
const valueOn = (rd: RawRecord, day: string) => settingsOn(rdFrom(rd).settings, day, day === TODAY ? Date.now() : null).transitionBufferMin

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T09:00:00+01:00'))
  Element.prototype.scrollIntoView = () => undefined
  localStorage.clear()
  useUi.setState({ page: 'today', day: null, focus: null, pick: null, toasts: [] })
  resetUndoStack()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useSearch.setState({ open: false })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState(data, true)
  useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS, loaded: false })
  useWidget.setState({ view: null })
  vi.useRealTimers()
})

describe('D1124: czytanie wpisanych słów', () => {
  const all = quickSettings({ dataOpen: true, autostart: true, nightInstall: true })
  const names = (query: string) => quickMatches(query, all).map((m) => [m.setting.title, m.value.ok ? m.value.value : m.value.message])

  it('liczba na końcu albo „włącz” / „wyłącz” na początku lub końcu; sama nazwa to tylko szukanie', () => {
    expect(quickQueries('bufor przejścia 10 min')).toEqual([{ name: 'bufor przejścia', value: '10 min' }])
    expect(quickQueries('wyłącz dźwięk')).toEqual([{ name: 'dźwięk', word: 'wylacz' }])
    expect(quickQueries('Animacje WŁĄCZ')).toEqual([{ name: 'Animacje', word: 'wlacz' }])
    expect(quickQueries('bufor przejścia')).toEqual([])
    expect(quickQueries('10')).toEqual([])
    expect(names('bufor przejścia')).toEqual([])
    expect(names('bu 10')).toEqual([])
  })

  it('tylko przełączniki i pojedyncze liczby w ich zakresie; jednostka musi pasować; tabel i list nie ma', () => {
    expect(names('bufor 10')).toEqual([
      ['Bufor propozycji granicy', 10],
      ['Bufor przejścia', 10]
    ])
    expect(names('bufor przejścia 0:15')).toEqual([['Bufor przejścia', 15]])
    expect(names('bufor przejścia 90')).toEqual([['Bufor przejścia', 'Najdłużej 30 min.']])
    expect(names('tolerancja 25 %')).toEqual([['Tolerancja trafności', 25]])
    expect(names('tolerancja 25 min')).toEqual([])
    expect(names('budżet pracy 300')).toEqual([])
    expect(names('skala interfejsu 125')).toEqual([])
    expect(names('wyłącz woda')).toEqual([['Przypomnienie o wodzie', false]])
    expect(names('ukryj na nagraniach')).toEqual([['Na nagraniach ekranu', true]])
    expect(all.some((s) => s.write.kind === 'dated' && s.write.path[0] === 'dayTypes')).toBe(false)
    // „Pokaż pasek” is the app's own word for the bar – never the bar on recordings (what „włącz” / „wyłącz” of those would mean is not said).
    expect(names('pokaż pasek')).toEqual([['Pasek pulpitu', true]])
    expect(names('ukryj pasek')).toEqual([['Pasek pulpitu', false]])
    expect(names('pokaż panel')).toEqual([])
    expect(names('wyłącz udostępnianie')).toEqual([])
    expect(names('wyłącz nagrania')).toEqual([])
    expect(names('pokazuj na nagraniach')).toEqual([['Na nagraniach ekranu', false]])
    // Every one leads to a field the page has.
    expect(all.filter((s) => !SETTING_FIELDS.some((f) => f.id === s.field)).map((s) => s.key)).toEqual([])
    expect(quickSettings({ dataOpen: false, autostart: false, nightInstall: false }).every((s) => s.write.kind === 'pref')).toBe(true)
  })
})

describe('D1130: „Czego nie używasz?” z Ctrl K', () => {
  it('„macierz” prowadzi do listy w Ustawieniach, także gdy macierz jest schowana (wynik to mówi)', async () => {
    const s = stub({ schema: 1, general: { features: { matrix: false } } })
    await mount()
    await type('macierz')
    expect(selected()).toContain('Macierz')
    expect(selected()).toContain('ukryte · włączysz w ustawieniach · Moduły')
    await press()
    expect(useUi.getState()).toMatchObject({ page: 'settings', pick: { kind: 'setting', id: 'field-feature-matrix' } })
    expect(s.saves).toBe(0)
  })

  it('schowana strona i jej rekordy nie są wynikami – zostaje pole Ustawień', async () => {
    stub({ schema: 1, general: { features: { room: false, stats: false, routines: false } } })
    useData.setState({ routines: [{ id: 'r1', name: 'Poranna rutyna', normal: [], worse: [], archived: false }] as never })
    await mount()
    for (const [word, field] of [['pokój', 'Pokój'], ['statystyki', 'Statystyki'], ['rutyny', 'Rutyny']] as const) {
      await type(word)
      expect(hits().filter(([kind]) => kind === 'screen' || kind === 'routine'), word).toEqual([])
      expect(hits().some(([kind, text]) => kind === 'setting' && text!.startsWith(field)), word).toBe(true)
    }
    expect(q('search-input')!.getAttribute('placeholder')).toBe('Szukaj bloków, notatek, wydarzeń, szablonów, próśb, ustawień…')
    await type('poranna')
    expect(hits().filter(([kind]) => kind === 'routine')).toEqual([])
    await act(async () => useData.setState({ rd: rdFrom({}) }))
    expect(hits().filter(([kind]) => kind === 'routine')).toHaveLength(1)
    await type('rutyny')
    expect(hits().some(([kind]) => kind === 'screen')).toBe(true)
  })

  it('„wyłącz macierz” i „ukryj macierz” chowają od razu; „Cofnij” przywraca', async () => {
    const s = stub()
    await mount()
    await type('ukryj macierz')
    expect(selected()).toBe('Wyłącz „Macierz”od razu · teraz włączone')
    await type('wyłącz macierz')
    await press()
    expect(rdFrom(s.rd).general.features.matrix).toBe(false)
    expect(s.events).toEqual([])
    expect(toast()!.text).toBe('„Macierz”: wyłączone.')
    await act(async () => void toast()!.action!.run())
    await settle()
    expect(rdFrom(s.rd).general.features.matrix).toBe(true)
  })

  it('„Cofnij” nie rusza przełącznika zmienionego od tego czasu', async () => {
    const s = stub()
    await mount()
    await type('wyłącz pokój')
    await press()
    const undo = toast()!.action!.run
    s.rd = { schema: 1, general: { features: { room: true } } }
    useData.setState({ rd: rdFrom(s.rd), view: { ...useData.getState().view!, rd: s.rd } })
    await act(async () => void undo())
    await settle()
    expect(rdFrom(s.rd).general.features.room).toBe(true)
    expect(toast()!.text).toContain('zostaje tak, jak jest teraz')
  })
})

describe('D1124: zmiana z Ctrl K', () => {
  it('„bufor przejścia 10” + Enter: od jutra, „Od dziś” i „Cofnij” w dymku; „Cofnij” zdejmuje zaplanowaną zmianę', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia 10')
    expect(selected()).toBe('Ustaw „Bufor przejścia”: 10 minod jutra · teraz 5 min')
    // The setting itself stands beside: Enter on it still opens it.
    expect(hits().some(([kind, text]) => kind === 'setting' && text!.startsWith('Bufor przejścia'))).toBe(true)
    expect(document.body.textContent).toContain('Enter zmienia ustawienie')
    await press()
    expect(useSearch.getState().open).toBe(false)
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW)]).toEqual([5, 10])
    expect([toast()!.text, toast()!.also?.label, toast()!.action?.label]).toEqual(['„Bufor przejścia”: 10 min od jutra.', 'Od dziś', 'Cofnij'])
    expect(s.events).toEqual([])
    await button('toast-action')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW)]).toEqual([5, 5])
    expect((s.rd.settings as unknown[]).length).toBe(0)
  })

  it('„Od dziś”: jedna zmiana od dziś z migawką dnia; „Cofnij” wraca do poprzedniej wartości', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia 10')
    await press()
    await button('toast-also')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW)]).toEqual([10, 10])
    expect((s.rd.settings as Array<{ from: string }>).map((c) => c.from)).toEqual([TODAY])
    expect(s.events).toMatchObject([{ k: 'day.snapshot', day: TODAY, reason: 'today' }])
    expect([toast()!.text, toast()!.also, toast()!.action?.label]).toEqual(['„Bufor przejścia”: 10 min od dziś.', undefined, 'Cofnij'])
    vi.setSystemTime(new Date('2026-12-02T09:00:05+01:00'))
    await button('toast-action')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW)]).toEqual([5, 5])
    expect(s.events).toHaveLength(2)
  })

  it('przy zmianie zaplanowanej wcześniej na jutro „Od dziś” trzyma nową też od jutra, a „Cofnij” oddaje tamtą', async () => {
    const s = stub({ schema: 1, settings: [{ id: 'planned', from: TOMORROW, at: null, made: 1, patch: { transitionBufferMin: 8 } }] })
    await mount()
    await type('bufor przejścia 10')
    await press()
    await button('toast-also')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW)]).toEqual([10, 10])
    vi.setSystemTime(new Date('2026-12-02T09:00:05+01:00'))
    await button('toast-action')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW)]).toEqual([5, 8])
  })

  it('wartość poza zakresem albo ta, którą ustawienie ma – wiersz tylko prowadzi do pola, nic się nie zapisuje', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia 90')
    expect(selected()).toContain('„Bufor przejścia” – Najdłużej 30 min')
    await press()
    expect(useUi.getState().page).toBe('settings')
    expect(useUi.getState().pick).toMatchObject({ kind: 'setting', id: 'field-transitionBufferMin' })
    useUi.setState({ page: 'today', pick: null })
    await type('bufor przejścia 5')
    expect(selected()).toContain('„Bufor przejścia” – już 5 min')
    await press()
    expect(s.saves).toBe(0)
  })

  it('zwykły Enter na ustawieniu (bez wartości) dalej do niego prowadzi', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia')
    expect(hits().some(([kind]) => kind === 'action')).toBe(false)
    await press()
    expect(useUi.getState().pick).toMatchObject({ kind: 'setting', id: 'field-transitionBufferMin' })
    expect(s.saves).toBe(0)
  })

  it('ustawienia bez daty od razu: wspólne z „Cofnij”; przełącznik komputera z „Cofnij”', async () => {
    const s = stub()
    await mount()
    await type('przerwa po ciągłej pracy 2 h')
    expect(selected()).toBe('Ustaw „Przerwa po ciągłej pracy”: 2 hod razu · teraz 1 h 30 min')
    await press()
    expect(rdFrom(s.rd).general.breakAfterMin).toBe(120)
    expect([toast()!.text, toast()!.also]).toEqual(['„Przerwa po ciągłej pracy”: 2 h.', undefined])
    await button('toast-action')
    expect(rdFrom(s.rd).general.breakAfterMin).toBe(90)

    await type('wyłącz animacje')
    expect(selected()).toBe('Wyłącz „Animacje”od razu · teraz włączone')
    await press()
    expect(s.prefs.animations).toBe(false)
    expect(toast()!.text).toBe('„Animacje”: wyłączone.')
    await button('toast-action')
    expect(s.prefs.animations).toBe(true)

    await type('włącz uruchamiaj z windows')
    await press()
    expect(s.autostart).toBe(true)
    await button('toast-action')
    expect(s.autostart).toBe(false)
  })

  it('„pokaż pasek” włącza pasek, a nie widoczność na nagraniach ekranu', async () => {
    const s = stub()
    s.prefs = { ...s.prefs, desktopBar: false, hideFromCapture: true }
    useMachine.setState({ prefs: s.prefs })
    await mount()
    await type('pokaż pasek')
    expect(selected()).toBe('Włącz „Pasek pulpitu”od razu · teraz wyłączony')
    await press()
    expect([s.prefs.desktopBar, s.prefs.hideFromCapture]).toEqual([true, true])
    expect(toast()!.text).toBe('„Pasek pulpitu”: włączony.')
    await button('toast-action')
    expect([s.prefs.desktopBar, s.prefs.hideFromCapture]).toEqual([false, true])
  })

  it('pasek schowany „×”: wiersz mówi „schowany”, a „Cofnij” chowa go z powrotem i nie wyłącza ustawienia', async () => {
    const s = stub()
    s.prefs = { ...s.prefs, desktopBar: true }
    s.barClosed = true
    useMachine.setState({ prefs: s.prefs })
    useWidget.setState({ view: { ...noFolderView(), barClosed: true } })
    await mount()
    await type('wyłącz pasek pulpitu')
    expect(selected()).toContain('„Pasek pulpitu” – już schowany')
    await type('włącz pasek pulpitu')
    expect(selected()).toBe('Włącz „Pasek pulpitu”od razu · teraz schowany')
    await press()
    expect([s.prefs.desktopBar, s.barClosed]).toEqual([true, false])
    await button('toast-action')
    expect([s.prefs.desktopBar, s.barClosed]).toEqual([true, true])
  })

  it('tuż po 04:00, gdy widok ma jeszcze wczorajszy dzień: „Cofnij” nie usuwa zmiany, która już działa, i mówi to zwykłym dymkiem', async () => {
    const s = stub()
    await mount()
    vi.setSystemTime(new Date('2026-12-03T03:59:50+01:00'))
    await type('bufor przejścia 10')
    await press()
    expect((s.rd.settings as Array<{ from: string }>).map((c) => c.from)).toEqual([TOMORROW])
    vi.setSystemTime(new Date('2026-12-03T04:00:05+01:00'))
    await button('toast-action')
    expect((s.rd.settings as unknown[]).length).toBe(1)
    expect(toast()).toMatchObject({ kind: 'info', text: expect.stringContaining('Tej zmiany nie da się już wycofać') })
  })

  it('tuż po 04:00 „od jutra” liczy się od nowego dnia, a „Od dziś” wcześniejszej zmiany niczego nie dopisuje', async () => {
    const s = stub()
    await mount()
    vi.setSystemTime(new Date('2026-12-03T03:59:50+01:00'))
    await type('bufor przejścia 10')
    await press()
    vi.setSystemTime(new Date('2026-12-03T04:00:05+01:00'))
    await button('toast-also')
    expect([(s.rd.settings as unknown[]).length, s.events.length, toast()!.text]).toEqual([1, 0, '„Bufor przejścia”: 10 min od dziś.'])
    await type('bufor przejścia 15')
    await press()
    expect((s.rd.settings as Array<{ from: string }>).map((c) => c.from)).toEqual([TOMORROW, '2026-12-04'])
  })

  it('po „Od dziś” na stosie jest jedna zmiana: drugie Ctrl+Z cofa wcześniejszą, nie przepada', async () => {
    const s = stub()
    await mount()
    await type('przerwa po ciągłej pracy 2 h')
    await press()
    await type('bufor przejścia 10')
    await press()
    await button('toast-also')
    const ctrlZ = async () => {
      vi.setSystemTime(Date.now() + 5000)
      await act(async () => (undoLast(), await undoSettled()))
      await settle()
    }
    await ctrlZ()
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW), rdFrom(s.rd).general.breakAfterMin]).toEqual([5, 5, 120])
    expect(toast()!.text).toBe('Cofnięto: „Bufor przejścia”: 10 min od dziś')
    await ctrlZ()
    expect(rdFrom(s.rd).general.breakAfterMin).toBe(90)
  })

  it('„Od dziś”, gdy dnia nie da się odczytać: nic nie zapisuje i mówi to, a dymek „od jutra” zostaje z oboma przyciskami – drugie kliknięcie zapisuje (D1117)', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia 10')
    await press()
    const saves = s.saves
    s.unread = true
    await button('toast-also')
    expect([s.saves, s.events.length, valueOn(s.rd, TODAY)]).toEqual([saves, 0, 5])
    const planned = () => useUi.getState().toasts.find((t) => t.text.endsWith('od jutra.'))
    expect([planned()?.also?.label, planned()?.action?.label]).toEqual(['Od dziś', 'Cofnij'])
    s.unread = false
    await button('toast-also')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW), s.events.length]).toEqual([10, 10, 1])
    expect(planned()).toBeUndefined()
  })

  it('„Cofnij” po „Od dziś”, gdy dnia nie da się odczytać: nic nie zapisuje, mówi to i zostaje do ponowienia', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia 10')
    await press()
    await button('toast-also')
    const saves = s.saves
    s.unread = true
    vi.setSystemTime(new Date('2026-12-02T09:00:05+01:00'))
    await button('toast-action')
    expect([s.saves, s.events.length, valueOn(s.rd, TODAY)]).toEqual([saves, 1, 10])
    expect(toast()).toMatchObject({ kind: 'error', text: expect.stringContaining('Nie cofnięto'), action: { label: 'Cofnij' } })
    s.unread = false
    await button('toast-action')
    expect([valueOn(s.rd, TODAY), valueOn(s.rd, TOMORROW), s.events.length]).toEqual([5, 5, 2])
  })

  it('zmiana „od jutra” wycofana tymczasem w Ustawieniach: „Cofnij” mówi, że już jej nie ma', async () => {
    const s = stub()
    await mount()
    await type('bufor przejścia 10')
    await press()
    s.rd = { ...s.rd, settings: [] }
    useData.setState({ view: { ...useData.getState().view!, rd: s.rd } as DataView, rd: rdFrom(s.rd) })
    await button('toast-action')
    expect(toast()!.text).toContain('Tej zmiany już nie ma')
  })

  it('ustawienie znalezione też zwykłym szukaniem: wiersz z powodem stoi zamiast niego i jest wybrany', async () => {
    const s = stub()
    s.prefs = { ...s.prefs, desktopBar: true, barBackWithMain: true }
    useMachine.setState({ prefs: s.prefs })
    await mount()
    await type('włącz pasek')
    expect(selected()).toContain('„Pasek pulpitu” – już włączony')
    expect(hits().filter(([kind, text]) => kind === 'setting' && text!.includes('Pasek pulpitu'))).toHaveLength(1)
    await press()
    expect(useUi.getState().pick).toMatchObject({ kind: 'setting', id: 'field-bar' })
  })

  it('zmienione od tego czasu: „Cofnij” tego nie rusza i mówi o tym', async () => {
    const s = stub()
    await mount()
    await type('przerwa po ciągłej pracy 2 h')
    await press()
    s.rd = { ...s.rd, general: { breakAfterMin: 45 } }
    useData.setState({ view: { ...useData.getState().view!, rd: s.rd } as DataView, rd: rdFrom(s.rd) })
    await button('toast-action')
    expect(rdFrom(s.rd).general.breakAfterMin).toBe(45)
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Ustawienie zmieniło się od tego czasu – zostaje tak, jak jest teraz.')
  })

  it('moduł: od razu, z wpisem w dzienniku dnia; „Cofnij” włącza z powrotem', async () => {
    const s = stub()
    await mount()
    await type('wyłącz gra')
    await press()
    expect(rdFrom(s.rd).general.modules.game).toBe(false)
    expect(s.events).toMatchObject([{ k: 'module.set', module: 'game', on: false }])
    await button('toast-action')
    expect(rdFrom(s.rd).general.modules.game).toBe(true)
  })

  it('nazwane wpisanymi słowami coś innego zostaje wybrane pierwsze (blok, sprawa o tej nazwie)', async () => {
    stub()
    await mount()
    useData.setState({ requests: [{ id: 'r1', kind: 'task', title: 'Bufor przejścia 10', person: '', note: '', state: 'queued', list: 'inbox', createdAt: 1, steps: [], doneAt: null, day: null, block: null, listDay: null, dueDate: null, doDate: null, priority: null, estimateMin: 30, repeat: null } as never] })
    await type('bufor przejścia 10')
    expect(selected()).toContain('Bufor przejścia 10')
    expect(hits().some(([kind]) => kind === 'action')).toBe(true)
  })

  it('telefon: bez wierszy zmiany (jak działania D1081)', async () => {
    stub()
    await mount(true)
    await type('bufor przejścia 10')
    expect(hits().some(([kind]) => kind === 'action')).toBe(false)
  })
})
