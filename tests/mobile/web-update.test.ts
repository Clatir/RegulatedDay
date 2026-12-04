// The phone's own update of its web app (D833, T4500–T4513): the choice of a package (newer / the same / older / a native part too old /
// one that did not start), how often it is checked, the boot signals the native part rolls back by, and what the settings say. The native
// part (ios/App/App/RdWebBundles.swift – its own tests in tests/ios) downloads, checks the signature and unpacks; here a stand-in.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHECK_EVERY_MS,
  checkDue,
  checkWebUpdate,
  decide,
  failedText,
  pageVersion,
  DOWNLOADED_TEXT,
  RETRY_AFTER_MS,
  setWebAuto,
  startWebUpdate,
  statusText,
  useWebUpdate,
  versionLine,
  webBootFailed,
  webBootSlow,
  webStateFrom,
  type WebManifestInfo,
  type WebNativeState,
  type WebUpdateNative
} from '../../src/mobile/webUpdate'

const H = 3_600_000
const base: WebNativeState = { enabled: true, test: false, auto: true, native: '1.50.0', builtin: '1.50.0', running: null, current: null, trial: null, suspect: null, bad: [], failed: null }
const m = (version: string, minNative = '1.50.0', sha256 = 'a'.repeat(64)): WebManifestInfo => ({ version, minNative, size: 1000, sha256 })

describe('wybór paczki', () => {
  it('nowsza niż wbudowana i pobrane – pobierz; ta sama albo starsza – aktualne', () => {
    expect(decide(m('1.51.0'), base)).toBe('download')
    expect(decide(m('1.50.0'), base)).toBe('current')
    expect(decide(m('1.49.3', '1.49.0'), base)).toBe('current')
    // The newest of the built-in one, the current and the waiting one counts.
    expect(decide(m('1.51.0'), { ...base, current: '1.51.0', running: '1.51.0' })).toBe('current')
    expect(decide(m('1.52.0'), { ...base, current: '1.51.0' })).toBe('download')
    expect(decide(m('1.51.0'), { ...base, builtin: '1.52.0' })).toBe('current')
  })

  it('pobrana i czeka na uruchomienie – czeka; nowsza od czekającej – pobierz (zastępuje ją)', () => {
    expect(decide(m('1.51.0'), { ...base, trial: '1.51.0' })).toBe('pending')
    expect(decide(m('1.52.0'), { ...base, trial: '1.51.0' })).toBe('download')
  })

  it('podejrzana (nie wstała, czeka na werdykt ostatniej dobrej) – bez pobierania, bez „Ekrany są aktualne” i bez „włączy się” (T4528, T4535)', () => {
    expect(decide(m('1.51.0'), { ...base, suspect: '1.51.0' })).toBe('suspect')
    // The next launch never loads a suspect (`launch`): its own words, not those of a downloaded one waiting.
    expect(statusText({ kind: 'suspect', version: '1.51.0' })).toBe('Wersja 1.51.0 nie uruchomiła się przy pierwszej próbie – na razie działa poprzednia; telefon sprawdza, czy to wina tej wersji.')
    expect(decide(m('1.50.9'), { ...base, suspect: '1.51.0' })).toBe('current')
    expect(decide(m('1.52.0'), { ...base, suspect: '1.51.0' })).toBe('download')
    expect(webStateFrom({ ...base, suspect: '1.51.0' }).suspect).toBe('1.51.0')
    expect(webStateFrom({ ...base, suspect: 7 }).enabled).toBe(false)
  })

  it('minNative wyższa niż natywna część – tylko informacja o AltStore, bez pobierania', () => {
    expect(decide(m('1.51.0', '1.51.0'), base)).toBe('native')
    expect(decide(m('1.51.0', '1.50.0'), base)).toBe('download')
  })

  it('wersja oznaczona jako zła (nie uruchomiła się) – nigdy ponownie', () => {
    expect(decide(m('1.51.0'), { ...base, bad: ['1.51.0'] })).toBe('bad')
    expect(decide(m('1.51.1'), { ...base, bad: ['1.51.0'] })).toBe('download')
  })

  it('aktualizacja wyłączona (przełącznik, klucz-zaślepka) albo wersje spoza x.y.z – nic', () => {
    expect(decide(m('1.51.0'), { ...base, auto: false })).toBe('off')
    expect(decide(m('1.51.0'), { ...base, enabled: false })).toBe('off')
    expect(decide(m('1.51'), base)).toBe('unknown')
    expect(decide(m('1.51.0', 'x'), base)).toBe('unknown')
  })
})

