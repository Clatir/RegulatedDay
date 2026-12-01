/**
 * D706 w „Tygodniu” i „3 dniach” (T – jak w „Dziś”): miniony blok dnia bieżącego (skończony, zaczęty w pauzie, stały miniony niezaczęty) ma chwyt
 * (`HorizonBlock.ahead`) i przenosi się pojedynczo na „teraz” albo później dziś, albo na dzień przyszły (jak przeniesienie); zaczęty traci przebieg
 * (`unrun` na swoim dniu) – linia kolumn „Przeniesiono: <nazwa> na <dzień> · przebieg zdjęty z dnia · Cofnij”, „Cofnij” – `rerun`, potem oba dni.
 * Przed „teraz” dziś i bez znacznika `ahead` – odmowa (nic nie zapisane).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, RawRecord, RdApi, TimerIn } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { horizonDay } from '@shared/engine/week'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { afterMoveWeek, movedDayPlan, moveWeekBlock, unrunMoved, type WeekMove } from '@renderer/features/week/weekMove'
import { countedDay } from '@renderer/store/day'
import { UNRUN_FAILED_TEXT, UNRUN_WAITS_TEXT } from '@renderer/features/today/dayActions'
import { useData } from '@renderer/store/data'
import { undoGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

const TODAY = '2098-12-31'
const TOMORROW = addDays(TODAY, 1)
const AT = placeLogical(TODAY, lm('11:00'))
const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, fixed: true, origin: 'user' })
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const after = (id: string, anchor: string, min: number): PlanBlock => ({ ...block({ id, cat: 'inne', after: anchor, min }), origin: 'user' })
const PLAN = [flex('a', '09:00', 60), flex('p', '09:30', 30), flex('r', '10:30', 60), fixed('f', '08:00', 30), flex('z', '15:00', 30), flex('q', '10:45', 60), after('k', 'a', 20), flex('e', '07:00', 300)]

function scenario() {
  const s = new Scenario({ date: TODAY, plan: PLAN, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  // „a” over, „p” begun and paused, „r” running, „f” fixed gone by not begun, „z” to come.
  // „e” 07:00–12:00 ended early (07:30, as „Zakończ o…” leaves it): over before its plan's end.
  s.start('e', '07:00').end('e', '07:30')
  return s.start('a', '09:00').end('a', '09:20').start('p', '09:30').pause('p', '09:40').start('r', '10:30').start('q', '10:45', { bg: true }).pause('q', '10:50')
}

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

function stub(unrun: { ok: boolean; why: string | null } = { ok: true, why: null }, o: { asked?: boolean } = {}) {
  const files: Record<string, RawRecord | null> = { [TODAY]: fileOf(TODAY, PLAN), [TOMORROW]: null }
  const heard: Array<() => void> = []
  const held: EditEntry[] = []
  const planPushed = vi.fn(async () => undefined)
  const events = scenario().contextAt(AT).events
  const timer = vi.fn(async (req: TimerIn) => (req.a === 'unrun' ? { ...unrun, confirm: null } : { ok: true, why: null, confirm: null }))
  const rd: Partial<RdApi> = {
    dayFiles: async (dates: readonly string[]) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: date === TODAY ? [...events] : [], complete: true, unknown: false, away: false }) as DayData,
    edit: async (entries: EditEntry[]) =>
      entries.map((e) => {
        if (o.asked) {
          held.push(e)
          return { status: 'conflict' as const }
        }
        lay(e)
        return { status: 'applied' as const }
      }),
    planPushed,
    onData: (cb: () => void) => {
      heard.push(cb)
      return () => void heard.splice(heard.indexOf(cb), 1)
    },
    dataView: async () => ({ today: TODAY }) as DataView,
    timer
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [] } as unknown as DataView })
  function lay(e: EditEntry) {
    const date = dateOf(e.rel)
    if (e.remove) files[date] = null
    else files[date] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
  }
  /** Your answers: the held edits of `dates` laid (the others – „theirs”: not laid), the window told. */
  const answer = (dates: readonly string[]) => {
    for (const e of held.splice(0)) if (dates.includes(dateOf(e.rel))) lay(e)
    for (const cb of [...heard]) cb()
  }
  return { files, timer, answer, heard, planPushed }
}
const planOf = (raw: RawRecord | null | undefined, date: string) => dayFileFrom(raw ?? {}, date).blocks

