/**
 * „Zatwierdź” of the morning plan on the bar (D1109, T6520–T6529): the desktop bar, the icon's panel, the main window's bar and the phone write what the card's own
 * button writes for answers left „bez zmian” – the check-in „jak zwykle”, the days before as recorded, every question of the plan, the approval of the boundary.
 *
 * What is written is counted by the card's own functions (`shared/engine/morningInput.ts`, `morningList.ts`) from the very data the window reads (`MorningData` – the
 * hub), and goes in by the very calls the window uses, in the card's order; the approval last, of the day read again after the answers. Nothing that changes the
 * plan is ever among it (`morningWrite` without picks). „Cofnij” takes back all of it: step by step from the last, an answer changed since stays and is said.
 */
import type { CaseDays, CloseResult, CloseUndone, DataView, DayData, EditEntry, EditOutcome, EventIn, RawRecord, TimerIn, TimerResult, UnclosedDay } from '@shared/api'
import type { Names } from '@shared/blockName'
import { DAY_UNREADABLE, dateOfFile, filesBack, PLAN_CHANGED_TEXT, type FileStep } from '@shared/data/filesBack'
import { recordEdit } from '@shared/data/merge'
import { parsedView } from '@shared/data/parsedView'
import { paths, SETTINGS_FILE } from '@shared/data/paths'
import { followedCaseDays, itemsOfDays } from '@shared/engine/caseDays'
import { scheduledDays } from '@shared/engine/cases'
import { checkinDue, type CheckinWriteResult } from '@shared/engine/checkin'
import { countDay, type DayModel } from '@shared/engine/dayModel'
import type { DurationHistory } from '@shared/engine/durationHistory'
import { energyOrderMemo } from '@shared/engine/energyOrderAsk'
import { approveEvents, boundaryClock, fixesNeedHistory, fixesOpen, morningAhead, morningBase, morningCounted, morningDates, morningDayOf, morningDeadlines, morningFixes, morningHabits, morningInputsOf, morningOffered, NO_ASKED, planInputsOf, previewDay, previewNeed, sideBShown, typeNowOf, type MorningWorld } from '@shared/engine/morningInput'
import { CHECKIN_ROW, fixesLeave, MORNING_MET, morningClosing, morningSavedText, sideBAnswered, writesSideB, type MorningWrite } from '@shared/engine/morningList'
import { CLOSE_UNDO, type CloseOptions } from '@shared/engine/ritual'
import { habitDates, type WeekFix } from '@shared/engine/weekFixes'
import { featureOn } from '@shared/model/features'
import type { ResultCode } from '@shared/engine/timer'
import type { LoggedPools } from '@shared/model/categories'
import type { Answer, CloseHow } from '@shared/model/events'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'

/** What the morning reads and writes through – the hub (`DataHub`), so the windows hear every write and the refusals are in the log. */
export interface MorningData {
  view: () => Promise<DataView>
  day: (date: string) => Promise<DayData>
  dayFiles: (dates: string[]) => Promise<Record<string, RawRecord | null>>
  caseDays: (dates: string[]) => Promise<CaseDays>
  unclosedDays: () => Promise<UnclosedDay[]>
  durationHistory: () => Promise<DurationHistory>
  edit: (entries: EditEntry[]) => Promise<EditOutcome[]>
  events: (drafts: EventIn[]) => Promise<string[]>
  checkin: (day: string, answers: LoggedPools<[Answer, Answer]>) => Promise<CheckinWriteResult>
  undoBarCheckin: (day: string, ids: string[]) => Promise<{ ok: boolean; why: string | null; code?: ResultCode }>
  closeDay: (day: string, how: CloseHow, o?: CloseOptions) => Promise<CloseResult>
  undoClose: (day: string, ids: string[]) => Promise<CloseUndone>
  timer: (click: TimerIn) => Promise<TimerResult>
}

