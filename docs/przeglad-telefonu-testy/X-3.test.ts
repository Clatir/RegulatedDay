// X-3 – docelowo: tests/mobile/ (np. dopisać do tests/mobile/phone-screens.test.ts; importy jak z tego katalogu).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: expected <p …(2)></p> to be null
//   (jest <p data-testid="phone-folder-searching">Szukam folderów z danymi Regulated Day…</p> obok komunikatu
//   „Brak połączenia z internetem – połącz się i spróbuj ponownie.”, a przycisku phone-folder-search „Szukaj ponownie” nie ma)
// Stan ustawiony w teście to dokładnie to, co zostawia searchFolders() po błędzie findDataFolders (src/mobile/phone.ts:343-344):
// searching: false, message: komunikat, found bez zmian (null przy pierwszym szukaniu). FolderScreen (Connect.tsx:108, 162)
// traktuje found == null jak „szuka” i pokazuje „Szukaj ponownie” tylko przy found != null.
// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { searchFolders, usePhone } from '../../src/mobile/phone'
import { FolderScreen } from '../../src/mobile/app/Connect'

vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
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

const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const SYNC = { pending: 0, lastSync: null, progress: null, copies: [], failed: [] }

describe('X-3: szukanie folderu nie wyszło (bez sieci)', () => {
  it('stan po nieudanym searchFolders (found: null, searching: false, komunikat): nie „Szukam…”, jest „Szukaj ponownie”', () => {
    // Exactly what searchFolders() leaves after findDataFolders() throws (phone.ts: set({ searching: false, message })).
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: null, found: null, searching: false, busy: false, message: 'Brak połączenia z internetem – połącz się i spróbuj ponownie.', discard: null, back: false, sync: { ...SYNC, state: 'idle', message: null } })
    act(() => {
      root = createRoot(el)
      root.render(createElement(FolderScreen))
    })
    expect(byId('phone-message')?.textContent).toContain('Brak połączenia')
    expect(byId('phone-folder-searching')).toBeNull()
    expect(byId('phone-folder-search')).not.toBeNull()
    act(() => byId('phone-folder-search')!.click())
    expect(searchFolders).toHaveBeenCalledOnce()
  })
})
