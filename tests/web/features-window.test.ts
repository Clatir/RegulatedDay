// @vitest-environment jsdom
/**
 * D1130: a function put away in „Czego nie używasz?” in the window – the list of the settings itself (a tick is a function you see, as in the accepted
 * mock-up), the side menu and the digits, the screen that is open, „Sprawy” without the matrix, the celebration of the room.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, EventIn, RawRecord, RdApi } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import type { FeatureId } from '@shared/model/features'
import { rdFrom } from '@shared/model/rd'
import { noFolderView } from '@shared/widget'
import { App, useHotkeys } from '@renderer/app/App'
import { SideMenu } from '@renderer/app/SideMenu'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { Celebration } from '@renderer/features/game/Celebration'
import { ModulesSection } from '@renderer/features/settings/SharedSettings'
import { useData } from '@renderer/store/data'
import { useGame } from '@renderer/store/game'
import { useMachine } from '@renderer/store/machine'
import { closeToast, useUi } from '@renderer/store/ui'
import { useWidget } from '@renderer/store/widget'
import { useWizard } from '@renderer/features/wizard/wizardStore'

vi.mock('@renderer/features/today/TodayPage', () => ({ TodayPage: () => 'plan dnia' }))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const TODAY = '2026-12-02'
const START = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(node: ReactNode) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
  await settle()
}
const click = async (id: string) => {
  await act(async () => q(id)!.click())
  await settle()
}

/** The window over rd.json: its edits are laid as the folder would lay them. */
function stub(raw: RawRecord = { schema: 1 }) {
  const state = { rd: raw, events: [] as EventIn[], sent: [] as EditEntry[], celebrated: [] as string[] }
  const view = (): DataView => ({ status: 'open', today: TODAY, folder: '/rd', rd: state.rd, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, computers: [], problems: [] }) as unknown as DataView
  const api: Partial<RdApi> = {
    edit: async (entries) => {
      state.sent.push(...entries)
      for (const e of entries) for (const ed of e.edits) state.rd = setAt(state.rd, ed.path, ed.value) as RawRecord
      return entries.map(() => ({ status: 'applied' as const }))
    },
    dataView: async () => view(),
    logEvents: async (events) => (state.events.push(...events), events.map((_, i) => `e${i}`)),
    celebrated: async (keys) => void state.celebrated.push(...keys)
  }
  ;(window as unknown as { rd: RdApi }).rd = new Proxy(api as RdApi, { get: (t, name) => (t as never as Record<string, unknown>)[String(name)] ?? (String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
  useData.setState({ view: view(), rd: rdFrom(state.rd) })
  return state
}
const away = (...ids: FeatureId[]): RawRecord => ({ schema: 1, general: { features: Object.fromEntries(ids.map((id) => [id, false])) } })

beforeEach(() => {
  localStorage.clear()
  useUi.setState({ page: 'today', day: null, focus: null, pick: null, from: null })
  useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS }, loaded: true })
  useWizard.setState({ open: false, asked: true })
  useWidget.setState({ view: null })
  useGame.setState({ game: null, loaded: false, failed: false })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState(START, true)
})

describe('lista „Czego nie używasz?” w Ustawieniach → Moduły', () => {
  it('siedem pozycji z ptaszkiem, pod nazwą szare słowa, na końcu „Dane zostają…”', async () => {
    stub()
    await mount(createElement(ModulesSection))
    const list = q('settings-features')!
    expect(list.querySelector('h3')!.textContent).toBe('Czego nie używasz?')
    const rows = [...list.querySelectorAll('[data-testid^="field-feature-"]')]
    expect(rows.map((r) => r.textContent)).toEqual([
      'Cele miesiącakrok w planie porannym i pasek w „Tygodniu”',
      '„Strona B tygodnia”krok w poniedziałek rano',
      'Pokójstrona w menu',
      'Statystykistrona w menu',
      'Macierzwidok w „Sprawach”',
      'Rutynystrona w menu, kroki do odhaczania i pytania o nie',
      '„Ocena puli”przycisk pod „⋯” na pasku'
    ])
    expect([...list.querySelectorAll('input')].map((i) => i.checked)).toEqual(Array(7).fill(true))
    expect(list.lastElementChild!.textContent).toBe('Dane zostają. Po włączeniu wszystko wraca.')
  })

  it('odznaczenie zapisuje jedno pole rd.json od razu, bez zdarzenia dnia; włączenie wraca', async () => {
    const state = stub({ schema: 1, general: { modules: { game: true }, przyszle: 1 } })
    await mount(createElement(ModulesSection))
    await click('feature-matrix')
    expect(state.sent.flatMap((e) => e.edits.map((x) => [x.path.join('.'), x.value]))).toEqual([['general.features.matrix', false]])
    expect(state.rd).toMatchObject({ general: { modules: { game: true }, przyszle: 1, features: { matrix: false } } })
    expect((q('feature-matrix') as HTMLInputElement).checked).toBe(false)
    expect(state.events).toEqual([])
    await click('feature-matrix')
    expect(rdFrom(state.rd).general.features.matrix).toBe(true)
  })

  it('„Pokój” schowany znika też z opisu modułu „Gra”', async () => {
    stub(away('room'))
    await mount(createElement(ModulesSection))
    expect(q('field-module-game')!.textContent).toContain('Nuty i passa.')
    expect(q('field-module-game')!.textContent).not.toContain('Pokój')
  })
})

