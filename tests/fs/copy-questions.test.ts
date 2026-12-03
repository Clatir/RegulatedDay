/**
 * The question of a conflict copy by the device that asks it (P-6, D836, T4480–T4484). The phone's copy `-IPHONE-` holds
 * the phone's version and the file the computer's: on the phone the copy is „mine” – the fields, the times of „Przyjmij
 * nowsze” and the answer reversed together – and the two versions are named by their devices („ten telefon” / the
 * computer's name). A computer asks as before: the file is „mine” (its own copies and the phone's alike), no names.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import type { Device } from '@shared/sync/presence'
import { DataHub } from '../../src/main/data/hub'

const PHONE = 'iphone-abc123'
const REQ = paths.record('request', 'r1')
const PHONE_COPY = 'requests/r1-IPHONE-20261021T100000.json'
const PC_COPY = 'requests/r1-DESKTOP-B.json'
/** The computer's version (the file) is the newer one. */
const PC_AT = Date.UTC(2026, 9, 21, 9, 0)
const PHONE_AT = Date.UTC(2026, 9, 21, 8, 0)

let root: string
let dir: string
let hub: DataHub | null

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-copy-q-'))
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
const record = (title: string, at: number, by: string) => ({ schema: 1, id: 'r1', kind: 'task', title, note: '', updatedAt: at, updatedBy: by })

/** The folder with the computer's version in the file and a copy beside it, opened by a PC or the phone. */
async function openAs(device: Device, copy: string, copyBy: string): Promise<DataHub> {
  put(paths.settings, { schema: 1 })
  const at = PC_AT
  put(paths.presence('pca'), { format: 1, computer: 'pca', name: 'PC A', appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at })
  put(REQ, record('Wymienić filtr wody', PC_AT, 'pca'))
  put(copy, record('Wymienić filtr w kuchni', PHONE_AT, copyBy))
  const self = device === 'phone' ? PHONE : 'pcb'
  hub = new DataHub({
    userData: join(root, 'appdata'),
    computer: () => self,
    computerName: device === 'phone' ? 'iPhone' : 'PC B',
    ...(device === 'phone' ? { device } : {}),
    appVersion: '1.48.0',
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
  // The first check joins the copies (then every 60 s).
  await hub.service!.tick()
  return hub
}

const questions = async () => (await hub!.view()).questions
/** „Przyjmij nowsze” as the window answers it (`newerChoices`): the later of the two changes. */
const newer = (q: { at: number; theirsAt: number | null }) => (q.theirsAt != null && q.theirsAt > q.at ? 'theirs' : 'mine')

describe('telefon: pytanie o własną kopię -IPHONE- (D836)', () => {
  it('wersja telefonu (kopia) to „moja”, komputera (plik) – „tam”; podpisy: „ten telefon” i nazwa komputera', async () => {
    await openAs('phone', PHONE_COPY, PHONE)
    expect(await questions()).toEqual([
      {
        id: `copy:${PHONE_COPY}`,
        rel: REQ,
        kind: 'conflict',
        at: PHONE_AT,
        theirsAt: PC_AT,
        fields: [{ path: ['title'], mine: 'Wymienić filtr w kuchni', theirs: 'Wymienić filtr wody' }],
        sides: { mine: 'ten telefon', theirs: 'PC A' }
      }
    ])
  })

  it('„Zostaw moje” zostawia w pliku zmianę telefonu, kopia znika', async () => {
    await openAs('phone', PHONE_COPY, PHONE)
    await hub!.resolve(`copy:${PHONE_COPY}`, 'mine')
    expect(read(REQ).title).toBe('Wymienić filtr w kuchni')
    expect(existsSync(join(dir, PHONE_COPY))).toBe(false)
    expect(await questions()).toEqual([])
  })

  it('„Przyjmij z innego komputera” zostawia wersję komputera, kopia znika', async () => {
    await openAs('phone', PHONE_COPY, PHONE)
    await hub!.resolve(`copy:${PHONE_COPY}`, 'theirs')
    expect(read(REQ).title).toBe('Wymienić filtr wody')
    expect(existsSync(join(dir, PHONE_COPY))).toBe(false)
  })

  it('„Przyjmij nowsze” wybiera późniejszą zmianę – tu komputera (plik), jak przed odwróceniem ról', async () => {
    await openAs('phone', PHONE_COPY, PHONE)
    const [q] = await questions()
    expect(newer(q!)).toBe('theirs')
    await hub!.resolve(q!.id, newer(q!))
    expect(read(REQ).title).toBe('Wymienić filtr wody')
  })

  it('kopia OneDrive innego komputera (-DESKTOP-B) na telefonie: role i słowa jak dotąd – plik „tutaj”, bez podpisów', async () => {
    await openAs('phone', PC_COPY, 'pcb')
    const [q] = await questions()
    expect(q).toEqual({ id: `copy:${PC_COPY}`, rel: REQ, kind: 'conflict', at: PC_AT, theirsAt: PHONE_AT, fields: [{ path: ['title'], mine: 'Wymienić filtr wody', theirs: 'Wymienić filtr w kuchni' }] })
    await hub!.resolve(q!.id, 'mine')
    expect(read(REQ).title).toBe('Wymienić filtr wody')
  })
})

describe('komputer: pytanie o kopię bez zmian (D836)', () => {
  it('kopia -IPHONE- na komputerze: plik „tutaj” (moje), kopia telefonu „tam”, bez podpisów; „Zostaw moje” zostawia plik', async () => {
    await openAs('pc', PHONE_COPY, PHONE)
    const [q] = await questions()
    expect(q).toEqual({ id: `copy:${PHONE_COPY}`, rel: REQ, kind: 'conflict', at: PC_AT, theirsAt: PHONE_AT, fields: [{ path: ['title'], mine: 'Wymienić filtr wody', theirs: 'Wymienić filtr w kuchni' }] })
    await hub!.resolve(q!.id, 'mine')
    expect(read(REQ).title).toBe('Wymienić filtr wody')
    expect(existsSync(join(dir, PHONE_COPY))).toBe(false)
  })

  it('własna kopia OneDrive komputera (-DESKTOP-B): bez zmian – „Przyjmij z innego komputera” bierze kopię', async () => {
    await openAs('pc', PC_COPY, 'pcb')
    const [q] = await questions()
    expect(q).toMatchObject({ at: PC_AT, theirsAt: PHONE_AT, fields: [{ path: ['title'], mine: 'Wymienić filtr wody', theirs: 'Wymienić filtr w kuchni' }] })
    expect(q).not.toHaveProperty('sides')
    await hub!.resolve(q!.id, 'theirs')
    expect(read(REQ).title).toBe('Wymienić filtr w kuchni')
  })
})
