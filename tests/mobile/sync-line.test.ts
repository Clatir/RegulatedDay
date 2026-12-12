// @vitest-environment jsdom
// P-23 (D849) and P-22 (D839): the sync line says the state short; the full text of an error with its action is the banner under it
// („×” as D828/D832); a refused file – a warning in the line, the cause in Więcej → Telefon.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { signIn, syncNow, usePhone } from '../../src/mobile/phone'
import { resetBanners } from '../../src/mobile/banners'
import { failedFilesText, PhoneSettings, syncLine, syncText } from '../../src/mobile/app/PhoneSettings'
import { SyncLine, SyncMessageBanner } from '../../src/mobile/app/Shell'
import { dismissSyncMessage } from '../../src/mobile/banners'

vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signIn: vi.fn(async () => true),
  syncNow: vi.fn(async () => undefined)
}))

const LONG = 'Folder danych został usunięty albo przeniesiony na OneDrive (np. do Kosza na komputerze) – otwórz Regulated Day na komputerze albo wybierz folder jeszcze raz.'
const SYNC = { pending: 0, lastSync: '2026-12-03T09:15:00.000Z', progress: null, copies: [], failed: [], left: [] }
const F = (rel: string) => ({ rel, message: 'Plik jest zablokowany na OneDrive.', error: new Error('423') }) as never

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  resetBanners()
  usePhone.setState({ message: null, busy: false, expired: false, sync: { ...SYNC, state: 'idle', message: null } })
  vi.clearAllMocks()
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
const setSync = (patch: object) => act(() => usePhone.setState({ sync: { ...SYNC, ...patch } as never }))

describe('linia synchronizacji – krótki stan (D849, D839)', () => {
  it('błąd i logowanie: sam stan, bez długiego tekstu', () => {
    expect(syncLine({ state: 'error', pending: 0, message: LONG, lastSync: null })).toBe('Błąd synchronizacji.')
    expect(syncLine({ state: 'auth', pending: 2, message: 'Logowanie do OneDrive wygasło – ' + LONG, lastSync: null })).toBe('Zaloguj się ponownie do OneDrive.')
  })

  it('pliki, które nie przeszły: ostrzeżenie po stanie, liczba w odmianie', () => {
    const base = { state: 'idle', pending: 0, message: 'x', lastSync: null }
    expect(syncLine({ ...base, failed: [F('a')] })).toBe('Zsynchronizowano. · 1 plik nie przeszedł – dotknij')
    expect(syncLine({ ...base, pending: 3, failed: [F('a'), F('b')] })).toBe('Zmiany czekające na telefonie: 3. · 2 pliki nie przeszły – dotknij')
    expect(failedFilesText(5)).toBe('5 plików nie przeszło')
    expect(failedFilesText(12)).toBe('12 plików nie przeszło')
    expect(failedFilesText(22)).toBe('22 pliki nie przeszły')
    expect(syncLine({ ...base, failed: [] })).toBe('Zsynchronizowano.')
  })
})

