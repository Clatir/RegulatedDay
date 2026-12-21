import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { UpdateView } from '@shared/updateView'
import { PROGRESS_EVERY_MS, Updater, readyDownloads, type UpdaterDeps } from '../../src/main/update/updater'
import { fakeRelease } from '../fixtures/fakeRelease'

let root = ''
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-updater-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))

function deps(rel: ReturnType<typeof fakeRelease>, o: Partial<UpdaterDeps> = {}): UpdaterDeps {
  return {
    currentVersion: '0.1.0',
    updateDir: join(root, 'update'),
    fetch: rel.fetch,
    apiBase: 'https://example.test/api',
    allowInsecure: false,
    log: () => undefined,
    onState: () => undefined,
    note: () => null,
    nightInstall: () => false,
    ...o
  }
}

describe('postęp pobierania w oknach (AK-2)', () => {
  it('okna dostają rosnący procent w trakcie pobierania, nie tylko 0 % na początku', async () => {
    const states: UpdateView[] = []
    // Each read of the clock a little later: every piece of the installer comes after the throttle's time.
    let clock = Date.UTC(2026, 11, 21, 12, 0)
    const u = new Updater(deps(fakeRelease(), { onState: (v) => states.push(v), now: () => (clock += PROGRESS_EVERY_MS) }))
    await u.check(true)
    await u.download()
    expect(u.view().phase).toBe('ready')
    // What the windows saw while downloading (onState → broadcast → the banner „Pobieram wersję X: N %”).
    const seen = states.filter((v) => v.phase === 'downloading').map((v) => v.progress?.received ?? 0)
    expect(seen.length).toBeGreaterThan(2)
    expect(seen[0]).toBe(0)
    expect(Math.max(...seen)).toBeGreaterThan(0)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
  })

  it('dławione: bez upływu czasu żaden kawałek nie idzie do okien (najwyżej co 250 ms)', async () => {
    const states: UpdateView[] = []
    const at = Date.UTC(2026, 11, 21, 12, 0)
    const u = new Updater(deps(fakeRelease(), { onState: (v) => states.push(v), now: () => at }))
    await u.check(true)
    await u.download()
    expect(u.view().phase).toBe('ready')
    expect(states.filter((v) => v.phase === 'downloading').map((v) => v.progress?.received)).toEqual([0])
  })
})

describe('ponowne pobranie gotowej wersji (AK-3)', () => {
  it('nieudane ponowne pobranie gotowej wersji X nie usuwa jej ready.json', async () => {
    const updateDir = join(root, 'update')
    const rel = fakeRelease()
    // Run 1: X downloaded and ready.
    const first = new Updater(deps(rel))
    await first.check(true)
    await first.download()
    expect(readyDownloads(updateDir).map((r) => r.version)).toEqual(['0.1.1'])
    // Run 2: X ready from the disk, the check finds X again (latest = X, the phase stays „ready”).
    const u = new Updater(deps(rel))
    u.init()
    await u.check(true)
    expect(u.view().phase).toBe('ready')
    // „Zainstaluj teraz” did not start → action() runs check(true) and download(); the network is gone meanwhile.
    rel.offline()
    await u.download()
    expect(u.readyRelease?.version).toBe('0.1.1')
    expect(u.view().phase).toBe('ready')
    // The download ready before stays ready on the disk too (spec, FI B122): the next start still sees it.
    expect(existsSync(join(updateDir, '0.1.1', 'download', 'ready.json'))).toBe(true)
    expect(readyDownloads(updateDir).map((r) => r.version)).toEqual(['0.1.1'])
  })
})
