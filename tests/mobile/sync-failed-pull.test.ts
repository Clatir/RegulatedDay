// @vitest-environment jsdom
// P-22 (D839): OneDrive refused the phone a PULL of a file (T4073) – the state from a real SyncScheduler, the line says it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphError, graphErrorText } from '../../src/mobile/sync/graph'
import type { SyncEngine } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import { syncText } from '../../src/mobile/app/PhoneSettings'

const refused = new GraphError(403, 'accessDenied', 'Access denied')
class PullRefusedEngine {
  async pull() {
    return { changed: [], copies: [], left: [], failed: [{ rel: 'tasks/t9.json', message: graphErrorText(refused), error: refused }] }
  }
  async push() {
    return { sent: 0, copies: [], left: [], failed: [] }
  }
  pending() {
    return 0
  }
}

let sched: SyncScheduler
beforeEach(() => {
  vi.useFakeTimers()
  sched = new SyncScheduler(new PullRefusedEngine() as unknown as SyncEngine)
})
afterEach(async () => {
  await sched.stop()
  vi.useRealTimers()
})

describe('X-4: plik, którego OneDrive nie dał pobrać, w linii synchronizacji', () => {
  it('stan idle z failed – linia nie mówi samego „Zsynchronizowano o …”', async () => {
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('idle')
    expect(sched.status.failed).toHaveLength(1)
    expect(sched.status.message).toMatch(/^Nie udało się zsynchronizować 1 pliku: tasks\/t9\.json/)
    const line = syncText(sched.status)
    expect(line).not.toMatch(/^Zsynchronizowano( o \d\d:\d\d)?\.$/)
  })
})
