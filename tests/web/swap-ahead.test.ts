/**
 * D720 z D706 (T3454): w zamianie biorą udział także dzisiejsze minione bloki zaczęte albo skończone – na „teraz” albo później. Ich przebieg schodzi z
 * dnia drogą przeciągnięcia minionego (najpierw zapis planu, potem `unrun`; pytanie o dzień – odmowa; zapis-pytanie – „Przeniesienie czeka na zapis…”),
 * linia „Zamieniono: A ↔ B · przebieg zdjęty z dnia · Cofnij” – „Cofnij” najpierw przebieg (`rerun`), potem plan. „Dziś” i kolumny „Tygodnia” / „3 dni”
 * (także z dniem przyszłym).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, RawRecord, RdApi, TimerIn } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { computeDay } from '@shared/engine/day'
import type { HorizonBlock } from '@shared/engine/week'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { dragDaySwap } from '@renderer/features/plan/groupDrag'
import { MOVE_ASKED_TEXT, saveSwap, UNRUN_ASKED_TEXT } from '@renderer/features/today/dayActions'
import { daySwap, daySwapTrial } from '@renderer/features/today/dayPush'
import { weekSwap } from '@renderer/features/week/weekViews'
import { useData } from '@renderer/store/data'
import { undoGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

const TODAY = '2098-12-31'
const TOMORROW = addDays(TODAY, 1)
const AT = placeLogical(TODAY, lm('11:00'))
const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const PLAN = [flex('a', '09:00', 60), flex('p', '09:30', 30), flex('z', '15:00', 30)]
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const startsOf = (raw: RawRecord | null | undefined, date: string) => {
  const f = dayFileFrom(raw ?? {}, date)
  return Object.fromEntries(f.blocks.filter((b) => !f.movedTo?.[b.id]).map((b) => [b.id, b.startMin]))
}
const nameOf = (b: PlanBlock) => `blok ${b.id}`

/** Today at 11:00: „a” 09:00–10:00 over (09:00–09:20), „p” begun and paused (09:30–09:40), „z” to come. */
function scenario() {
  return new Scenario({ date: TODAY, plan: PLAN, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('a', '09:00').end('a', '09:20').start('p', '09:30').pause('p', '09:40')
}
function model() {
  const ctx = scenario().contextAt(AT)
  return { ctx, state: computeDay(ctx) }
}
/** The tiles of the axis the swap reads: „a” and „p” gone by (`ahead`), „z” movable. */
const ITEMS = [
  { id: 'a', startMin: lm('09:00'), endMin: lm('10:00'), ahead: true as const },
  { id: 'p', startMin: lm('09:30'), endMin: lm('10:00'), ahead: true as const },
  { id: 'z', startMin: lm('15:00'), endMin: lm('15:30'), movable: true as const }
]

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

/** The folder and the timer as the window sees them; `asked` – every edit becomes a question; `refuse` – the timer refuses `unrun`. */
function stub(files: Record<string, RawRecord | null>, o: { asked?: boolean; refuse?: boolean } = {}) {
  const sent: EditEntry[][] = []
  const events = [...scenario().contextAt(AT).events]
  const timer = vi.fn(async (req: TimerIn) => (req.a === 'unrun' && o.refuse ? { ok: false, why: 'nie teraz', confirm: null } : { ok: true, why: null, confirm: null }))
  const rd: Partial<RdApi> = {
    dayFiles: async (dates: readonly string[]) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: date === TODAY ? [...events] : [], complete: true, unknown: false, away: false }) as DayData,
    edit: async (entries: EditEntry[]) => {
      sent.push(entries)
      return entries.map((e) => {
        if (o.asked) return { status: 'conflict' as const }
        const date = dateOf(e.rel)
        files[date] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
        return { status: 'applied' as const }
      })
    },
    planPushed: async () => undefined,
    onData: () => () => undefined,
    dataView: async () => ({ today: TODAY }) as DataView,
    timer
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [] } as unknown as DataView })
  return { files, sent, timer }
}
const ask = (date: string) => useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [], questions: [{ id: 'q1', rel: paths.day(date), kind: 'conflict', at: 0, theirsAt: null, fields: [] }] } as unknown as DataView })
const toasts = () => useUi.getState().toasts.map((t) => t.text)
const timerCalls = (timer: ReturnType<typeof stub>['timer']) => timer.mock.calls.map(([r]) => `${r.a}:${'block' in r ? r.block : ''}`)