describe('częstość sprawdzania', () => {
  it('raz na kilka godzin po udanym; po nieudanym – po pół godzinie; zegar cofnięty – od razu', () => {
    const now = 100 * H
    expect(checkDue(null, now)).toBe(true)
    expect(checkDue({ at: now - CHECK_EVERY_MS + 1, ok: true }, now)).toBe(false)
    expect(checkDue({ at: now - CHECK_EVERY_MS, ok: true }, now)).toBe(true)
    expect(checkDue({ at: now - RETRY_AFTER_MS + 1, ok: false }, now)).toBe(false)
    expect(checkDue({ at: now - RETRY_AFTER_MS, ok: false }, now)).toBe(true)
    expect(checkDue({ at: now + H, ok: true }, now)).toBe(true)
    expect(CHECK_EVERY_MS).toBeGreaterThanOrEqual(3 * H)
  })
})

describe('stan z części natywnej i teksty', () => {
  it('odpowiedź części natywnej sprawdzona – coś nie tak: aktualizacja wyłączona', () => {
    expect(webStateFrom({ ...base, running: '1.51.0' })).toEqual({ ...base, running: '1.51.0' })
    expect(webStateFrom(null).enabled).toBe(false)
    expect(webStateFrom({ ...base, bad: 'x' }).enabled).toBe(false)
    expect(webStateFrom({ ...base, native: 7 }).enabled).toBe(false)
  })

  it('„Wersja ekranów: X (pobrana) / wbudowana Y”', () => {
    expect(versionLine({ ...base, running: '1.51.0' })).toBe('Wersja ekranów: 1.51.0 (pobrana) / wbudowana 1.50.0')
    expect(versionLine(base)).toBe('Wersja ekranów: 1.50.0 (wbudowana)')
  })

  it('stan po sprawdzeniu po polsku: pobrana, AltStore, zła wersja', () => {
    expect(statusText({ kind: 'pending', version: '1.51.0' })).toBe('Wersja 1.51.0 pobrana – włączy się przy następnym uruchomieniu.')
    expect(statusText({ kind: 'native', version: '1.52.0' })).toContain('wymaga aktualizacji w AltStore')
    expect(statusText({ kind: 'bad', version: '1.51.0' })).toContain('nie uruchomiła się')
    expect(statusText({ kind: 'idle' })).toBeNull()
  })
})

interface Fake {
  s: WebNativeState
  calls: string[]
  manifest: WebManifestInfo | null
  checkError: string | null
  installResult: unknown
  reloading: boolean
  /** What the native part does at `started` (its verdict on a suspect – T4514). */
  onStarted: (() => void) | null
  /** The page each signal named (T4524). */
  pages: Array<string | undefined>
  web: WebUpdateNative
}

/** The native part's stand-in: its state, the manifest it reads, what it was asked. */
function fakeNative(state: Partial<WebNativeState> = {}): Fake {
  const calls: string[] = []
  const s: WebNativeState = { ...base, ...state }
  const fake: Fake = {
    s,
    calls,
    manifest: m('1.51.0'),
    checkError: null as string | null,
    installResult: null as unknown,
    reloading: false,
    onStarted: null,
    pages: [],
    web: {
      state: async () => ({ ...s, bad: [...s.bad] }),
      check: async () => {
        calls.push('check')
        if (fake.checkError) return { error: fake.checkError } as never
        return { manifest: fake.manifest! }
      },
      install: async (version: string) => {
        calls.push(`install ${version}`)
        if (fake.installResult) return fake.installResult as never
        s.trial = version
        return { installed: version }
      },
      boot: async (stage: 'mounted' | 'started' | 'failed' | 'slow', page?: string) => {
        calls.push(`boot ${stage}`)
        fake.pages.push(page)
        if (stage === 'started') fake.onStarted?.()
        return stage === 'failed' ? { reloading: fake.reloading } : {}
      },
      setAuto: async (on: boolean) => {
        calls.push(`auto ${on}`)
        s.auto = on
      }
    }
  }
  return fake
}

function kvStore() {
  const map = new Map<string, string>()
  return { map, kv: { get: async (k: string) => map.get(k) ?? null, set: async (k: string, v: string) => void map.set(k, v), remove: async (k: string) => void map.delete(k) } }
}

