/**
 * The phone's own update of its web app (D833, T4500–T4513): the screens and the logic (`public/` of the .ipa) come from the releases on
 * GitHub, signed; the native part (`ios/App/App/RdWebBundles.swift`) downloads, checks the signature, the size and the sum, unpacks and
 * picks the web app at every launch – a new one is tried once and kept only when its start reaches a phase (`started`); one that does not
 * goes back to the last good one and is never downloaded again. Here: when to check (the start, the return to the foreground – at most every
 * few hours), which package to take (`decide` – the native part checks the same again), the boot signals, and what the settings say.
 * Nothing of a package runs in this page before the native part has checked it, and nothing here can make it skip a check.
 */
import { create } from 'zustand'
import type { KeyValue } from './host/host'

/** What the native part knows (`RdNative.webState`). */
export interface WebNativeState {
  /** The update can run: a real public key in the app (a Debug build – only with the simulator's test source). */
  enabled: boolean
  /** The simulator's test source (Debug builds of CI): every check is due. */
  test: boolean
  /** „Aktualizuj automatycznie” (on by default); off – nothing downloaded, the built-in web app from the next launch. */
  auto: boolean
  /** The native part's version (the .ipa's `CFBundleShortVersionString`) and the built-in web app's. */
  native: string
  builtin: string
  /** The downloaded web app this launch runs; null – the built-in one. */
  running: string | null
  /** The downloaded web app that started well last. */
  current: string | null
  /** Downloaded, waiting for the next launch. */
  trial: string | null
  /**
   * A trial that did not start, waiting for the last good one's start to judge it (T4514) – never downloaded again (T4528), never loaded
   * by the next launch either (T4535).
   */
  suspect: string | null
  /** Versions that did not start here – never downloaded again. */
  bad: string[]
  /** The version this launch gave up (it did not start) – said in the settings. */
  failed: string | null
}

/** The fields of a manifest the choice needs (the native part checked its signature). */
export interface WebManifestInfo {
  version: string
  minNative: string
  size: number
  /** The package's signed SHA-256: a package refused after its download is known by it (T4518). */
  sha256: string
}

export type WebCheck = { manifest: WebManifestInfo } | { error: string }
export type WebInstall = { installed: string } | { refused: string } | { error: string }
export type BootStage = 'mounted' | 'started' | 'failed' | 'slow'

/** The native part's calls (`RdNative.web*`); none – the browser and the tests of the screens: no update. */
export interface WebUpdateNative {
  state(): Promise<WebNativeState>
  /** The manifest at the fixed address, its signature checked. */
  check(): Promise<WebCheck>
  /** The version of the last manifest checked: downloaded, checked, unpacked – the next launch tries it. */
  install(version: string): Promise<WebInstall>
  /**
   * `mounted` – the first screen is up (no in-session roll back); `started` – the start reached a phase (a trial is kept); `failed` – it did
   * not; `slow` – it stopped on a copy read too slowly (no verdict, T4532). `page` – the web app that sends it (`pageVersion`): the native part takes a signal only from the web app it loaded last – a late
   * one of a page it reloaded away from, or one with no version, is ignored (T4524).
   */
  boot(stage: BootStage, page?: string): Promise<{ reloading?: boolean }>
  setAuto(on: boolean): Promise<void>
}

const VERSION_RE = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/

/** -1, 0 or 1; null – either is not an x.y.z version (the only form the update knows; `scripts/phone-web-lib.mjs` – the same). */
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null {
  if (!VERSION_RE.test(a) || !VERSION_RE.test(b)) return null
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1
  return 0
}

/** What to do with a manifest's version (the native part refuses the same in `RdWebState.refusal`). */
export type WebDecision = 'download' | 'pending' | 'suspect' | 'current' | 'native' | 'bad' | 'off' | 'unknown'

export function decide(m: WebManifestInfo, s: WebNativeState): WebDecision {
  if (!s.enabled || !s.auto) return 'off'
  if (compareVersions(m.version, m.version) == null || compareVersions(m.minNative, m.minNative) == null) return 'unknown'
  if (s.bad.includes(m.version)) return 'bad'
  if (s.trial === m.version) return 'pending'
  // Waiting for the last good one's verdict (T4514): never downloaded again, and never loaded by the next launch either (T4535).
  if (s.suspect === m.version) return 'suspect'
  for (const have of [s.builtin, s.current, s.trial, s.suspect]) {
    if (have == null) continue
    const c = compareVersions(m.version, have)
    if (c == null || c <= 0) return 'current'
  }
  const native = compareVersions(m.minNative, s.native)
  if (native == null || native > 0) return 'native'
  return 'download'
}

