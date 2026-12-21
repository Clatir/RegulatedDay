// DZ-1: „Cofnij” of „Skopiuj ten dzień do…” must take back only the copy – a change made in the target since stays (A6-07, T517).
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RawRecord, RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataHub } from '../../../src/main/data/hub'

const load = <T,>(rel: string): Promise<T> => import(/* @vite-ignore */ rel) as Promise<T>
interface Toast {
  text: string
  action?: { run: () => unknown }
}
type CopySource = { date: string; plan: readonly PlanBlock[]; dayType: string | null; wakeMin: number | null }
const { reloadData } = await load<{ reloadData: () => Promise<void> }>('../../../src/renderer/store/data')
const { useUi } = await load<{ useUi: { getState: () => { toasts: Toast[] }; setState: (s: { toasts: Toast[] }) => void } }>('../../../src/renderer/store/ui')
const { copyDayTo, patchDayBlock } = await load<{
  copyDayTo: (s: CopySource, targets: string[], rawOf: (d: string) => RawRecord | null) => Promise<boolean>
  patchDayBlock: (date: string, seen: RawRecord | null, b: PlanBlock, patch: Partial<PlanBlock>) => Promise<unknown>
}>('../../../src/renderer/features/today/dayActions')

let root: string
let dir: string
let hub: DataHub

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'rd-dz1-'))
  dir = join(root, 'data')
  mkdirSync(dir, { recursive: true })
  hub = new DataHub({
    userData: join(root, 'appdata'),
    computer: () => 'pca',
    computerName: 'PC A',
    appVersion: '0.19.0',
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
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = {
    rd: {
      dataView: () => hub.view(),
      dayFiles: (dates) => hub.dayFiles(dates),
      dayData: (date) => hub.day(date),
      edit: (entries) => hub.edit(entries),
      logEvents: (events) => hub.events(events),
      timer: (click) => hub.timer(click),
      requestCounters: () => hub.requestCounters()
    }
  }
  useUi.setState({ toasts: [] })
  await reloadData()
})
afterEach(async () => {
  await hub.close('quit')
  rmSync(root, { recursive: true, force: true })
})

const today = () => logicalDayOf(hub.service!.folder.clock.now())
const fileOf = (date: string) => JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as { blocks?: PlanBlock[]; wakeMin?: number }

describe('DZ-1 „Cofnij” kopii dnia', () => {
  it('DZ-1: blok dodany w dniu docelowym po kopii zostaje po „Cofnij”', async () => {
    const date = today()
    const target = addDays(date, 3)
    const plan = [planBlock({ id: 'p1', categoryId: 'inne', startMin: 10 * 60, durationMin: 30 })]
    expect(await copyDayTo({ date, plan, dayType: null, wakeMin: null }, [target], () => null)).toBe(true)
    const undo = useUi.getState().toasts.find((t) => t.text.startsWith('Plan skopiowany do'))!.action!
    expect(fileOf(target).blocks).toHaveLength(1)
    // A change made in the target after the copy (e.g. a block added in another way, another computer, the phone).
    const added = planBlock({ id: 'pozniej', categoryId: 'inne', startMin: 18 * 60, durationMin: 30, origin: 'user' })
    await patchDayBlock(target, null, added, {})
    expect(fileOf(target).blocks!.some((b) => b.id === 'pozniej')).toBe(true)
    await undo.run()
    // The copied block (a new id, not 'pozniej') is taken back.
    await vi.waitFor(() => expect((fileOf(target).blocks ?? []).some((b) => b.id !== 'pozniej')).toBe(false))
    // Expected per A6-07 / T517 (and the sister „Skopiuj tydzień do…”: a day changed since stays): the block added after the copy stays.
    expect((fileOf(target).blocks ?? []).map((b) => b.id)).toContain('pozniej')
  })
})