/** What the card holds that the bar cannot know (the window's own, `morningCard`): your answers chosen there, and the days put off by „Pomiń dni”. */
export interface MorningCardState {
  date: string
  /** The rows with an answer chosen on the card, not written yet (`ownRows`): while one of them still asks, „Zatwierdź” waits there, with it. */
  own: string[]
  skipDays: boolean
}

/** The morning as the bar offers it: the day counted, and what „Zatwierdź” writes. */
export interface BarMorning {
  date: string
  model: DayModel
  write: MorningWrite
}

/** What „Cofnij” of one write came to (as `StepBack` of the card): taken back, stays for good, or worth another try. */
type StepBack = 'back' | 'stays' | 'again'
type Said = (why: string) => void

/** A „Zatwierdź” of the bar written (some of it or all) – what its line says and takes back. */
export interface MorningDone {
  date: string
  text: string
  steps: Array<(said: Said) => Promise<StepBack>>
  /** How many steps it had, and how many cannot be taken back any more. */
  of: number
  stays: number
}

/** How long one count holds without a change of the data (ms): the hours of its words move with the clock. */
const HOLD_MS = 60_000
/** The days whose logs the days not closed depend on (`UnclosedDay` – 72 h back). */
const DAYS_BACK = 4
/** The Monday row „Strona B” stands – then the whole week that ended is part of what is counted („Co poprawić”, D1129). */
const weekAsked = (date: string, world: () => Pick<MorningWorld, 'rd'>, dayFile: RawRecord | null): boolean => sideBShown(date, sideBAnswered(dayFile)) && featureOn(world().rd, 'sideB')
const worldOf = (view: DataView): MorningWorld => ({ ...parsedView(view), calibration: view.calibration === true })

type Week = Record<string, DayData | null>

const wordsOf = (e: unknown): string => (e instanceof Error ? e.message : String(e))
const usable = (d: DayData): boolean => !d.unknown && (d.complete || d.away)
const isWritten = (o: EditOutcome): boolean => o.status === 'applied' || o.status === 'waiting'
const lastId = (d: DayData): string => String((d.events.at(-1) as { id?: unknown } | undefined)?.id ?? '')
const dayKey = (d: DayData): unknown => [d.events.length, lastId(d), d.complete, d.unknown, d.away, d.dayFile, d.nextFile]

/** What stops the rest of a click, with its words. */
class Stopped extends Error {}

export class BarMorningPlan {
  private memo: { key: string; at: number; value: BarMorning | null } | null = null
  private unclosed: { key: string; days: UnclosedDay[] } | null = null
  /** „Ułóż pod energię” – its search is long: its own memory (T616). */
  private readonly order = energyOrderMemo()

  constructor(
    private readonly d: MorningData,
    private readonly now: () => number
  ) {}

  /**
   * The morning of today as „Zatwierdź” would write it now; null – nothing to approve, or something of it cannot be read now (then the bar only opens the card).
   * Counted again when the data change and once a minute (`HOLD_MS`); the days not closed – only when their logs or the records change. On Monday the logs of the whole
   * week that ended are among the data (T6888); the history of 90 days, too long to read at every look, is counted with the list – and the week once more at the click.
   */
  async list(skipDays = false): Promise<BarMorning | null> {
    const at = this.now()
    const date = logicalDayOf(at)
    const view = await this.d.view()
    // The settings there but not readable now: never counted with the defaults.
    if (view.status !== 'open' || view.problems.some((p) => p.startsWith(`${SETTINGS_FILE}:`))) return null
    const [data, before, files, older] = await Promise.all([
      this.d.day(date),
      this.d.day(addDays(date, -1)),
      this.d.dayFiles(morningDates(date)),
      Promise.all(Array.from({ length: DAYS_BACK - 1 }, (_, i) => this.d.day(addDays(date, -2 - i))))
    ])
    if (!usable(data)) return null
    const records = [view.rd, view.templates, view.lectures, view.requests, view.routines, view.series, view.seriesDays, view.calibration, view.allDay ?? [], view.unread ?? [], view.gone ?? []]
    const days = JSON.stringify([date, records, [before, ...older].map(dayKey)])
    let parsed: MorningWorld | null = null
    const worldNow = (): MorningWorld => (parsed ??= worldOf(view))
    const week = weekAsked(date, worldNow, data.dayFile) ? await this.week(date, [before, ...older]) : null
    const key = JSON.stringify([days, dayKey(data), files, skipDays, week && Object.values(week).map((d) => d && dayKey(d))])
    if (this.memo?.key === key && at >= this.memo.at && at - this.memo.at < HOLD_MS) return this.memo.value
    const world = worldNow()
    const model = countDay(date, data, planInputsOf(world), at, world.rd.general.modules.energy, world.calibration)
    // Nothing to approve: the days not closed and the rest wait on the card, the bar has no line for them.
    const value = approveEvents(model) ? await this.count(model, usable(before) ? before : null, files, world, days, skipDays, week) : null
    this.memo = { key, at, value }
    return value
  }

