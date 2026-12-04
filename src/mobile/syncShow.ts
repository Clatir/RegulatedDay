/**
 * What the phone shows of the sync's runs (D881, X-21, T4610): „Synchronizacja…” only when a run lasts longer than a second – or when the
 * user asked for it („Synchronizuj teraz”). A run of the 30 s interval that ends at once (nothing to send, nothing new) never turned the line
 * into „Synchronizacja…” and back: the line keeps what it said before the run (an error, the changes waiting, the time) until the run ends.
 * The scheduler's own status is untouched (`SyncScheduler.status`); this is only what the screens read.
 */
import type { SyncStatus } from './sync/scheduler'

export const SYNC_SHOW_MS = 1000

export class SyncShow {
  private shown: SyncStatus | null = null
  private latest: SyncStatus | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  /** The runs asked for that have not ended (`demand` … `release`): while any, a „Synchronizacja…” once shown stays until the last one ends. */
  private asked = 0

  constructor(
    private readonly publish: (s: SyncStatus) => void,
    private readonly delayMs = SYNC_SHOW_MS
  ) {}

  /** The scheduler's status of now. */
  feed(st: SyncStatus): void {
    this.latest = st
    if (st.state !== 'syncing') {
      this.clear()
      // A run asked for is under way: the run held before it ends and the one asked for follows at once – no „idle” between them (the button would flicker); `release` shows the end.
      if (this.asked > 0 && this.shown?.state === 'syncing') return
      return this.out(st)
    }
    // Already shown (the run passed its second, or was asked for): its progress goes on as it comes.
    if (this.shown?.state === 'syncing' || this.asked > 0) {
      this.clear()
      return this.out(st)
    }
    // Held: the numbers of the run, the words of before it.
    const before = this.shown
    this.out({ ...st, state: before?.state ?? 'idle', message: before?.message ?? null })
    if (!this.timer)
      this.timer = setTimeout(() => {
        this.timer = null
        if (this.latest?.state === 'syncing') this.out(this.latest)
      }, this.delayMs)
  }

  /** The user asked for a run („Synchronizuj teraz”): its „Synchronizacja…” at once – a run under way too. */
  demand(): void {
    this.asked++
    if (this.latest?.state === 'syncing') {
      this.clear()
      this.out(this.latest)
    }
  }

  /** The run asked for ended: the next run of the interval is held again. */
  release(): void {
    this.asked = Math.max(0, this.asked - 1)
    // The end of the runs, kept back while they were asked for, is shown now.
    if (this.asked === 0 && this.latest && this.latest.state !== 'syncing' && this.shown?.state === 'syncing') this.out(this.latest)
  }

  /**
   * A state set outside the scheduler's runs – the sign-in refused by the folders' search or the first copy, or given again (`authLost`,
   * `signIn`, D841, T4797): shown at once and kept as the line's „before” – a short run after it holds this one, never an older state.
   */
  note(st: SyncStatus): void {
    this.out(st)
  }

  /** The sync's state forgotten (another folder, signed out): the next run starts from nothing. */
  reset(): void {
    this.clear()
    this.shown = null
    this.latest = null
    this.asked = 0
  }

  private out(st: SyncStatus): void {
    this.shown = st
    this.publish(st)
  }

  private clear(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}
