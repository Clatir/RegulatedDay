// @vitest-environment jsdom
// TELN2 + TELN3 together (T4746): the sign-in to be given again – refused by a run (`sync.state` „auth”, D867) or outside the runs
// (`expired`, the folders' search – D841) – has one „Zaloguj ponownie” on every screen: the window's banner over „Telefon
// i synchronizacja”, the folder screen's own button; the armed „Wyloguj” (D835, D876) never adds a second.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { FoundFolder } from '../../src/mobile/sync/folders'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { resetBanners } from '../../src/mobile/banners'
import { signIn, usePhone, type PhoneState } from '../../src/mobile/phone'
import { FolderScreen } from '../../src/mobile/app/Connect'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'
import { SyncMessageBanner } from '../../src/mobile/app/Shell'

const pending = vi.hoisted(() => ({ n: 2 }))
vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signIn: vi.fn(async () => true),
  signOut: vi.fn(async () => null),
  syncNow: vi.fn(async () => undefined),
  pendingChanges: vi.fn(() => pending.n),
  searchFolders: vi.fn(async () => undefined)
}))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', signingExpiry: null, phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  resetBanners()
  vi.clearAllMocks()
  pending.n = 2
  el = document.createElement('div')
  document.body.appendChild(el)
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
})

const render = (screen: FunctionComponent) =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(screen))
  })
const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const signIns = () => [...el.querySelectorAll('button')].filter((b) => b.textContent === 'Zaloguj ponownie')
const SYNC = { pending: 2, lastSync: null, progress: null, copies: [], failed: [], left: [] }
const a: FoundFolder = { id: 'A', name: 'Regulated Day', path: 'Dokumenty/Regulated Day', devices: [], settingsRead: true }
const b: FoundFolder = { id: 'B', name: 'RD stary', path: 'Archiwum/RD stary', devices: [], settingsRead: true }
const OPEN = { id: 'A', name: a.name, path: a.path }

/** The window over „Telefon i synchronizacja”: the banner under the sync line and the settings. */
const Window = () => createElement('div', null, createElement(SyncMessageBanner), createElement(PhoneSettings))

function state(patch: Partial<PhoneState>): void {
  usePhone.setState({ account: 'konto@example.com', folder: OPEN, busy: false, message: null, discard: null, back: true, expired: false, ...patch })
}

describe('okno: jeden „Zaloguj ponownie” – baner (D867, T4746)', () => {
  it('odmowa w przebiegu („auth”), „Wyloguj” uzbrojone: przycisk banera i pytanie z „Anuluj”, bez drugiego „Zaloguj ponownie”', () => {
    state({ sync: { ...SYNC, state: 'auth', message: null } })
    render(Window)
    expect(signIns()).toHaveLength(1)
    act(() => byId('phone-signout')!.click())
    expect(byId('phone-signout-confirm')?.textContent).toBe('Wyloguj – 2 zmiany przepadną')
    expect(byId('phone-signout-cancel')?.textContent).toBe('Anuluj')
    expect(signIns()).toHaveLength(1)
    act(() => byId('phone-sync-message-action')!.click())
    expect(signIn).toHaveBeenCalledOnce()
  })

  it('odmowa przy szukaniu folderów (expired), potem przebieg bez sieci: baner logowania stoi dalej', () => {
    state({ expired: true, sync: { ...SYNC, state: 'offline', message: null } })
    render(Window)
    expect(byId('phone-sync-message')?.textContent).toContain('Logowanie do OneDrive wygasło')
    expect(signIns()).toHaveLength(1)
    expect(byId('phone-sync-message-dismiss')).toBeNull()
    // Signed in again (or a run went through): the banner goes.
    act(() => usePhone.setState({ expired: false }))
    expect(byId('phone-sync-message')).toBeNull()
  })
})

