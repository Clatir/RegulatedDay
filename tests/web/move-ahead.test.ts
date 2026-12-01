/**
 * D706 in „Dziś”: every block of today gone by – not begun (its hour passed), begun (paused) or over – drags on the axis to now or later (`ahead`;
 * before now – nothing, as before); a begun or ended one moves there and its run leaves the day: the plan first, then the timer's `unrun`; the line
 * „Przeniesiono: <nazwa> · przebieg zdjęty z dnia · Cofnij” – its „Cofnij” brings the run back (`rerun`), then the plan. `unrun` refused – the plan goes back.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi, TimerIn } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { aheadDropOk, movedAheadText, withoutRun } from '@shared/engine/moveAhead'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { placeLogical } from '@shared/time/day'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { moveBegunBlock, pushDayBlocks, putChange } from '@renderer/features/today/dayActions'
import { dragChange } from '@renderer/features/today/dayPush'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

const TODAY = '2098-12-31'
const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, fixed: true, origin: 'user' })
const names = { rd: rdFrom({}), settings: undefined, routines: [], requests: [] } as unknown as Parameters<typeof dayAxis>[1]
const fileOf = (plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date: TODAY, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: RawRecord | null | undefined) => Object.fromEntries(dayFileFrom(raw ?? {}, TODAY).blocks.map((b) => [b.id, b.startMin]))

const PLAN = [flex('a', '09:00', 60), flex('p', '09:30', 30), flex('r', '10:30', 60), fixed('f', '08:00', 30), flex('z', '15:00', 30)]
function model(now: string): DayModel {
  const s = new Scenario({ date: TODAY, plan: PLAN, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  // „a” over, „p” begun and paused, „r” running, „f” fixed gone by not begun, „z” to come.
  s.start('a', '09:00').end('a', '09:20').start('p', '09:30').pause('p', '09:40').start('r', '10:30')
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  return { date: TODAY, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }), dayFile: null } as unknown as DayModel
}

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

function stub(file: RawRecord, unrun: { ok: boolean; why: string | null } = { ok: true, why: null }) {
  const files: Record<string, RawRecord | null> = { [TODAY]: file }
  const timer = vi.fn(async (req: TimerIn) => (req.a === 'unrun' ? { ...unrun, confirm: null } : { ok: true, why: null, confirm: null }))
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in files).map((d) => [d, files[d] ?? null])),
    edit: async (entries: EditEntry[]) =>
      entries.map((e) => {
        files[TODAY] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[TODAY] ?? {}))
        return { status: 'applied' as const }
      }),
    planPushed: async () => undefined,
    timer
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY } as DataView })
  return { files, timer }
}

describe('D706 – miniony blok przeciąga się na teraz albo w przyszłość', () => {
  it('oś: skończony, zaczęty (w pauzie) i stały miniony niezaczęty – `ahead`; biegnący i przyszły – nie', () => {
    const m = model('11:00')
    const axis = dayAxis(m, { ...names, settings: m.state.settings }, placeLogical(TODAY, lm('11:00')), TODAY)
    const item = (id: string) => axis.items.find((i) => i.id === id)!
    for (const id of ['a', 'p', 'f']) expect(item(id), id).toMatchObject({ ahead: true, movable: false })
    expect(item('r').ahead).toBeUndefined()
    expect(item('z')).toMatchObject({ movable: true })
    expect(item('z').ahead).toBeUndefined()
    // Another day shown (no clock of today) – none.
    const other = dayAxis(m, { ...names, settings: m.state.settings }, placeLogical(TODAY, lm('11:00')), '2098-12-30')
    expect(other.items.some((i) => i.ahead)).toBe(false)
  })

  it('upuszczenie: teraz (krok 5 min z „teraz”) i później – tak; wcześniej – nic', () => {
    expect(aheadDropOk(lm('11:00'), lm('11:03'))).toBe(true)
    expect(aheadDropOk(lm('11:30'), lm('11:03'))).toBe(true)
    expect(aheadDropOk(lm('10:55'), lm('11:03'))).toBe(false)
  })

  it('zaczęty blok: plan, potem `unrun`; linia z „Cofnij” – `rerun`, potem plan wraca', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN))
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const ok = await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null } })
    expect(ok).toBe(true)
    expect(startsOf(s.files[TODAY]).a).toBe(lm('14:00'))
    expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'a', day: TODAY })
    const line = useGroupLine.getState().lines.today!
    expect(line.text).toBe(movedAheadText('Pisanie'))
    expect(line.text).toBe('Przeniesiono: Pisanie · przebieg zdjęty z dnia')
    await line.undo()
    expect(s.timer).toHaveBeenLastCalledWith({ a: 'rerun', block: 'a', day: TODAY })
    expect(startsOf(s.files[TODAY]).a).toBe(lm('09:00'))
  })

  it('`unrun` odmówiony – plan wraca, dymek mówi dlaczego, bez linii', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN), { ok: false, why: 'ten blok biegnie – najpierw go zakończ' })
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const ok = await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null } })
    expect(ok).toBe(false)
    expect(startsOf(s.files[TODAY]).a).toBe(lm('09:00'))
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Nie przeniesiono: ten blok biegnie – najpierw go zakończ')
    expect(useGroupLine.getState().lines.today).toBeUndefined()
  })

  it('na czym leży przeniesiony – liczone na dniu bez jego przebiegu (`withoutRun`)', () => {
    const m = model('11:00')
    expect(m.state.facts.blocks.get('a')?.startedAt).not.toBeNull()
    expect(withoutRun(m.state, 'a').facts.blocks.has('a')).toBe(false)
    expect(m.state.facts.blocks.has('a')).toBe(true)
  })
})