/** A check after a good one – after a few hours; after a failed one – sooner. */
export const CHECK_EVERY_MS = 6 * 3_600_000
export const RETRY_AFTER_MS = 30 * 60_000
export const LAST_CHECK_KEY = 'rd.phone.webCheck'
/** The package refused after its download (its signature or its contents, T4518): never downloaded by itself again – „Sprawdź teraz” tries. */
export const REJECTED_KEY = 'rd.phone.webRejected'

export interface LastCheck {
  at: number
  ok: boolean
}

export function checkDue(last: LastCheck | null, now: number): boolean {
  if (!last) return true
  // A clock moved back: the time since is not known.
  if (now < last.at) return true
  return now - last.at >= (last.ok ? CHECK_EVERY_MS : RETRY_AFTER_MS)
}

const str = (v: unknown): v is string => typeof v === 'string'
const strOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string'

/** The native part's answer checked field by field; anything else – the update off (never a guess). */
export function webStateFrom(raw: unknown): WebNativeState {
  const o = (raw ?? {}) as Record<string, unknown>
  const ok =
    typeof o.enabled === 'boolean' &&
    typeof o.auto === 'boolean' &&
    str(o.native) &&
    str(o.builtin) &&
    strOrNull(o.running ?? null) &&
    strOrNull(o.current ?? null) &&
    strOrNull(o.trial ?? null) &&
    strOrNull(o.suspect ?? null) &&
    strOrNull(o.failed ?? null) &&
    Array.isArray(o.bad) &&
    o.bad.every(str)
  if (!ok) return { enabled: false, test: false, auto: false, native: str(o.native) ? o.native : '', builtin: str(o.builtin) ? o.builtin : '', running: null, current: null, trial: null, suspect: null, bad: [], failed: null }
  return {
    enabled: o.enabled as boolean,
    test: o.test === true,
    auto: o.auto as boolean,
    native: o.native as string,
    builtin: o.builtin as string,
    running: (o.running as string | null | undefined) ?? null,
    current: (o.current as string | null | undefined) ?? null,
    trial: (o.trial as string | null | undefined) ?? null,
    suspect: (o.suspect as string | null | undefined) ?? null,
    bad: [...(o.bad as string[])],
    failed: (o.failed as string | null | undefined) ?? null
  }
}

/** The dymek after a download (D833): nothing is restarted for the user (D72). */
export const DOWNLOADED_TEXT = 'Nowa wersja RD włączy się przy następnym uruchomieniu'

/** „Wersja ekranów: X (pobrana) / wbudowana Y” – the settings' line. */
export function versionLine(s: WebNativeState): string {
  return s.running ? `Wersja ekranów: ${s.running} (pobrana) / wbudowana ${s.builtin}` : `Wersja ekranów: ${s.builtin} (wbudowana)`
}

export type WebStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'downloading'; version: string }
  | { kind: 'pending'; version: string }
  | { kind: 'suspect'; version: string }
  | { kind: 'current' }
  | { kind: 'native'; version: string }
  | { kind: 'bad'; version: string }
  | { kind: 'error'; reason: string }

/** The causes the native part names (`RdWebError`) in the user's words. */
function errorText(reason: string): string {
  if (reason === 'network') return 'Nie udało się połączyć z GitHubem – spróbuję później.'
  if (reason === 'signature') return 'Paczka nowej wersji nie przeszła sprawdzenia podpisu – pominięta.'
  if (reason === 'package') return 'Pobrana paczka nie przeszła sprawdzenia – pominięta.'
  if (reason === 'storage') return 'Nie udało się zapisać nowej wersji w pamięci telefonu – spróbuję później.'
  if (reason === 'setting') return 'Nie udało się zapisać ustawienia w pamięci telefonu – spróbuj ponownie.'
  return 'Nie udało się sprawdzić nowej wersji – spróbuję później.'
}

