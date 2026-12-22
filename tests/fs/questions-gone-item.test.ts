/**
 * The question of the queue about a field of a block removed on another computer (DA-1), as the window answers it: „Zostaw moje” ends it –
 * the block is not there to take the field, so your version goes to the day's history (a version from a conflict) and the question never
 * comes back („Przyjmij nowsze” that picks yours answers the same way).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { historyDir, historyName, paths } from '@shared/data/paths'
import type { Device } from '@shared/sync/presence'
import { FILE_UNREAD_TEXT } from '../../src/main/data/folder'
import { KEPT_MARK, type HistoryRemote } from '../../src/main/data/history'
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

/** The folder (the day as `blocks`) opened by this device. */
async function opened(device: Device, blocks: unknown[]): Promise<DataHub> {
  put(paths.settings, { schema: 1 })
  put(REL, { schema: 1, date: DAY, blocks })
  hub = new DataHub({
    userData: join(root, 'appdata'),
    computer: () => (device === 'phone' ? 'iphone-abc123' : 'pca'),
    computerName: device === 'phone' ? 'iPhone' : 'PC A',
    ...(device === 'phone' ? { device } : {}),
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
  return hub
}

/** The folder with the day as this device saw it, then b1 taken off on another computer, and this device's note on b1 queued. */
async function asked(device: Device = 'pc'): Promise<DataHub> {
  hub = await opened(device, [b1, b2])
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
    // Marked as a version of yours kept: never pushed out by the day's later edits.
    expect(kept[0]!.file).toContain(`_conflict_${KEPT_MARK}`)
  })

  it('pytanie o pole, a blok znika w przebiegu kolejki tuż przed odpowiedzią: „Zostaw moje” bierze wersję dnia z historii – nigdy blok z samych Twoich pól', async () => {
    const old = { ...b1, note: 'stara' }
    const h = await opened('pc', [old, b2])
    const folder = h.service!.folder
    // Another computer changed the note (the day before it kept in the history): your change is a question about a field of a block still there.
    await folder.records.write(REL, { schema: 1, date: DAY, blocks: [{ ...old, note: 'inna' }, b2] })
    expect((await h.edit([{ rel: REL, edits: [{ path: ['blocks', '#b1', 'note'], base: 'stara', value: 'nowa' }] }]))[0]!.status).toBe('conflict')
    const [q] = await questions()
    expect(q!.fields).toEqual([{ path: ['blocks', '#b1', 'note'], mine: 'nowa', theirs: 'inna' }])
    // Then it removed the block – and a run of the queue already under way finds it gone before your answer's turn.
    await folder.records.write(REL, { schema: 1, date: DAY, blocks: [b2] })
    const run = folder.queue.apply(folder.records)
    await Promise.all([run, h.resolve(q!.id, 'mine')])
    expect(await questions()).toEqual([])
    expect(read(REL).blocks).toEqual([b2])
    const kept = (await h.historyVersions('day', DAY)).filter((v) => v.reason === 'conflict')
    expect(kept.map((v) => (v.record as { blocks: unknown[] }).blocks)).toEqual([[{ ...b1, note: 'nowa' }, b2]])
  })

  it('zachowanie się nie udało (wersja niezapisana): odpowiedź odmówiona z powodem, pytanie zostaje, dzień bez zmian', async () => {
    const h = await asked()
    const [q] = await questions()
    h.service!.folder.history.snapshot = async () => null
    await expect(h.resolve(q!.id, 'mine')).rejects.toThrow(FILE_UNREAD_TEXT)
    expect((await questions()).map((x) => x.id)).toEqual([q!.id])
    expect(read(REL).blocks).toEqual([b2])
  })

  it('telefon: historia z OneDrive pobierana przed turą kolejki – nowa wersja, która tam przyszła, nie zakleszcza odpowiedzi', async () => {
    const h = await asked('phone')
    const folder = h.service!.folder
    const dirOf = join(dir, ...historyDir('day', DAY).split('/'))
    const local = () => readdirSync(dirOf).filter((n) => n.endsWith('.json')).sort()
    // A version another computer wrote, listed on OneDrive once the answer starts; fetched as the phone's sync fetches – its writes in a turn
    // of the folder's queue.
    const fresh = historyName(Date.UTC(2026, 9, 21, 7, 0), 'edit', 'beef')
    let armed = false
    let looks = 0
    const remote: HistoryRemote = {
      names: (kind, id) => (kind === 'day' && id === DAY ? (armed && looks++ > 0 ? [...new Set([...local(), fresh])].sort() : local()) : []),
      all: () => [],
      fetch: (kind, id) =>
        folder.queue.exclusive(async () => {
          if (kind === 'day' && id === DAY) writeFileSync(join(dirOf, fresh), JSON.stringify({ savedAt: Date.UTC(2026, 9, 21, 7, 0), savedBy: 'pcb', reason: 'edit', record: { schema: 1, date: DAY, blocks: [b1, b2] } }))
          return true
        }),
      known: () => true
    }
    folder.history.remote = remote
    const [q] = await questions()
    armed = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const stuck = new Promise<'zakleszczenie'>((r) => (timer = setTimeout(() => r('zakleszczenie'), 5_000)))
    try {
      expect(await Promise.race([h.resolve(q!.id, 'mine').then(() => 'odpowiedziano'), stuck])).toBe('odpowiedziano')
    } finally {
      clearTimeout(timer)
    }
    expect(local()).toContain(fresh)
    expect(await questions()).toEqual([])
    expect(read(REL).blocks).toEqual([b2])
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
