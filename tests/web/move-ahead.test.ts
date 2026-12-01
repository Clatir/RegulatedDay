/**
 * D706 in „Dziś”: every block of today gone by – not begun (its hour passed), begun (paused) or over – drags on the axis to now or later (`ahead`;
 * before now – nothing, as before); a begun or ended one moves there and its run leaves the day: the plan first, then the timer's `unrun`; the line
 * „Przeniesiono: <nazwa> · przebieg zdjęty z dnia · Cofnij” – its „Cofnij” brings the run back (`rerun`), then the plan. `unrun` refused – the plan goes back.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi, TimerIn, TimerResult } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { readFileSync } from 'node:fs'
import { aheadTrial } from '@shared/engine/trialEnergy'
import { aheadDropOk, aheadEnd, movedAheadText, unanchored, withoutRun } from '@shared/engine/moveAhead'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { placeLogical } from '@shared/time/day'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { MOVE_ASKED_TEXT, moveBegunBlock, moveFate, pushDayBlocks, putChange, RERUN_FAILED_TEXT, UNRUN_ASKED_TEXT, UNRUN_FAILED_TEXT } from '@renderer/features/today/dayActions'
import { BROKEN_FILE_TEXT, trySaveWith } from '@renderer/store/data'
import { paths } from '@shared/data/paths'
import { act } from 'react'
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

const after = (id: string, anchor: string, min: number): PlanBlock => ({ ...block({ id, cat: 'inne', after: anchor, min }), origin: 'user' })
const PLAN = [flex('a', '09:00', 60), flex('p', '09:30', 30), flex('r', '10:30', 60), fixed('f', '08:00', 30), flex('z', '15:00', 30), flex('q', '10:45', 60), after('k', 'a', 20)]
function model(now: string): DayModel {
  const s = new Scenario({ date: TODAY, plan: PLAN, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  // „a” over, „p” begun and paused, „r” running, „f” fixed gone by not begun, „z” to come.
  s.start('a', '09:00').end('a', '09:20').start('p', '09:30').pause('p', '09:40').start('r', '10:30').start('q', '10:45', { bg: true }).pause('q', '10:50')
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

function stub(file: RawRecord, unrun: { ok: boolean; why: string | null; code?: TimerResult['code'] } = { ok: true, why: null }, o: { asked?: boolean; partial?: boolean; waiting?: string; queued?: string[] } = {}) {
  const files: Record<string, RawRecord | null> = { [TODAY]: file }
  const timer = vi.fn(async (req: TimerIn) => (req.a === 'unrun' ? { ...unrun, confirm: null } : { ok: true, why: null, confirm: null }))
  const planPushed = vi.fn(async () => undefined)
  const heard: Array<() => void> = []
  /** The edits a question holds (your answer „moje” lays them). */
  const held: EditEntry[] = []
  const lay = (e: EditEntry) => (files[TODAY] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[TODAY] ?? {})))
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in files).map((d) => [d, files[d] ?? null])),
    edit: async (entries: EditEntry[]) => {
      // Sent, and no whole answer: its fate is not known (`out` null after the send).
      if (o.partial) return []
      return entries.map((e) => {
        if (o.asked) {
          held.push(e)
          return { status: 'conflict' as const }
        }
        // An edit the queue keeps for later (behind a question, after its owner, the folder away): no write of the file yet.
        if (o.waiting != null) {
          held.push(e)
          return { status: 'waiting' as const, why: o.waiting }
        }
        lay(e)
        return { status: 'applied' as const }
      })
    },
    planPushed,
    // The days whose file has this computer's edits still queued (`o.queued`).
    queuedDays: async (dates: string[]) => dates.filter((d) => (o.queued ?? []).includes(d)),
    onData: (cb: () => void) => {
      heard.push(cb)
      return () => void heard.splice(heard.indexOf(cb), 1)
    },
    timer
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY } as DataView })
  /** Your answer „moje”: the held edits laid, the window told. */
  const answer = () => {
    for (const e of held.splice(0)) lay(e)
    for (const cb of [...heard]) cb()
  }
  return { files, timer, answer, heard, planPushed }
}