export function statusText(st: WebStatus): string | null {
  switch (st.kind) {
    case 'idle':
      return null
    case 'checking':
      return 'Sprawdzanie…'
    case 'downloading':
      return `Pobieranie wersji ${st.version}…`
    case 'pending':
      return `Wersja ${st.version} pobrana – włączy się przy następnym uruchomieniu.`
    case 'suspect':
      // D905: short – the verdict comes with the last good one's start.
      return `Wersja ${st.version} jest sprawdzana – na razie działa poprzednia.`
    case 'current':
      return 'Ekrany są aktualne.'
    case 'native':
      return `Nowa wersja ${st.version} wymaga aktualizacji w AltStore (My Apps → Update).`
    case 'bad':
      return badText(st.version)
    case 'error':
      return errorText(st.reason)
  }
}

function badText(version: string): string {
  return `Wersja ${version} nie uruchomiła się na tym telefonie – działa poprzednia; telefon poczeka na następną.`
}

/**
 * The verdict on a version that did not start (T4514), said in its own line while the native part names it (`failed`, this launch only,
 * T4534) – never in the place of a check's state, which the next check would take.
 */
export function failedText(native: WebNativeState | null): string | null {
  return native?.failed ? badText(native.failed) : null
}

export interface WebUpdateView {
  /** None – no update on this platform (the browser) or not read yet: the settings show nothing of it. */
  native: WebNativeState | null
  status: WebStatus
  busy: boolean
}

export const useWebUpdate = create<WebUpdateView>(() => ({ native: null, status: { kind: 'idle' }, busy: false }))

export interface WebUpdateStart {
  web?: WebUpdateNative
  kv: KeyValue
  onForeground(cb: (front: boolean) => void): void
  /** The start's phase now (called at once) and at each change (`usePhone`). */
  watchPhase(cb: (phase: string) => void): () => void
  /** A dymek on the screens. */
  notify(text: string): void
  now?: () => number
  /** This page's web app (`pageVersion`) – the native part ignores a late signal of a page it reloaded away from (T4524). */
  page?: string
}

interface Ctx {
  web: WebUpdateNative
  kv: KeyValue
  notify(text: string): void
  now(): number
  started: boolean
  /** This page's web app (`pageVersion`): every signal names it (T4524). */
  page: string | undefined
}

let ctx: Ctx | null = null
let running: { p: Promise<void>; manual: boolean } | null = null

const warn = (what: string) => (e: unknown) => console.warn(what, e)

async function refresh(c: Ctx): Promise<WebNativeState | null> {
  try {
    const native = webStateFrom(await c.web.state())
    useWebUpdate.setState({ native })
    return native
  } catch (e) {
    console.warn('stan aktualizacji ekranów nieczytelny', e)
    return null
  }
}

async function lastCheck(kv: KeyValue): Promise<LastCheck | null> {
  try {
    const raw = await kv.get(LAST_CHECK_KEY)
    if (!raw) return null
    const o = JSON.parse(raw) as Partial<LastCheck>
    return typeof o.at === 'number' && typeof o.ok === 'boolean' ? { at: o.at, ok: o.ok } : null
  } catch {
    return null
  }
}

async function noteCheck(c: Ctx, ok: boolean): Promise<void> {
  await c.kv.set(LAST_CHECK_KEY, JSON.stringify({ at: c.now(), ok })).catch(warn('czas sprawdzenia aktualizacji nie zapisał się'))
}

interface Rejected {
  version: string
  sha256: string
  reason: string
}

async function rejectedPackage(kv: KeyValue): Promise<Rejected | null> {
  try {
    const raw = await kv.get(REJECTED_KEY)
    if (!raw) return null
    const o = JSON.parse(raw) as Partial<Rejected>
    return typeof o.version === 'string' && typeof o.sha256 === 'string' && typeof o.reason === 'string' ? { version: o.version, sha256: o.sha256, reason: o.reason } : null
  } catch {
    return null
  }
}

/** The causes that are the package's own (the same bytes fail the same way) – not the network's nor the phone's storage. */
const PACKAGE_FAULTS = new Set(['package', 'signature'])

/**
 * The phone's update from the first screen on (`main.tsx`, right after `mount`): `mounted` at once, `started` when the start reaches a
 * phase (not `starting`, not `failed`) – then the first check; the return to the foreground checks again when due. Done (the promise,
 * T4538) once `started` is sent and its first check over – never, when the start does not get that far.
 */
