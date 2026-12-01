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
import { MOVE_ASKED_TEXT, moveAskedText, UNRUN_ASKED_TEXT, UNRUN_FAILED_TEXT } from '@renderer/features/today/dayActions'
import { paths } from '@shared/data/paths'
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
const PLAN = [flex('a', '09:00', 60), flex('p', '09:30', 30), flex('r', '10:30', 60), fixed('f', '08:00', 30), flex('z', '15:00', 30), flex('q', '10:45', 60), after('k', 'a', 20), flex('e', '07:00', 300), flex('w', '14:00', 30)]

function scenario() {
  const s = new Scenario({ date: TODAY, plan: PLAN, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  // „a” over, „p” begun and paused, „r” running, „f” fixed gone by not begun, „z” to come.
  // „e” 07:00–12:00 ended early (07:30, as „Zakończ o…” leaves it): over before its plan's end.
  s.start('e', '07:00').end('e', '07:30')
  // „w” 14:00 begun early (08:00–08:20): dropped at its plan's hour – an empty edit (T3361).
  s.start('w', '08:00').end('w', '08:20')
  return s.start('a', '09:00').end('a', '09:20').start('p', '09:30').pause('p', '09:40').start('r', '10:30').start('q', '10:45', { bg: true }).pause('q', '10:50')
}

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

function stub(unrun: { ok: boolean; why: string | null } = { ok: true, why: null }, o: { asked?: boolean; queued?: string[] } = {}) {
  const files: Record<string, RawRecord | null> = { [TODAY]: fileOf(TODAY, PLAN), [TOMORROW]: null }
  const heard: Array<() => void> = []
  const held: EditEntry[] = []
  const planPushed = vi.fn(async () => undefined)
  const events = [...scenario().contextAt(AT).events]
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
    queuedDays: async (dates: string[]) => dates.filter((d) => (o.queued ?? []).includes(d)),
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
  return { files, timer, answer, heard, planPushed, events }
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

  it('T3360: dzień docelowy z czekającym pytaniem – przeniesienie zaczętego odrzucone, nic nie zapisane, dymek', async () => {
    const s = stub()
    useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [], questions: [{ id: 'q1', rel: paths.day(TOMORROW), kind: 'conflict', at: 0, theirsAt: null, fields: [] }] } as unknown as DataView })
    const res = await moveWeekBlock({ blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }, AT)
    expect(res.status).toBe('failed')
    expect(planOf(s.files[TOMORROW], TOMORROW).some((b) => b.id === 'a')).toBe(false)
    expect(planOf(s.files[TODAY], TODAY).find((b) => b.id === 'a')?.startMin).toBe(lm('09:00'))
    // T3361: the question is about the day it goes to – named.
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([moveAskedText(TOMORROW)])
    expect(moveAskedText(TOMORROW)).toMatch(/^Najpierw odpowiedz na pytanie o dzień \S+ · \S+ – potem przeniesiesz blok\.$/)
    expect(s.timer).not.toHaveBeenCalled()
    // A block not begun (the fixed one gone by) – no question of its run: moved as any.
    expect((await moveWeekBlock({ blockId: 'f', name: 'Stały', from: TODAY, to: TOMORROW, startMin: lm('16:00'), ahead: true }, AT)).status).toBe('saved')
  })

  it('T3361: w obrębie dnia – pytanie o dzień: odmowa, nic nie zapisane, bez `timer`; zapis-pytanie: dokładnie [UNRUN_ASKED_TEXT], bez `timer`', async () => {
    const s = stub()
    useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [], questions: [{ id: 'q1', rel: paths.day(TODAY), kind: 'conflict', at: 0, theirsAt: null, fields: [] }] } as unknown as DataView })
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TODAY, startMin: lm('12:00'), ahead: true }
    expect((await moveWeekBlock(m, AT)).status).toBe('failed')
    expect(planOf(s.files[TODAY], TODAY).find((b) => b.id === 'a')?.startMin).toBe(lm('09:00'))
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([MOVE_ASKED_TEXT])
    expect(s.timer).not.toHaveBeenCalled()
    useUi.setState({ toasts: [] })
    const t = stub({ ok: true, why: null }, { asked: true })
    const res = await moveWeekBlock(m, AT)
    expect(res).toMatchObject({ status: 'pending', push: null })
    expect(await afterMoveWeek(m, res)).toBe(false)
    expect(useUi.getState().toasts.map((x) => x.text)).toEqual([UNRUN_ASKED_TEXT])
    expect(t.timer).not.toHaveBeenCalled()
  })

  it('T3361: w obrębie dnia – zaczęty wcześnie na godzinę z planu (pusta edycja): bez kolejki – `unrun` i linia; z wpisem w kolejce – bez `unrun`', async () => {
    const s = stub()
    // „w” planned 14:00, run 08:00–08:20: dropped at its plan's hour – nothing of the plan to write.
    const m: WeekMove = { blockId: 'w', name: 'Pisanie', from: TODAY, to: TODAY, startMin: lm('14:00'), ahead: true }
    const res = await moveWeekBlock(m, AT)
    expect(res).toMatchObject({ status: 'saved', begun: true, wrote: [] })
    expect(await afterMoveWeek(m, res)).toBe(true)
    expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'w', day: TODAY })
    expect(useGroupLine.getState().lines.week!.text).toBe('Przeniesiono: Pisanie · przebieg zdjęty z dnia')
    useGroupLine.setState({ lines: {} })
    const q = stub({ ok: true, why: null }, { queued: [TODAY] })
    const again = await moveWeekBlock(m, AT)
    expect(again.begun).toBeUndefined()
    expect(await afterMoveWeek(m, again)).toBe(false)
    expect(q.timer).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Blok już stoi w tym miejscu – przebieg został w dniu.')
  })

  it('T3359, T3360: zapis na inny dzień stał się pytaniem – `unrun` nie wysłany ani po odpowiedzi; jeden dymek; `afterMoveWeek` nic nie robi', async () => {
    const s = stub({ ok: true, why: null }, { asked: true })
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }
    const res = await moveWeekBlock(m, AT)
    expect(res.status).toBe('pending')
    expect(res.begun).toBeUndefined()
    expect(await afterMoveWeek(m, res)).toBe(false)
    // One word – the save's own notice of the question not besides it (`saysPending`).
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([UNRUN_ASKED_TEXT])
    expect(s.heard).toHaveLength(0)
    s.answer([TODAY, TOMORROW])
    await new Promise<void>((r) => queueMicrotask(r))
    expect(s.timer).not.toHaveBeenCalled()
  })

  it('linia przeniesienia zaczętego jak każdego przeniesienia: bloki „po bloku”, które zostały w swoim dniu (przegląd r4)', async () => {
    const s = stub()
    const m: WeekMove = { blockId: 'a', name: 'Pisanie', from: TODAY, to: TOMORROW, startMin: lm('10:00'), ahead: true }
    const res = await moveWeekBlock(m, AT)
    expect(res).toMatchObject({ status: 'saved', begun: true })
    await unrunMoved(m, res)
    // „k” after „a” stays on its day with its hour (D708 p. 3) – said as any move says it.
    expect(useGroupLine.getState().lines.week!.text).toMatch(/^Przeniesiono: Pisanie na \S+ \S+ · przebieg zdjęty z dnia · blok został w swoim dniu/)
    expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'a', day: TODAY })
  })

  it('zaczęty „po bloku” bez kotwicy w planie (brak końca z planu) – nie miniony: oś bez chwytu, przeniesienie odmówione (przegląd r4)', async () => {
    const plan = [...PLAN, after('o', 'nie-ma', 30)]
    const ev = new Scenario({ date: TODAY, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('o', '08:30').pause('o', '08:40')
    const day = horizonDay(ev.contextAt(AT), 'today')
    expect(day.blocks.find((b) => b.id === 'o' && !b.outsidePlan)?.ahead).toBeUndefined()
    const s = stub()
    s.files[TODAY] = fileOf(TODAY, plan)
    s.events.splice(0, s.events.length, ...ev.contextAt(AT).events)
    expect((await moveWeekBlock({ blockId: 'o', name: 'o', from: TODAY, to: TOMORROW, startMin: lm('16:00'), ahead: true }, AT)).status).toBe('failed')
    expect(planOf(s.files[TOMORROW], TOMORROW).some((b) => b.id === 'o')).toBe(false)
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
    const line = useGroupLine.getState().lines.week!.text
    expect(line).toMatch(/^Przeniesiono: Pisanie na /)
    expect(line).not.toContain('przebieg zdjęty z dnia')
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