describe('pełny komunikat pod linią z przyciskiem (D849)', () => {
  it('błąd: cały tekst i „Spróbuj ponownie” wołające synchronizację; stan synchronizacji i brak błędu – baneru nie ma', () => {
    render(SyncMessageBanner)
    expect(byId('phone-sync-message')).toBeNull()
    setSync({ state: 'error', message: LONG })
    expect(byId('phone-sync-message')?.textContent).toContain(LONG)
    expect(byId('phone-sync-message-action')?.textContent).toBe('Spróbuj ponownie')
    click('phone-sync-message-action')
    expect(syncNow).toHaveBeenCalledOnce()
    setSync({ state: 'idle', message: null })
    expect(byId('phone-sync-message')).toBeNull()
  })

  it('logowanie wygasło: przycisk „Zaloguj ponownie” loguje od razu', () => {
    setSync({ state: 'auth', message: 'Logowanie do OneDrive wygasło.' })
    render(SyncMessageBanner)
    expect(byId('phone-sync-message-action')?.textContent).toBe('Zaloguj ponownie')
    click('phone-sync-message-action')
    expect(signIn).toHaveBeenCalledOnce()
  })

  it('logowanie wygasło (D867): baner stoi do zalogowania – bez „×”, z liczbą czekających zmian, bez „Ustawień telefonu”', () => {
    setSync({ state: 'auth', pending: 3, message: 'Zaloguj się ponownie do OneDrive (Ustawienia telefonu).' })
    act(() => dismissSyncMessage('Zaloguj się ponownie do OneDrive (Ustawienia telefonu).'))
    render(SyncMessageBanner)
    const text = byId('phone-sync-message')?.textContent ?? ''
    expect(text).toContain('Logowanie do OneDrive wygasło – zaloguj się ponownie.')
    expect(text).toContain('Zmiany czekające na telefonie: 3.')
    expect(text).not.toContain('Ustawienia telefonu')
    expect(byId('phone-sync-message-dismiss')).toBeNull()
    // Także bez tekstu przebiegu i z czerwonym komunikatem połączenia o tym samym brzmieniu.
    act(() => usePhone.setState({ message: 'Zaloguj się ponownie do OneDrive (Ustawienia telefonu).' }))
    setSync({ state: 'auth', pending: 0, message: null })
    expect(byId('phone-sync-message')?.textContent).toContain('Logowanie do OneDrive wygasło')
    // Zalogowano: baner znika.
    setSync({ state: 'idle', message: null })
    expect(byId('phone-sync-message')).toBeNull()
  })

  it('logowanie wygasło na ekranie Telefon: jeden przycisk „Zaloguj ponownie” (baneru), ustawienia mówią stan', () => {
    setSync({ state: 'auth', pending: 2, message: 'Zaloguj się ponownie do OneDrive (Ustawienia telefonu).' })
    render(() => createElement('div', null, createElement(SyncMessageBanner), createElement(PhoneSettings)))
    const signInButtons = [...el.querySelectorAll('button')].filter((b) => b.textContent === 'Zaloguj ponownie')
    expect(signInButtons).toHaveLength(1)
    expect(byId('phone-sync-text')?.textContent).toBe('Logowanie do OneDrive wygasło – zaloguj się ponownie. Zmiany czekające na telefonie: 2.')
  })

  it('„×” ma 44 pt i gasi komunikat; kolejne próby tego samego błędu go nie przywracają, inny tekst albo koniec błędu – tak', () => {
    setSync({ state: 'error', message: LONG })
    render(SyncMessageBanner)
    expect(byId('phone-sync-message-dismiss')?.className).toContain('h-[44px]')
    click('phone-sync-message-dismiss')
    expect(byId('phone-sync-message')).toBeNull()
    // Samoczynne ponowienie: przebieg bez komunikatu, potem ten sam błąd – zamknięty zostaje.
    setSync({ state: 'syncing', message: null })
    setSync({ state: 'error', message: LONG })
    expect(byId('phone-sync-message')).toBeNull()
    // Inny tekst – nowy komunikat.
    setSync({ state: 'error', message: 'Inny błąd.' })
    expect(byId('phone-sync-message')?.textContent).toContain('Inny błąd.')
    click('phone-sync-message-dismiss')
    // Błąd minął i wrócił – nowy przypadek (D832).
    setSync({ state: 'idle', message: null })
    setSync({ state: 'error', message: 'Inny błąd.' })
    expect(byId('phone-sync-message')?.textContent).toContain('Inny błąd.')
  })

  it('„Synchronizuj teraz” w ustawieniach otwiera zamknięty komunikat na nowo (ten sam błąd po ręcznej próbie, D832)', () => {
    setSync({ state: 'error', message: LONG })
    render(() => createElement('div', null, createElement(SyncMessageBanner), createElement(PhoneSettings)))
    click('phone-sync-message-dismiss')
    expect(byId('phone-sync-message')).toBeNull()
    click('phone-sync-now')
    expect(byId('phone-sync-message')).not.toBeNull()
  })
})

describe('linia: kolor ostrzeżenia o plikach tylko po przebiegu (przegląd TELN3 gr. 2)', () => {
  it('w trakcie synchronizacji lista nieprzesłanych plików nie barwi linii; po przebiegu – tak', () => {
    setSync({ state: 'syncing', failed: [F('a')] })
    render(SyncLine)
    expect(byId('phone-sync')!.className).toContain('text-muted')
    expect(byId('phone-sync')!.className).not.toContain('text-warn')
    setSync({ state: 'idle', failed: [F('a')] })
    expect(byId('phone-sync')!.className).toContain('text-warn')
    expect(byId('phone-sync')!.className).not.toContain('text-accent')
  })
})