export function startWebUpdate(o: WebUpdateStart): Promise<void> {
  if (!o.web) return Promise.resolve()
  const web = o.web
  const c: Ctx = { web, kv: o.kv, notify: o.notify, now: o.now ?? Date.now, started: false, page: o.page }
  ctx = c
  running = null
  void web.boot('mounted', c.page).catch(warn('sygnał startu ekranów nie dotarł'))
  void refresh(c)
  let done: () => void = () => undefined
  const first = new Promise<void>((resolve) => (done = resolve))
  o.watchPhase((phase) => {
    if (c.started || phase === 'starting' || phase === 'failed') return
    c.started = true
    void (async () => {
      await web.boot('started', c.page).catch(warn('sygnał udanego startu nie dotarł'))
      // The last good one's start is the verdict on a version that did not start (T4514): read now, whether a check is due or not (T4523) –
      // its line (`failedText`) stays beside the check's state (T4534).
      await refresh(c)
      await checkWebUpdate(false)
    })().finally(done)
  })
  o.onForeground((front) => {
    if (front && c.started) void checkWebUpdate(false)
  })
  return first
}

/** A start that stopped on a copy read too slowly (T4532): the native part keeps a trial a trial – no verdict, no reload. */
export async function webBootSlow(): Promise<void> {
  const c = ctx
  if (!c) return
  await c.web.boot('slow', c.page).catch(warn('sygnał wolnego odczytu nie dotarł'))
}

/** The start failed (D852): true – the native part goes back to the last good web app and reloads the page (no screen of the failure here). */
export async function webBootFailed(): Promise<boolean> {
  const c = ctx
  if (!c) return false
  try {
    return (await c.web.boot('failed', c.page)).reloading === true
  } catch (e) {
    console.warn('sygnał nieudanego startu nie dotarł', e)
    return false
  }
}

/**
 * This page's web app (T4524): the version its build wrote into its own `index.html` (beside `rd-web.json`, vite.mobile.config.mts) – read
 * from this document, never from a file or the native part, which may already be the next web app's after a reload.
 */
export function pageVersion(doc: Document = document): string | undefined {
  const v = doc.querySelector('meta[name="rd-web-version"]')?.getAttribute('content')
  return v || undefined
}

/**
 * One check at a time; `manual` („Sprawdź teraz”, the switch turned on) – whenever, else when due. A manual one asked while an automatic one
 * runs (maybe not due – nothing to do) follows it: never swallowed by it.
 */
export function checkWebUpdate(manual = false): Promise<void> {
  if (running && (running.manual || !manual)) return running.p
  const before = running?.p ?? Promise.resolve()
  const p: Promise<void> = before
    .catch(() => undefined)
    .then(() => check(manual))
    .finally(() => {
      if (running?.p === p) running = null
    })
  running = { p, manual }
  return p
}

