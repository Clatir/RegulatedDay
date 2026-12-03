// @vitest-environment jsdom
// Docelowy katalog: tests/mobile/ (np. tests/mobile/sync-failed-pull.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/sync-failed-pull.test.ts --reporter=dot
// Na fa5417cc pada (1/1):
//   AssertionError: expected 'Zsynchronizowano o 14:06.' not to match /^Zsynchronizowano( o \d\d:\d\d)?\.$/
// Duplikat mechanizmu FX-8 (FX-8.test.ts – wysyłanie odmówione i stan zbudowany ręcznie); ten test – pobranie odmówione,
// stan z prawdziwego SyncScheduler. Asercja sprawdza tylko, że odmowa jest widoczna; tekst – według decyzji użytkownika.
// X-4 (uzupełnia FX-8): OneDrive odmawia telefonowi POBRANIA pliku z komputera (T4073 – `failed`, przebieg idzie dalej).
// Prawdziwy SyncScheduler kończy w stanie `idle` z `failed` i komunikatem (T4081), ale linia synchronizacji
// (`syncText`, Shell i Więcej → Telefon) mówi zwykłe „Zsynchronizowano o …” – zmiana z komputera nie dotarła po cichu.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphError, graphErrorText } from '../../src/mobile/sync/graph'
import type { SyncEngine } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import { syncText } from '../../src/mobile/app/PhoneSettings'

const refused = new GraphError(403, 'accessDenied', 'Access denied')
class PullRefusedEngine {
  async pull() {
    return { changed: [], copies: [], failed: [{ rel: 'tasks/t9.json', message: graphErrorText(refused), error: refused }] }
  }
  async push() {
    return { sent: 0, copies: [], failed: [] }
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
