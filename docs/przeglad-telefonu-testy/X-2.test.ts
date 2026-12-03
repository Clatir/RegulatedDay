// @vitest-environment jsdom
// X-2 – docelowo: tests/mobile/ (np. dopisać do tests/mobile/phone-screens.test.ts; importy jak z tego katalogu).
// Uruchomienie: npx vitest run tests/mobile/X-2.test.ts --reporter=dot
// Na fa5417cc pada (drugi test; pierwszy – stan odniesienia w „Telefon” – przechodzi):
//   AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
//   ❯ expect(signOut).not.toHaveBeenCalled()  – „wyloguj” na ekranie folderu (back = true, 1 zmiana czeka) woła signOut() od razu.
// Po poprawce test zależy od wybranej opcji: pytanie jak w „Telefon” (signOut dopiero po drugim dotknięciu) albo brak „wyloguj” przy otwartym folderze.
// X-2: „wyloguj” on the folder's screen (folder open, changes not sent) – asked first like „Wyloguj” in the phone's settings (D825 p. 2).
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { FoundFolder } from '../../src/mobile/sync/folders'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { signOut, usePhone } from '../../src/mobile/phone'
import { FolderScreen } from '../../src/mobile/app/Connect'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'

vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signOut: vi.fn(async () => undefined),
  pendingChanges: vi.fn(() => 1),
  signIn: vi.fn(async () => true),
  chooseFolder: vi.fn(async () => true),
  backToFolder: vi.fn(),
  searchFolders: vi.fn(async () => undefined)
}))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  el = document.createElement('div')
  document.body.appendChild(el)
  vi.clearAllMocks()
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
const SYNC = { pending: 1, lastSync: null, progress: null, copies: [], failed: [] }
const folder = (id: string, path: string): FoundFolder => ({ id, name: path.split('/').pop()!, path, devices: [], settingsRead: true })

describe('X-2: wylogowanie z ekranu folderu przy niewysłanych zmianach', () => {
  it('ustawienia telefonu: pierwsze dotknięcie „Wyloguj” tylko pyta (stan odniesienia)', () => {
    usePhone.setState({ account: 'konto@example.com', folder: { id: 'A', name: 'Regulated Day', path: 'Dokumenty/Regulated Day' }, busy: false, sync: { ...SYNC, state: 'offline', message: null } })
    render(PhoneSettings)
    act(() => byId('phone-signout')!.click())
    expect(signOut).not.toHaveBeenCalled()
    expect(byId('phone-signout-confirm')?.textContent).toBe('Wyloguj – 1 zmian przepadnie')
  })

  it('ekran folderu (Inny folder, folder otwarty, 1 zmiana czeka): dotknięcie „wyloguj” nie wylogowuje od razu', () => {
    const a = folder('A', 'Dokumenty/Regulated Day')
    const b = folder('B', 'Archiwum/RD stary')
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, found: [a, b], searching: false, busy: false, message: null, discard: null, back: true, sync: { ...SYNC, state: 'offline', message: null } })
    render(FolderScreen)
    act(() => byId('phone-signout')!.click())
    expect(signOut).not.toHaveBeenCalled()
  })
})