async function check(manual: boolean): Promise<void> {
  const c = ctx
  if (!c) return
  const native = await refresh(c)
  if (!native?.enabled || !native.auto) return
  if (!manual && !native.test && !checkDue(await lastCheck(c.kv), c.now())) return
  useWebUpdate.setState({ busy: true, status: { kind: 'checking' } })
  try {
    const r = await c.web.check().catch((e: unknown): WebCheck => {
      console.warn('sprawdzenie aktualizacji ekranów', e)
      return { error: 'network' }
    })
    if ('error' in r) {
      await noteCheck(c, false)
      useWebUpdate.setState({ status: { kind: 'error', reason: r.error } })
      return
    }
    await noteCheck(c, true)
    const d = decide(r.manifest, native)
    const version = r.manifest.version
    const rejected = d === 'download' && !manual ? await rejectedPackage(c.kv) : null
    const skipped = rejected != null && rejected.version === version && rejected.sha256 === r.manifest.sha256
    // The simulator's check of CI reads this line (tests/ios/web-update-e2e.sh).
    console.log(`RD_WEB_CHECK ${skipped ? 'skipped' : d} ${version}`)
    if (skipped) {
      // The package refused after its download before – the same bytes: skipped (said as then); „Sprawdź teraz” tries again (T4518).
      useWebUpdate.setState({ status: { kind: 'error', reason: rejected.reason } })
    } else if (d === 'download') {
      useWebUpdate.setState({ status: { kind: 'downloading', version } })
      const i = await c.web.install(version).catch((e: unknown): WebInstall => {
        console.warn('pobranie aktualizacji ekranów', e)
        return { error: 'network' }
      })
      await refresh(c)
      if ('installed' in i) {
        await c.kv.remove(REJECTED_KEY).catch(warn('znak odrzuconej paczki nie zniknął'))
        useWebUpdate.setState({ status: { kind: 'pending', version: i.installed } })
        c.notify(DOWNLOADED_TEXT)
      } else if ('refused' in i) {
        // The native part saw what the choice here did not (another check in between): its state is read again. A refusal that says
        // nothing of the version (busy, off, a form not known) is no check that went well (T4518).
        const again = useWebUpdate.getState().native
        const d2 = again ? decide(r.manifest, again) : 'off'
        if (i.refused === 'old') useWebUpdate.setState({ status: d2 === 'pending' || d2 === 'suspect' ? { kind: d2, version } : { kind: 'current' } })
        else if (i.refused === 'native') useWebUpdate.setState({ status: { kind: 'native', version } })
        else if (i.refused === 'bad') useWebUpdate.setState({ status: { kind: 'bad', version } })
        else {
          await noteCheck(c, false)
          useWebUpdate.setState({ status: i.refused === 'busy' || i.refused === 'off' ? { kind: 'idle' } : { kind: 'error', reason: 'format' } })
        }
      } else if (PACKAGE_FAULTS.has(i.error)) {
        // The package's own fault: remembered by its sum – not downloaded by itself again (T4518); the check itself went well.
        const mark: Rejected = { version, sha256: r.manifest.sha256, reason: i.error }
        await c.kv.set(REJECTED_KEY, JSON.stringify(mark)).catch(warn('znak odrzuconej paczki nie zapisał się'))
        useWebUpdate.setState({ status: { kind: 'error', reason: i.error } })
      } else {
        // Tried again sooner than after a good check.
        await noteCheck(c, false)
        useWebUpdate.setState({ status: { kind: 'error', reason: i.error } })
      }
    } else if (d === 'pending' || d === 'suspect') useWebUpdate.setState({ status: { kind: d, version } })
    else if (d === 'current') useWebUpdate.setState({ status: { kind: 'current' } })
    else if (d === 'native') useWebUpdate.setState({ status: { kind: 'native', version } })
    else if (d === 'bad') useWebUpdate.setState({ status: { kind: 'bad', version } })
    else useWebUpdate.setState({ status: { kind: 'idle' } })
  } finally {
    useWebUpdate.setState({ busy: false })
  }
}

/** „Aktualizuj automatycznie”: kept by the native part (it picks the web app before this page exists); on again – checked at once. */
export async function setWebAuto(on: boolean): Promise<void> {
  const c = ctx
  if (!c) return
  try {
    await c.web.setAuto(on)
  } catch (e) {
    // Not written (T4516): the switch shows what the native part keeps.
    console.warn('przełącznik aktualizacji ekranów nie zapisał się', e)
    await refresh(c)
    useWebUpdate.setState({ status: { kind: 'error', reason: 'setting' } })
    return
  }
  await refresh(c)
  if (on) void checkWebUpdate(true)
  else useWebUpdate.setState({ status: { kind: 'idle' } })
}

/** The native part's calls over the plugin `RdNative` (`native.ts`). */
export function webUpdateOver(plugin: {
  webState(): Promise<unknown>
  webCheck(): Promise<{ manifest?: WebManifestInfo | null; error?: string | null }>
  webInstall(o: { version: string }): Promise<{ installed?: string | null; refused?: string | null; error?: string | null }>
  webBoot(o: { stage: BootStage; page?: string }): Promise<{ reloading?: boolean | null }>
  webSetAuto(o: { on: boolean }): Promise<void>
}): WebUpdateNative {
  return {
    state: async () => webStateFrom(await plugin.webState()),
    check: async () => {
      const r = await plugin.webCheck()
      const m = r.manifest
      if (m && typeof m.version === 'string' && typeof m.minNative === 'string' && typeof m.size === 'number' && typeof m.sha256 === 'string')
        return { manifest: { version: m.version, minNative: m.minNative, size: m.size, sha256: m.sha256 } }
      return { error: r.error ?? 'format' }
    },
    install: async (version) => {
      const r = await plugin.webInstall({ version })
      if (r.installed) return { installed: r.installed }
      if (r.refused) return { refused: r.refused }
      return { error: r.error ?? 'package' }
    },
    boot: async (stage, page) => ({ reloading: (await plugin.webBoot(page ? { stage, page } : { stage })).reloading === true }),
    setAuto: (on) => plugin.webSetAuto({ on })
  }
}
