// adapted from FI src/mobile/sync/scheduler.ts @ adfd8dd
/**
 * When the phone syncs (T4000): a change made here goes up after a moment, OneDrive is asked every `intervalMs` (the phone: `FRONT_ASK_EVERY_MS`, 10 s – D1061) while the
 * app is in front, at its return to the front and on demand; one run at a time (pull, then push – also when the pull failed
 * otherwise than for the connection, the sign-in or OneDrive's limit of requests: the changes made here never wait for a file
 * OneDrive will not give, D834, P-12; going to the background – push first, P-13). Without a connection
 * it waits longer each time – the half-minute asking and a change made here wait for the pause too (only the user's „now”
 * and the return to the front do not); a sign-in needed stops it until the user signs in again. Graph's errors are told in
 * Polish (`graphErrorText`), the error itself goes to `onError` (the log).
 */
import { AuthError, GraphError, Sleeper, UPLOAD_TIMEOUT, graphErrorText, isThrottled } from './graph'
import { NetworkError } from './http'
import { SignInError } from './auth'
import { PullCutError, RootGoneError, UnkeptPushError, type FailedFile, type LeftRecord, type PullResult, type PushResult, type RunSink, type SyncEngine } from './engine'

/**
 * How often the phone asks OneDrive while the app is in front (D1061, T6083): one delta request – nothing more when nothing changed. A computer's
 * change shows up here within these seconds of reaching OneDrive (it was half a minute – long enough to change the same day on both).
 */
export const FRONT_ASK_EVERY_MS = 10_000

export type SyncState = 'idle' | 'syncing' | 'offline' | 'auth' | 'error'

export interface SyncStatus {
  state: SyncState
  /** Local changes not on OneDrive yet. */
  pending: number
  /** The last run that went through (ISO). */
  lastSync: string | null
  message: string | null
  /** The first copy of the folder: files read of all. */
  progress: { done: number; total: number } | null
  /** Copies made of this phone's changes that met a computer's – the latest run's. */
  copies: string[]
  /** Files OneDrive refused in the latest run (the rest went through; they are tried again in the next one). */
  failed: FailedFile[]
  /** Records gone from the data folder on a computer whose change here stayed a copy – the latest run's (D885, `leftText`). */
  left: LeftRecord[]
  /** Only what the screens show (`SyncShow`, D1061): the run is the first after the app came back to the front – „Sprawdzam zmiany…”. */
  checking?: true
}

export interface SchedulerOptions {
  intervalMs?: number
  debounceMs?: number
  /** Waits after failures (offline, a server's error), the longest last. */
  backoffMs?: number[]
  onStatus?: (s: SyncStatus) => void
  /** Before each run: the data store's saves in flight finish first (their files go up in this run). */
  beforeRun?: () => Promise<void>
  /** A run failed or skipped files: the error as it came (Graph's own text) for the log (P-16) – a file's with its path. */
  onError?: (e: unknown, rel?: string) => void
  /**
   * `beforeRun` failed with this – the changes made here go up all the same (the phone's storage, D834); any other failure of
   * it – nothing is sent in that run (the engine's state was never read).
   */
  sendsUnready?: (e: unknown) => boolean
  /**
   * The waits of this sync's requests for OneDrive (`Retry-After`, a server's hiccup – the engine's client `withSleep(sleeper.sleep)`):
   * `stop()` cuts them short, `start()` allows them again (TE-2, FI T574). None – one of its own (an engine waiting otherwise is
   * waited for as before).
   */
  sleeper?: Sleeper
}

/** The files a run skipped, in one line of the status. */
function failedText(failed: readonly FailedFile[]): string | null {
  if (!failed.length) return null
  const first = failed[0]!
  const more = failed.length > 1 ? ` (i ${failed.length - 1} więcej)` : ''
  return `Nie udało się zsynchronizować ${failed.length} ${failed.length === 1 ? 'pliku' : 'plików'}: ${first.rel} – ${first.message}${more}`
}

/**
 * The records a run left as copies (D885) in one short line – the toast of the phone's shell; a record whose folder went too –
 * its change in the record's history (T4716). Both kinds in one run – a sentence for each, counted apart, in the order of the
 * first of each (T4751).
 */
