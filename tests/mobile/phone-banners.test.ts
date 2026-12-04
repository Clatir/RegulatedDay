// @vitest-environment jsdom
// The phone's banners at the top (D826, D828, D829): „×” on the warning of versions (hidden until the situation changes, kept
// across restarts), „×” on the red message (back with another text), and „Co nowego w wersji X ▸” after an update.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { KeyValue } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { loadBanners, resetBanners, WHATS_NEW_EMPTY } from '../../src/mobile/banners'
import { LeftNotice, MessageBanner, NotesBanner, StorageBanner, VersionBanner } from '../../src/mobile/app/Shell'
import { useUi } from '../../src/renderer/store/ui'

let appVersion = '1.48.0'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ get appVersion() { return appVersion } } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement

function memoryKv(init: Record<string, string> = {}): KeyValue & { map: Map<string, string> } {
  const map = new Map(Object.entries(init))
  return { map, get: async (k) => map.get(k) ?? null, set: async (k, v) => void map.set(k, v), remove: async (k) => void map.delete(k) }
}

beforeEach(() => {
  appVersion = '1.48.0'
  resetBanners()
  usePhone.setState({ version: null, message: null, storageBar: null })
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
const click = (id: string) => act(() => byId(id)!.click())
const load = (kv: KeyValue, version = '1.48.0', notes = 'Nowość.') => act(async () => void (await loadBanners(kv, version, notes)))

const NEWER = { kind: 'newer', name: 'PC-DOM', appVersion: '1.49.0', text: 'Na urządzeniu „PC-DOM” działa nowsza wersja.' } as const

describe('baner wersji z „×” (D826)', () => {
  it('„×” ma 44 px i podpis „Zamknij”; zamknięty znika, a po ponownym uruchomieniu (nowy sklep, ten sam kv) wciąż go nie ma', async () => {
    const kv = memoryKv()
    await load(kv)
    usePhone.setState({ version: NEWER })
    render(VersionBanner)
    expect(byId('phone-version-banner')?.textContent).toContain('PC-DOM')
    const x = byId('phone-version-dismiss')!
    expect(x.getAttribute('aria-label')).toBe('Zamknij')
    expect(x.className).toContain('h-[44px]')
    expect(x.className).toContain('w-[44px]')
    click('phone-version-dismiss')
    expect(byId('phone-version-banner')).toBeNull()
    // The app restarts: the memory is empty, the kv is not.
    act(() => resetBanners())
    await load(kv)
    expect(byId('phone-version-banner')).toBeNull()
  })

  it('inna para wersji (inny komputer, inna wersja PC, inna wersja telefonu) – baner wraca; to samo ostrzeżenie – nie', async () => {
    await load(memoryKv())
    usePhone.setState({ version: NEWER })
    render(VersionBanner)
    click('phone-version-dismiss')
    act(() => usePhone.setState({ version: { ...NEWER, text: 'Ten sam przypadek, inny tekst.' } }))
    expect(byId('phone-version-banner')).toBeNull()
    act(() => usePhone.setState({ version: { ...NEWER, name: 'PC-PRACA' } }))
    expect(byId('phone-version-banner')).not.toBeNull()
    click('phone-version-dismiss')
    act(() => usePhone.setState({ version: { ...NEWER, name: 'PC-PRACA', appVersion: '1.50.0' } }))
    expect(byId('phone-version-banner')).not.toBeNull()
    click('phone-version-dismiss')
    // The phone itself updated and the situation is another one.
    appVersion = '1.49.0'
    act(() => usePhone.setState({ version: { ...NEWER, name: 'PC-PRACA', appVersion: '1.50.0' } }))
    expect(byId('phone-version-banner')).not.toBeNull()
  })

  it('ostrzeżenie zniknęło i wróciło takie samo – zamknięte zostaje zamknięte', async () => {
    await load(memoryKv())
    usePhone.setState({ version: NEWER })
    render(VersionBanner)
    click('phone-version-dismiss')
    act(() => usePhone.setState({ version: null }))
    act(() => usePhone.setState({ version: NEWER }))
    expect(byId('phone-version-banner')).toBeNull()
  })
})

describe('czerwony komunikat z „×” (D828)', () => {
  it('„×” chowa komunikat; ten sam tekst nie wraca, inny – tak', () => {
    usePhone.setState({ message: 'Folder danych nie otworzył się.' })
    render(MessageBanner)
    const x = byId('phone-message-dismiss')!
    expect(x.getAttribute('aria-label')).toBe('Zamknij')
    expect(x.className).toContain('h-[44px]')
    expect(byId('phone-message')?.textContent).toContain('Folder danych nie otworzył się.')
    click('phone-message-dismiss')
    expect(byId('phone-message')).toBeNull()
    act(() => usePhone.setState({ message: 'Folder danych nie otworzył się.' }))
    expect(byId('phone-message')).toBeNull()
    act(() => usePhone.setState({ message: 'Zalogowano kontem innym.' }))
    expect(byId('phone-message')?.textContent).toContain('Zalogowano kontem innym.')
  })

  it('ten sam komunikat po zniknięciu wraca – to nowy przypadek (T4382)', () => {
    usePhone.setState({ message: 'Folder danych nie otworzył się.' })
    render(MessageBanner)
    click('phone-message-dismiss')
    act(() => usePhone.setState({ message: null }))
    act(() => usePhone.setState({ message: 'Folder danych nie otworzył się.' }))
    expect(byId('phone-message')?.textContent).toContain('Folder danych nie otworzył się.')
  })

  it('zniknął, gdy powłoki nie było na ekranie (logowanie), i wrócił ten sam – pokazany (przegląd, runda 1)', () => {
    usePhone.setState({ message: 'Folder danych nie otworzył się.' })
    render(MessageBanner)
    click('phone-message-dismiss')
    // The phase leaves „ready”: the shell (and its banner) is off the screen while the message goes.
    act(() => root?.unmount())
    root = null
    usePhone.setState({ message: null })
    usePhone.setState({ message: 'Folder danych nie otworzył się.' })
    render(MessageBanner)
    expect(byId('phone-message')?.textContent).toContain('Folder danych nie otworzył się.')
  })

  it('pasek pamięci telefonu (D834) – własna linia obok komunikatu, każda ze swoim „×”', () => {
    const BAR = 'Pamięć telefonu nie działa – zmiany zapisują się tylko na OneDrive.'
    usePhone.setState({ message: 'Folder danych nie otworzył się.', storageBar: BAR })
    // T4778: the bar is its own banner (under the memory-only one) – here beside the message, as on the screen.
    render(() => createElement('div', null, createElement(StorageBanner), createElement(MessageBanner)))
    expect(byId('phone-storage')?.textContent).toContain(BAR)
    expect(byId('phone-message')?.textContent).toContain('Folder danych nie otworzył się.')
    click('phone-message-dismiss')
    expect(byId('phone-storage')?.textContent).toContain(BAR)
    click('phone-storage-dismiss')
    expect(byId('phone-storage')).toBeNull()
    // Gone and back: a new occurrence.
    act(() => usePhone.setState({ storageBar: null }))
    act(() => usePhone.setState({ storageBar: BAR }))
    expect(byId('phone-storage')?.textContent).toContain(BAR)
  })

  it('A, inny B, znowu A – zamknięte A wraca (każda zmiana kończy zamknięty przypadek)', () => {
    usePhone.setState({ message: 'Folder danych nie otworzył się.' })
    render(MessageBanner)
    click('phone-message-dismiss')
    act(() => usePhone.setState({ message: 'Brak połączenia z OneDrive.' }))
    expect(byId('phone-message')?.textContent).toContain('Brak połączenia z OneDrive.')
    act(() => usePhone.setState({ message: 'Folder danych nie otworzył się.' }))
    expect(byId('phone-message')?.textContent).toContain('Folder danych nie otworzył się.')
  })
})

describe('banery czekają na odczyt zamkniętych (przegląd, runda 1: start nie czeka na banery)', () => {
  it('zanim pamięć telefonu odpowie, ostrzeżenie i „Co nowego” nie mignie; potem zamknięte zostaje zamknięte', async () => {
    const kv = memoryKv()
    await load(kv)
    usePhone.setState({ version: NEWER })
    render(VersionBanner)
    click('phone-version-dismiss')
    act(() => root?.unmount())
    root = null
    // The app starts again: the screens are up before the phone's values answer.
    act(() => resetBanners())
    let answer = () => {}
    const gate = new Promise<void>((done) => void (answer = done))
    const slow: KeyValue = { ...kv, get: async (k) => (await gate, kv.map.get(k) ?? null) }
    const loading = loadBanners(slow, '1.48.0', 'Nowość.')
    render(VersionBanner)
    expect(byId('phone-version-banner')).toBeNull()
    await act(async () => {
      answer()
      await loading
    })
    expect(byId('phone-version-banner')).toBeNull()
  })

  it('odczyt się nie udał – banery i tak się pokazują (bez pamięci „×”)', async () => {
    await load({ get: async () => Promise.reject(new Error('brak')), set: async () => undefined, remove: async () => undefined })
    usePhone.setState({ version: NEWER })
    render(VersionBanner)
    expect(byId('phone-version-banner')).not.toBeNull()
  })
})

describe('„Co nowego w wersji X ▸” (D829)', () => {
  it('pierwsza instalacja (telefon nie pamięta wersji): bez wiersza; wersja zapamiętana', async () => {
    const kv = memoryKv()
    await load(kv, '1.48.0')
    render(NotesBanner)
    expect(byId('phone-whats-new')).toBeNull()
    expect(kv.map.get('rd.phone.notesSeen')).toBe('1.48.0')
  })

  it('po zmianie wersji: jedna linia, dotknięcie rozwija tekst, „×” chowa, po ponownym uruchomieniu nie wraca', async () => {
    const kv = memoryKv({ 'rd.phone.notesSeen': '1.47.0' })
    await load(kv, '1.48.0', '- iPhone: Co nowego.')
    render(NotesBanner)
    const row = byId('phone-whats-new-toggle')!
    expect(row.textContent).toBe('Co nowego w wersji 1.48.0 ▸')
    expect(row.getAttribute('aria-expanded')).toBe('false')
    expect(byId('phone-whats-new-notes')).toBeNull()
    click('phone-whats-new-toggle')
    expect(byId('phone-whats-new-notes')?.textContent).toBe('- iPhone: Co nowego.')
    expect(byId('phone-whats-new-toggle')?.getAttribute('aria-expanded')).toBe('true')
    click('phone-whats-new-toggle')
    expect(byId('phone-whats-new-notes')).toBeNull()
    const x = byId('phone-whats-new-dismiss')!
    expect(x.getAttribute('aria-label')).toBe('Zamknij')
    expect(x.className).toContain('h-[44px]')
    click('phone-whats-new-dismiss')
    expect(byId('phone-whats-new')).toBeNull()
    act(() => resetBanners())
    await load(kv, '1.48.0', '- iPhone: Co nowego.')
    expect(byId('phone-whats-new')).toBeNull()
  })

  it('niezamknięte przetrwa ponowne uruchomienie; następna wersja pokazuje się znowu', async () => {
    const kv = memoryKv({ 'rd.phone.notesSeen': '1.47.0' })
    await load(kv, '1.48.0', 'A')
    act(() => resetBanners())
    await load(kv, '1.48.0', 'A')
    render(NotesBanner)
    expect(byId('phone-whats-new')).not.toBeNull()
    click('phone-whats-new-dismiss')
    act(() => resetBanners())
    await load(kv, '1.49.0', 'B')
    expect(byId('phone-whats-new-toggle')?.textContent).toBe('Co nowego w wersji 1.49.0 ▸')
  })

  it('wersja bez opisu: „Poprawki i drobne zmiany.”; starsza wersja niż zapamiętana – bez wiersza', async () => {
    const kv = memoryKv({ 'rd.phone.notesSeen': '1.47.0' })
    await load(kv, '1.48.0', '')
    render(NotesBanner)
    click('phone-whats-new-toggle')
    expect(byId('phone-whats-new-notes')?.textContent).toBe(WHATS_NEW_EMPTY)
    expect(WHATS_NEW_EMPTY).toBe('Poprawki i drobne zmiany.')
    act(() => resetBanners())
    await load(memoryKv({ 'rd.phone.notesSeen': '1.50.0' }), '1.48.0', 'X')
    expect(byId('phone-whats-new')).toBeNull()
  })
})

describe('rekord zniknął z folderu danych na komputerze, zmieniony na telefonie (D885)', () => {
  it('przebieg, który zostawił kopię: jeden krótki komunikat; następne stany tego samego przebiegu – bez powtórzenia', () => {
    const idle = usePhone.getState().sync
    useUi.setState({ toasts: [] })
    render(LeftNotice)
    expect(useUi.getState().toasts).toEqual([])
    const left = [{ rel: 'requests/r1.json', copy: 'requests/r1-IPHONE-20261021T101500.json' }]
    act(() => usePhone.setState({ sync: { ...idle, left } }))
    const texts = () => useUi.getState().toasts.map((t) => t.text)
    expect(texts()).toHaveLength(1)
    expect(texts()[0]).toContain('requests/r1.json')
    expect(texts()[0]).toContain('requests/r1-IPHONE-20261021T101500.json')
    // The line's next updates (a change made here, the next run starting) keep the same list: said once.
    act(() => usePhone.setState({ sync: { ...usePhone.getState().sync, pending: 1 } }))
    act(() => usePhone.setState({ sync: { ...usePhone.getState().sync, state: 'syncing' } }))
    expect(texts()).toHaveLength(1)
    act(() => usePhone.setState({ sync: { ...idle, left: [] } }))
    expect(texts()).toHaveLength(1)
  })

  it('przebieg przed pokazaniem powłoki (pierwsza kopia): komunikat, gdy powłoka się pojawi – raz, także po ponownym zamontowaniu', () => {
    const idle = usePhone.getState().sync
    useUi.setState({ toasts: [] })
    const left = [{ rel: 'requests/r3.json', copy: 'requests/r3-IPHONE-20261021T101500.json' }]
    usePhone.setState({ sync: { ...idle, left } })
    render(LeftNotice)
    const texts = () => useUi.getState().toasts.map((t) => t.text)
    expect(texts()).toHaveLength(1)
    expect(texts()[0]).toContain('requests/r3.json')
    act(() => root?.unmount())
    render(LeftNotice)
    expect(texts()).toHaveLength(1)
  })
})