describe('D706 – miniony blok przeciąga się na teraz albo w przyszłość', () => {
  it('oś: skończony, zaczęty (w pauzie) i stały miniony niezaczęty – `ahead`; biegnący i przyszły – nie', () => {
    const m = model('11:00')
    const axis = dayAxis(m, { ...names, settings: m.state.settings }, placeLogical(TODAY, lm('11:00')), TODAY)
    const item = (id: string) => axis.items.find((i) => i.id === id)!
    for (const id of ['a', 'p', 'f']) expect(item(id), id).toMatchObject({ ahead: true, movable: false })
    expect(item('r').ahead).toBeUndefined()
    // Review r1: paused before its planned end (11:45) – not gone by; „po bloku” gone by – yes (its anchor becomes an hour, `unanchored`).
    expect(item('q').ahead).toBeUndefined()
    expect(item('k').ahead).toBe(true)
    expect(item('z')).toMatchObject({ movable: true })
    expect(item('z').ahead).toBeUndefined()
    // Another day shown (no clock of today) – none.
    const other = dayAxis(m, { ...names, settings: m.state.settings }, placeLogical(TODAY, lm('11:00')), '2098-12-30')
    expect(other.items.some((i) => i.ahead)).toBe(false)
  })

  it('„po bloku” przeniesiony: kotwica zamienia się w godzinę (D708 p. 3)', () => {
    const m = model('11:00')
    const c = unanchored(dragChange(m, 'k', { startMin: lm('13:00'), endMin: lm('13:00') }, null, { startMin: lm('13:00'), endMin: lm('13:00') }, true)!)
    expect(c.block).toMatchObject({ anchor: null, startMin: lm('13:00') })
    expect(c.patch).toMatchObject({ anchor: null, startMin: lm('13:00') })
    expect(readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')).toMatch(/const c = unanchored\(dragged\)/)
  })

  it('kopia (Ctrl) minionego bloku w „Dziś” – przed „teraz” odmowa z dymkiem, duch odmowy (jak przeniesienie, przegląd r1, r2)', () => {
    const page = readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')
    expect(page).toMatch(/const copyHere = [\s\S]{0,300}?copyDeniedAt\(id, startMin\)\) return void toast\(COPY_BEFORE_NOW_TEXT/)
    expect(page).toMatch(/const copyDeniedAt = [^\n]*\.ahead && !aheadDropOk\(startMin, /)
    expect(page).toMatch(/copyDenied=\{copyDeniedAt\}/)
  })

  it('IPC zawodzi przy `unrun` – plan wraca, dymek naszymi słowami; przy „Cofnij” (`rerun`) – „Nie cofnięto: przebieg nie wrócił – sprawdź oś” (przegląd r2)', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN))
    s.timer.mockImplementationOnce(async () => {
      throw new Error("Error invoking remote method 'rd:timer': boom")
    })
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const save = async (sent: Parameters<Parameters<typeof moveBegunBlock>[0]['save']>[0]) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) })
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save, lies: { text: null } })).toBe(false)
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(`Nie przeniesiono: ${UNRUN_FAILED_TEXT}`)
    expect(startsOf(s.files[TODAY]).a).toBe(lm('09:00'))
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save, lies: { text: null } })).toBe(true)
    s.timer.mockImplementationOnce(async () => {
      throw new Error('boom')
    })
    expect(await useGroupLine.getState().lines.today!.undo()).toBe(`Nie cofnięto: ${RERUN_FAILED_TEXT}`)
  })

  it('bufor dekompresji miniony – nie przeciąga się (przegląd r2)', () => {
    const s = new Scenario({ date: TODAY, plan: [...PLAN, { ...block({ id: 'buf', cat: 'inne', after: 'a', min: 10 }), origin: 'decompress', sourceId: 'a' }], wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
    s.start('a', '09:00').end('a', '09:20')
    const ctx = s.contextAt(s.at('11:00'))
    const state = computeDay(ctx)
    const m = { date: TODAY, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }), dayFile: null } as unknown as DayModel
    const axis = dayAxis(m, { ...names, settings: m.state.settings }, placeLogical(TODAY, lm('11:00')), TODAY)
    expect(axis.items.find((i) => i.id === 'buf')?.ahead).toBeUndefined()
    expect(axis.items.find((i) => i.id === 'k')?.ahead).toBe(true)
  })

  it('energia na próbę (N19): przeniesiony zaczęty – plan i korekty `unrun`; niezaczęty – sam plan', () => {
    const m = model('11:00')
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const t = aheadTrial(m, m.ctx.plan, 'a', placeLogical(TODAY, lm('11:00')))
    expect(t.events?.map((e) => e.k)).toEqual(['undo', 'undo'])
    expect(aheadTrial(m, m.ctx.plan, 'f').events).toBeUndefined()
    expect(c.block.startMin).toBe(lm('14:00'))
  })

  it('`aheadEnd` bez końca z planu – koniec z osi (przegląd r3)', () => {
    expect(aheadEnd(undefined, undefined, null, 100)).toBe(100)
    expect(aheadEnd(undefined, { to: 120 }, null, 100)).toBe(100)
    expect(aheadEnd(undefined, undefined, 90, 100)).toBe(90)
    expect(aheadEnd(undefined, undefined, null)).toBeNull()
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

  it('T3361: pytanie o dzień pojawia się w turze zapisu – przeniesienie odrzucone tam (`guard`), nic nie zapisane, `unrun` nie wysłany; dymek', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN))
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const save = async (sent: Parameters<Parameters<typeof moveBegunBlock>[0]['save']>[0]) => {
      // The question comes after the drop, before the turn of the write.
      useData.setState({ view: { today: TODAY, questions: [{ id: 'q1', rel: paths.day(TODAY), kind: 'conflict', at: 0, theirsAt: null, fields: [] }] } as unknown as DataView })
      return { out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }
    }
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save, lies: { text: null } })).toBe(false)
    expect(startsOf(s.files[TODAY]).a).toBe(lm('09:00'))
    expect(s.timer).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([MOVE_ASKED_TEXT])
  })

  it('T3361: blok zaczęty wcześnie, upuszczony na godzinę z planu (pusta edycja), bez pytania i kolejki – `unrun`, linia; „Cofnij” – tylko `rerun`', async () => {
    const plan = [flex('w', '14:00', 30)]
    const sc = new Scenario({ date: TODAY, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('w', '09:00').end('w', '09:30')
    const ctx = sc.contextAt(sc.at('11:00'))
    const m = { date: TODAY, ctx, state: computeDay(ctx), dayFile: null } as unknown as DayModel
    const s = stub(fileOf(plan))
    const c = dragChange(m, 'w', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const at = (raw: RawRecord | null) => (raw ? dayFileFrom(raw, TODAY).blocks.find((x) => x.id === 'w') : undefined)?.startMin === lm('14:00')
    const save = async (sent: Parameters<Parameters<typeof moveBegunBlock>[0]['save']>[0]) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) })
    expect(await moveBegunBlock({ date: TODAY, id: 'w', name: 'Pisanie', save, lies: { text: null }, at })).toBe(true)
    expect(s.timer).toHaveBeenCalledWith({ a: 'unrun', block: 'w', day: TODAY })
    const line = useGroupLine.getState().lines.today!
    expect(line.text).toBe('Przeniesiono: Pisanie · przebieg zdjęty z dnia')
    const file = JSON.stringify(s.files[TODAY])
    await line.undo()
    expect(s.timer).toHaveBeenLastCalledWith({ a: 'rerun', block: 'w', day: TODAY })
    expect(JSON.stringify(s.files[TODAY])).toBe(file)
  })

  it('T3361: to samo przy wpisie dnia w kolejce edycji – bez `unrun`, „Blok już stoi w tym miejscu…”, bez linii', async () => {
    const plan = [flex('w', '14:00', 30)]
    const sc = new Scenario({ date: TODAY, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('w', '09:00').end('w', '09:30')
    const ctx = sc.contextAt(sc.at('11:00'))
    const m = { date: TODAY, ctx, state: computeDay(ctx), dayFile: null } as unknown as DayModel
    const s = stub(fileOf(plan), { ok: true, why: null }, { queued: [TODAY] })
    const c = dragChange(m, 'w', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    const at = (raw: RawRecord | null) => (raw ? dayFileFrom(raw, TODAY).blocks.find((x) => x.id === 'w') : undefined)?.startMin === lm('14:00')
    expect(await moveBegunBlock({ date: TODAY, id: 'w', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null }, at })).toBe(false)
    expect(s.timer).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Blok już stoi w tym miejscu – przebieg został w dniu.'])
    expect(useGroupLine.getState().lines.today).toBeUndefined()
  })

  it('T3361: pusta edycja, gdy blok nie stoi tam, gdzie upuszczono – „Przeniesienie czeka na zapis…”, bez `unrun`', async () => {
    const s = stub(fileOf(PLAN))
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async () => ({ out: [] }), lies: { text: null }, at: () => false })).toBe(false)
    expect(s.timer).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([UNRUN_ASKED_TEXT])
  })

  it('T3361: zaczęty blok (`strict`) – pasek słyszy o przesuniętych tylko po zapisie do pliku (nie przy `waiting`)', async () => {
    const s = stub(fileOf(PLAN), { ok: true, why: null }, { waiting: 'afterOwner' })
    const pushed = [{ block: PLAN[4]!, startMin: lm('15:30') }]
    await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => r, pushed, { entry: null, made: null, strict: true, state: { afterSend: false, saysPending: true } })
    expect(s.planPushed).not.toHaveBeenCalled()
  })

  it('T3361: edycja czeka w kolejce (`waiting` – za pytaniem) – nie zapis: `unrun` nie wysłany, dokładnie [UNRUN_ASKED_TEXT]', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN), { ok: true, why: null }, { waiting: 'behindQuestion' })
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null } })).toBe(false)
    expect(s.timer).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([UNRUN_ASKED_TEXT])
  })

  it('wspólna decyzja (`moveFate`, T3361): zapis do pliku, pusta edycja, czekające (każdy powód), pytanie, nieznany wynik, odrzucone', () => {
    expect(moveFate([{ status: 'applied' }, { status: 'applied' }])).toBe('saved')
    expect(moveFate([])).toBe('empty')
    expect(moveFate([{ status: 'applied' }, { status: 'waiting' }])).toBe('asked')
    expect(moveFate([{ status: 'waiting', why: 'afterOwner' }])).toBe('asked')
    expect(moveFate([{ status: 'applied' }, { status: 'conflict' }])).toBe('asked')
    expect(moveFate([{ status: 'conflict' }, { status: 'broken' }])).toBe('refused')
    expect(moveFate(null, { afterSend: true })).toBe('unknown')
    expect(moveFate(null, { afterSend: false })).toBe('refused')
  })

  it('T3361: `saysPending` nie ukrywa błędów – uszkodzony plik obok pytania powiedziany', async () => {
    const edit = vi.fn(async () => [{ status: 'conflict' as const }, { status: 'broken' as const }])
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd: { edit, dataView: async () => ({ today: TODAY }) as DataView } }
    const entry = (rel: string) => ({ rel, edits: [{ path: ['x'], value: 1 }] }) as unknown as EditEntry
    await trySaveWith(() => [entry('days/2098/2098-12-31.json'), entry('days/2098/2098-12-30.json')], { afterSend: false, saysPending: true })
    const said = useUi.getState().toasts.map((t) => t.text)
    expect(said).toContain(BROKEN_FILE_TEXT)
    expect(said.some((t) => t.startsWith('Ta zmiana spotkała się'))).toBe(false)
  })

  it('T3359, T3360: zapis planu stał się pytaniem – `unrun` nie wysłany ani teraz, ani po sygnale danych; jeden dymek bez obietnicy', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN), { ok: true, why: null }, { asked: true })
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null } })).toBe(false)
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([UNRUN_ASKED_TEXT])
    expect(UNRUN_ASKED_TEXT).toBe('Przeniesienie czeka na zapis – przebieg został w dniu.')
    expect(s.heard).toHaveLength(0)
    // Your answer „moje” writes the move later: nothing of it takes the run off (the block is dragged again for that).
    s.answer()
    await act(async () => undefined)
    expect(s.timer).not.toHaveBeenCalled()
    expect(useGroupLine.getState().lines.today).toBeUndefined()
  })

  it('T3360: wysłane bez pełnej odpowiedzi – jeden dymek „Nie wiem…”, bez „Nie zapisano…”; `unrun` nie wysłany', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN), { ok: true, why: null }, { partial: true })
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null } })).toBe(false)
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Nie wiem, czy przeniesienie się zapisało – przebieg został w dniu.'])
    expect(s.timer).not.toHaveBeenCalled()
  })

  it('blok, którego start cofnięto w międzyczasie (`notBegun`) – linia bez „przebieg zdjęty z dnia”', async () => {
    const m = model('11:00')
    const s = stub(fileOf(PLAN), { ok: false, why: 'ten blok się nie zaczął', code: 'notBegun' })
    const c = dragChange(m, 'a', { startMin: lm('14:00'), endMin: lm('14:00') }, null, { startMin: lm('14:00'), endMin: lm('14:00') }, true)!
    expect(await moveBegunBlock({ date: TODAY, id: 'a', name: 'Pisanie', save: async (sent) => ({ out: await pushDayBlocks(TODAY, s.files[TODAY] ?? null, (r) => putChange(r, TODAY, m.ctx.plan, c), [], sent) }), lies: { text: null } })).toBe(true)
    expect(useGroupLine.getState().lines.today?.text).toBe('Przeniesiono: Pisanie')
  })

  it('na czym leży przeniesiony – liczone na dniu bez jego przebiegu (`withoutRun`)', () => {
    const m = model('11:00')
    expect(m.state.facts.blocks.get('a')?.startedAt).not.toBeNull()
    expect(withoutRun(m.state, 'a').facts.blocks.has('a')).toBe(false)
    expect(m.state.facts.blocks.has('a')).toBe(true)
  })
})