describe('D706 w „Tygodniu” i „3 dniach”', () => {
  it('kolumna dnia bieżącego: skończony, zaczęty w pauzie i stały miniony – `ahead`; biegnący i przyszły – nie; inny dzień – nic', () => {
    const s = scenario()
    const day = horizonDay(s.contextAt(AT), 'today')
    const tile = (id: string) => day.blocks.find((b) => b.id === id && !b.outsidePlan)!
    for (const id of ['a', 'p', 'f']) expect(tile(id).ahead, id).toBe(true)
    expect(tile('r').ahead).toBeUndefined()
    // Review r1: paused before its plan's end – not gone by; „po bloku” gone by – yes.
    expect(tile('q').ahead).toBeUndefined()
    expect(tile('k').ahead).toBe(true)
    expect(tile('z')).toMatchObject({ movable: true })
    expect(tile('z').ahead).toBeUndefined()
    expect(horizonDay(s.contextAt(AT), 'future').blocks.some((b) => b.ahead)).toBe(false)
  })

  it('skończony blok na jutro: przenosi się, `unrun` na dniu bieżącym; linia kolumn z „Cofnij” – `rerun`, potem oba dni', async () => {
    const s = stub()
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }
    const res = await moveWeekBlock(m, AT)
    expect(res).toMatchObject({ status: 'saved', begun: true })
    expect(planOf(s.files[TOMORROW], TOMORROW).find((b) => b.id === 'a')?.startMin).toBe(lm('10:00'))
    await unrunMoved(m, res)
    expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'a', day: TODAY })
    const line = useGroupLine.getState().lines.week!
    // Tomorrow's template has its fixed block in the morning: what the block lies on is said too (D708).
    expect(line.text).toMatch(/^Przeniesiono: Pisanie na .+ · przebieg zdjęty z dnia( · .+)?$/)
    await undoGroupLine('week')
    expect(s.timer).toHaveBeenLastCalledWith({ a: 'rerun', block: 'a', day: TODAY })
    expect(planOf(s.files[TOMORROW], TOMORROW).some((b) => b.id === 'a')).toBe(false)
    expect(planOf(s.files[TODAY], TODAY).find((b) => b.id === 'a')?.startMin).toBe(lm('09:00'))
  })

  it('dziś na „teraz” (krok 5 min) – tak; przed „teraz” albo bez `ahead` – odmowa, nic nie zapisane', async () => {
    const s = stub()
    const early = await moveWeekBlock({ blockId: 'a', name: 'Pisanie', from: TODAY, to: TODAY, startMin: lm('10:30'), ahead: true }, AT)
    expect(early.status).toBe('failed')
    const plain = await moveWeekBlock({ blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00') }, AT)
    expect(plain.status).toBe('failed')
    expect(planOf(s.files[TODAY], TODAY).find((b) => b.id === 'a')?.startMin).toBe(lm('09:00'))
    const now = await moveWeekBlock({ blockId: 'f', name: 'Stały', from: TODAY, to: TODAY, startMin: lm('11:00'), ahead: true }, AT)
    // A fixed block gone by not begun: moved, nothing to take off (no run).
    expect(now).toMatchObject({ status: 'saved' })
    expect(now.begun).toBeUndefined()
    expect(planOf(s.files[TODAY], TODAY).find((b) => b.id === 'f')?.startMin).toBe(lm('11:00'))
  })

  it('jedna reguła końca dla osi i przeniesienia (przegląd r2): skończony wcześniej, zapauzowany po końcu z planu, „po bloku” trzymany przy „teraz” – przenoszą się na jutro; energia na próbę liczy się', async () => {
    const s = stub()
    const day = horizonDay(scenario().contextAt(AT), 'today')
    for (const id of ['e', 'p', 'k']) {
      expect(day.blocks.find((b) => b.id === id && !b.outsidePlan)?.ahead, id).toBe(true)
      const source = (await countedDay(TODAY, s.files[TODAY] ?? null, AT))!
      const there = (await countedDay(TOMORROW, s.files[TOMORROW] ?? null, AT))!
      expect(movedDayPlan(source, there, { blockId: id, from: TODAY, to: TOMORROW, startMin: lm('16:00'), ahead: true }, TODAY, AT), id).not.toBeNull()
      expect(await moveWeekBlock({ blockId: id, name: id, from: TODAY, to: TOMORROW, startMin: lm('16:00'), ahead: true }, AT), id).toMatchObject({ status: 'saved' })
      expect(planOf(s.files[TOMORROW], TOMORROW).some((b) => b.id === id), id).toBe(true)
    }
  })

  it('zapis na inny dzień stał się pytaniem: po odpowiedzi „moje” na dniu docelowym (źródło – „ich”) – `unrun` i linia z „Nakłada się…” (przegląd r2)', async () => {
    const s = stub({ ok: true, why: null }, { asked: true })
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }
    const res = await moveWeekBlock(m, AT)
    expect(res).toMatchObject({ status: 'pending', begun: true })
    expect(await afterMoveWeek(m, res)).toBe(true)
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(UNRUN_WAITS_TEXT)
    expect(s.timer).not.toHaveBeenCalled()
    s.answer([TOMORROW])
    await vi.waitFor(() => expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'a', day: TODAY }))
    await vi.waitFor(() => expect(useGroupLine.getState().lines.week?.text).toMatch(/^Przeniesiono: Pisanie na .+ · przebieg zdjęty z dnia · nakłada się/))
  })

  it('w dniu pytanie, po odpowiedzi – pasek słyszy o przesuniętych (`tellBar`) (przegląd r2)', async () => {
    const s = stub()
    const entry = { rel: `days/${TODAY.slice(0, 4)}/${TODAY}.json`, edits: [] } as unknown as EditEntry
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TODAY, startMin: lm('12:00'), ahead: true }
    const res = { status: 'pending' as const, push: null, pushed: 2, begun: true as const, wrote: [{ date: TODAY, entry, made: null, moved: 2 }] }
    // „Today” of the answer is the clock's when it comes (review r3) – here the day of the move.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(AT))
    try {
      expect(await afterMoveWeek(m, res)).toBe(true)
      for (const cb of [...s.heard]) cb()
      await vi.waitFor(() => expect(s.planPushed).toHaveBeenCalledWith(TODAY, 2, entry, null, false))
    } finally {
      vi.useRealTimers()
    }
    // Then its run off the day (the move's own way, `unrunMoved`).
    await vi.waitFor(() => expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'a', day: TODAY }))
    await vi.waitFor(() => expect(useGroupLine.getState().lines.week).toBeDefined())
  })

  it('IPC zawodzi przy `unrun` – przeniesienie wraca, dymek naszymi słowami (nie Electrona); `notBegun` – linia bez „przebieg zdjęty z dnia” (przegląd r1)', async () => {
    const s = stub()
    s.timer.mockImplementationOnce(async () => {
      throw new Error("Error invoking remote method 'rd:timer': boom")
    })
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }
    await unrunMoved(m, await moveWeekBlock(m, AT))
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(`Nie przeniesiono: ${UNRUN_FAILED_TEXT}`)
    expect(planOf(s.files[TOMORROW], TOMORROW).some((b) => b.id === 'a')).toBe(false)
    s.timer.mockImplementationOnce(async () => ({ ok: false, why: 'ten blok się nie zaczął', confirm: null, code: 'notBegun' }))
    await unrunMoved(m, await moveWeekBlock(m, AT))
    expect(useGroupLine.getState().lines.week!.text).toMatch(/^Przeniesiono: Pisanie na [^·]+?( · nakłada.*)?$/)
  })

  it('`unrun` odmówiony – przeniesienie wraca, dymek mówi dlaczego', async () => {
    const s = stub({ ok: false, why: 'ten blok biegnie – najpierw go zakończ' })
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }
    const res = await moveWeekBlock(m, AT)
    await unrunMoved(m, res)
    expect(planOf(s.files[TOMORROW], TOMORROW).some((b) => b.id === 'a')).toBe(false)
    expect(planOf(s.files[TODAY], TODAY).find((b) => b.id === 'a')?.startMin).toBe(lm('09:00'))
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Nie przeniesiono: ten blok biegnie – najpierw go zakończ')
  })
})