describe('D720 + D706 – „Dziś”: zaczęty albo skończony miniony w zamianie', () => {
  it('skończony „a” (przeciągany albo cel) zamienia się z przyszłym „z”: „a” idzie na „teraz” albo później, „begun” mówi, czyj przebieg zejdzie', () => {
    const m = model()
    const s = daySwap(m, ITEMS, 'a', 'z', lm('11:00'), nameOf)!
    expect(s).not.toBeNull()
    expect(s.begun).toBe('a')
    // P = „a” (09:00–10:00), Q = „z” (15:00–15:30): „z” 09:00, „a” ending 15:30 – 14:30.
    expect(s.c.block.startMin).toBe(lm('14:30'))
    expect(s.c.others).toEqual([{ id: 'z', patch: { startMin: lm('09:00') } }])
    expect(daySwap(m, ITEMS, 'z', 'a', lm('11:00'), nameOf)?.begun).toBe('a')
    // „a” would start before now (16:00): no swap; two blocks gone by – the one to the earlier place goes before now: none.
    expect(daySwap(m, ITEMS, 'a', 'z', lm('16:00'), nameOf)).toBeNull()
    expect(daySwap(m, ITEMS, 'a', 'p', lm('11:00'), nameOf)).toBeNull()
  })

  it('próba energii (N19): plan po zamianie i przebieg „a” zdjęty (korekty `unrun`)', () => {
    const m = model()
    const s = daySwap(m, ITEMS, 'a', 'z', lm('11:00'), nameOf)!
    const trial = daySwapTrial(m, s)
    expect(trial.plan?.find((b) => b.id === 'a')?.startMin).toBe(lm('14:30'))
    expect(trial.events?.length).toBeGreaterThan(0)
  })

  it('zapis: najpierw plan, potem `unrun`; linia „Zamieniono: … · przebieg zdjęty z dnia”; „Cofnij” – najpierw `rerun`, potem plan', async () => {
    const st = stub({ [TODAY]: fileOf(TODAY, PLAN) })
    const m = model()
    const s = daySwap(m, ITEMS, 'a', 'z', lm('11:00'), nameOf)!
    // The timer is asked only after the plan is in the file.
    st.timer.mockImplementation(async (req: TimerIn) => {
      if (req.a === 'unrun') expect(startsOf(st.files[TODAY], TODAY)).toMatchObject({ a: lm('14:30'), z: lm('09:00') })
      return { ok: true, why: null, confirm: null }
    })
    expect(await saveSwap(TODAY, st.files[TODAY]!, m.ctx.plan, s.c, { other: s.other, names: s.names }, null, { text: null }, s.begun)).toBe(true)
    expect(st.sent).toHaveLength(1)
    expect(timerCalls(st.timer)).toEqual(['unrun:a'])
    expect(useGroupLine.getState().lines.today?.text).toBe('Zamieniono: blok a ↔ blok z · przebieg zdjęty z dnia')
    expect(toasts()).toEqual([])
    st.timer.mockImplementation(async (req: TimerIn) => {
      // „Cofnij”: the run back while the plan still stands as the swap left it.
      if (req.a === 'rerun') expect(startsOf(st.files[TODAY], TODAY)).toMatchObject({ a: lm('14:30') })
      return { ok: true, why: null, confirm: null }
    })
    await undoGroupLine('today')
    expect(timerCalls(st.timer)).toEqual(['unrun:a', 'rerun:a'])
    expect(startsOf(st.files[TODAY], TODAY)).toEqual({ a: lm('09:00'), p: lm('09:30'), z: lm('15:00') })
  })

  it('„Cofnij”, gdy blok zaczął się od nowa (`rerun` odmówiony) – plan zostaje, powiedziane', async () => {
    const st = stub({ [TODAY]: fileOf(TODAY, PLAN) })
    const m = model()
    const s = daySwap(m, ITEMS, 'a', 'z', lm('11:00'), nameOf)!
    await saveSwap(TODAY, st.files[TODAY]!, m.ctx.plan, s.c, { other: s.other, names: s.names }, null, { text: null }, s.begun)
    st.timer.mockImplementation(async (req: TimerIn) => (req.a === 'rerun' ? { ok: false, why: 'blok zaczął się od nowa', confirm: null } : { ok: true, why: null, confirm: null }))
    await undoGroupLine('today')
    expect(toasts()).toContain('Nie cofnięto: blok zaczął się od nowa')
    expect(startsOf(st.files[TODAY], TODAY)).toMatchObject({ a: lm('14:30'), z: lm('09:00') })
  })

  it('pytanie o dzień czeka – odmowa, nic nie zapisane, bez `timer`; zapis-pytanie – „Przeniesienie czeka na zapis…”, bez `timer`', async () => {
    const st = stub({ [TODAY]: fileOf(TODAY, PLAN) })
    const m = model()
    const s = daySwap(m, ITEMS, 'a', 'z', lm('11:00'), nameOf)!
    ask(TODAY)
    expect(await saveSwap(TODAY, st.files[TODAY]!, m.ctx.plan, s.c, { other: s.other, names: s.names }, null, { text: null }, s.begun)).toBe(false)
    expect(st.sent).toEqual([])
    expect(toasts()).toEqual([MOVE_ASKED_TEXT])
    expect(st.timer).not.toHaveBeenCalled()

    useUi.setState({ toasts: [] })
    const q = stub({ [TODAY]: fileOf(TODAY, PLAN) }, { asked: true })
    expect(await saveSwap(TODAY, q.files[TODAY]!, m.ctx.plan, s.c, { other: s.other, names: s.names }, null, { text: null }, s.begun)).toBe(false)
    expect(toasts()).toEqual([UNRUN_ASKED_TEXT])
    expect(q.timer).not.toHaveBeenCalled()
  })

  it('`unrun` odmówiony – zamiana wraca, dymek mówi dlaczego', async () => {
    const st = stub({ [TODAY]: fileOf(TODAY, PLAN) }, { refuse: true })
    const m = model()
    const s = daySwap(m, ITEMS, 'a', 'z', lm('11:00'), nameOf)!
    expect(await saveSwap(TODAY, st.files[TODAY]!, m.ctx.plan, s.c, { other: s.other, names: s.names }, null, { text: null }, s.begun)).toBe(false)
    expect(toasts()).toContain('Nie przeniesiono: nie teraz')
    expect(startsOf(st.files[TODAY], TODAY)).toEqual({ a: lm('09:00'), p: lm('09:30'), z: lm('15:00') })
    expect(useGroupLine.getState().lines.today).toBeUndefined()
  })
})

