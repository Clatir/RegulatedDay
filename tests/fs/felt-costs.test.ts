/**
 * „Pokaż na skali” – podpowiedź z kalibracji w folderze (D734 p. 2, D735 p. 4; T3565–T3567): `calibration(at, { felt: true })` dokłada `feltCosts` z dni
 * kwalifikujących się z ostatnich 28 (w okresie – jego dni, policzone raz), każdy dzień policzony jak jego ocena (zadanie `summary` procesu
 * pomocniczego – tu atrapa z dowodami po dacie). Bez prośby – odpowiedź jak przed 1.46.0 (bez pola, bez dodatkowych dni).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import type { CostEvidence } from '@shared/engine/calibration'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { inProcess, type Worker } from '../../src/main/worker/host'

let root: string
let dataDir: string

const line = (day: string, n: number, k: string, at: number) => `${JSON.stringify({ id: `pca-${day}-${n}`, c: 'pca', n, t: at, l: at, v: 1, day, dom: 'meta', k, at })}\n`
const grade = (day: string, dayType = 'zwykly') => `${JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { pca: 100 }, missing: [], grade: { boundary: 'kept', closed: 'ritual', dayType } })}\n`
const span = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i))

/** Graded days closed by the ritual, each with a log (a day without events has no summary). */
function graded(days: readonly string[], type: (d: string) => string = () => 'zwykly'): void {
  mkdirSync(join(dataDir, 'grades', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.grades('2026', 'pca')), days.map((d) => grade(d, type(d))).join(''))
  for (const d of days) {
    mkdirSync(join(dataDir, paths.logDir(d)), { recursive: true })
    writeFileSync(join(dataDir, paths.log(d, 'pca')), line(d, 0, 'presence.first', placeLogical(d, 8 * 60)))
  }
}

/** The helper process with the evidence of costs `of(date)` for each day (the rest as it is); the days asked, in order. */
function fakeWorker(of: (date: string) => CostEvidence | null): { worker: Worker; asked: string[] } {
  const asked: string[] = []
  const worker: Worker = {
    run: async (task) => {
      if (task.kind !== 'summary') return inProcess.run(task)
      asked.push(task.ctx.date)
      return { measure: null, samples: [], costs: of(task.ctx.date), felt: {} } as never
    }
  }
  return { worker, asked }
}

const ev = (senses: number, count = 1): CostEvidence => ({ minutes: { analiza: 60 }, blocks: { analiza: 1 }, count: { analiza: count }, residual: { analiza: { head: 0, emotions: 0, senses, body: 0 } } })

async function open(today: string, worker: Worker) {
  const now = placeLogical(today, 10 * 60)
  return DataFolder.open({
    worker,
    fs: nodeFs,
    dataDir,
    stateDir: join(root, 'state'),
    computer: 'pca',
    computerName: 'PC A',
    appVersion: '1.46.0',
    clock: { wall: () => now, mono: () => now },
    holidays: marketDay,
    oneDriveRunning: () => true,
    ritualFrom: null,
    gameFrom: null
  })
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-felt-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('calibration(at, { felt: true }) – podpowiedź z kalibracji', () => {
  it('w okresie kalibracji: dni okresu, policzone raz; bez prośby – bez pola i bez innych wyników', async () => {
    const days = span('2026-10-12', 5)
    graded(days)
    const w = fakeWorker(() => ev(-1))
    const f = await open('2026-10-17', w.worker)
    const plain = await f.calibration()
    expect(plain).not.toHaveProperty('feltCosts')
    expect(w.asked).toEqual(days)
    w.asked.length = 0
    const withFelt = await f.calibration(undefined, { felt: true })
    // The period's results are the same (the review sees the same proposals).
    expect({ ...withFelt, feltCosts: undefined }).toEqual({ ...plain, feltCosts: undefined })
    expect(plain.costs).toEqual([expect.objectContaining({ category: 'analiza', days: 5, to: { head: 9, emotions: 3, senses: 4, body: 0 } })])
    // −5 units over 5 blocks: +1 (the same as the review here); from 5 blocks.
    expect(withFelt.feltCosts).toEqual({ analiza: { costs: { head: 9, emotions: 3, senses: 4, body: 0 }, blocks: 5 } })
    // The period's days are the felt costs' days: counted once.
    expect(w.asked).toEqual(days)
  })

  it('po okresie: dni kwalifikujące się z ostatnich 28 – nie stare dni okresu; dzień wolny i regeneracyjny – nie', async () => {
    const period = span('2026-09-01', 14)
    const recent = span('2026-11-02', 6)
    const today = '2026-11-20'
    graded([...period, ...recent], (d) => (d === '2026-11-06' ? 'wolne' : d === '2026-11-07' ? 'regeneracyjny' : 'zwykly'))
    // The old period said „lighter” by far, the recent days – „heavier” a little.
    const w = fakeWorker((d) => (d < '2026-10-01' ? ev(50) : ev(-2, 2)))
    const f = await open(today, w.worker)
    const c = await f.calibration(undefined, { felt: true })
    expect(c.period).toMatchObject({ done: true, to: '2026-09-14' })
    // The review: the period's days (−5 at most a step).
    expect(c.costs[0]!.to.senses).toBe(-2)
    // 4 recent qualifying days (2.11–5.11), −8 units over 4 blocks: +2; 8 blocks with a check-in.
    expect(c.feltCosts).toEqual({ analiza: { costs: { head: 9, emotions: 3, senses: 5, body: 0 }, blocks: 8 } })
    expect(w.asked).toEqual([...period, ...span('2026-11-02', 4)])
  })

  it('bez okresu (żaden dzień nie zamknięty rytuałem) – puste', async () => {
    const f = await open('2026-10-17', fakeWorker(() => ev(-1)).worker)
    expect(await f.calibration(undefined, { felt: true })).toMatchObject({ period: null, feltCosts: {} })
    expect(await f.calibration()).not.toHaveProperty('feltCosts')
  })
})