export function leftText(left: readonly LeftRecord[]): string | null {
  if (!left.length) return null
  const more = (n: number) => (n > 1 ? ` (i ${n - 1} więcej)` : '')
  const said = (kept: boolean): string | null => {
    const all = left.filter((l) => !!l.history === kept)
    const first = all[0]
    if (!first) return null
    if (kept) return `${first.rel} zniknął z folderu danych na komputerze razem ze swoim folderem (przeniesiony albo usunięty) – zmiana z telefonu jest w Historii rekordu${more(all.length)}.`
    return `${first.rel} zniknął z folderu danych na komputerze (przeniesiony albo usunięty) – zmiana z telefonu została jako kopia ${first.copy}${more(all.length)}.`
  }
  const firstKept = !!left[0]!.history
  return [said(firstKept), said(!firstKept)].filter((s): s is string => s != null).join(' ')
}

/**
 * A pull's failure after which the changes made here still go up (P-12): any but no connection, the sign-in, the folder gone
 * and OneDrive limiting the requests (429, 503 with `Retry-After` – the push would only double the load and wait as long).
 */
const sendsAnyway = (e: unknown): boolean => !(e instanceof NetworkError || e instanceof AuthError || e instanceof SignInError || e instanceof RootGoneError || isThrottled(e))

