// DA-1: an edit of the queue to a block removed elsewhere must not quietly write an item without its id (spec: „Usunięcie na jednym
// komputerze przy edycji na drugim zawsze kończy się pytaniem”; dane.md: „usunięty gdzie indziej – pytanie, nie przywrócenie”).
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { recordEdit } from '@shared/data/merge'
import { dayFileFrom } from '@shared/model/plan'
import { nodeFs } from '../../../src/main/data/fsio'
import { RecordHistory } from '../../../src/main/data/history'
import { RecordStore } from '../../../src/main/data/records'
import { EditQueue } from '../../../src/main/data/editQueue'

let root: string
let dataDir: string
let stateDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-da1-'))
  dataDir = join(root, 'data')
  stateDir = join(root, 'state')
  mkdirSync(dataDir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const REL = 'days/2026/2026-10-21.json'
const make = () => {
  const now = Date.parse('2026-10-21T08:00:00Z')
  const history = new RecordHistory({ fs: nodeFs, dataDir, computer: 'pca', now: () => now })
  return new RecordStore({ fs: nodeFs, dataDir, computer: 'pca', history, now: () => now })
}
const valueOf = async (records: RecordStore, rel: string) => ((await records.read(rel)) as { value: Record<string, unknown> }).value

describe('DA-1', () => {
  it('DA-1: edycja nowego pola bloku usuniętego gdzie indziej nie jest „applied” z elementem bez id', async () => {
    const records = make()
    const b1 = { id: 'b1', title: 'Praca', startMin: 540, durationMin: 60 }
    const b2 = { id: 'b2', title: 'Spacer', startMin: 660, durationMin: 30 }
    const seen = { schema: 1, date: '2026-10-21', blocks: [b1, b2] }
    await records.write(REL, seen)
    // This computer (window) adds a note to b1 – as recordEdit makes it: path blocks/#b1/note, base undefined.
    const e = recordEdit(REL, seen, { ...seen, blocks: [{ ...b1, note: 'ważne' }, b2] })!
    expect(e.edits.map((x) => x.path)).toEqual([['blocks', '#b1', 'note']])
    // Meanwhile another computer removed b1.
    await records.write(REL, { ...seen, blocks: [b2] })
    const q = new EditQueue({ stateDir, computer: 'pca' })
    q.add({ id: 'e1', at: 1, schema: 1, ...e })
    const out = await q.apply(records)
    const file = await valueOf(records, REL)
    const blocks = file.blocks as Array<Record<string, unknown>>
    // Every block in the file keeps its id (else the list stops merging by ids, T970) and the note is never lost without a question.
    expect(blocks.every((b) => typeof b.id === 'string')).toBe(true)
    expect(out[0]!.status).not.toBe('applied')
    // The note shows nowhere in the day as the app reads it.
    expect(dayFileFrom(file, '2026-10-21').blocks.map((b) => b.id)).toEqual(['b2'])
  })
})