describe('strony: menu, cyfry i otwarty ekran', () => {
  const Keys = () => (useHotkeys(), null)
  const digit = (n: number) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { code: `Digit${n}`, key: String(n), ctrlKey: true, bubbles: true, cancelable: true })))

  it('schowane strony wychodzą z menu, pozostałe mają swoje cyfry', async () => {
    stub(away('stats', 'routines', 'room'))
    await mount(createElement(SideMenu, { page: 'today' }))
    const items = [...q('side-menu')!.querySelectorAll('[data-testid^="nav-"]')].map((b) => b.textContent)
    expect(items).toEqual(['DziśCtrl+1', 'KalendarzCtrl+2', 'TydzieńCtrl+3', 'SprawyCtrl+5', 'SzablonyCtrl+6', 'HistoriaCtrl+9', 'UstawieniaCtrl+,', 'SzukajCtrl+K', 'SkrótyF1'])
  })

  it('Ctrl z cyfrą schowanej strony nic nie robi, sąsiednie działają', async () => {
    stub(away('stats'))
    await mount(createElement(Keys))
    digit(5)
    expect(useUi.getState().page).toBe('requests')
    digit(4)
    expect(useUi.getState().page).toBe('requests')
    act(() => useData.setState({ rd: rdFrom({}) }))
    digit(4)
    expect(useUi.getState().page).toBe('stats')
  })

  it('strona schowana, gdy jest otwarta: okno przechodzi do „Dziś”', async () => {
    stub()
    useUi.setState({ page: 'room' })
    await mount(createElement(App))
    expect(q('page-room')).not.toBeNull()
    await act(async () => useData.setState({ rd: rdFrom(away('room')) }))
    expect(q('page-room')).toBeNull()
    expect(q('page-today')!.textContent).toContain('plan dnia')
    expect(useUi.getState().page).toBe('today')
    expect(q('nav-room')).toBeNull()
  })
})

describe('„Macierz” w „Sprawach”', () => {
  it('schowana: listy bez przełącznika, zapamiętany widok zostaje i wraca z nią', async () => {
    localStorage.setItem('rd.casesView', 'matrix')
    stub(away('matrix'))
    await mount(createElement(CasesPage))
    expect(q('cases-view')).toBeNull()
    expect(localStorage.getItem('rd.casesView')).toBe('matrix')
    await act(async () => useData.setState({ rd: rdFrom({}) }))
    expect(q('cases-view-matrix')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('nowa prośba przy schowanej: dopisana na listach, a macierz po włączeniu dalej jest widokiem „Spraw”', async () => {
    localStorage.setItem('rd.casesView', 'matrix')
    const state = stub(away('matrix'))
    await mount(createElement(CasesPage))
    await act(async () => useUi.setState({ pick: { kind: 'command', id: 'newRequest' } as never }))
    await settle()
    expect(state.sent.some((e) => e.rel.startsWith('requests/'))).toBe(true)
    expect(localStorage.getItem('rd.casesView')).toBe('matrix')
    await act(async () => useData.setState({ rd: rdFrom({}) }))
    expect(q('cases-view-matrix')!.getAttribute('aria-pressed')).toBe('true')
  })
})

describe('świętowanie: nowe rzeczy pokoju', () => {
  const room = { key: 'room:plant', kind: 'room', date: TODAY, streak: null, item: { id: 'plant', name: 'Roślina', notes: 30 } }
  const streak = { key: 'streak:7', kind: 'streak', date: TODAY, streak: 7, item: null }
  it('„Pokój” schowany: rzecz pokoju czeka nieodhaczona, passa jest; po włączeniu przychodzi', async () => {
    const state = stub(away('room'))
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    useWidget.setState({ view: { ...noFolderView(), day: TODAY } })
    useGame.setState({ game: { due: [room, streak] } as never, loaded: true })
    await mount(createElement(Celebration))
    expect(state.celebrated).toEqual(['streak:7'])
    await click('celebration')
    expect(q('celebration')).toBeNull()
    await act(async () => useData.setState({ rd: rdFrom({}) }))
    expect(q('celebration')!.textContent).toContain('Nowe w pokoju')
    expect(state.celebrated).toEqual(['streak:7', 'room:plant'])
    // Put away while it shows: gone at once.
    await act(async () => useData.setState({ rd: rdFrom(away('room')) }))
    expect(q('celebration')).toBeNull()
  })
})
