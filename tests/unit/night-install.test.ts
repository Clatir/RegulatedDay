/**
 * The night installation on more computers (spec „Instalacja”, D162, T219) – two computers by their presences: the first
 * installs after its random wait, the next one waits for 24 h of the version on the first; a crash on the version holds
 * the next ones; unknown events of the timer install without the 24 h; of two claims at once the lower id goes first.
 */
import { describe, expect, it } from 'vitest'
import { nightDecision, nightReady, peerVersionsOf, RUN_BEFORE_NEXT_MS, type NightInput, type NightState, type PeerVersions } from '@shared/nightInstall'
import { presenceFile, presenceFrom, type Presence } from '@shared/sync/presence'
import { compareVersions } from '@shared/update'
import { NightInstaller } from '../../src/main/update/night'

const H = 3_600_000
const T0 = Date.UTC(2026, 9, 28, 1, 0)

const night = (o: Partial<NightState> = {}): NightState => ({ now: T0, quiet: true, locked: true, idleMs: 0, onMains: true, blockRunning: false, notificationState: 'accepts', enabled: true, helperRunning: true, ...o })
const input = (o: Partial<NightInput> = {}): NightInput => ({ me: 'pcb', ready: '0.3.0', peers: [], unknownTimerEvents: false, waitFrom: null, waitMs: 0, state: night(), ...o })
const peer = (o: Partial<PeerVersions> = {}): PeerVersions => ({ computer: 'pca', appVersion: '0.2.0', versions: [{ version: '0.2.0', firstRun: T0 - 100 * H, lastRun: T0, crashes: 0 }], installing: null, ...o })

describe('warunki nocy na tym komputerze', () => {
  it('cisza nocna, blokada albo 30 min bez użycia, zasilanie z sieci, bez bloku, stan powiadomień', () => {
    expect(nightReady(night())).toBeNull()
    expect(nightReady(night({ quiet: false }))).toBe('poza ciszą nocną')
    expect(nightReady(night({ locked: false, idleMs: 29 * 60_000 }))).toBe('komputer używany w ostatnich 30 min')
    expect(nightReady(night({ locked: false, idleMs: 30 * 60_000 }))).toBeNull()
    expect(nightReady(night({ onMains: false }))).toBe('zasilanie z baterii')
    expect(nightReady(night({ blockRunning: true }))).toBe('biegnie blok')
    expect(nightReady(night({ notificationState: 'd3dFullscreen' }))).toBe('stan powiadomień: d3dFullscreen')
    // The locked screen itself is „notPresent” in the state of notifications (A5-01).
    expect(nightReady(night({ locked: true, notificationState: 'notPresent' }))).toBeNull()
    for (const s of ['busy', 'presentation', 'app']) expect(nightReady(night({ notificationState: s }))).toBe(`stan powiadomień: ${s}`)
    expect(nightReady(night({ enabled: false }))).toBe('instalacja w nocy wyłączona')
    expect(nightReady(night({ helperRunning: false }))).toBe('pomocnik nie działa')
  })
})

