/**
 * What the phone shows of the sync's runs (D881, X-21, T4610): „Synchronizacja…” only when a run lasts longer than a second – or when the
 * user asked for it („Synchronizuj teraz”). A run of the 30 s interval that ends at once (nothing to send, nothing new) never turned the line
 * into „Synchronizacja…” and back: the line keeps what it said before the run (an error, „N zmian do wysłania”, the time) until the run ends.
 * The scheduler's own status is untouched (`SyncScheduler.status`); this is only what the screens read.
 */
import type { SyncStatus } from './sync/scheduler'

export const SYNC_SHOW_MS = 1000

export class SyncShow {
  private shown: SyncStatus | null = null
  private latest: SyncStatus | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private asked = false

  constructor(
    private readonly publish: (s: SyncStatus) => void,
    private readonly delayMs = SYNC_SHOW_MS
  ) {}

  /** The scheduler's status of now. */
  feed(st: SyncStatus): void {
    this.latest = st
    if (st.state !== 'syncing') {
      this.clear()
      this.asked = false
      return this.out(st)
    }
    // Already shown (the run passed its second, or was asked for): its progress goes on as it comes.
    if (this.shown?.state === 'syncing' || this.asked) {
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
    this.asked = true
    if (this.latest?.state === 'syncing') {
      this.clear()
      this.out(this.latest)
    }
  }

  /** The run asked for ended: the next run of the interval is held again. */
  release(): void {
    this.asked = false
  }

  /** The sync's state forgotten (another folder, signed out): the next run starts from nothing. */
  reset(): void {
    this.clear()
    this.shown = null
    this.latest = null
    this.asked = false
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
