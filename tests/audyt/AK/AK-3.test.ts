import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Updater, readyDownloads } from '../../../src/main/update/updater'
import { fakeRelease } from './fakeRelease'

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('AK-3 ponowne pobranie tej samej wersji', () => {
  it('AK-3 nieudane ponowne pobranie gotowej wersji X nie usuwa jej ready.json', async () => {
    root = mkdtempSync(join(tmpdir(), 'rd-ak3-'))
    const updateDir = join(root, 'update')
    const rel = fakeRelease()
    const deps = {
      currentVersion: '0.1.0',
      updateDir,
      fetch: rel.fetch,
      apiBase: 'https://example.test/api',
      allowInsecure: false,
      log: () => undefined,
      onState: () => undefined,
      note: () => null,
      nightInstall: () => false
    }
    // Run 1: X downloaded and ready.
    const first = new Updater(deps)
    await first.check(true)
    await first.download()
    expect(readyDownloads(updateDir).map((r) => r.version)).toEqual(['0.1.1'])
    // Run 2: X ready from the disk, the check finds X again (latest = X, phase stays „ready”).
    const u = new Updater(deps)
    u.init()
    await u.check(true)
    expect(u.view().phase).toBe('ready')
    // „Zainstaluj teraz” did not start → action() runs check(true) and download(); the network is gone meanwhile.
    rel.offline()
    await u.download()
    expect(u.readyRelease?.version).toBe('0.1.1')
    // The download ready before must stay ready on the disk too (spec, FI B122): the next start must still see it.
    expect(existsSync(join(updateDir, '0.1.1', 'download', 'ready.json'))).toBe(true)
    expect(readyDownloads(updateDir).map((r) => r.version)).toEqual(['0.1.1'])
  })
})