describe('dwa komputery', () => {
  it('laptop z nowoczesnym czuwaniem jako pierwszy instaluje od razu po blokadzie – bez losowego czekania (A5-12, T513)', () => {
    expect(nightDecision(input({ state: night({ modernStandby: true }) }))).toMatchObject({ act: 'install', version: '0.3.0' })
    // Another computer claimed it first: it waits as every other.
    expect(nightDecision(input({ state: night({ modernStandby: true }), peers: [peer({ installing: '0.3.0' })] }))).toMatchObject({ act: 'none' })
  })

  it('pierwszy instaluje bez czekania 24 h – po swoim losowym czekaniu', () => {
    const claim = nightDecision(input({ me: 'pca', peers: [peer({ computer: 'pcb' })] }))
    expect(claim).toMatchObject({ act: 'claim', version: '0.3.0' })
    expect(nightDecision(input({ me: 'pca', peers: [peer({ computer: 'pcb' })], waitFrom: T0, waitMs: 20 * 60_000, state: night({ now: T0 + 10 * 60_000 }) }))).toMatchObject({ act: 'none' })
    expect(nightDecision(input({ me: 'pca', peers: [peer({ computer: 'pcb' })], waitFrom: T0, waitMs: 20 * 60_000, state: night({ now: T0 + 20 * 60_000 }) }))).toMatchObject({ act: 'install', version: '0.3.0' })
  })

  it('kolejny czeka, aż wersja działa na innym komputerze co najmniej 24 h (czas zegarowy od jej pierwszego uruchomienia)', () => {
    const first = (since: number) => peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: since, lastRun: T0, crashes: 0 }] })
    expect(nightDecision(input({ peers: [first(T0 - 23 * H)] }))).toMatchObject({ act: 'none', why: 'wersja 0.3.0 działa na innym komputerze krócej niż 24 h' })
    expect(nightDecision(input({ peers: [first(T0 - RUN_BEFORE_NEXT_MS)] }))).toMatchObject({ act: 'install', version: '0.3.0' })
  })

  it('komputer, który instaluje jako pierwszy („instaluję wersję X”), wstrzymuje inne do 24 h', () => {
    expect(nightDecision(input({ peers: [peer({ installing: '0.3.0' })] }))).toMatchObject({ act: 'none', why: 'inny komputer (pca) instaluje wersję 0.3.0 jako pierwszy' })
  })

  it('awaria zapisana na tej wersji wstrzymuje kolejne komputery do następnego wydania', () => {
    const crashed = peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - 30 * H, lastRun: T0, crashes: 1 }] })
    expect(nightDecision(input({ peers: [crashed] }))).toMatchObject({ act: 'none' })
    // The next release (not crashed anywhere): this one is the first again.
    expect(nightDecision(input({ ready: '0.3.1', peers: [crashed] }))).toMatchObject({ act: 'claim', version: '0.3.1' })
  })

  it('telefon nie liczy się do kolejności komputerów: jego wersja (młoda, stara, z awarią) nie wstrzymuje PC i nie zastępuje 24 h na PC (T4020)', () => {
    const phone = (firstRun: number, crashes = 0) => peer({ computer: 'iphone-a1b2c3', device: 'phone', appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun, lastRun: T0, crashes }] })
    // The phone runs the new version for an hour: this PC is the first computer – it claims, as with no other.
    expect(nightDecision(input({ peers: [phone(T0 - H)] }))).toMatchObject({ act: 'claim', version: '0.3.0' })
    // For two days, or with a crash: neither the 24 h of another computer nor a crash of the version on a computer.
    expect(nightDecision(input({ peers: [phone(T0 - 48 * H)] }))).toMatchObject({ act: 'claim' })
    expect(nightDecision(input({ peers: [phone(T0 - 48 * H, 1)] }))).toMatchObject({ act: 'claim' })
    // A PC beside it still holds as ever.
    const pc = peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - H, lastRun: T0, crashes: 0 }] })
    expect(nightDecision(input({ peers: [phone(T0 - 48 * H), pc] }))).toMatchObject({ act: 'none', why: 'wersja 0.3.0 działa na innym komputerze krócej niż 24 h' })
  })

  it('obecność z folderu → wersje komputera: urządzenie z pliku (telefon – „phone”, plik bez pola – PC); telefon z 48 h nowej wersji nie zastępuje 24 h na PC (T4035)', () => {
    const file = (o: Record<string, unknown>) => presenceFrom({ format: 1, appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - 48 * H, lastRun: T0, crashes: 0 }], installing: '0.3.0', state: 'idle', writtenAt: T0, ...o })!
    // A phone's runs of versions are never read (T4443) – kept none in memory, as the phone keeps them.
    expect(peerVersionsOf(file({ computer: 'iphone-a1b2c3', device: 'phone' }))).toEqual({ computer: 'iphone-a1b2c3', appVersion: '0.3.0', versions: [], installing: '0.3.0', device: 'phone' })
    const ph = { ...peerVersionsOf(file({ computer: 'iphone-a1b2c3', device: 'phone' })), versions: [{ version: '0.3.0', firstRun: T0 - 48 * H, lastRun: T0, crashes: 0 }] }
    expect(peerVersionsOf(file({ computer: 'pca' }))).toMatchObject({ computer: 'pca', device: 'pc' })
    // Through the mapping (and with a run of the version, were one there): the phone neither stands for the 24 h nor claims the first install – this PC is the first.
    expect(nightDecision(input({ peers: [ph] }))).toMatchObject({ act: 'claim', version: '0.3.0' })
    expect(nightDecision(input({ peers: [peerVersionsOf(file({ computer: 'pca' }))] }))).toMatchObject({ act: 'install' })
  })

  it('nieznane zdarzenia timera: instalacja bez czekania 24 h najnowszego wydania bez awarii', () => {
    const young = peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - H, lastRun: T0, crashes: 0 }] })
    expect(nightDecision(input({ peers: [young], unknownTimerEvents: true }))).toMatchObject({ act: 'install', version: '0.3.0' })
    const crashed = peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - H, lastRun: T0, crashes: 2 }] })
    expect(nightDecision(input({ peers: [crashed], unknownTimerEvents: true }))).toMatchObject({ act: 'none' })
  })

  it('remis dwóch pierwszych: pierwszeństwo ma niższy identyfikator, drugi wycofuje „instaluję”', () => {
    expect(nightDecision(input({ me: 'pcb', peers: [peer({ installing: '0.3.0' })], waitFrom: T0 - 60_000, waitMs: 10 * 60_000 }))).toMatchObject({ act: 'yield' })
    expect(nightDecision(input({ me: 'pca', peers: [peer({ computer: 'pcb', installing: '0.3.0' })], waitFrom: T0 - 20 * 60_000, waitMs: 10 * 60_000 }))).toMatchObject({ act: 'install' })
  })

  it('w ciągu dnia nic się nie instaluje, także na pierwszym komputerze', () => {
    expect(nightDecision(input({ state: night({ quiet: false }) }))).toMatchObject({ act: 'none', why: 'poza ciszą nocną' })
  })
})

