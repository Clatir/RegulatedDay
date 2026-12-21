// The reporter of CI that fails a run – or a shard – without a single test (tests/playwright-nonempty.ts, FI C-1, T700):
// Playwright itself ends an empty shard with exit 0.
import type { FullConfig, FullResult, Suite } from '@playwright/test/reporter'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NonEmpty from '../playwright-nonempty'

afterEach(() => vi.restoreAllMocks())

async function end(tests: number, shard: FullConfig['shard']): Promise<{ status: FullResult['status'] } | undefined> {
  const reporter = new NonEmpty()
  reporter.onBegin({ shard } as FullConfig, { allTests: () => Array.from({ length: tests }) } as unknown as Suite)
  return reporter.onEnd({ status: 'passed' } as FullResult)
}

describe('reporter: część bez testów', () => {
  it('pusta część (--shard) oblewa przebieg i mówi, która', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await end(0, { current: 4, total: 4 })).toEqual({ status: 'failed' })
    expect(said).toHaveBeenCalledWith('Brak testów do uruchomienia (część 4/4) – sprawdź testDir, --shard i pozostawione .only.')
  })

  it('przebieg bez --shard i bez testów też', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await end(0, null)).toEqual({ status: 'failed' })
  })

  it('część z testami – wynik Playwrighta bez zmian', async () => {
    expect(await end(3, { current: 1, total: 4 })).toBeUndefined()
  })
})
