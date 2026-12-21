// DA-5: numbers of this computer's events never come back (T491) – also when its own log of today cannot be read at the start
// (a new journal: a reinstall, a backup restored) – „nieczytelny plik ≠ pusty”.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { eventLine, readLogText } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import type { AnyEvent } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../../src/main/data/fsio'

const DAY = '2026-10-21'
let root: string
let dataDir: string
let stateDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-da5-'))
  dataDir = join(root, 'data')
  stateDir = join(root, 'state')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('DA-5', () => {
  it('DA-5: nieczytelny przy otwarciu własny log dnia nie daje powtórzonych numerów (id) zdarzeń', async () => {
    const now = placeLogical(DAY, 10 * 60)
    const rel = paths.log(DAY, 'pca')
    mkdirSync(join(dataDir, rel, '..'), { recursive: true })
    // This computer's log of today from before a reinstall: events n 0..4 (the new journal has none of them).
    const t0 = now - 3_600_000
    writeFileSync(join(dataDir, rel), [0, 1, 2, 3, 4].map((n) => eventLine({ id: `pca-${n}`, c: 'pca', n, t: t0 + n, l: t0 + n, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at: t0 + n } as unknown as AnyEvent)).join(''))
    // At the start the file is held (OneDrive, an antivirus): its first read fails; later reads work.
    let held = true
    const fs: DataFs = {
      ...nodeFs,
      read: async (abs) => {
        if (held && abs === join(dataDir, rel)) {
          held = false
          throw Object.assign(new Error('zasób zajęty'), { code: 'EBUSY' })
        }
        return nodeFs.read(abs)
      }
    }
    const folder = await DataFolder.open({
      fs,
      dataDir,
      stateDir,
      computer: 'pca',
      computerName: 'PC A',
      appVersion: '0.2.0',
      clock: { wall: () => now, mono: () => now },
      holidays: marketDay,
      oneDriveRunning: () => true
    })
    await folder.check()
    const own = folder.log.ownEvents(DAY).filter((e) => e.k !== 'observe.alive' || e.t > t0 + 10)
    // The events of this run never take a number (id) the log already has.
    expect(own.length).toBeGreaterThan(0)
    expect(own.every((e) => e.n > 4)).toBe(true)
    // And every one of them reaches the log on OneDrive.
    const ids = new Set(readLogText(readFileSync(join(dataDir, rel), 'utf8')).events.map((e) => `${e.id}|${e.k}`))
    for (const e of own) expect(ids.has(`${e.id}|${e.k}`)).toBe(true)
  })
})