describe('PC sprzed obsługi telefonu (≤ 1.47) a telefon w folderze (przegląd telefonu P-38, T4443)', () => {
  /** The phone's presence as its host keeps it: no runs of versions of its own (`folder.ts`), last seen a week before. */
  const phone: Presence = {
    ...presenceFrom({ format: 1, computer: 'iphone-a1b2c3', name: 'iPhone', appVersion: '0.3.0', state: 'idle', writtenAt: T0 - 7 * 24 * H, device: 'phone' })!,
    lastPresence: T0 - 7 * 24 * H
  }
  /** The phone's file as a PC before the phone reads it: no `device` known – a PC's presence, mapped without a device. */
  const asOldPcSeesIt = (p: Presence): PeerVersions => {
    const raw = JSON.parse(JSON.stringify(presenceFile(p))) as Record<string, unknown>
    delete raw.device
    const read = presenceFrom(raw)!
    return { computer: read.computer, appVersion: read.appVersion, versions: read.versions, installing: read.installing }
  }

  it('telefon z nową wersją jest dla nocy takiego PC nikim – ani nie wstrzymuje, ani nie zmusza do instalacji (T4020 dla starszych wersji)', () => {
    const old = asOldPcSeesIt(phone)
    // Its version never a release's (the release's precedence kept – a PC's „older computers” compare as before); no runs of it.
    expect(old.appVersion).not.toBe('0.3.0')
    expect(compareVersions(old.appVersion, '0.3.0')).toBe(0)
    expect(old.versions).toEqual([])
    for (const days of [0, 1, 7, 30]) {
      const state = night({ now: T0 + days * 24 * H })
      // Alone – the first computer (its random wait), as without the phone; never held night after night.
      expect(nightDecision(input({ peers: [old], state })), `po ${days} dniach`).toEqual(nightDecision(input({ state })))
      expect(nightDecision(input({ peers: [old], state })).act).toBe('claim')
    }
    // Another PC runs the version for an hour: it waits for its 24 h – the phone never stands for them.
    const pc = peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - H, lastRun: T0, crashes: 0 }] })
    expect(nightDecision(input({ peers: [old, pc] }))).toMatchObject({ act: 'none', why: 'wersja 0.3.0 działa na innym komputerze krócej niż 24 h' })
  })

  it('odczyt od 1.48: wersja telefonu z jego pola, bez przebiegów wersji (w pamięci – jak telefon je trzyma); plik telefonu sprzed tej zmiany – jego „appVersion”', () => {
    const file = JSON.parse(JSON.stringify(presenceFile(phone))) as Record<string, unknown>
    expect(presenceFrom(file)).toMatchObject({ device: 'phone', appVersion: '0.3.0', versions: [] })
    expect(presenceFrom({ ...file, appVersion: '0.3.0', phoneVersion: undefined })).toMatchObject({ appVersion: '0.3.0', versions: [] })
    // A run written by a phone's earlier build (firstRun 0) is never a phone's run in memory.
    expect(presenceFrom({ ...file, versions: [{ version: '0.3.0', firstRun: 0, lastRun: 0, crashes: 0 }] })?.versions).toEqual([])
  })

  it('odczyt z urządzeniem (od 1.48) bez zmian: telefon pominięty – ten PC pierwszy, PC obok z wersją od godziny wstrzymuje (T4020, T4035)', () => {
    const file = JSON.parse(JSON.stringify(presenceFile(phone))) as Record<string, unknown>
    const ph = peerVersionsOf(presenceFrom(file)!)
    expect(nightDecision(input({ peers: [ph] }))).toMatchObject({ act: 'claim', version: '0.3.0' })
    const pc = peer({ appVersion: '0.3.0', versions: [{ version: '0.3.0', firstRun: T0 - H, lastRun: T0, crashes: 0 }] })
    expect(nightDecision(input({ peers: [ph, pc] }))).toMatchObject({ act: 'none', why: 'wersja 0.3.0 działa na innym komputerze krócej niż 24 h' })
  })
})

