// adapted from FI src/mobile/sync/scheduler.ts @ adfd8dd
/**
 * When the phone syncs (T4000): a change made here goes up after a moment, OneDrive is asked every half minute while the
 * app is in front, at its return to the front and on demand; one run at a time (pull, then push – also when the phone's
 * storage refused the pull: the changes in memory go up, D834). Without a connection
 * it waits longer each time – the half-minute asking and a change made here wait for the pause too (only the user's „now”
 * and the return to the front do not); a sign-in needed stops it until the user signs in again. Graph's errors are told in
 * Polish (`graphErrorText`), the error itself goes to `onError` (the log).
 */
import { AuthError, GraphError, graphErrorText } from './graph'
import { NetworkError } from './http'
import { SignInError } from './auth'
import { StorageError } from '../vfs/idb'
import { RootGoneError, type FailedFile, type PullResult, type SyncEngine } from './engine'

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
}

export interface SchedulerOptions {
  intervalMs?: number
  debounceMs?: number
  /** Waits after failures (offline, a server's error), the longest last. */
  backoffMs?: number[]
  onStatus?: (s: SyncStatus) => void
  /** Before each run: the data store's saves in flight finish first (their files go up in this run). */
  beforeRun?: () => Promise<void>
  /** A run failed or skipped files: the error as it came (Graph's own text) for the log. */
  onError?: (e: unknown) => void
}

/** The files a run skipped, in one line of the status. */
function failedText(failed: readonly FailedFile[]): string | null {
  if (!failed.length) return null
  const first = failed[0]!
  const more = failed.length > 1 ? ` (i ${failed.length - 1} więcej)` : ''
  return `Nie udało się zsynchronizować ${failed.length} ${failed.length === 1 ? 'pliku' : 'plików'}: ${first.rel} – ${first.message}${more}`
}

export class SyncScheduler {
  status: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [] }
  private timer: ReturnType<typeof setTimeout> | null = null
  private interval: ReturnType<typeof setInterval> | null = null
  private running: Promise<void> | null = null
  private again = false
  /** The run asked for meanwhile is a forced one (`syncNow(true)`). */
  private againForced = false
  private failures = 0
  /** After a failure: no run of the interval or of a change before this time (ms; the retry's timer runs then). */
  private nextAllowedAt = 0
  private stopped = true
  private readonly intervalMs: number
  private readonly debounceMs: number
  private readonly backoff: number[]

  constructor(
    private readonly engine: SyncEngine,
    private readonly o: SchedulerOptions = {}
  ) {
    this.intervalMs = o.intervalMs ?? 30_000
    this.debounceMs = o.debounceMs ?? 1500
    this.backoff = o.backoffMs ?? [10_000, 30_000, 60_000, 120_000]
  }

  private set(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch }
    this.o.onStatus?.(this.status)
  }

  /** Asking OneDrive regularly (the app in front). */
  start(): void {
    this.stopped = false
    if (!this.interval)
      this.interval = setInterval(() => {
        if (Date.now() >= this.nextAllowedAt) void this.syncNow(false)
      }, this.intervalMs)
    void this.syncNow()
  }

  /**
   * The app in the background, the folder forgotten: no asking (iOS suspends it anyway). Done once the run in progress
   * ended – a run asked for meanwhile no longer starts (the mirror may be cleared right after, T4179).
   */
  async stop(): Promise<void> {
    this.stopped = true
    this.again = false
    this.againForced = false
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    while (this.running) await this.running.catch(() => undefined)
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
   */
  syncNow(force = true): Promise<void> {
    if (this.running) {
      this.again = true
      if (force) this.againForced = true
      // The run started after this one (in its end, below) – or none (stopped, a pause after a failure).
      return this.running.then(() => this.running ?? undefined)
    }
    this.running = this.run().finally(() => {
      this.running = null
      if (!this.again) return
      const forced = this.againForced
      this.again = false
      this.againForced = false
      // Stopped meanwhile (the background, the folder forgotten): a run asked for by one who held it before never starts.
      if (this.stopped) return
      if (forced) void this.syncNow(true)
      // A failed run set a pause: the run asked for meanwhile goes with its retry (the timer at `nextAllowedAt`).
      else if (Date.now() >= this.nextAllowedAt) void this.syncNow(false)
    })
    return this.running
  }

  private async run(): Promise<void> {
    if (this.status.state === 'auth') return
    this.set({ state: 'syncing', message: null })
    try {
      let pulled: PullResult
      try {
        await this.o.beforeRun?.()
        pulled = await this.engine.pull((done, total) => this.set({ progress: total > 20 ? { done, total } : null }))
      } catch (e) {
        // The phone's storage refused (P-1, D834): the changes held in memory go up anyway – the run still fails with it.
        if (e instanceof StorageError) await this.engine.push().catch(() => undefined)
        throw e
      }
      const pushed = await this.engine.push()
      this.failures = 0
      this.nextAllowedAt = 0
      const failed = [...pulled.failed, ...pushed.failed]
      for (const f of failed) this.o.onError?.(f.error)
      this.set({ state: 'idle', progress: null, lastSync: new Date().toISOString(), pending: this.engine.pending(), copies: [...pulled.copies, ...pushed.copies], failed, message: failedText(failed) })
    } catch (e) {
      this.o.onError?.(e)
      this.failures++
      const wait = this.backoff[Math.min(this.failures - 1, this.backoff.length - 1)]!
      if (e instanceof AuthError || e instanceof SignInError) {
        this.set({ state: 'auth', progress: null, pending: this.engine.pending(), message: e.message })
        return
      }
      if (e instanceof NetworkError) this.set({ state: 'offline', progress: null, pending: this.engine.pending(), message: 'Brak połączenia – zmiany czekają na telefonie i pójdą, gdy wróci sieć.' })
      else if (e instanceof RootGoneError) {
        this.set({ state: 'error', progress: null, pending: this.engine.pending(), message: e.message })
        return
      } else {
        const msg = e instanceof GraphError ? graphErrorText(e) : e instanceof Error ? e.message : String(e)
        this.set({ state: 'error', progress: null, pending: this.engine.pending(), message: msg })
      }
      this.nextAllowedAt = Date.now() + wait
      if (!this.stopped) {
        if (this.timer) clearTimeout(this.timer)
        this.timer = setTimeout(() => {
          this.timer = null
          void this.syncNow(false)
        }, wait)
      }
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
