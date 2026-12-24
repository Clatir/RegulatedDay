/**
 * „Podobne z przeszłości” in the data folder (D1120, D1121): the past blocks from the day files alone (a year back and the days to come), the
 * tasks a suggestion may come from, and the quick capture saving the subcategory and estimate of a suggestion you took – the words of the title
 * win, an archived subcategory is left out, nothing taken gives „Inne” and 30 min as before.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataHub } from '../../src/main/data/hub'

let root: string
let dir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-past-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const hubFor = () =>
  new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.71.0', runId: 'run', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
const write = (rel: string, v: unknown) => {
  mkdirSync(join(dir, rel, '..'), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(v))
}
const blk = (id: string, name: string, durationMin: number) => ({ id, categoryId: 'regeneracja', name, startMin: 600, durationMin, origin: 'user' })
const task = (id: string, title: string, categoryId: string, estimateMin: number) => write(paths.record('request', id), { schema: 1, id, kind: 'task', title, categoryId, estimateMin, createdAt: 1 })

async function open(rd: Record<string, unknown> = { schema: 1 }) {
  await DataHub.createFirst(dir, [{ rel: 'rd.json', value: rd }], 'pca', 0)
  const hub = hubFor()
  expect(await hub.open(dir)).toBe(true)
  return hub
}

describe('dawne bloki i sprawy z folderu danych', () => {
  it('bloki z plików dni z ostatniego roku i z przyszłych; starsze niż rok nie', async () => {
    const today = logicalDayOf(Date.now())
    for (const [date, b] of [
      [addDays(today, -1), blk('a', 'Spacer', 20)],
      [addDays(today, 3), blk('b', 'Spacer', 20)],
      [addDays(today, -400), blk('c', 'Dawno', 20)]
    ] as const)
      write(paths.day(date), { schema: 1, date, blocks: [b] })
    const hub = await open()
    try {
      expect(await hub.pastBlocks()).toEqual([{ name: 'Spacer', categoryId: 'regeneracja', variantId: null, routine: null, durationMin: 20, count: 2, last: addDays(today, 3) }])
    } finally {
      await hub.close('quit')
    }
  })

  it('sprawy do podpowiedzi: bez zarchiwizowanej podkategorii', async () => {
    task('1', 'Kupić mleko', 'analiza', 15)
    task('2', 'Kupić chleb', 'nauka', 20)
    const hub = await open({ schema: 1, categories: { nauka: { name: 'Nauka', color: '#123456', archived: true } } })
    try {
      expect(await hub.pastTasks()).toEqual([{ title: 'Kupić mleko', categoryId: 'analiza', estimateMin: 15, at: 1 }])
    } finally {
      await hub.close('quit')
    }
  })

  it('szybki zapis z przyjętą podpowiedzią: podkategoria i czas z niej; słowa tytułu wygrywają; zarchiwizowana odpada; bez przyjęcia „Inne” i 30 min', async () => {
    const hub = await open({ schema: 1, categories: { nauka: { name: 'Nauka', color: '#123456', archived: true } } })
    const saved = (id: string) => JSON.parse(readFileSync(join(dir, paths.record('request', id)), 'utf8')) as Record<string, unknown>
    try {
      const taken = await hub.quickAdd('Kupić baterie', { like: { categoryId: 'analiza', estimateMin: 15 } })
      expect(saved(taken.id!)).toMatchObject({ title: 'Kupić baterie', categoryId: 'analiza', estimateMin: 15 })
      const own = await hub.quickAdd('Kupić baterie 45m', { like: { categoryId: 'analiza', estimateMin: 15 } })
      expect(saved(own.id!)).toMatchObject({ title: 'Kupić baterie', categoryId: 'analiza', estimateMin: 45 })
      const gone = await hub.quickAdd('Kupić baterie', { like: { categoryId: 'nauka', estimateMin: 15 } })
      expect(saved(gone.id!)).toMatchObject({ categoryId: 'inne', estimateMin: 15 })
      const none = await hub.quickAdd('Kupić baterie')
      expect(saved(none.id!)).toMatchObject({ categoryId: 'inne', estimateMin: 30 })
    } finally {
      await hub.close('quit')
    }
  })
})
