// DA-4: the marker „przeniesiono do …” never makes the old data folder again where it is not (T515, dane.md: a folder not there – nothing made in its place).
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DataHub } from '../../../src/main/data/hub'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-da4-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('DA-4', () => {
  it('DA-4: markMoved nie tworzy na nowo nieistniejącego starego folderu danych', async () => {
    const from = join(root, 'OneDrive', 'RegulatedDay')
    const to = join(root, 'nowy')
    mkdirSync(to, { recursive: true })
    expect(existsSync(from)).toBe(false)
    const self = { o: { computer: () => 'pca', log: () => undefined } }
    await (DataHub.prototype as unknown as { markMoved: (this: unknown, f: string, t: string, at: number) => Promise<void> }).markMoved.call(self, from, to, 1)
    expect(existsSync(from)).toBe(false)
  })
})