describe('ekran folderu: jeden „Zaloguj ponownie” – jego własny (D841, D867, T4746)', () => {
  it('szukanie odmówione (expired, brak listy): „Zaloguj ponownie” i „Szukaj ponownie”; uzbrojone „wyloguj” nie dodaje drugiego', () => {
    state({ phase: 'folder', found: null, searching: false, expired: true, message: 'x', sync: { ...SYNC, state: 'idle', message: null } })
    render(FolderScreen)
    expect(byId('phone-folder-failed')).not.toBeNull()
    expect(byId('phone-folder-search')).not.toBeNull()
    expect(signIns().map((x) => x.getAttribute('data-testid'))).toEqual(['phone-folder-signin'])
    act(() => byId('phone-folder-signout')!.click())
    expect(signIns().map((x) => x.getAttribute('data-testid'))).toEqual(['phone-folder-signin'])
  })

  it('zmiany nie poszły przed innym folderem, logowanie wygasło: jeden – przy liście', () => {
    state({ phase: 'folder', found: [a, b], searching: false, discard: { id: 'B', pending: 2 }, sync: { ...SYNC, state: 'auth', message: null } })
    render(FolderScreen)
    act(() => byId('phone-folder-1')!.click())
    // The card touched drops the question (T4196); asked again – the state as after the choice.
    act(() => usePhone.setState({ discard: { id: 'B', pending: 2 } }))
    expect(byId('phone-folder-pending')).not.toBeNull()
    expect(signIns()).toHaveLength(1)
    act(() => byId('phone-folder-signout')!.click())
    expect(signIns()).toHaveLength(1)
  })

  it('w trakcie szukania po odmowie: bez „Zaloguj ponownie” – logowanie zaczęłoby drugie szukanie obok (przegląd scalenia, T4791)', () => {
    state({ phase: 'folder', found: null, searching: true, expired: true, sync: { ...SYNC, state: 'auth', message: null } })
    render(FolderScreen)
    expect(byId('phone-folder-searching')).not.toBeNull()
    expect(signIns()).toHaveLength(0)
    // The search refused again: its one button back.
    act(() => usePhone.setState({ searching: false }))
    expect(signIns().map((x) => x.getAttribute('data-testid'))).toEqual(['phone-folder-signin'])
  })

  for (const run of ['offline', 'error'] as const)
    it(`zmiany nie poszły (${run}), odmowa sprzed (expired): „Spróbuj ponownie” i jeden „Zaloguj ponownie”, bez „Połącz – … przepadną” – logowanie może je jeszcze wysłać (T4194, T4799, przegląd scalenia r2 – T4824)`, () => {
      state({ phase: 'folder', found: [a, b], searching: false, expired: true, sync: { ...SYNC, state: run, message: null } })
      render(FolderScreen)
      act(() => byId('phone-folder-1')!.click())
      act(() => usePhone.setState({ discard: { id: 'B', pending: 2 } }))
      expect(byId('phone-folder-pending')?.textContent).toContain(run === 'offline' ? 'Połącz się z internetem i zaloguj się ponownie, żeby wysłać zmiany.' : 'Zaloguj się ponownie, żeby wysłać zmiany.')
      expect(byId('phone-folder-pending')?.textContent).not.toContain('przepadną')
      expect(byId('phone-folder-retry')?.textContent).toBe('Spróbuj ponownie')
      expect(byId('phone-folder-discard')).toBeNull()
      expect(el.textContent).not.toContain('Połącz – 2 zmiany przepadną')
      expect(signIns().map((x) => x.getAttribute('data-testid'))).toEqual(['phone-folder-signin'])
    })

  it('zmiany nie poszły bez sieci, bez odmowy: „Spróbuj ponownie” i „Połącz – … przepadną” zostają (T4178, T4196)', () => {
    state({ phase: 'folder', found: [a, b], searching: false, expired: false, sync: { ...SYNC, state: 'offline', message: null } })
    render(FolderScreen)
    act(() => byId('phone-folder-1')!.click())
    act(() => usePhone.setState({ discard: { id: 'B', pending: 2 } }))
    expect(byId('phone-folder-pending')?.textContent).toContain('połącz się z internetem i spróbuj ponownie')
    expect(byId('phone-folder-retry')?.textContent).toBe('Spróbuj ponownie')
    expect(byId('phone-folder-discard')?.textContent).toBe('Połącz – 2 zmiany przepadną')
    expect(signIns()).toHaveLength(0)
  })

  it('bez odmowy: żadnego „Zaloguj ponownie”', () => {
    state({ phase: 'folder', found: [a, b], searching: false, sync: { ...SYNC, state: 'offline', message: null } })
    render(FolderScreen)
    expect(signIns()).toHaveLength(0)
  })
})
