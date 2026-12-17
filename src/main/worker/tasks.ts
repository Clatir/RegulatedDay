/**
 * The work the main process hands to its helper process (spec „Proces główny nigdy nie blokuje się dłużej niż na około
 * 50 ms”, T190): the grade of a day to freeze, a day's statistics, a day's answers of „Jak poszło?” given by a click (D1071), a day's ritual with the effects of its ✓, a day of the week and the
 * month's goals (D356), the CSV export, the daily backup. Plain Node – it runs in Electron's
 * utility process and, in tests and the simulator, in the same process. The helper never writes records of the data;
 * its own result files (ZIP, CSV) go through a temporary file and a rename.
 */
import { join } from 'node:path'
import { csvOf, type CsvDay } from '@shared/engine/csv'
import type { DayContext } from '@shared/engine/day'
import { gradeOf, type DayGrade } from '@shared/engine/freeze'
import type { GameDayInput } from '@shared/engine/game'
import { daySummary, type DaySummary } from '@shared/engine/daySummary'
import { dayClickedFelts } from '@shared/engine/feltLearn'
import type { FeltCost } from '@shared/model/events'
import type { MeasureModules } from '@shared/engine/sideB'
import { ritualView, type RitualView } from '@shared/engine/ritual'
import { dayStats, type DayStats } from '@shared/engine/stats'
import { horizonDay, type FrozenDay, type HorizonDay, type HorizonWhen } from '@shared/engine/week'
import { writeFileAtomic } from '../datastore/atomic'
import { createDailyBackup, type BackupResult } from '../data/backup'

export type WorkerTask =
  | { kind: 'ping' }
  | { kind: 'grade'; ctx: DayContext; know: Record<string, number>; game: GameDayInput }
  | { kind: 'summary'; ctx: DayContext; know: Record<string, number>; modules: MeasureModules }
  | { kind: 'stats'; ctx: DayContext; know: Record<string, number>; modules: MeasureModules; grade: Record<string, unknown> | null }
  | { kind: 'felt'; ctx: DayContext; know: Record<string, number> }
  | { kind: 'csv'; days: CsvDay[]; dir: string }
  | { kind: 'backup'; dataDir: string; backupsDir: string; date: string }
  | { kind: 'ritual'; ctx: DayContext; at: number }
  /**
   * `curve` – the curve of its energy counted (D417; absent – not, T914); `costs` – the cost on the tiles (absent – as `curve`; the month
   * – without, T2608); `moduleOn` – the energy module now (T966).
   */
  | { kind: 'horizon'; ctx: DayContext; when: HorizonWhen; frozen: FrozenDay | null; curve?: boolean; costs?: boolean; moduleOn?: boolean; assumePlan?: boolean }

/** What each task gives back. */
export interface WorkerResults {
  ping: 'ok'
  grade: DayGrade
  summary: DaySummary
  /** A day the engine could not count (a fault of its data, not of the helper process): only the kind of the error, never its text. */
  stats: DayStats | { error: string }
  /** D1071: each category's last answer given by a click on the day (`dayClickedFelts`); a day the engine could not count – the kind of the error. */
  felt: { felts: Record<string, FeltCost> } | { error: string }
  ritual: RitualView
  horizon: HorizonDay
  /** The names of the files written. */
  csv: string[]
  backup: BackupResult
}

export type WorkerResult<T extends WorkerTask> = WorkerResults[T['kind']]

/** Runs one task. */
export async function runTask<T extends WorkerTask>(t: T): Promise<WorkerResult<T>> {
  const out = await (async (): Promise<WorkerResults[keyof WorkerResults]> => {
    switch (t.kind) {
      case 'ping':
        return 'ok'
      case 'grade':
        return gradeOf(t.ctx, t.know, t.game)
      case 'summary':
        return daySummary(t.ctx, t.know, t.modules)
      case 'stats':
        try {
          return dayStats(t.ctx, t.know, t.modules, t.grade)
        } catch (e) {
          return { error: e instanceof Error ? e.name : typeof e }
        }
      case 'felt':
        try {
          return { felts: dayClickedFelts(t.ctx, t.know) }
        } catch (e) {
          return { error: e instanceof Error ? e.name : typeof e }
        }
      case 'csv': {
        const files = csvOf(t.days)
        for (const [name, text] of Object.entries(files)) await writeFileAtomic(join(t.dir, name), text)
        return Object.keys(files)
      }
      case 'backup':
        return createDailyBackup(t.dataDir, t.backupsDir, t.date)
      case 'ritual':
        return ritualView(t.ctx, t.at)
      case 'horizon':
        return horizonDay(t.ctx, t.when, t.frozen, { curve: t.curve === true, costs: t.costs ?? t.curve === true, moduleOn: t.moduleOn !== false, assumePlan: t.assumePlan === true })
    }
  })()
  return out as WorkerResult<T>
}
