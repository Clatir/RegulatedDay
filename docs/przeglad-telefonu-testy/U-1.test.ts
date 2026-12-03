// @vitest-environment jsdom
// Docelowo: tests/mobile/ (np. dopisać do tests/mobile/phone-screens.test.ts albo jako tests/mobile/phone-signout-folder.test.ts)
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada (oba przypadki, offline i auth):
//   AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
//   ❯ expect(signOut).not.toHaveBeenCalled()
// Przegląd U-1: „wyloguj” na ekranie folderu przy niewysłanych zmianach – najpierw pytanie z ich liczbą (D825 p. 2,
// jak „Wyloguj – N zmian przepadnie” w ustawieniach telefonu), signOut dopiero po potwierdzeniu.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { FoundFolder } from '../../src/mobile/sync/folders'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { signOut, usePhone } from '../../src/mobile/phone'
import { FolderScreen } from '../../src/mobile/app/Connect'

vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signIn: vi.fn(async () => true),
  signOut: vi.fn(async () => undefined),
  pendingChanges: vi.fn(() => 3),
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
const SYNC = { lastSync: null, progress: null, copies: [], failed: [] }
const folder = (id: string, path: string): FoundFolder => ({ id, name: path.split('/').pop()!, path, devices: [], settingsRead: true })

describe('przegląd U-1: wyloguj z ekranu folderu', () => {
  for (const state of ['offline', 'auth'] as const) {
    it(`3 niewysłane zmiany (${state}): „wyloguj” najpierw pyta z liczbą zmian, signOut dopiero po potwierdzeniu`, () => {
      const a = folder('A', 'Dokumenty/Regulated Day')
      usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, found: [a], searching: false, busy: false, message: null, discard: null, back: true, sync: { ...SYNC, state, pending: 3, message: null } })
      render(FolderScreen)
      act(() => byId('phone-signout')!.click())
      expect(signOut).not.toHaveBeenCalled()
      expect(el.textContent).toContain('3 zmian przepadnie')
    })
  }
})
