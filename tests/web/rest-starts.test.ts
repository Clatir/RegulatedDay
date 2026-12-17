/**
 * D1082 w oknie (bez DOM): „Przesuń resztę dnia o…” później – blok, który zaczął się sam i którego nie ruszałeś, wraca do „niezaczęty” i jedzie z
 * resztą: najpierw `window.rd.restStarts` (start cofnięty w procesie głównym), potem plik dnia; plik niezapisany – start wraca od razu
 * (`undoRestStarts`); „Cofnij” – plik, potem start. Start, którego proces główny nie cofnął, zostaje (blok stoi, gdzie biegł).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ConfirmPastResult, DataView, DayData, EditEntry, EditOutcome, GroupLogUndone, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { activityOf } from '@shared/engine/activity'
import { autoActions } from '@shared/engine/auto'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { changeDaysGroup } from '@renderer/features/today/groupActions'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

// Far ahead of the real clock; the default day has sessions 08:00–11:00 and 14:00–17:00 – the blocks stand between them.
const TODAY = '2098-12-31'
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date: TODAY, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: RawRecord | null | undefined) => Object.fromEntries(dayFileFrom(raw ?? {}, TODAY).blocks.map((b) => [b.id, b.startMin]))
const PLAN = [flex('n1', '11:00', 30), flex('med', '11:30', 20, { autoStart: true }), flex('n2', '11:50', 30)]

/** The day's log: „med” began by itself at 11:30 (the leader's passes to `until`). */
function logOf(until: string, touch?: (s: Scenario) => void) {
  const s = new Scenario({ date: TODAY, plan: PLAN }).observe('10:30', null)
  for (let m = lm('11:25'); m <= lm(until); m++) {
    const t = s.at(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
    const [ctx, state] = [s.contextAt(t), s.stateAt(t)]
    s.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t }), t)
  }
  touch?.(s)
  return s
}

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
})

function stub(s: Scenario, o: { status?: (call: number) => EditOutcome['status']; starts?: (ids: string[]) => ConfirmPastResult } = {}) {
  const files: Record<string, RawRecord | null> = { [TODAY]: fileOf(PLAN) }
  const calls: string[] = []
  const sent: EditEntry[][] = []
  const restStarts = vi.fn(async (_day: string, ids: string[]): Promise<ConfirmPastResult> => {
    calls.push('restStarts')
    return o.starts?.(ids) ?? { ok: true, why: null, confirm: null, written: ids.map((id) => `back-${id}`), taken: ids, skipped: [] }
  })
  const undoRestStarts = vi.fn(async (_day: string, _ids: string[], _keep: string[]): Promise<GroupLogUndone> => {
    calls.push('undoRestStarts')
    return { ok: true, why: null, confirm: null, restored: ['med'], kept: [] }
  })
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: date === TODAY ? s.events : [], complete: true, unknown: false, away: false }) as DayData,
    edit: async (entries) => {
      calls.push('edit')
      sent.push(entries)
      const status = o.status?.(sent.length) ?? 'applied'
      if (status === 'applied') for (const e of entries) files[TODAY] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, files[TODAY] ?? {})
      return entries.map(() => ({ status }))
    },
    planPushed: async () => undefined,
    restStarts,
    undoRestStarts,
    dataView: async () => ({ today: TODAY }) as DataView
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY } as DataView })
  return { files, calls, restStarts, undoRestStarts }
}

describe('D1082: „Przesuń resztę dnia o…” – blok zaczęty sam wraca do „niezaczęty” i jedzie z resztą', () => {
  it('najpierw start cofnięty, potem plik: „med” (zaczęta sama 11:30) jedzie o +60 jak reszta; „Cofnij” – plik, potem start', async () => {
    const s = logOf('11:40')
    const st = stub(s)
    const r = await changeDaysGroup([{ date: TODAY, ids: ['n1'] }], { k: 'shiftRest', minutes: 60 }, { at: s.at('11:40') })
    expect(r).toMatchObject({ status: 'saved', changed: 3 })
    expect(st.restStarts).toHaveBeenCalledWith(TODAY, ['med'])
    expect(st.calls).toEqual(['restStarts', 'edit'])
    expect(startsOf(st.files[TODAY])).toMatchObject({ med: lm('12:30'), n2: lm('12:50') })
    // T6244: its „Cofnij” writes the starts through the main process – Ctrl+Y would bring back the file alone (the start where it was).
    expect(r.redo).toBe(false)
    expect(await r.undo!(s.at('11:41'))).toMatchObject({ saved: true })
    expect(st.calls).toEqual(['restStarts', 'edit', 'edit', 'undoRestStarts'])
    expect(st.undoRestStarts).toHaveBeenCalledWith(TODAY, ['back-med'], [])
    expect(startsOf(st.files[TODAY])).toMatchObject({ med: lm('11:30'), n2: lm('11:50') })
  })

  it('plik odrzucony – start wraca od razu (nic z przesunięcia nie zostaje)', async () => {
    const s = logOf('11:40')
    const st = stub(s, { status: () => 'broken' })
    await changeDaysGroup([{ date: TODAY, ids: ['n1'] }], { k: 'shiftRest', minutes: 60 }, { at: s.at('11:40') })
    expect(st.calls).toEqual(['restStarts', 'edit', 'undoRestStarts'])
    expect(st.undoRestStarts).toHaveBeenCalledWith(TODAY, ['back-med'], [])
  })

  it('T6244: plik dnia trafił na pytanie (zmiana na innym komputerze) – start też wraca od razu (żadne „Cofnij” nie trzyma dnia niezapisanego)', async () => {
    const s = logOf('11:40')
    const st = stub(s, { status: () => 'conflict' })
    await changeDaysGroup([{ date: TODAY, ids: ['n1'] }], { k: 'shiftRest', minutes: 60 }, { at: s.at('11:40') })
    expect(st.calls).toEqual(['restStarts', 'edit', 'undoRestStarts'])
    expect(st.undoRestStarts).toHaveBeenCalledWith(TODAY, ['back-med'], [])
  })

  it('proces główny nie cofnął startu (np. zmieniony w międzyczasie) – „med” zostaje, gdzie biegła; reszta jedzie', async () => {
    const s = logOf('11:40')
    const st = stub(s, { starts: (ids) => ({ ok: true, why: null, confirm: null, written: [], taken: [], skipped: ids }) })
    await changeDaysGroup([{ date: TODAY, ids: ['n1'] }], { k: 'shiftRest', minutes: 60 }, { at: s.at('11:40') })
    expect(st.calls).toEqual(['restStarts', 'edit'])
    expect(startsOf(st.files[TODAY])).toMatchObject({ med: lm('11:30'), n2: lm('12:50') })
  })

  it('zaczęta przez Ciebie – bez `restStarts`, zostaje (D736)', async () => {
    const s = new Scenario({ date: TODAY, plan: PLAN }).observe('10:30', null).start('med', '11:30')
    const st = stub(s)
    const r = await changeDaysGroup([{ date: TODAY, ids: ['n1'] }], { k: 'shiftRest', minutes: 60 }, { at: s.at('11:40') })
    expect(st.restStarts).not.toHaveBeenCalled()
    expect(r.redo).toBe(true)
    expect(startsOf(st.files[TODAY])).toMatchObject({ med: lm('11:30'), n2: lm('12:50') })
  })
})
