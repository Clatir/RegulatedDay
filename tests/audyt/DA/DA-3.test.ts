// DA-3: joining a conflict copy never takes the file's updatedAt back (dane.md: „`updatedAt` pliku nigdy się nie cofa” – „Przyjmij nowsze” compares it).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nodeFs } from '../../../src/main/data/fsio'
import { RecordHistory } from '../../../src/main/data/history'
import { RecordStore } from '../../../src/main/data/records'

let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-da3-'))
  dataDir = join(root, 'data')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('DA-3', () => {
  it('DA-3: po łączeniu starszej kopii konfliktowej updatedAt pliku się nie cofa', async () => {
    const now = Date.parse('2026-10-21T08:00:00Z')
    const history = new RecordHistory({ fs: nodeFs, dataDir, computer: 'pca', now: () => now })
    const records = new RecordStore({ fs: nodeFs, dataDir, computer: 'pca', history, now: () => now })
    const REL = 'requests/r1.json'
    await records.write(REL, { id: 'r1', note: 'nowsza', updatedAt: 2000, updatedBy: 'pca' })
    writeFileSync(join(dataDir, 'requests/r1-DESKTOP-B.json'), JSON.stringify({ id: 'r1', note: 'nowsza', person: 'Ala', updatedAt: 1000, updatedBy: 'pcb' }))
    const r = await records.joinCopy('requests/r1-DESKTOP-B.json', REL)
    expect(r.joined).toBe(true)
    const v = ((await records.read(REL)) as { value: Record<string, unknown> }).value
    expect(v.person).toBe('Ala')
    expect(v.updatedAt).toBe(2000)
  })
})