  private async count(model: DayModel, before: DayData | null, files: Record<string, RawRecord | null>, world: MorningWorld, days: string, skipDays: boolean, week: Week | null): Promise<BarMorning | null> {
    const { date } = model
    const { rd } = world
    const at = model.ctx.now
    const names: Names = { rd, settings: model.state.settings, routines: world.routines, requests: world.requests }
    // The days not closed: each one's whole ritual counted – only when something of them changed.
    const on = rd.ritualFrom != null && !skipDays
    if (on && this.unclosed?.key !== days) this.unclosed = { key: days, days: (await this.d.unclosedDays()).filter((d) => !d.closed) }
    const today = logicalDayOf(at)
    const dates = scheduledDays(world.requests)
    const items = itemsOfDays(world.requests, today, dates.length ? await followedCaseDays((d) => this.d.caseDays(d), world.requests, dates).catch(() => null) : { files: {}, gone: {}, begun: {} })
    const requestsOn = rd.general.modules.requests
    const deadlines = morningDeadlines(items, requestsOn, model.ctx.plan, today, rd.general.deadlineDays, model.dayFile?.asked ?? NO_ASKED, morningOffered(items, requestsOn))
    const yesterday = before && countDay(addDays(date, -1), before, planInputsOf(world), at, rd.general.modules.energy, world.calibration)
    const unclosed = on ? this.unclosed!.days : []
    const base = morningBase({
      model,
      names,
      requests: world.requests,
      series: world.series,
      // Its line has „Zatwierdź” only after an ordinary night (D1131 – the caller): the words of a short one are the card's.
      checkin: checkinDue(model.ctx.events, model.state, rd.general.modules.energy) ? { shortNight: null } : null,
      unclosed,
      before: yesterday,
      ahead: morningAhead(morningInputsOf(model, files, world), typeNowOf(model)),
      deadlines,
      casesToday: today,
      // The week with the days this very click closes (T6889).
      ...(week ? await this.fixes(date, week, names, world, at, morningClosing(date, unclosed.map(morningDayOf))) : {})
    })
    const preview = previewDay(model, previewNeed(base), world)
    if (!preview) return null
    const { write } = morningCounted({ base, model, preview, order: this.order.of(preview, names) })
    return { date, model, write }
  }

  /** The days of the week that ended before Monday `date`, the ones in `have` not read again; null – one that cannot be read at all now. */
  private async week(date: string, have: readonly DayData[] = []): Promise<Week> {
    const read = async (d: string) => have.find((x) => x.date === d) ?? (await this.d.day(d).catch(() => null))
    return Object.fromEntries(await Promise.all(habitDates(date).map(async (d) => [d, await read(d)] as const)))
  }

  /**
   * „Co poprawić” of Monday's „Strona B” (D1129) – counted as the card counts it, so that „Zatwierdź” here never takes nor closes a list that waits on the card.
   * The week or its history not readable now – null: the row waits, as on the card.
   */
  private async fixes(date: string, week: Week, names: Names, world: MorningWorld, at: number, closing: ReturnType<typeof morningClosing> = {}): Promise<{ fixes: WeekFix[] | null; fixesOpen?: string[] }> {
    try {
      const habits = morningHabits(date, week, world, at, closing)
      const history = fixesNeedHistory(habits, world) ? await this.d.durationHistory().catch(() => null) : null
      return { fixes: morningFixes(date, habits, world, names, history), fixesOpen: fixesOpen(date, habits, world, names, history) }
    } catch {
      return { fixes: null }
    }
  }