describe('Więcej → Telefon: przyczyna odmowy (D839)', () => {
  it('liczba czekających zmian bez odmiany (T4489, przegląd TELN3): „Zmiany czekające na telefonie: N.” – też jedna', () => {
    expect(syncText({ state: 'idle', pending: 1, message: null, lastSync: null })).toBe('Zmiany czekające na telefonie: 1.')
    expect(syncText({ state: 'idle', pending: 5, message: null, lastSync: null })).toBe('Zmiany czekające na telefonie: 5.')
  })

  it('przyczyna odmowy pliku nie chowa liczby zmian do wysłania', () => {
    expect(syncText({ state: 'idle', pending: 2, message: 'Nie udało się zsynchronizować 1 pliku: requests/a.json – x', lastSync: null })).toBe('Nie udało się zsynchronizować 1 pliku: requests/a.json – x Zmiany czekające na telefonie: 2.')
    expect(syncText({ state: 'idle', pending: 0, message: 'Przyczyna.', lastSync: null })).toBe('Przyczyna.')
  })

  it('każdy plik z przyczyną; przy jednym wystarcza zdanie synchronizacji', () => {
    setSync({ state: 'idle', message: 'Nie udało się zsynchronizować 2 plików: requests/a.json – Plik jest zablokowany na OneDrive. (i 1 więcej)', failed: [F('requests/a.json'), F('tasks/b.json')] })
    render(PhoneSettings)
    const list = byId('phone-sync-failed')
    expect(list?.textContent).toContain('requests/a.json – Plik jest zablokowany')
    expect(list?.textContent).toContain('tasks/b.json')
    setSync({ state: 'idle', message: 'Nie udało się zsynchronizować 1 pliku: requests/a.json – x', failed: [F('requests/a.json')] })
    expect(byId('phone-sync-failed')).toBeNull()
    expect(byId('phone-sync-text')?.textContent).toContain('requests/a.json')
  })
})

describe('odmowa logowania poza przebiegiem (`expired`, D841) w linii i w ustawieniach (przegląd scalenia, T4796)', () => {
  const at = { pending: 0, message: null, lastSync: SYNC.lastSync, expired: true }
  it('teksty: logowanie zamiast „Zsynchronizowano o …”, „Bez sieci” i błędu; w trakcie przebiegu – „Synchronizacja…”', () => {
    expect(syncText({ ...at, state: 'idle' })).toBe('Logowanie do OneDrive wygasło – zaloguj się ponownie.')
    expect(syncText({ ...at, state: 'offline', pending: 2 })).toBe('Logowanie do OneDrive wygasło – zaloguj się ponownie. Zmiany czekające na telefonie: 2.')
    expect(syncText({ ...at, state: 'syncing' })).toBe('Synchronizacja…')
    expect(syncLine({ ...at, state: 'idle' })).toBe('Zaloguj się ponownie do OneDrive.')
    expect(syncLine({ ...at, state: 'error', message: LONG })).toBe('Zaloguj się ponownie do OneDrive.')
    expect(syncLine({ ...at, state: 'idle', expired: false })).toMatch(/^Zsynchronizowano o \d{1,2}:\d{2}\.$/)
  })

  it('ekrany: linia i „Telefon i synchronizacja” mówią logowanie pod banerem „Zaloguj ponownie”', () => {
    act(() => usePhone.setState({ expired: true }))
    render(() => createElement('div', null, createElement(SyncLine), createElement(SyncMessageBanner), createElement(PhoneSettings)))
    expect(byId('phone-sync-message-action')?.textContent).toBe('Zaloguj ponownie')
    expect(byId('phone-sync')?.textContent).toBe('Zaloguj się ponownie do OneDrive.')
    expect(byId('phone-sync')!.className).toContain('text-rose')
    expect(byId('phone-sync-text')?.textContent).toBe('Logowanie do OneDrive wygasło – zaloguj się ponownie.')
  })
})