describe('instalator nocy w aplikacji', () => {
  it('pisze „instaluję”, czeka losowo i instaluje; inny pierwszy z niższym identyfikatorem cofa „instaluję”', async () => {
    let now = T0
    const claims: Array<string | null> = []
    let installs = 0
    let peers: PeerVersions[] = [peer({ computer: 'pcc' })]
    const n = new NightInstaller({
      now: () => now,
      me: () => 'pcb',
      ready: () => '0.3.0',
      peers: () => peers,
      unknownTimerEvents: async () => false,
      state: async () => night({ now }),
      claim: (v) => claims.push(v),
      install: () => (installs++, true),
      random: () => 0.5,
      log: () => undefined
    })
    await n.check()
    expect(claims).toEqual(['0.3.0'])
    now += 10 * 60_000
    await n.check()
    expect(installs).toBe(0)
    now += 6 * 60_000
    await n.check()
    expect(installs).toBe(1)

    // Another run: a computer with a lower id claims meanwhile.
    claims.length = 0
    installs = 0
    now = T0
    peers = [peer({ computer: 'pcc' })]
    const m = new NightInstaller({ now: () => now, me: () => 'pcb', ready: () => '0.3.0', peers: () => peers, unknownTimerEvents: async () => false, state: async () => night({ now }), claim: (v) => claims.push(v), install: () => (installs++, true), random: () => 0.9, log: () => undefined })
    await m.check()
    peers = [peer({ computer: 'pca', installing: '0.3.0' })]
    now += 60_000
    await m.check()
    expect(claims).toEqual(['0.3.0', null])
    expect(installs).toBe(0)
  })

  it('nowoczesne czuwanie: instalacja, która nie wystartowała, cofa „instaluję” od razu (przegląd 0.18.0)', async () => {
    const claims: Array<string | null> = []
    const n = new NightInstaller({ now: () => T0, me: () => 'pcb', ready: () => '0.3.0', peers: () => [], unknownTimerEvents: async () => false, state: async () => night({ modernStandby: true }), claim: (v) => claims.push(v), install: () => false, log: () => undefined })
    await n.check()
    expect(claims).toEqual(['0.3.0', null])
  })

  it('po starcie instalacji w nocy żadne sprawdzenie nie cofa „instaluję” (wersja gotowa znika w trakcie wychodzenia)', async () => {
    let now = T0
    let ready: string | null = '0.3.0'
    let installs = 0
    const claims: Array<string | null> = []
    const n = new NightInstaller({ now: () => now, me: () => 'pcb', ready: () => ready, peers: () => [], unknownTimerEvents: async () => false, state: async () => night({ now }), claim: (v) => claims.push(v), install: () => (installs++, true), random: () => 0, log: () => undefined })
    await n.check()
    now += 60_000
    await n.check()
    expect(installs).toBe(1)
    // Quitting: the controller says no version is ready while it installs.
    ready = null
    now += 60_000
    await n.check()
    expect(claims).toEqual(['0.3.0', '0.3.0'])
    expect(installs).toBe(1)
  })

  it('„instaluję” wraca, gdy noc przestaje sprzyjać (bateria, koniec ciszy, wyłączone ustawienie) – nie wstrzymuje innych', async () => {
    let now = T0
    let quiet = true
    const claims: Array<string | null> = []
    const n = new NightInstaller({ now: () => now, me: () => 'pcb', ready: () => '0.3.0', peers: () => [], unknownTimerEvents: async () => false, state: async () => night({ now, quiet }), claim: (v) => claims.push(v), install: () => true, random: () => 0.5, log: () => undefined })
    await n.check()
    quiet = false
    now += 60_000
    await n.check()
    expect(claims).toEqual(['0.3.0', null])
  })
})
