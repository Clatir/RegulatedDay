// DA-2: a conflict copy of a record removed elsewhere never brings it back quietly (spec: „zapis nigdy po cichu nie przywraca rekordu
// usuniętego gdzie indziej”, A3-11) – also when the record's history cannot be listed right now (dane.md: „błąd listy plików ≠ pusty folder”).
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { classify } from '@shared/data/paths'
import { nodeFs, type DataFs } from '../../../src/main/data/fsio'
import { RecordHistory } from '../../../src/main/data/history'
import { RecordStore } from '../../../src/main/data/records'

let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-da2-'))
  dataDir = join(root, 'data')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const now = Date.parse('2026-10-21T08:00:00Z')
const store = (fs: DataFs) => {
  const history = new RecordHistory({ fs, dataDir, computer: 'pca', now: () => now })
  return new RecordStore({ fs, dataDir, computer: 'pca', history, now: () => now })
}

describe('DA-2', () => {
  it('DA-2: kopia konfliktowa rekordu usuniętego nie przywraca go, gdy historii nie da się teraz wylistować (EBUSY)', async () => {
    const REL = 'requests/r1.json'
    const COPY = 'requests/r1-DESKTOP-B.json'
    expect(classify(COPY)).toMatchObject({ conflict: true, canonical: REL })
    // Computer A wrote and then removed r1 (its last version kept in the history as a deletion).
    const a = store(nodeFs)
    await a.write(REL, { id: 'r1', note: 'prośba', updatedAt: 1 })
    await a.remove(REL, now)
    expect(existsSync(join(dataDir, REL))).toBe(false)
    // A conflict copy of B's version is in the folder.
    writeFileSync(join(dataDir, COPY), JSON.stringify({ id: 'r1', note: 'prośba z B', updatedAt: 2 }))
    // The history's folder held for a moment (OneDrive, an antivirus): listing it fails.
    const busy: DataFs = {
      ...nodeFs,
      list: async (abs) => {
        if (abs.includes('.history')) throw Object.assign(new Error('zasób zajęty'), { code: 'EBUSY' })
        return nodeFs.list(abs)
      }
    }
    const b = store(busy)
    await b.joinCopy(COPY, REL)
    // The record removed on purpose never comes back without a question.
    expect(existsSync(join(dataDir, REL))).toBe(false)
  })
})