/** The start's phase (`usePhone`) and the return to the foreground, driven by the test. */
function harness(fake: ReturnType<typeof fakeNative>, now = { t: 1000 * H }, page?: string) {
  const store = kvStore()
  let phase = 'starting'
  const phaseCbs: Array<(p: string) => void> = []
  const fronts: Array<(front: boolean) => void> = []
  const notices: string[] = []
  const started = startWebUpdate({
    web: fake.web,
    kv: store.kv,
    onForeground: (cb) => fronts.push(cb),
    watchPhase: (cb) => {
      phaseCbs.push(cb)
      cb(phase)
      return () => undefined
    },
    notify: (text) => notices.push(text),
    now: () => now.t,
    page
  })
  return {
    store,
    notices,
    now,
    /** The start's `started` and its first check done. */
    started,
    setPhase: (p: string) => {
      phase = p
      for (const cb of phaseCbs) cb(p)
    },
    front: () => fronts.forEach((cb) => cb(true))
  }
}

const settle = () => vi.waitFor(() => expect(useWebUpdate.getState().busy).toBe(false))

beforeEach(() => {
  useWebUpdate.setState({ native: null, status: { kind: 'idle' }, busy: false })
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

describe('przebieg na telefonie', () => {
  it('pierwszy ekran – sygnał „mounted”; start doszedł do fazy – „started”, potem sprawdzenie, pobranie i dymek', async () => {
    const fake = fakeNative()
    const h = harness(fake)
    await vi.waitFor(() => expect(fake.calls).toContain('boot mounted'))
    // Nothing is checked while the start goes (a failing new version never downloads another).
    expect(fake.calls).not.toContain('check')
    h.setPhase('signin')
    await vi.waitFor(() => expect(fake.calls).toEqual(['boot mounted', 'boot started', 'check', 'install 1.51.0']))
    await settle()
    expect(h.notices).toEqual([DOWNLOADED_TEXT])
    expect(DOWNLOADED_TEXT).toBe('Nowa wersja RD włączy się przy następnym uruchomieniu')
    expect(useWebUpdate.getState().status).toEqual({ kind: 'pending', version: '1.51.0' })
    expect(JSON.parse(h.store.map.get('rd.phone.webCheck')!)).toEqual({ at: h.now.t, ok: true })
  })

  it('sygnały startu podają stronę, która je wysyła – wersję zapisaną przez build w jej własnym index.html (T4524)', async () => {
    const fake = fakeNative({ running: '1.51.0', trial: '1.51.0' })
    const h = harness(fake, undefined, '1.51.0')
    h.setPhase('ready')
    await vi.waitFor(() => expect(fake.calls).toContain('check'))
    await settle()
    expect(fake.calls.filter((c) => c.startsWith('boot'))).toEqual(['boot mounted', 'boot started'])
    expect(fake.pages).toEqual(['1.51.0', '1.51.0'])
    const built = fakeNative()
    harness(built, undefined, '1.50.0').setPhase('failed')
    expect(await webBootFailed()).toBe(false)
    expect(built.pages).toEqual(['1.50.0', '1.50.0'])
    const meta = (content: string | null) => ({ querySelector: (q: string) => (q === 'meta[name="rd-web-version"]' && content !== null ? { getAttribute: () => content } : null) }) as unknown as Document
    expect(pageVersion(meta('1.51.0'))).toBe('1.51.0')
    expect(pageVersion(meta(''))).toBeUndefined()
    expect(pageVersion(meta(null))).toBeUndefined()
  })

  it('werdykt ostatniej dobrej przy „started” (wersja nie wstała) – powiedziany od razu, także gdy sprawdzenie nie jest należne (T4523)', async () => {
    const fake = fakeNative({ running: '1.50.5', current: '1.50.5' })
    fake.onStarted = () => {
      fake.s.failed = '1.51.0'
      fake.s.bad = ['1.51.0']
    }
    const h = harness(fake)
    // A good check an hour ago: none due now (not the simulator's test mode either).
    await h.store.kv.set('rd.phone.webCheck', JSON.stringify({ at: h.now.t - H, ok: true }))
    h.setPhase('ready')
    // The start's whole course awaited (T4538) – the check it skipped is known skipped.
    await h.started
    expect(failedText(useWebUpdate.getState().native)).toContain('Wersja 1.51.0 nie uruchomiła się')
    expect(fake.calls).not.toContain('check')
  })

  it('werdykt trzymany osobno: należne sprawdzenie po „started” go nie zasłania, dopóki część natywna go podaje (T4534)', async () => {
    const fake = fakeNative({ running: '1.50.5', current: '1.50.5' })
    fake.manifest = m('1.50.5')
    fake.onStarted = () => {
      fake.s.failed = '1.51.0'
      fake.s.bad = ['1.51.0']
    }
    const h = harness(fake)
    h.setPhase('ready')
    await h.started
    expect(fake.calls).toContain('check')
    expect(useWebUpdate.getState().status).toEqual({ kind: 'current' })
    expect(failedText(useWebUpdate.getState().native)).toContain('Wersja 1.51.0 nie uruchomiła się')
    // Said no more – no verdict line.
    fake.s.failed = null
    await checkWebUpdate(true)
    expect(failedText(useWebUpdate.getState().native)).toBeNull()
    expect(failedText(null)).toBeNull()
  })

  it('kopia czytana za wolno – osobny sygnał „slow” ze stroną, bez przeładowania (T4532)', async () => {
    const fake = fakeNative({ running: '1.51.0', trial: '1.51.0' })
    harness(fake, undefined, '1.51.0').setPhase('failed')
    await webBootSlow()
    expect(fake.calls.filter((c) => c.startsWith('boot'))).toEqual(['boot mounted', 'boot slow'])
    expect(fake.pages).toEqual(['1.51.0', '1.51.0'])
  })

  it('start nieudany – bez „started”; webBootFailed mówi, czy część natywna wraca do poprzedniej (wtedy bez ekranu błędu)', async () => {
    const fake = fakeNative()
    const h = harness(fake)
    h.setPhase('failed')
    fake.reloading = true
    expect(await webBootFailed()).toBe(true)
    fake.reloading = false
    expect(await webBootFailed()).toBe(false)
    expect(fake.calls).not.toContain('boot started')
    expect(fake.calls).not.toContain('check')
  })

  it('powrót na pierwszy plan – sprawdza dopiero po kilku godzinach; „Sprawdź teraz” – od razu', async () => {
    const fake = fakeNative()
    fake.manifest = m('1.50.0')
    const h = harness(fake)
    h.setPhase('ready')
    await vi.waitFor(() => expect(fake.calls.filter((c) => c === 'check')).toHaveLength(1))
    await settle()
    expect(useWebUpdate.getState().status.kind).toBe('current')
    h.now.t += H
    h.front()
    await settle()
    expect(fake.calls.filter((c) => c === 'check')).toHaveLength(1)
    await checkWebUpdate(true)
    expect(fake.calls.filter((c) => c === 'check')).toHaveLength(2)
    h.now.t += CHECK_EVERY_MS
    h.front()
    await vi.waitFor(() => expect(fake.calls.filter((c) => c === 'check')).toHaveLength(3))
  })

  it('natywna część za stara – informacja o AltStore, nic nie pobiera; wersja zła – nic', async () => {
    const fake = fakeNative()
    fake.manifest = m('1.52.0', '1.52.0')
    const h = harness(fake)
    h.setPhase('ready')
    await vi.waitFor(() => expect(useWebUpdate.getState().status).toEqual({ kind: 'native', version: '1.52.0' }))
    fake.manifest = m('1.51.0')
    fake.s.bad = ['1.51.0']
    await checkWebUpdate(true)
    expect(useWebUpdate.getState().status).toEqual({ kind: 'bad', version: '1.51.0' })
    expect(fake.calls.some((c) => c.startsWith('install'))).toBe(false)
    expect(h.notices).toEqual([])
  })

  it('bez sieci – błąd w ustawieniach, następna próba po pół godzinie; paczka odrzucona przez część natywną – bez dymku', async () => {
    const fake = fakeNative()
    fake.checkError = 'network'
    const h = harness(fake)
    h.setPhase('ready')
    await vi.waitFor(() => expect(useWebUpdate.getState().status.kind).toBe('error'))
    expect(JSON.parse(h.store.map.get('rd.phone.webCheck')!)).toEqual({ at: h.now.t, ok: false })
    fake.checkError = null
    fake.installResult = { error: 'signature' }
    h.now.t += RETRY_AFTER_MS
    h.front()
    await vi.waitFor(() => expect(fake.calls).toContain('install 1.51.0'))
    await settle()
    expect(useWebUpdate.getState().status.kind).toBe('error')
    expect(statusText(useWebUpdate.getState().status)).toContain('podpis')
    expect(h.notices).toEqual([])
  })

  it('paczka odrzucona po pobraniu (podpis, paczka) – ta sama (wersja i suma) nie jest pobierana sama ponownie; „Sprawdź teraz” – próbuje; nowa paczka – pobiera (T4518)', async () => {
    const fake = fakeNative()
    fake.installResult = { error: 'package' }
    const h = harness(fake)
    h.setPhase('ready')
    await vi.waitFor(() => expect(fake.calls).toContain('install 1.51.0'))
    await settle()
    expect(statusText(useWebUpdate.getState().status)).toBe('Pobrana paczka nie przeszła sprawdzenia – pominięta.')
    // The next checks: the same package – skipped, the same words (true now: „pominięta”).
    for (let i = 0; i < 3; i++) {
      h.now.t += CHECK_EVERY_MS
      h.front()
      await vi.waitFor(() => expect(fake.calls.filter((c) => c === 'check')).toHaveLength(2 + i))
      await settle()
    }
    expect(fake.calls.filter((c) => c.startsWith('install'))).toHaveLength(1)
    expect(statusText(useWebUpdate.getState().status)).toBe('Pobrana paczka nie przeszła sprawdzenia – pominięta.')
    // „Sprawdź teraz” – tried again (a download broken on the way is no bad package).
    await checkWebUpdate(true)
    expect(fake.calls.filter((c) => c.startsWith('install'))).toHaveLength(2)
    // The package published again (another sum) – downloaded by itself.
    fake.installResult = null
    fake.manifest = m('1.51.0', '1.50.0', 'b'.repeat(64))
    h.now.t += CHECK_EVERY_MS
    h.front()
    await vi.waitFor(() => expect(useWebUpdate.getState().status).toEqual({ kind: 'pending', version: '1.51.0' }))
    expect(fake.calls.filter((c) => c.startsWith('install'))).toHaveLength(3)
  })

  it('odmowa części natywnej bez decyzji o wersji (busy, off, format) – nigdy „Ekrany są aktualne”, sprawdzenie nieudane (T4518)', async () => {
    for (const [refused, kind] of [['busy', 'idle'], ['off', 'idle'], ['format', 'error']] as const) {
      useWebUpdate.setState({ native: null, status: { kind: 'idle' }, busy: false })
      const fake = fakeNative()
      fake.installResult = { refused }
      const h = harness(fake)
      h.setPhase('ready')
      await vi.waitFor(() => expect(fake.calls).toContain('install 1.51.0'))
      await settle()
      expect(useWebUpdate.getState().status.kind, refused).toBe(kind)
      expect(statusText(useWebUpdate.getState().status), refused).not.toBe('Ekrany są aktualne.')
      expect(JSON.parse(h.store.map.get('rd.phone.webCheck')!), refused).toEqual({ at: h.now.t, ok: false })
    }
  })

  it('zapis przełącznika nieudany w części natywnej – przełącznik jak był, komunikat (T4516)', async () => {
    const fake = fakeNative()
    fake.manifest = m('1.50.0')
    const h = harness(fake)
    h.setPhase('ready')
    await settle()
    fake.web.setAuto = async () => {
      throw new Error('storage')
    }
    await setWebAuto(false)
    expect(useWebUpdate.getState().native?.auto).toBe(true)
    expect(statusText(useWebUpdate.getState().status)).toBe('Nie udało się zapisać ustawienia w pamięci telefonu – spróbuj ponownie.')
  })

  it('klucz-zaślepka albo przełącznik wyłączony – nic nie sprawdza; nowa wersja, która nie wstała – powiedziane raz', async () => {
    const off = fakeNative({ enabled: false })
    const h = harness(off)
    h.setPhase('ready')
    await vi.waitFor(() => expect(useWebUpdate.getState().native?.enabled).toBe(false))
    await checkWebUpdate(true)
    expect(off.calls).not.toContain('check')
    useWebUpdate.setState({ native: null, status: { kind: 'idle' }, busy: false })
    const failed = fakeNative({ failed: '1.51.0', bad: ['1.51.0'], current: '1.50.5', running: '1.50.5', builtin: '1.50.0' })
    harness(failed)
    await vi.waitFor(() => expect(failedText(useWebUpdate.getState().native)).toContain('Wersja 1.51.0 nie uruchomiła się'))
  })

  it('„Aktualizuj automatycznie” – zapis w części natywnej; włączone ponownie – sprawdza', async () => {
    const fake = fakeNative()
    fake.manifest = m('1.50.0')
    const h = harness(fake)
    h.setPhase('ready')
    await settle()
    await setWebAuto(false)
    expect(fake.calls).toContain('auto false')
    expect(useWebUpdate.getState().native?.auto).toBe(false)
    const checks = fake.calls.filter((c) => c === 'check').length
    await checkWebUpdate(true)
    expect(fake.calls.filter((c) => c === 'check')).toHaveLength(checks)
    await setWebAuto(true)
    await vi.waitFor(() => expect(fake.calls.filter((c) => c === 'check').length).toBe(checks + 1))
  })
})
