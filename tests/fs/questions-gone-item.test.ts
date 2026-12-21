/**
 * The question of the queue about a field of a block removed on another computer (DA-1), as the window answers it: „Zostaw moje” ends it –
 * the block is not there to take the field, so your version goes to the day's history (a version from a conflict) and the question never
 * comes back („Przyjmij nowsze” that picks yours answers the same way).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { DataHub } from '../../src/main/data/hub'

const DAY = '2026-10-21'
const REL = paths.day(DAY)
const b1 = { id: 'b1', categoryId: 'praca', startMin: 540, durationMin: 60 }
const b2 = { id: 'b2', categoryId: 'spacer', startMin: 660, durationMin: 30 }

let root: string
let dir: string
let hub: DataHub | null

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-gone-q-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
  hub = null
})
afterEach(async () => {
  await hub?.close('quit')
  rmSync(root, { recursive: true, force: true })
})

const put = (rel: string, v: unknown) => {
  mkdirSync(join(dir, rel, '..'), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(v, null, 2))
}
const read = (rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>

/** The folder with the day as this computer saw it, then b1 taken off on another computer, and this computer's note on b1 queued. */
async function asked(): Promise<DataHub> {
  put(paths.settings, { schema: 1 })
  put(REL, { schema: 1, date: DAY, blocks: [b1, b2] })
  hub = new DataHub({
    userData: join(root, 'appdata'),
    computer: () => 'pca',
    computerName: 'PC A',
    appVersion: '1.69.2',
    runId: `run-${Math.random()}`,
    holidays: marketDay,
    idleSeconds: () => 0,
    log: () => undefined,
    writeGuardPlan: false,
    extraBackupDir: () => null,
    previousVersion: () => null,
    onChange: () => undefined
  })
  expect(await hub.open(dir)).toBe(true)
  // Another computer removed b1 – its write keeps the day before it in the history, as every edit does.
  await hub.service!.folder.records.write(REL, { schema: 1, date: DAY, blocks: [b2] })
  const out = await hub.edit([{ rel: REL, edits: [{ path: ['blocks', '#b1', 'note'], base: undefined, value: 'ważne' }] }])
  expect(out[0]!.status).toBe('conflict')
  return hub
}

const questions = async () => (await hub!.view()).questions

describe('pytanie o pole bloku usuniętego na innym komputerze (DA-1)', () => {
  it('„Zostaw moje” kończy pytanie (następny przebieg kolejki już nie pyta); dzień bez bloku, Twoja wersja w historii dnia', async () => {
    const h = await asked()
    const [q] = await questions()
    expect(q).toMatchObject({ kind: 'conflict', rel: REL, fields: [{ path: ['blocks', '#b1', 'note'], mine: 'ważne', theirs: undefined }] })
    expect(await h.resolve(q!.id, 'mine')).toBeUndefined()
    expect(await questions()).toEqual([])
    await h.service!.folder.queue.apply(h.service!.folder.records)
    await h.service!.tick()
    expect(await questions()).toEqual([])
    expect(read(REL).blocks).toEqual([b2])
    const kept = (await h.historyVersions('day', DAY)).filter((v) => v.reason === 'conflict')
    expect(kept.map((v) => (v.record as { blocks: unknown[] }).blocks)).toEqual([[{ ...b1, note: 'ważne' }, b2]])
  })

  it('„Przyjmij z innego komputera” – wpis znika, w historii nic nie przybywa', async () => {
    const h = await asked()
    const [q] = await questions()
    await h.resolve(q!.id, 'theirs')
    expect(await questions()).toEqual([])
    expect(read(REL).blocks).toEqual([b2])
    expect((await h.historyVersions('day', DAY)).filter((v) => v.reason === 'conflict')).toEqual([])
  })
})