  /** … as the folder has the week at the click, after its closes (`weekFixesNow` of the card, T6890); undefined – no such row any more. */
  private async fixesNow(date: string): Promise<WeekFix[] | null | undefined> {
    const now = await this.read(date)
    if (!now) return null
    const { world, data, model } = now
    if (!weekAsked(date, () => world, data.dayFile)) return undefined
    const names: Names = { rd: world.rd, settings: model.state.settings, routines: world.routines, requests: world.requests }
    return (await this.fixes(date, await this.week(date), names, world, model.ctx.now)).fixes
  }

  /**
   * The click: `m` – the morning as the bar showed it. `said` hears why something was not written; `done` – what was, null: nothing. The order and the rules are the
   * card's (`approveMorning`): an answer given meanwhile elsewhere stays and is not counted, a day that cannot be closed now waits on the card, any other failure
   * stops the rest – never an approval without its answers.
   */
  async approve(m: BarMorning, said: Said): Promise<MorningDone | null> {
    const { date, write } = m
    const steps: MorningDone['steps'] = []
    const written = new Set<string>()
    const gone = new Set<string>()
    let approved = false
    let boundary: string | null = null
    try {
      if (write.checkin) {
        const r = await this.d.checkin(date, write.checkin.answers)
        if (r.ok) {
          written.add(CHECKIN_ROW)
          steps.push((s) => this.takeBack(() => this.d.undoBarCheckin(date, r.written), (x) => x.code === 'clickGone', s))
        } else if (r.code === 'done') gone.add(CHECKIN_ROW)
        else throw new Stopped(`Nie zapisano: ${r.why ?? 'check-in nie wszedł'}`)
      }
      for (const c of write.closes) {
        const r = await this.d.closeDay(c.date, c.how, c.options)
        if (r.ok) {
          written.add(c.row)
          if (r.written.length) steps.push((s) => this.takeBack(() => this.d.undoClose(c.date, r.written), (x) => (Object.values(CLOSE_UNDO) as Array<string | null>).includes(x.why), s))
        } else if (r.code === 'closed') gone.add(c.row)
        else said(`Nie zamknięto dnia: ${r.why ?? 'spróbuj w oknie'}`)
      }
      // The week as the closes left it: a fix no one has seen is never closed for the week by this click.
      const leave = writesSideB(write) ? fixesLeave(await this.fixesNow(date)) : null
      if (leave) said(leave.why)
      if (write.files.length) await this.writeFiles(write, date, steps, written, gone, leave?.row ?? null)
      // The approval of the day as it is after the answers (`approveAll` of the card).
      const now = (await this.read(date))?.model ?? m.model
      const events = approveEvents(now)
      if (events) {
        await this.d.events(events)
        approved = true
        boundary = boundaryClock(now, now.state.boundary.proposal!)
        // Opened again already (the card's „Cofnij zatwierdzenie”): nothing of it is left.
        steps.push((s) => this.takeBack(() => this.d.timer({ a: 'undoApproval', day: date }), (x) => x.code === 'clickGone', s, 'back'))
      }
    } catch (e) {
      said(e instanceof Stopped ? e.message : `Nie zapisano: ${wordsOf(e)}`)
    }
    if (!steps.length) return null
    const of = write.rows.filter((r) => !gone.has(r)).length
    return { date, text: morningSavedText({ written: written.size, of, approved, boundary }), steps, of: steps.length, stays: 0 }
  }

