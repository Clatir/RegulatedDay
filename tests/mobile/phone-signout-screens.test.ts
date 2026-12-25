// @vitest-environment jsdom
// P-5 (review U-1, X-2; D835): „Wyloguj” in the phone's settings and „wyloguj” on the folder's screen – one shared two-step
// button: the first touch asks with the number of changes (D873's forms) and „Anuluj” (D876), `signOut` only after the second; the
// sign-in expired with changes waiting – „Zaloguj ponownie” first: the screen's one (T4746), never a second in the question. The
// phone's module stubbed (its real flow: `phone-signout-folder.test.ts`).
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { FoundFolder } from '../../src/mobile/sync/folders'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { signIn, signOut, usePhone } from '../../src/mobile/phone'
import { FirstSyncScreen, FolderScreen } from '../../src/mobile/app/Connect'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'

const pending = vi.hoisted(() => ({ n: 3, links: 0 }))

vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signIn: vi.fn(async () => true),
  signOut: vi.fn(async () => null),
  pendingChanges: vi.fn(() => pending.n),
  linksWaiting: vi.fn(() => pending.links),
  chooseFolder: vi.fn(async () => true),
  backToFolder: vi.fn(),
  searchFolders: vi.fn(async () => undefined)
}))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement

beforeEach(() => {
  el = document.createElement('div')
  document.body.appendChild(el)
  vi.clearAllMocks()
  pending.n = 3
  pending.links = 0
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
const SYNC = { lastSync: null, progress: null, copies: [], failed: [], left: [] }
const folder = (id: string, path: string): FoundFolder => ({ id, name: path.split('/').pop()!, path, devices: [], settingsRead: true })
const a = folder('A', 'Dokumenty/Regulated Day')
const b = folder('B', 'Archiwum/RD stary')

function folderScreen(state: 'offline' | 'auth' | 'idle', withCopy = true): void {
  usePhone.setState({
    phase: 'folder',
    account: 'konto@example.com',
    folder: withCopy ? { id: 'A', name: a.name, path: a.path } : null,
    found: [a, b],
    searching: false,
    busy: false,
    message: null,
    discard: null,
    back: withCopy,
    expired: false,
    sync: { ...SYNC, state, pending: 3, message: null }
  })
  render(FolderScreen)
}

describe('P-5: wylogowanie z ekranu folderu jak w ustawieniach telefonu', () => {
  for (const state of ['offline', 'auth'] as const) {
    it(`3 niewysłane zmiany (${state}): „wyloguj” najpierw pyta z liczbą zmian, signOut dopiero po potwierdzeniu`, async () => {
      folderScreen(state)
      act(() => byId('phone-folder-signout')!.click())
      expect(signOut).not.toHaveBeenCalled()
      expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – 3 zmiany przepadną')
      await act(async () => byId('phone-folder-signout-confirm')!.click())
      // The number asked about goes with it: more left after the last run are asked about again.
      expect(signOut).toHaveBeenCalledWith({ lose: 3 })
    })
  }

  /** The „Zaloguj ponownie” buttons on the screen: one – the screen's own (T4746), before the question's „Wyloguj – …”. */
  const signInFirst = (): void => {
    const buttons = [...el.querySelectorAll('button')]
    expect(buttons.filter((x) => x.textContent === 'Zaloguj ponownie')).toHaveLength(1)
    const ids = buttons.map((x) => x.getAttribute('data-testid'))
    expect(ids.indexOf('phone-folder-signin')).toBeGreaterThanOrEqual(0)
    expect(ids.indexOf('phone-folder-signin')).toBeLessThan(ids.indexOf('phone-folder-signout-confirm'))
  }

  it('logowanie wygasło, zmiany czekają: „Zaloguj ponownie” przed „Wyloguj – N zmian przepadnie” – jeden na ekranie', () => {
    folderScreen('auth')
    act(() => byId('phone-folder-signout')!.click())
    signInFirst()
    act(() => byId('phone-folder-signin')!.click())
    expect(signIn).toHaveBeenCalledOnce()
    expect(signOut).not.toHaveBeenCalled()
  })

  it('logowanie wygasło przy szukaniu folderu (expired, przebieg nie w stanie auth): też „Zaloguj ponownie” przed „Wyloguj” – jeden na ekranie', () => {
    folderScreen('offline')
    // The folders' search was refused with the sign-in (D841) – the sync's line still says the last run's state.
    act(() => usePhone.setState({ expired: true }))
    act(() => byId('phone-folder-signout')!.click())
    signInFirst()
  })

  it('„Anuluj” przy pytaniu na ekranie folderu (D876): pytanie znika, nic nie wylogowane', () => {
    folderScreen('offline')
    act(() => byId('phone-folder-signout')!.click())
    expect(byId('phone-folder-signout-cancel')?.textContent).toBe('Anuluj')
    act(() => byId('phone-folder-signout-cancel')!.click())
    expect(byId('phone-folder-signout-confirm')).toBeNull()
    expect(byId('phone-folder-signout')).not.toBeNull()
    expect(signOut).not.toHaveBeenCalled()
  })

  it('bez zmian: pytanie „kopia folderu zniknie z telefonu”', () => {
    pending.n = 0
    folderScreen('idle')
    act(() => byId('phone-folder-signout')!.click())
    expect(signOut).not.toHaveBeenCalled()
    expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – kopia folderu zniknie z telefonu')
  })

  it('czekający link (D1128) przepadnie jak zmiana: pytanie z liczbą, także bez folderu na telefonie', async () => {
    pending.links = 1
    folderScreen('idle')
    act(() => byId('phone-folder-signout')!.click())
    expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – 4 zmiany przepadną')
    act(() => root?.unmount())
    folderScreen('idle', false)
    act(() => byId('phone-folder-signout')!.click())
    expect(signOut).not.toHaveBeenCalled()
    expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – 1 zmiana przepadnie')
    await act(async () => byId('phone-folder-signout-confirm')!.click())
    expect(signOut).toHaveBeenCalledWith({ lose: 1 })
  })

  it('pierwsze łączenie (bez folderu na telefonie): jedno dotknięcie', async () => {
    pending.n = 0
    folderScreen('idle', false)
    await act(async () => byId('phone-folder-signout')!.click())
    expect(signOut).toHaveBeenCalledWith({ lose: 0 })
  })

  it('signOut odmawia (więcej zmian po ostatnim przebiegu): pytanie z nową liczbą', async () => {
    folderScreen('offline')
    vi.mocked(signOut).mockResolvedValueOnce(5)
    act(() => byId('phone-folder-signout')!.click())
    await act(async () => byId('phone-folder-signout-confirm')!.click())
    expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – 5 zmian przepadnie')
  })

  it('ustawienia telefonu: ten sam przycisk – pierwsze dotknięcie „Wyloguj” tylko pyta', async () => {
    pending.n = 1
    usePhone.setState({ account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, busy: false, sync: { ...SYNC, state: 'offline', pending: 1, message: null } })
    render(PhoneSettings)
    act(() => byId('phone-signout')!.click())
    expect(signOut).not.toHaveBeenCalled()
    expect(byId('phone-signout-confirm')?.textContent).toBe('Wyloguj – 1 zmiana przepadnie')
    await act(async () => byId('phone-signout-confirm')!.click())
    expect(signOut).toHaveBeenCalledWith({ lose: 1 })
  })

  it('P11: uzbrojony przycisk utraty zmian ma kolor niebezpieczeństwa – nie neutralne `text-fg` i `border-line-strong` (Tailwind: późniejsza klasa wygrywa)', () => {
    pending.n = 2
    usePhone.setState({ account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, busy: false, sync: { ...SYNC, state: 'idle', pending: 2, message: null } })
    render(PhoneSettings)
    act(() => byId('phone-signout')!.click())
    const cls = byId('phone-signout-confirm')!.className
    expect(cls).toContain('border-danger')
    expect(cls).toContain('text-danger')
    expect(cls).not.toContain('text-fg')
    expect(cls).not.toContain('border-line-strong')
    expect(byId('phone-signout-cancel')!.className).toContain('text-fg')
  })

  it('wylogowanie pada (pęk kluczy, pamięć telefonu): przyczyna na ekranie – nie tylko w konsoli (przegląd scalenia, T4794)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    folderScreen('offline')
    vi.mocked(signOut).mockRejectedValueOnce(new Error('Pęk kluczy iOS odmówił usunięcia logowania.'))
    act(() => byId('phone-folder-signout')!.click())
    await act(async () => byId('phone-folder-signout-confirm')!.click())
    expect(byId('phone-message')?.textContent).toBe('Nie udało się wylogować: Pęk kluczy iOS odmówił usunięcia logowania.')
    // The question stays – touchable again.
    expect(byId('phone-folder-signout-confirm')!.disabled).toBe(false)
  })
})

describe('P40: ekran pierwszej kopii – tor paska postępu', () => {
  it('tor w kolorze linii (raised = panel w 6a, tor byłby niewidoczny), wypełnienie w akcencie', () => {
    usePhone.setState({ account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, busy: false, sync: { ...SYNC, state: 'syncing', pending: 0, message: null, progress: { done: 3, total: 120 } } })
    render(FirstSyncScreen)
    const track = byId('phone-first-sync')!.firstElementChild as HTMLElement
    expect(track.className).toContain('bg-line')
    expect(track.className).not.toContain('bg-raised')
    expect((track.firstElementChild as HTMLElement).className).toContain('bg-accent')
  })
})
