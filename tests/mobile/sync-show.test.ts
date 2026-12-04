// D881 (X-21, T4610): „Synchronizacja…” in the phone's sync line only when a run lasts longer than a second, or when the user asked for it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SYNC_SHOW_MS, SyncShow } from '../../src/mobile/syncShow'
import type { SyncStatus } from '../../src/mobile/sync/scheduler'

const st = (o: Partial<SyncStatus> = {}): SyncStatus => ({ state: 'idle', pending: 0, lastSync: '2026-12-03T09:15:00.000Z', message: null, progress: null, copies: [], failed: [], left: [], ...o })

let seen: SyncStatus[]
let show: SyncShow
beforeEach(() => {
  vi.useFakeTimers()
  seen = []
  show = new SyncShow((s) => seen.push(s))
})
afterEach(() => vi.useRealTimers())
const states = () => seen.map((s) => s.state)

describe('„Synchronizacja…” po sekundzie (D881)', () => {
  it('przebieg krótszy niż sekunda: linia nigdy nie mówi „Synchronizacja…”', () => {
    show.feed(st())
    show.feed(st({ state: 'syncing' }))
    vi.advanceTimersByTime(SYNC_SHOW_MS - 1)
    show.feed(st({ state: 'idle', lastSync: '2026-12-03T09:15:30.000Z' }))
    vi.advanceTimersByTime(5000)
    expect(states()).not.toContain('syncing')
    expect(seen.at(-1)!.lastSync).toBe('2026-12-03T09:15:30.000Z')
  })
  it('przebieg dłuższy niż sekunda: „Synchronizacja…” od sekundy do końca', () => {
    show.feed(st())
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('idle')
    vi.advanceTimersByTime(SYNC_SHOW_MS)
    expect(seen.at(-1)!.state).toBe('syncing')
    show.feed(st({ state: 'syncing', progress: { done: 3, total: 30 } }))
    expect(seen.at(-1)!.progress).toEqual({ done: 3, total: 30 })
    show.feed(st())
    expect(seen.at(-1)!.state).toBe('idle')
  })
  it('na żądanie: od razu, także w trwającym przebiegu', () => {
    show.feed(st())
    show.demand()
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('syncing')
    show.feed(st())
    show.release()
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('idle')
    show.demand()
    expect(seen.at(-1)!.state).toBe('syncing')
  })
  it('„Synchronizuj teraz” w trzymanym przebiegu interwału: „Synchronizacja…” nie gaśnie między przebiegami (bez migania)', () => {
    show.feed(st())
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('idle')
    show.demand()
    expect(seen.at(-1)!.state).toBe('syncing')
    const from = seen.length
    // The held run ends, the run asked for follows at once.
    show.feed(st())
    show.feed(st({ state: 'syncing' }))
    expect(seen.slice(from).map((s) => s.state)).not.toContain('idle')
    show.feed(st({ lastSync: '2026-12-03T09:16:00.000Z' }))
    show.release()
    expect(seen.at(-1)).toMatchObject({ state: 'idle', lastSync: '2026-12-03T09:16:00.000Z' })
    // Released: the next run of the interval is held again.
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('idle')
  })
  it('dwa żądania naraz: zapotrzebowanie trwa do końca drugiego', () => {
    show.feed(st())
    show.demand()
    show.demand()
    show.release()
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('syncing')
    show.release()
    show.feed(st())
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)!.state).toBe('idle')
  })
  it('błąd sprzed przebiegu zostaje w linii, dopóki przebieg nie minie sekundy (bez migania błąd ↔ synchronizacja)', () => {
    show.feed(st({ state: 'error', message: 'Błąd synchronizacji.' }))
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)).toMatchObject({ state: 'error', message: 'Błąd synchronizacji.' })
    vi.advanceTimersByTime(SYNC_SHOW_MS)
    expect(seen.at(-1)!.state).toBe('syncing')
  })
  it('liczba czekających zmian idzie na bieżąco także w trzymanym przebiegu', () => {
    show.feed(st())
    show.feed(st({ state: 'syncing', pending: 4 }))
    expect(seen.at(-1)).toMatchObject({ state: 'idle', pending: 4 })
  })
  it('stan spoza przebiegów (odmowa logowania przy szukaniu, ponowne logowanie – T4797): od razu w linii i to on trzymany w krótkim przebiegu', () => {
    show.feed(st({ state: 'offline', message: 'Brak połączenia.' }))
    show.note(st({ state: 'auth', message: 'Zaloguj się ponownie.' }))
    expect(seen.at(-1)).toMatchObject({ state: 'auth', message: 'Zaloguj się ponownie.' })
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)).toMatchObject({ state: 'auth', message: 'Zaloguj się ponownie.' })
    // Signed in again: the line's „before” is the sign-in's end, never the „offline” from before the refusal.
    show.feed(st({ state: 'auth', message: 'Zaloguj się ponownie.' }))
    show.note(st({ state: 'idle' }))
    show.feed(st({ state: 'syncing' }))
    expect(seen.at(-1)).toMatchObject({ state: 'idle', message: null })
  })
})