  /** The answers in the days' files: today's and those of the days ahead, in one save (each over its file as it is now); `leave` – a row left waiting after all. */
  private async writeFiles(write: MorningWrite, date: string, steps: MorningDone['steps'], written: Set<string>, gone: Set<string>, leave: string | null): Promise<void> {
    const now = await this.d.dayFiles(write.files.map((f) => f.date))
    const sent: Array<FileStep & { rows: string[] }> = []
    const rows: string[] = []
    for (const f of write.files) {
      if (!(f.date in now)) throw new Stopped(DAY_UNREADABLE)
      const before = now[f.date] ?? null
      const made = f.edit(before, leave)
      // A question answered meanwhile elsewhere is written there – none of this click.
      for (const r of f.asks) if (r !== leave && !made.rows.includes(r)) gone.add(r)
      rows.push(...made.rows)
      const entry = made.rows.length ? recordEdit(paths.day(f.date), before, made.raw) : null
      if (entry) sent.push({ rel: paths.day(f.date), entry, made: made.raw, rows: made.rows })
    }
    const out = sent.length ? await this.d.edit(sent.map((f) => f.entry)) : []
    // What went in has its „Cofnij” also when a neighbour did not.
    sent.forEach((f, i) => {
      if (!isWritten(out[i]!)) return
      for (const r of f.rows) written.add(r)
      steps.push((s) => this.fileTaken(f, s))
    })
    if (out.some((o) => !isWritten(o))) throw new Stopped(MORNING_MET)
    for (const r of rows) written.add(r)
  }

  /** The answers of one day's file taken back – while they stand as the click left them (`filesBack`, the card's rule). */
  private async fileTaken(f: FileStep, said: Said): Promise<StepBack> {
    try {
      const date = dateOfFile(f.rel)!
      const now = await this.d.dayFiles([date])
      const back = filesBack([f], date in now ? new Map([[f.rel, now[date] ?? null]]) : null)
      if (back === 'unreadable') return (said(DAY_UNREADABLE), 'again')
      if (back === 'changed') return (said(PLAN_CHANGED_TEXT), 'stays')
      if ((await this.d.edit(back)).every(isWritten)) return 'back'
      return (said(MORNING_MET), 'stays')
    } catch (e) {
      return (said(`Nie cofnięto: ${wordsOf(e)}`), 'again')
    }
  }

  /** One undo of the main process; `final` – whether its refusal is for good, `gone` – what it then comes to (`back` – it is taken back already, not said). */
  private async takeBack<R extends { ok: boolean; why: string | null }>(what: () => Promise<R>, final: (r: R) => boolean, said: Said, gone: StepBack = 'stays'): Promise<StepBack> {
    try {
      const r = await what()
      if (r.ok || (final(r) && gone === 'back')) return 'back'
      said(`Nie cofnięto: ${r.why ?? 'spróbuj za chwilę'}`)
      return final(r) ? gone : 'again'
    } catch (e) {
      said(`Nie cofnięto: ${wordsOf(e)}`)
      return 'again'
    }
  }

  /**
   * „Cofnij” of `done`: its steps from the last to the first. 'left' – one could not be taken back now: it and the ones before it wait for another try (`done` holds
   * them); 'part' – some of it stays for good; 'all' – as before the click.
   */
  async undo(done: MorningDone, said: Said): Promise<'all' | 'part' | 'none' | 'left'> {
    while (done.steps.length) {
      const r = await done.steps.at(-1)!(said)
      if (r === 'again') return 'left'
      if (r === 'stays') done.stays++
      done.steps.pop()
    }
    return done.stays === 0 ? 'all' : done.stays === done.of ? 'none' : 'part'
  }

  /** Today read and counted at this moment, with the records; null – not readable now. */
  private async read(date: string): Promise<{ world: MorningWorld; data: DayData; model: DayModel } | null> {
    try {
      const [view, data] = await Promise.all([this.d.view(), this.d.day(date)])
      if (!usable(data)) return null
      const world = worldOf(view)
      return { world, data, model: countDay(date, data, planInputsOf(world), this.now(), world.rd.general.modules.energy, world.calibration) }
    } catch {
      return null
    }
  }
}