describe('D720 + D706 – „Tydzień” / „3 dni”: kolumna dnia bieżącego, także z dniem przyszłym', () => {
  const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
  const hb = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, movable: true, ...o })
  const name = (b: HorizonBlock) => `blok ${b.id}`

  it('weekSwap: skończony i zaczęty w pauzie (`ahead`) – tak, na „teraz” albo później (dziś albo dzień przyszły); przed „teraz” – nie', () => {
    const over = hb('a', lm('09:00'), lm('10:00'), { movable: undefined, ahead: true, state: 'ran' })
    const paused = { ...over, id: 'p', state: 'paused' as const }
    const later = hb('z', lm('15:00'), lm('15:30'))
    expect(weekSwap({ date: TODAY, block: over }, { date: TODAY, block: later }, TODAY, lm('11:00'), name)?.a).toEqual({ date: TODAY, startMin: lm('14:30') })
    expect(weekSwap({ date: TODAY, block: paused }, { date: TODAY, block: later }, TODAY, lm('11:00'), name)).not.toBeNull()
    expect(weekSwap({ date: TODAY, block: over }, { date: TOMORROW, block: hb('y', lm('08:00'), lm('08:30')) }, TODAY, lm('11:00'), name)?.a).toEqual({ date: TOMORROW, startMin: lm('07:30') })
    expect(weekSwap({ date: TODAY, block: over }, { date: TODAY, block: later }, TODAY, lm('15:00'), name)).toBeNull()
  })

  it('skończony „a” dziś ↔ „y” jutro: oba dni jedną zmianą, potem `unrun` na dniu bieżącym; linia kolumn „… · przebieg zdjęty z dnia”; „Cofnij” – `rerun`, potem oba dni', async () => {
    const st = stub({ [TODAY]: fileOf(TODAY, PLAN), [TOMORROW]: fileOf(TOMORROW, [flex('y', '12:00', 30)]) })
    const r = await dragDaySwap({ view: 'week', a: { date: TODAY, id: 'a', to: TOMORROW, startMin: lm('11:30') }, b: { date: TOMORROW, id: 'y', to: TODAY, startMin: lm('09:00') }, text: 'Zamieniono: blok a ↔ blok y', at: AT })
    expect(r.status).toBe('saved')
    expect(st.sent).toHaveLength(1)
    expect(startsOf(st.files[TOMORROW], TOMORROW)).toEqual({ a: lm('11:30') })
    expect(startsOf(st.files[TODAY], TODAY)).toEqual({ p: lm('09:30'), z: lm('15:00'), y: lm('09:00') })
    expect(timerCalls(st.timer)).toEqual(['unrun:a'])
    expect(st.timer.mock.calls[0]![0]).toMatchObject({ day: TODAY })
    expect(useGroupLine.getState().lines.week?.text).toBe('Zamieniono: blok a ↔ blok y · przebieg zdjęty z dnia')
    expect(toasts()).toEqual([])
    await undoGroupLine('week')
    expect(timerCalls(st.timer)).toEqual(['unrun:a', 'rerun:a'])
    expect(startsOf(st.files[TODAY], TODAY)).toEqual({ a: lm('09:00'), p: lm('09:30'), z: lm('15:00') })
    expect(startsOf(st.files[TOMORROW], TOMORROW)).toEqual({ y: lm('12:00') })
  })

  it('w kolumnie dnia bieżącego: zaczęty w pauzie „p” ↔ „z”; pytanie o dzień przyszły – odmowa „… o dzień <data> …”, nic nie zapisane', async () => {
    const st = stub({ [TODAY]: fileOf(TODAY, PLAN) })
    await dragDaySwap({ view: 'week', a: { date: TODAY, id: 'p', to: TODAY, startMin: lm('15:00') }, b: { date: TODAY, id: 'z', to: TODAY, startMin: lm('09:30') }, text: 'Zamieniono: blok p ↔ blok z', at: AT })
    expect(startsOf(st.files[TODAY], TODAY)).toEqual({ a: lm('09:00'), p: lm('15:00'), z: lm('09:30') })
    expect(timerCalls(st.timer)).toEqual(['unrun:p'])
    expect(useGroupLine.getState().lines.week?.text).toMatch(/^Zamieniono: blok p ↔ blok z · przebieg zdjęty z dnia/)

    useGroupLine.setState({ lines: {} })
    const q = stub({ [TODAY]: fileOf(TODAY, PLAN), [TOMORROW]: fileOf(TOMORROW, [flex('y', '12:00', 30)]) })
    ask(TOMORROW)
    const r = await dragDaySwap({ view: 'week', a: { date: TODAY, id: 'a', to: TOMORROW, startMin: lm('11:30') }, b: { date: TOMORROW, id: 'y', to: TODAY, startMin: lm('09:00') }, text: 'Zamieniono: blok a ↔ blok y', at: AT })
    expect(r.status).toBe('failed')
    expect(q.sent).toEqual([])
    expect(q.timer).not.toHaveBeenCalled()
    expect(toasts().at(-1)).toMatch(/^Najpierw odpowiedz na pytanie o dzień .* – potem przeniesiesz blok\.$/)
  })

  it('zapis-pytanie – „Przeniesienie czeka na zapis – przebieg został w dniu.”, bez `timer`, bez linii', async () => {
    const q = stub({ [TODAY]: fileOf(TODAY, PLAN) }, { asked: true })
    const r = await dragDaySwap({ view: 'week', a: { date: TODAY, id: 'a', to: TODAY, startMin: lm('14:30') }, b: { date: TODAY, id: 'z', to: TODAY, startMin: lm('09:00') }, text: 'Zamieniono: blok a ↔ blok z', at: AT })
    expect(r.status).toBe('pending')
    expect(toasts()).toEqual([UNRUN_ASKED_TEXT])
    expect(q.timer).not.toHaveBeenCalled()
    expect(useGroupLine.getState().lines.week).toBeUndefined()
  })
})