export class SyncScheduler {
  status: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [], left: [] }
  private timer: ReturnType<typeof setTimeout> | null = null
  private interval: ReturnType<typeof setInterval> | null = null
  private running: Promise<void> | null = null
  private again = false
  /** The run asked for meanwhile is a forced one (`syncNow(true)`). */
  private againForced = false
  /** The run asked for meanwhile sends first (`syncNow(true, true)` – the background, P-13). */
  private againPushFirst = false
  /** The run under way's pull gives way to the push when this aborts (`syncNow(true, true)` – the background, TE-5). */
  private cut: AbortController | null = null
  private failures = 0
  /** After a failure: no run of the interval or of a change before this time (ms; the retry's timer runs then). */
  private nextAllowedAt = 0
  private stopped = true
  private readonly intervalMs: number
  private readonly debounceMs: number
  private readonly backoff: number[]
  private readonly sleeper: Sleeper

  constructor(
    private readonly engine: SyncEngine,
    private readonly o: SchedulerOptions = {}
  ) {
    this.intervalMs = o.intervalMs ?? 30_000
    this.debounceMs = o.debounceMs ?? 1500
    this.backoff = o.backoffMs ?? [10_000, 30_000, 60_000, 120_000]
    this.sleeper = o.sleeper ?? new Sleeper()
  }

  private set(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch }
    this.o.onStatus?.(this.status)
  }

  /** Asking OneDrive regularly (the app in front). Done once the first run (in progress: the one after it) ended. */
  start(): Promise<void> {
    this.stopped = false
    this.sleeper.resume()
    if (!this.interval)
      this.interval = setInterval(() => {
        // A run still under way (a slow connection, many files): this tick is skipped – not queued, or the runs would go back to back (T6083).
        if (!this.running && Date.now() >= this.nextAllowedAt) void this.syncNow(false)
      }, this.intervalMs)
    return this.syncNow()
  }

  /**
   * The app in the background, the folder forgotten: no asking (iOS suspends it anyway). Done once the run in progress
   * ended – a run asked for meanwhile no longer starts (the mirror may be cleared right after, T4179).
   */
  async stop(): Promise<void> {
    this.stopped = true
    // A run waiting up to minutes for OneDrive (`Retry-After`) ends now – its request answers as it was refused (TE-2). A run asked for
    // after this one (`forgetMirror`'s last) waits for nothing either, until `start()`.
    this.sleeper.halt()
    this.again = false
    this.againForced = false
    this.againPushFirst = false
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    while (this.running) await this.running.catch(() => undefined)
  }

  // adapted from FI src/mobile/sync/scheduler.ts @ 8ebcf98 (syncWithin – FI review R2/R3 of 1.22.0)
  /**
   * One run now (as `syncNow`), waited for `ms` at most – signing out and another folder never wait minutes for OneDrive
   * (`Retry-After`, a server's hiccup – each request's wait up to `RETRY_WAIT_MAX_S`, retried): at the limit the run's waits are cut
   * (`Sleeper.halt` – its request answers as refused) and this ends; the run ends by itself after. Its sleeper waits again once the run
   * ended – unless stopped meanwhile (`stop` halts it for good until `start`).
   */
  async syncWithin(ms: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        this.sleeper.halt()
        resolve()
      }, ms)
    })
    const run = this.syncNow().finally(() => {
      clearTimeout(timer)
      if (!this.stopped) this.sleeper.resume()
    })
    await Promise.race([run, limit])
  }

  /** A change made here: up after a moment (several changes at once go together; after a failure – with the retry). */
  kick(): void {
    this.set({ pending: this.engine.pending() })
    if (this.stopped || this.status.state === 'auth') return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(
      () => {
        this.timer = null
        void this.syncNow(false)
      },
      Math.max(this.debounceMs, this.nextAllowedAt - Date.now())
    )
  }

  /**
   * One run now (a run in progress: another right after it). `force` – the start, the return to the front, the user's
   * „now”, signing in again: right after a failed run too; the interval's, a change's and the retry's own runs asked for
   * meanwhile go after the pause a failed run set (T4089, T4092). Done once the run asked for ended – asked during
   * another, the one after it (what changed meanwhile went up, T4093); none follows a stopped scheduler's run (T4093).
   * `pushFirst` – the app going to the background (P-13): the changes made here go up before the pull (iOS may suspend the app
   * any moment; `If-Match` keeps OneDrive's newer versions), then the pull and the push of what it left.
   */
  syncNow(force = true, pushFirst = false): Promise<void> {
    if (this.running) {
      this.again = true
      if (force) this.againForced = true
      if (pushFirst) {
        this.againPushFirst = true
        // Going to the background (TE-5): the pull under way gives way – this run's push goes now, not after its downloads or the
        // pages of a full listing (iOS suspends the app any moment); the run asked for (push first, then the pull) follows.
        this.cut?.abort()
      }
      // The run started after this one (in its end, below) – or none (stopped, a pause after a failure).
      return this.running.then(() => this.running ?? undefined)
    }
    this.running = this.run(pushFirst).finally(() => {
      this.running = null
      this.cut = null
      if (!this.again) return
      const forced = this.againForced
      const first = this.againPushFirst
      this.again = false
      this.againForced = false
      this.againPushFirst = false
      // Stopped meanwhile (the background, the folder forgotten): a run asked for by one who held it before never starts.
      if (this.stopped) return
      if (forced) void this.syncNow(true, first)
      // A failed run set a pause: the run asked for meanwhile goes with its retry (the timer at `nextAllowedAt`).
      else if (Date.now() >= this.nextAllowedAt) void this.syncNow(false)
    })
    return this.running
  }

  private async run(pushFirst: boolean): Promise<void> {
    if (this.status.state === 'auth') return
    const cut = new AbortController()
    this.cut = cut
    this.set({ state: 'syncing', message: null })
    // What the run's pull and pushes did – told also when the run fails after them (the phone's storage, D834; the records left as
    // copies and their copies come into `sink` as the engine makes them – a pull or push failing after them never loses them).
    const copies: string[] = []
    const failed: FailedFile[] = []
    const left: LeftRecord[] = []
    const sink: RunSink = { copies, left }
    const took = (r: PullResult | PushResult): void => {
      for (const c of r.copies) if (!copies.includes(c)) copies.push(c)
      for (const l of r.left) if (!left.some((x) => x.rel === l.rel && x.copy === l.copy)) left.push(l)
      // A file refused by the push before the pull and again after it (the background, P-13): once – its latest refusal.
      for (const f of r.failed) {
        const i = failed.findIndex((x) => x.rel === f.rel)
        if (i >= 0) failed.splice(i, 1)
        failed.push(f)
      }
    }
    const push = async (): Promise<void> => {
      try {
        took(await this.engine.push(sink))
      } catch (e) {
        // Sent, its marks not kept (P-1, D834): its copies and refused files all the same.
        if (e instanceof UnkeptPushError) took(e.result)
        throw e
      }
    }
    try {
      let earlyFailed = false
      try {
        // The engine's state not read (`beforeRun`): nothing sent on it – unless the failure says otherwise (the storage, D834).
        await this.o.beforeRun?.().catch((e: unknown) => {
          if (!this.o.sendsUnready?.(e)) earlyFailed = true
          throw e
        })
        if (pushFirst)
          await push().catch((e: unknown) => {
            earlyFailed = true
            throw e
          })
        took(await this.engine.pull((done, total) => this.set({ progress: total > 20 ? { done, total } : null }), sink, cut.signal))
      } catch (e) {
        // The pull failed (a file OneDrive keeps refusing with 5xx, the phone's storage – P-1, D834, P-12): the changes made here
        // go up anyway (`If-Match` keeps OneDrive's newer versions) – not without a connection or a sign-in, nor into a folder
        // gone, nor while OneDrive limits the requests; the run still fails with the pull's error – or with the push's, when that
        // one found no connection or sign-in.
        if (!earlyFailed && sendsAnyway(e))
          await push().catch((pe: unknown) => {
            if (!sendsAnyway(pe)) throw pe
          })
        throw e
      }
      await push()
      for (const f of failed) this.o.onError?.(f.error, f.rel)
      this.set({ state: 'idle', progress: null, lastSync: new Date().toISOString(), pending: this.engine.pending(), copies, failed, left, message: failedText(failed) })
      // Only large files that did not make it in time (a slow uplink or a connection dying – P-14): the pause grows as after a
      // failure – the next run would wait as long for them again.
      if (failed.length && failed.every((f) => f.error instanceof GraphError && f.error.code === UPLOAD_TIMEOUT)) this.pause(null)
      else {
        this.failures = 0
        this.nextAllowedAt = 0
      }
    } catch (e) {
      if (e instanceof PullCutError) {
        // The pull gave way to the push (TE-5): no failure, no pause – the run asked for follows (still „syncing”); none follows a
        // stopped scheduler's run – its changes went up.
        for (const f of failed) this.o.onError?.(f.error, f.rel)
        const follows = this.again && !this.stopped
        this.set({ progress: null, pending: this.engine.pending(), copies, failed, left, ...(follows ? {} : { state: 'idle' as const, message: failedText(failed) }) })
        return
      }
      this.o.onError?.(e)
      for (const f of failed) this.o.onError?.(f.error, f.rel)
      const done = { progress: null, pending: this.engine.pending(), copies, failed, left }
      if (e instanceof AuthError || e instanceof SignInError) {
        this.set({ ...done, state: 'auth', message: e.message })
        return
      }
      if (e instanceof NetworkError) this.set({ ...done, state: 'offline', message: 'Brak połączenia – zmiany czekają na telefonie i pójdą, gdy wróci sieć.' })
      else if (e instanceof RootGoneError) {
        this.set({ ...done, state: 'error', message: e.message })
        return
      } else {
        const msg = e instanceof GraphError ? graphErrorText(e) : e instanceof Error ? e.message : String(e)
        this.set({ ...done, state: 'error', message: msg })
      }
      this.pause(e)
    }
  }

  /**
   * The pause after a failed run (`backoffMs`, longer each time): no run of the interval or of a change before it ends, the retry
   * then. OneDrive limiting the requests (`isThrottled`) – at least as long as it asked (`Retry-After`).
   */
  private pause(e: unknown): void {
    this.failures++
    let wait = this.backoff[Math.min(this.failures - 1, this.backoff.length - 1)]!
    if (isThrottled(e)) wait = Math.max(wait, ((e as GraphError).retryAfter ?? 0) * 1000)
    this.nextAllowedAt = Date.now() + wait
    if (!this.stopped) {
      if (this.timer) clearTimeout(this.timer)
      this.timer = setTimeout(() => {
        this.timer = null
        void this.syncNow(false)
      }, wait)
    }
  }

  /** Signed in again: the runs resume. */
  resume(): void {
    if (this.status.state === 'auth') this.set({ state: 'idle', message: null })
    this.failures = 0
    this.nextAllowedAt = 0
    if (!this.stopped) void this.syncNow()
  }
}
