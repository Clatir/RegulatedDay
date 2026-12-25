/**
 * The log of a day (spec „Pliki na OneDrive”, log/RRRR/RRRR-MM-DD/<komputer>.jsonl): every computer appends its own
 * events, the logs of all computers join as a sum of events by id. Every event has two clocks – the computer's clock
 * corrected by the monotonic clock (`t`, used for lengths) and the logical clock (`l`, used only for order); the full
 * order is the logical clock, the computer's id and the event's number. Every event says what it concerns (timer, energy,
 * game): an older version skips unknown events of other computers and stays able to write its own log.
 *
 * Facts you and the main process set (the start and end of a block, the approved boundary) live only here, never in the
 * day's file. Instants are ms UTC.
 */
import { isIsoDate } from '../time/zone'
import { isPoolCost } from './blockCosts'
import { POOLS, type Costs, type LoggedPools, type Pool } from './categories'
import { MAX_BLOCK_MIN, ownCostsFrom, type PlanBlock } from './plan'
import { MAX_STEPS, ROUTINE_VERSIONS, type RoutineVersion } from './routines'
import { HOURLY_SETTINGS, settingsFrom, settingsLackBody, type DayTypeId, type RulesSettings } from './settings'

export type Domain = 'timer' | 'energy' | 'game' | 'meta'

/**
 * The rules version of this build (spec „wersja reguł”): a newer one wins segments and automatic actions, and only a
 * leader with the newest one seen freezes. 2 – the game counts from its first day (T509): a version before it would
 * freeze the game's days as „before the game” for good. 3 – after an approval undone the minutes count by the proposal
 * (A1-15): an older version would write them all „in the boundary”. 4 – the end of work and time to explain of G1
 * (1.0.1): an older version would confirm an end by a click before later work, keep time to explain begun after a block
 * and leave a paused block after the close. 5 – the automatic actions of G2 (1.0.2): an older version would pause a block
 * the close ended before a fixed block's start (its end moved to the pause) and never end a block through 04:00 closed
 * after it (its close is in the next day's log). 6 – the classes of a „zjazd” (1.1.0, D357, D359): a remote class on a
 * day of „zjazd” and a class imported from the PDF move the maximum and are never an extension – an older version would
 * write their minutes after the boundary as an extension and freeze the day so; it gives way to this one as the leader.
 * 7 – a running block shortened by its end dragged on the axis (D365, `block.shorten`): an older version skips the event
 * and would keep the old planned end – its „Dalej?”, automatic ends and the windows of a later „Przedłuż”. 8 – series
 * (D381, T716): the leader's `day.create` takes the occurrences and the room they make among the template's blocks – an
 * older version would make the day without them; it gives way to this one as the leader. 9 – no marks of a block (D467):
 * the evening block once marked as the second shift is work of its category – an older version would keep its minutes
 * out of the extension and the end of work (and wait for „Zacznij” at a weekly analysis) and freeze the day so; it gives
 * way to this one as the leader. 10 – blocks away from the computer begin by themselves at their hour (D475, rule
 * `awayStart`) and a start swaps with the running block (D478, `block.pause.place`): an older version would write no such
 * start and put the swapped block back at its own place in the forecast; it gives way to this one as the leader. 10 in
 * 1.23-A too – parallel blocks (D476, T1162): a group takes its time once in the forecast – an older version would count its
 * blocks one after another (the computed end of work, the hard end, the freeze). 11 – the two together and the timer of a
 * parallel group (D476, D493, `block.start.group`): an older version would charge the blocks behind and leave the
 * foreground empty when the block in front ends; it gives way to this one as the leader. 12 – the block of a group that
 * takes the front is written there (`groupFront`, T1259): an older version would leave it behind in the log (no cost, no
 * work in front for requests and the forecast); it gives way to this one as the leader. 13 – the cost of a begun block changed
 * from a minute on (D501, `block.cost`): an older version skips the event and counts the block by its start's costs to its end
 * – the descents it would register (`energy.reserve`) and the reward of the frozen day; it gives way to this one as the leader
 * (and, the event being the timer's, installs the new version without the 24 h – `unknownTimerEvents`). 14 – the cost of a routine
 * (D512, `Routine.costs`, `planned.routineCosts`): a block of a routine with a cost of its own costs that before its variant's and
 * category's – an older version counts it without it (the descents it would register, the reward of the frozen day); it gives way to
 * this one as the leader. 14 too (the same release, T1430) – the routine's cost changed while its block runs reaches the block from that
 * minute on (`routine.cost`, the timer's: an older version installs the new one without the 24 h). 15 – sessions in the templates
 * (D511, D515, `model/sessionMigration.ts`, T1419): the leader moves the layer of sessions into the templates once and makes the days
 * with them (an hour earlier in the weeks of the shift, shortened by an early close, asked about on a weekday „pytaj”, none on a
 * weekday „nie”) – an older version reads the entries as fixed blocks of their category at their Polish hour on every day of their
 * template, „nie” too (no shift, no early close, no question, never twice: the layer is empty from the move, T1403); it gives way to
 * this one as the leader and freezes no day. 16 – the fourth pool, the body (D520–D523, T1524): an older version counts three pools – it
 * registers no descent of the body (`energy.reserve`) and freezes the day's reward „Reakcja na rezerwę” without it; it gives way to this
 * one as the leader. What it does not read stays as written: the body's answers of a check-in, the body in `before`, in costs of the files and
 * the logs; a relative assessment or a descent of the body (`pool: 'body'`) is a broken line to it – skipped and listed, the line stays in
 * its writer's log. A cost it changes is written with three pools: an own cost of a block (`block.cost`, the day's file) takes the body back
 * from the cost before it (T1534; a file – the starting body, T1520), a routine's cost loses its body to the starting routines' (T1520); a
 * day or a change of the day's settings it writes – the body of your dated settings (T1532). 17 – blocks away from the computer in one
 * chain (D553–D556, T1962–T1969): with the setting on, an end by the plan (`awayChain`) and the next block's start at once – an older
 * version knows neither (it would end such a block at its limit, undo a start 2 min after a chain end, read the setting as off): it
 * gives way to this one as the leader. 18 – two changes of one release, each enough alone: (a) „Trafne szacowanie” by the day's
 * setting „Tolerancja trafności” (UX13, A1) – an older version judges every block by 15 % and would freeze the reward of a day with
 * another tolerance so; (b) a signal or a relative assessment taken back (`undo`) is no anchor of the energy – UX12 (`liveEnergyEvent`), the same release.
 * An older version gives way to this one as the leader, and the days it froze in the lookback are
 * graded again. 19 – a cost an hour of −100…100 (D568, T2440; was −5…5), the costs running together summed within the same range: an
 * older version reads a cost past ±5 as none – a category's, variant's or routine's in the settings as the default's (`costsFrom`), a block's
 * own in a day's file as its category's (`poolCostsFrom`), a block's start as by its plan (`planned.costs`); `block.cost`, `routine.cost`,
 * `energy.cost` with one – a broken line to it, skipped and listed (the line stays in its writer's log). It would count other energy (other
 * descents, the reward „Reakcja na rezerwę”): it gives way to this one as the leader. 20 – the buffers of decompression (D386, D403, N7,
 * T2450–T2458): with the setting on, the day's plan has a block „Dekompresja” after a block long and costly enough, the leader begins it
 * by itself at that block's end (`decompress`) and ends it after its length; its minutes count to no minimum of regeneration nor reward
 * (`planned.decompress`). An older version knows none of it (it would count such a begun block as a regeneration toward the minimum,
 * end it at the return to a computer and never begin it): it gives way to this one as the leader. 21 – blocks at the computer in one
 * chain (D570, D620, T2860): with the setting on, a block at the computer ends at its planned end while you are active (`deskChain`) and the
 * next one begins at once – an older version knows neither (it would ask „Dalej?”, end such a block by the idle threshold or two questions
 * and read the setting as off): it gives way to this one as the leader. 21 also –
 * N4 (the same release 1.38): „Gorszy dzień” (D570, D587, D588, T2530–T2548) – the day's file marks it (`worseDay`), and in each of its
 * periods (from an acceptance to its „Cofnij”) the proposal of the boundary is earlier by its minutes, never before the click
 * (`worseBoundary`). An older version knows no mark: it would approve the boundary by itself at the start of the first work block, and judge
 * the minutes of the period by the proposal of before – it gives way to this one as the leader. 22 – the own cost of a template's block from a
 * date inside its version (D640, T2978, `costsFrom`, `templateCostsOn`): a day before the date gets the cost before it in its snapshot
 * (`day.create`) – an older version reads the field as unknown and would write such a day's snapshot (today, before a date chosen in
 * „Tydzień”) with the new cost: it gives way to this one as the leader. The length of a template's block from a date (D649, T3024, `durationFrom`, `templateDurationOn`) – the same
 * release (1.38.1): 1.38.0 knows neither field, 22 is enough for both. 23 – the whole cost of the background and the blocks in the background in
 * the energy, „Nie licz do energii” (D647–D654): every block in the background at its whole cost (D650, D651), the flexible ones not begun counted at their plan's place (D647,
 * D652), a block not begun with „Nie licz do energii” in no energy (D648) – an older version counts the energy of the day otherwise: it gives
 * way to this one as the leader. 1.38.2 (D656, D657 – the mark „zmieniony”, „Przywróć z szablonu”, „Zapisz koszty na stałe w źródłach”) – no new version:
 * a mark of the window and writes of the records an older version already reads (a block's own cost, `costsFrom`, the dated settings, a routine's cost).
 * 24 – D655: a block „Nie licz do energii” taken as done by its plan („odbył się” – `how: 'plan'`) stays out of the energy, a block „nie licz”
 * not begun – its minutes neutral also in the facts (the energy of every day, its game and grade too), and the evidence of costs takes no facts by
 * the plan – an older version counts all of it otherwise: it gives way to this one as the leader. 25 – D667: a regeneration at the computer
 * in front ends by itself at its planned end, done (`regenPlan`), without „Dalej?” – an older version knows no such rule (it would ask
 * „Dalej?” and end the block by the idle threshold or two questions, the regeneration running on meanwhile): it gives way to this one as the
 * leader; the end it reads as a known `block.end`. Off in 1.39.0 (D693) – 25 stayed (T3251). 26 – the whole cost of a block (D695, D696,
 * `WHOLE_COST_FROM`): a block's cost in every pool is the cost of the whole block (1 = 1 point), spent evenly over its minutes, whatever its
 * length; time without a block costs nothing, no one-off cost of a switch or a request's contact, no cut of the sum of costs running together. An
 * older version counts a cost an hour (1 = 3 points an hour) – other energy, other descents and rewards: it gives way to this one as the leader.
 * The minutes before the day's first event of 26 (a day gone by – all of it) and a block begun by a start of an older version count as then.
 * 26 also – R1, the same release (D699, D705, T3295): a regeneration's end by itself is written by the computer at which you are, and a
 * regeneration at the computer never chains to the next block at it – an older leader (25) would chain it: it gives way to this one already.
 * 27 – „Sztywna oś” (D708, D701): a fixed start sends the flexible block in front behind (`block.fg`, rule `fixedStart`) instead of pausing it,
 * and it ends by itself at its planned end (`fixedBeside`) – one already past its planned end then pauses, as before (D350, T3346); the forecast keeps every block of its own hour at it (the boundary, the hard end,
 * the energy from it) – an older version would pause the block and lay the day by its chain: it gives way to this one as the leader.
 * 28 – „Zakończ o…” (D700, D706): an end of a running block at an hour of the past (`block.end` with the rule `endAt`) cuts the block's runs at that
 * minute (a resume or a move to the background after it is gone) – an older version reads it as an end of now and would keep the block running in
 * those stretches (other minutes of the day, other energy, its freeze); it gives way to this one as the leader. The run of a moved block taken off the
 * day (D706, `undo` with the reason `unrun`) is a plain undo every version folds.
 * 29 – a block beside a running parallel group with a start of its own (D963, D970) begins by itself at its hour, behind (`block.start`, rule
 * `besideStart`) – an older version never begins it (and has no offset: it would begin it with the group): it gives way to this one as the leader.
 * 30 – „Zaczyna się sam” / „Kończy się sam” (D1041, D1043–D1046, T5990–T5999; one switch „Zaczyna i kończy się sam” since D1083): a flexible block set so
 * starts by itself at its hour (`autoStart`; beside the block in front, behind) and ends by itself at its planned end (`autoEnd`), a fixed block set not to start waits for „Zacznij”, one set not to end asks
 * „Dalej?”; your „Cofnij” of an end by the plan (`undo` of 30 or later, `SELF_RULES_FROM`) makes the block ask „Dalej?” and end after two asks – an older
 * version knows none of it (it would run such a block on to midnight): it gives way to this one as the leader.
 *   The same release – „Zaparkuj” as a parking lot (D1040, T5940): the end of a begun block by „Zaparkuj” (`block.end` with the rule `park`)
 *   puts the block on the list „Zaparkowane” (`BlockFact.parkedBegun`) – „Zacznij” goes on with the same block (`block.restart`), at 04:00 its rest
 *   goes to the next day's list (`engine/parked.ts`); an older version reads it as the end it was (D714).
 * 31 – a check-in taken back (D1069, T6104: „Check-in: jak zwykle · Cofnij” of the bar, an `undo` of `energy.checkin`) is no anchor of the energy
 * (`liveEnergyEvent`): the energy is „nieznana” again until another check-in, the reward „Reakcja na rezerwę” waits for one – an older version counts
 * it as written (other energy, other descents and rewards): it gives way to this one as the leader.
 * 32 – the check-in accepted by itself (D1111, T6535: `energy.checkinAuto`, written by the leader at the start of the day's first block of work, only with the
 * setting „Check-in „jak zwykle” przyjmuje się sam” on) anchors the energy until a check-in of yours – an older version keeps it as an unknown event (the energy
 * „nieznana”, „Jak się czujesz?” still asked) and never writes one: it gives way to this one as the leader. A log without it counts as before.
 * 33 – „Na stałe w szablonie” of the hour, of a new block and of one called off (D1119, T6625): a template's version holds a block's hour from a date
 * (`placeFrom`) and the date it comes in or goes out (`since`, `until`) – an older version reads none of it and would make a day (`day.create`) with the
 * block called off, or at the hour of other days: it gives way to this one as the leader.
 *   The same release – a block put in after the fact (D1114, `block.start` `past`) was what its entry in the plan says now (T6667, `addedAsPlanned`): an older
 *   version counts what its start wrote once – the subcategory, the cost and the length it had when it was put in.
 */
export const RULES_VERSION = 33

/**
 * D1040 (T5940): the rules since which an end of a begun block by „Zaparkuj” (`block.end` rule `park`) parks it – on the list „Zaparkowane”, its rest
 * waiting – instead of ending it for good (D714 „bez wznowienia”). An end of an older version stays the end it was (its ritual row „Zostaw”).
 */
export const PARK_LIST_FROM = 30

/**
 * D695, D696: the rules of the whole cost of a block. A day counts its energy by them from the minute of its first event written by them (by the
 * clock of its writing, `t`; none – from now: a day to come all of it, a day gone by none), a block begun by a start of an older version (`v`
 * below) by the cost an hour to its end, as then – so the days gone by keep their energy, their grade and their evidence of the calibration.
 */
export const WHOLE_COST_FROM = 26

/**
 * A real event of the rules of the whole cost (`v` ≥ `WHOLE_COST_FROM`) written while its day lasted (`t` before `until` – the day's end, 04:00 of
 * the next) – never one a count makes up (`simEvents`, a change of the day's type: a computer `~…`), nor one written to a day gone by (the ritual
 * the next morning, „Potwierdź minione”, `observe.*` after it: D695 – a day gone by counts as it did). A day with one counts every block as the
 * cost of the whole block (D695: the numbers as written, at once); a day without – by the rules of then (T3340).
 */
export const writtenWhole = (e: Pick<EventBase, 'v' | 'c' | 't'>, until: number): boolean => e.v >= WHOLE_COST_FROM && !e.c.startsWith('~') && e.t < until

/**
 * The day counts by the rules of the whole cost (T3340, D695): one of its real events of them written while it lasted (`writtenWhole`), or no real
 * event of an older version at all (a day to come, one of this version, only made-up or `v` 0 events). `until` – the day's end.
 */
export function wholeRulesDay(events: readonly Pick<EventBase, 'v' | 'c' | 't'>[], until: number): boolean {
  let older = false
  for (const e of events) {
    if (e.c.startsWith('~')) continue
    if (writtenWhole(e, until)) return true
    if (e.v > 0 && e.v < WHOLE_COST_FROM) older = true
  }
  return !older
}

/**
 * D654: a day frozen by rules before these is never graded again by newer ones (T509 – the energy, the game and the grade of a day closed
 * before 1.38.1 stay as they were); one frozen by these or later and before `RULES_VERSION` – graded again as before. A change of yours on a
 * frozen day (D550, `regrade`) grades it by the rules in force.
 */
export const REGRADE_FROM_RULES = 22

/** The rules since which a block's start writes the cost of its routine (D512, `planned.routineCosts`): an earlier start had none. */
export const ROUTINE_COSTS_FROM = 14

/**
 * T5311 (1.55): the rules since which a start naming as its group a head begun alone (not ended) makes that head the group's (`foldFacts`) – a start of
 * an older version leaves the head as it was.
 */
export const GROUP_HEAD_FROM = 29

/** What a block's start wrote of its plan (`block.start.planned`). */
export interface StartPlanned {
  categoryId: string
  variantId: string | null
  durationMin: number
  fixed: boolean
  costs?: Costs | null
  /**
   * The cost of the block's routine at the start (D512, `BlockInfo.routineCosts`; null – none). No field: a start of an older version
   * (`v` < `ROUTINE_COSTS_FROM`, which knew no routine's cost) – read as null, the past stays as counted; one of this version – the
   * routine's file could not be read then (T1372): the routine's cost as known now.
   */
  routineCosts?: Costs | null
  bgCostPct?: number | null
  name?: string | null
  task?: string | null
  routine?: string | null
  requests?: string[]
  /** A buffer of decompression (D386, T2452): its minutes count to no minimum of regeneration nor reward – also once out of the plan. */
  decompress?: true
  /** D655: „Nie licz do energii” in force when „odbył się” began it – its runs by the plan stay out of the energy also once out of the plan. */
  noEnergy?: true
  /**
   * D1083 (T6001, T6250): the block's own „Zaczyna i kończy się sam” at its start (none – its subcategory's) – one taken out of the plan after it
   * still ends as it did. Written with its mirror `autoEnd` (`selfRunJson`, T6251), read by `selfRunFrom` (a start of 1.64–1.68 with two fields too).
   * An older version ignores them (such a block ends as its subcategory says).
   */
  autoStart?: boolean
  /**
   * T6006 (review r1 #9): its end by itself in force at the start (`BlockInfo.autoEnd`), and „Zaczyna i kończy się sam: nie” set then (`selfEndOff`) –
   * an end by the plan switched on later is never before the pass that sees it (the time past the planned end stays). None – a start of an older version.
   */
  selfEnd?: boolean
  selfEndOff?: true
}

/**
 * What a block's start wrote of its plan as the log holds it: a start before the body (D520, ≤ 1.26) wrote three pools of its costs –
 * `foldFacts` reads them with the body of their subcategory's starting cost (T1520) into `StartPlanned`.
 */
export type LoggedStartPlanned = Omit<StartPlanned, 'costs' | 'routineCosts'> & { costs?: LoggedPools<number> | null; routineCosts?: LoggedPools<number> | null }

export interface EventBase {
  /** Unique: `<computer>-<n>` for your actions, derived from the data for automatic ones (both computers write the same). */
  id: string
  /** The computer that wrote it. */
  c: string
  /** The computer's own number of the event (grows by one, never reused). */
  n: number
  /** The computer's clock, corrected by the monotonic clock while the app runs. */
  t: number
  /** The logical clock: max(own clock, last event seen + 1 ms). Only for order. */
  l: number
  /** The rules version it was written by. */
  v: number
  /** The logical day it concerns (a fix made in the morning goes to yesterday's log). */
  day: string
  dom: Domain
  /** An automatic action (spec „Działania automatyczne”): the rule that did it – listed with „Cofnij”. */
  autoRule?: string
}

/** What a day was created with (spec „Dzień tworzy jedna deterministyczna funkcja”). */
export interface DaySnapshot {
  dayType: DayTypeId
  settings: RulesSettings
  templateId: string | null
  templateFrom: string | null
  /** The day's own budget and maximum when its template overrides its type's. */
  budgetMin: number
  maxMin: number
  /** The maximum is the template's own – a change „od dziś” keeps it (absent in snapshots written before 0.16.0). */
  maxFromTemplate?: boolean
  wakeMin: number
  /** The wake time from the template and type (without the day's own wake): what blocks before the first fixed one follow. */
  templateWakeMin: number
  blocks: PlanBlock[]
  /** The rd.json changes laid on (their ids): a later-arriving older change re-issues the snapshot. */
  changes: string[]
  /**
   * Written by a version before the cost of the whole block (`v` < `WHOLE_COST_FROM`): its costs are an hour – a block of the whole cost reads the
   * starting ones as wholes of now (`wholeOfHourly`, D697 p. 3). Never written – set where the snapshot is read (`daySnapshotOf`).
   */
  hourly?: true
  /** Holidays of the day by market, as the calendar of this build knew them. */
  holidays: Array<{ market: string; closed: boolean; earlyCloseAt: number | null; names: string[] }>
  /**
   * The series whose occurrences the snapshot holds (D381, their roots). Absent in a snapshot made by a version without
   * series: the day's occurrences are laid over it by the series in force (`snapshotOf`).
   */
  series?: string[]
}

/** A part of the minutes of work, classified once by the computer leading in that minute (spec „odcinki klasyfikacji”). */
export type MinuteClass = 'in' | 'after' | 'max' | 'empty'

export type TimerEvent =
  | (EventBase & { k: 'day.create'; snapshot: DaySnapshot })
  /** The snapshot issued again (an older rd.json arrived after the creation, before any minute was classified). */
  | (EventBase & { k: 'day.reissue'; snapshot: DaySnapshot })
  /**
   * A second snapshot of the day from `at` on: settings changed „od dziś”, or the day's type changed (spec „Zmiana typu w
   * trakcie dnia”). A change of type may fix the day's maximum from then on (`max`, an instant: the new type's maximum,
   * moved by the running and kept blocks within the old one) and the minimum of regeneration it asks (`minRegen`, counted
   * once at the switch to a regeneration day).
   */
  | (EventBase & { k: 'day.snapshot'; at: number; dayType: DayTypeId; settings: RulesSettings; reason: 'today' | 'type' | 'reissue'; max?: number | null; minRegen?: number | null })
  | (EventBase & {
      k: 'block.start'
      block: string
      at: number
      bg: boolean
      /**
       * What the plan said at the start – a later edit of the plan never changes it (spec); costs since E2. `name`, `task`,
       * `routine`, `requests` – what named it then (D431, 1.19.0; null – none): a block taken out of the plan after it began
       * keeps its name. Absent – a start by an older version, or of a block outside the plan: named by the snapshot (`namedById`).
       */
      planned: LoggedStartPlanned
      /** Minutes after the boundary confirmed in advance up to this instant (two clicks, „Dodaj bez wymiany”). */
      confirmUntil: number | null
      /** 'plan' – it happened at its planned time, said afterwards (the ritual): its times are no measure. */
      how: 'click' | 'auto' | 'start' | 'plan'
      /**
       * A block of a parallel group begun with it (D476, D493): the id of the group's first block. Its background run is
       * the group's – it costs no energy, and the foreground falls to it when the block in front ends (T1190).
       */
      group?: string
      /** D1114: a block put into the plan after its hours had passed – with `how: 'plan'`: its plan is what happened. */
      past?: true
    })
  /** T6667: what the entry of a block put in after the fact (`past`) said last, as it left the plan and its run stayed (`DataFolder.keepAdded`) – no start: alone it begins nothing, an older version skips it. */
  | (EventBase & { k: 'block.told'; block: string; at: number; bg: boolean; planned: LoggedStartPlanned })
  /**
   * The cost of a begun block changed in the window of its tile (D501) or by the bar's „Koszt bloku” (D585): from the minute of `at` the
   * block's cost is `costs` (null – its variant's or category's again) instead of what its start wrote (`block.start.planned`) – the cost of
   * the whole block (D696 p. 2, `WHOLE_COST_FROM`): what it has not spent yet spreads over the rest of it, and what it spent beyond the new
   * cost comes back at that minute; a block begun by an older version – its cost an hour from that minute on, as then. The minutes before
   * stay as they were counted, and only a change after the block's start (in the log's order) counts – the last of a minute wins
   * (`costChange.ts`). Passive for the day engine (`PASSIVE`). The timer's domain on purpose (T1300): an older version keeps it as
   * an unknown event of the timer, counts the block by its start and installs the new version without the 24 h.
   */
  | (EventBase & { k: 'block.cost'; block: string; at: number; costs: LoggedPools<number> | null })
  /**
   * The cost of a routine changed (D514 with D512, T1430): the main process writes one whenever this computer writes the routine's record
   * (`routines/<id>.json`) with another cost – a save of „Rutyny” or ✎, an answer to a question of a conflict, „Przywróć” of an older
   * version, a conflict copy joined –, never the window. From the minute of `at` every begun block of the day whose start's routine is
   * `routine` and whose start's category is of the kind „rutyna” (the plan's for a start without them) counts `costs` (null – none: its
   * variant's or category's) as its routine's cost; `was` – the routine's cost before (a start that wrote none counts it up to the first
   * change, T1432). Its routine's, not its own: an own cost stays and „Jak rutyna” (`block.cost` null) goes back to it. By time, not by
   * the block's start: a block begun after it by a start that wrote the old cost (a computer the new file had not reached) counts it from
   * its start (T1431); the last of a minute wins. Passive for the day engine (`PASSIVE`); the timer's domain on purpose (T1300): an older
   * version keeps it as an unknown event of the timer and installs the new version without the 24 h.
   */
  | (EventBase & { k: 'routine.cost'; routine: string; at: number; costs: LoggedPools<number> | null; was: LoggedPools<number> | null })
  /**
   * The tree of categories changed in the window (D510, T1313): a group added, renamed, removed, a subcategory moved, a variant changed.
   * Nothing reads it – passive (`PASSIVE`); the timer's domain on purpose, as `block.cost` (T1300): an older version, which knows no tree,
   * keeps it as an unknown event of the timer and installs the new version without the 24 h (`unknownTimerEvents`).
   */
  | (EventBase & { k: 'tree.change'; at: number })
  /** `place` (ms, D478): where the paused block stands – the place of the block whose start swapped with it. */
  | (EventBase & { k: 'block.pause'; block: string; at: number; place?: number })
  | (EventBase & { k: 'block.resume'; block: string; at: number; confirmUntil: number | null })
  /**
   * `fin` (1.22, D484, T1121): the end says the block was done explicitly – „Skończyłem”, „Dalej”, „Koniec pracy”, its last step, a
   * fixed block at its planned end, a commute „według planu”; false or none on an end of an absence, the close of the app,
   * idleness. An end written without it (an older version) is told by `done` and its rule (`facts.ts`).
   */
  | (EventBase & { k: 'block.end'; block: string; at: number; done: boolean | null; rule: string | null; fin?: boolean })
  | (EventBase & { k: 'block.extend'; block: string; at: number; minutes: number })
  /** The end of a running block dragged earlier on the axis (D365): its planned end `minutes` sooner – „Przedłuż” the other way. */
  | (EventBase & { k: 'block.shorten'; block: string; at: number; minutes: number })
  | (EventBase & { k: 'block.confirm'; block: string; at: number })
  | (EventBase & { k: 'block.park'; block: string; at: number; rule: string })
  | (EventBase & { k: 'block.cancel'; block: string; at: number; rule: string })
  /**
   * „Dodaj bez wymiany” (spec „Wymiana”): the block's minutes after the boundary are confirmed in advance – when they
   * come nothing asks again, and the block starts with the first click.
   */
  | (EventBase & { k: 'block.addConfirm'; block: string; at: number })
  | (EventBase & { k: 'block.fg'; block: string; at: number; bg: boolean })
  /** `plan` – the blocks of the plan then (the game: a block that gives way in an exchange was planned before the approval). */
  | (EventBase & { k: 'boundary.approve'; at: number; boundary: number; auto: boolean; plan?: string[] })
  | (EventBase & { k: 'boundary.undo'; at: number })
  | (EventBase & { k: 'boundary.exception'; at: number; minutes: number; reason: string })
  | (EventBase & { k: 'work.end'; at: number; end: number })
  | (EventBase & {
      k: 'request.start'
      request: string
      at: number
      mode: 'now' | 'urgent' | 'queue' | 'evening' | 'after'
      person: string | null
      estimateMin: number | null
      /** The hard end in force at its start (spec: it decides whether a request is justified, written in the log). */
      hardEndAt: number | null
      /** The block it interrupted (paused, or a fixed one sent to the background) – resumed at its end (spec „Przerwania”). */
      interrupts?: string | null
      /** Written in after the fact: the flexible blocks it splits – their runs lose its minutes (spec „Prośba”). */
      splits?: string[]
    })
  | (EventBase & { k: 'request.end'; request: string; at: number })
  | (EventBase & { k: 'disconnect.start'; at: number })
  | (EventBase & { k: 'disconnect.end'; at: number })
  | (EventBase & { k: 'bedtime.recalc'; at: number; base: number })
  | (EventBase & { k: 'minutes'; from: number; to: number; cls: MinuteClass; upfront: boolean; know: Record<string, number> })
  | (EventBase & { k: 'hardend.pass'; at: number; basis: string; /** The missing part of the minimum was 0 at the pass: no message (absent in older logs – counted again then). */ quiet?: boolean })
  /**
   * T6074: a settled leader's pass (a computer or the phone) saw `block` running past `due` (ms – when its end by the plan would be written) with that
   * end off, as at its start (`kind` – its end by itself, `BlockInfo.autoEnd`, or „nie” of „Zaczyna i kończy się sam” for a rule of its kind); `at` – how far the pass saw (`min(gate, now)`). One per block,
   * kind and `due` (a derived id); what makes an end switched on later „late” (`selfEndSeenMarks`).
   */
  | (EventBase & { k: 'selfend.seen'; block: string; at: number; kind: 'autoEnd' | 'off'; due: number })
  /** „Cofnij” (spec „korekta”): the event `target` (an automatic action) is folded as if never written. */
  | (EventBase & { k: 'undo'; at: number; target: string; reason?: string })
  /**
   * A question or a message seen (spec „Zobaczenie zapisuje w logu dnia komputer, na którym je widać”): in the open
   * icon's panel, the main window in the foreground with presence, a clicked notification, a click of the desktop bar.
   */
  | (EventBase & { k: 'question.seen'; at: number; question: string; how: 'panel' | 'main' | 'notification' | 'bar' })
  /** An answer that is no action of the timer („Przerwa” of „Koniec pracy?”, an absence …), with a value when it has one. */
  | (EventBase & { k: 'question.answer'; at: number; question: string; answer: string; value?: number | null })
  /**
   * Time freed in today's plan by the window (D368, D375): a block not begun removed (`how: 'remove'`, with the blocks
   * anchored to it), or shortened by its bottom edge or the field „Długość” (`'shorten'`) – `place` the instant on the
   * axis from which the next block is looked for, `minutes` freed, `end` – a shortened block's planned end after it (ms).
   * Only the bar's question „Luka N min” reads it – the same on every computer and after a restart, while the freeing
   * lasts; an older version skips it.
   */
  | (EventBase & { k: 'plan.freed'; at: number; block: string; how: 'remove' | 'shorten'; place: number; minutes: number; end?: number | null })
  /**
   * „Zacznij jeszcze raz” (D207): another stretch of a session that ended before its planned end; D1040 (T5941) – a begun block parked („Zaparkuj”,
   * `PARK_LIST_FROM`) taken from the list „Zaparkowane”: it goes on as the same block (its runs, minutes and cost one block). `confirmUntil` (T5941) –
   * minutes after the boundary confirmed in advance up to this instant, as a resume's; an older version skips the field.
   */
  | (EventBase & { k: 'block.restart'; block: string; at: number; confirmUntil?: number | null })
  /** „Mniej pytań” (spec „Cisza”): a state of the day on every computer, until „Jest lepiej” (or 04:00). */
  | (EventBase & { k: 'fewer.start'; at: number })
  | (EventBase & { k: 'fewer.end'; at: number })
  /** „Wypite” (spec „Woda”). */
  | (EventBase & { k: 'water.drink'; at: number })
  /** A Windows notification shown by the leader (spec: its stable id in the day's log – shown once, also after a restart). */
  | (EventBase & { k: 'notice.shown'; at: number; notice: string })
  /**
   * The day closed up to `at` (spec „Rytuał zamknięcia”): the evening ritual, or in the morning „Jak zapisano”, „Wolne”,
   * „Nie pamiętam”. Rows left untouched are taken as written; what comes after `at` is taken as written too. `felt` (1.53.0, T5160): closed by the
   * ritual with the energy module on – „Jak minął dzień?” without your answer counts the default „jak zwykle” (`dayAnswer`); a field 1.52 does not
   * check.
   */
  | (EventBase & { k: 'ritual.close'; at: number; how: CloseHow; felt?: true })
  /** „Korekta” of a block's real times (spec „Poprawka czasu w rytuale albo w edycji to zdarzenie „korekta””). */
  | (EventBase & { k: 'block.fix'; block: string; at: number; start: number | null; end: number | null })
  /** A block marked done or not done after its end (the ritual). */
  | (EventBase & { k: 'block.mark'; block: string; at: number; done: boolean })
  /** The person of a request named later (the ritual's „osoba: ?”). */
  | (EventBase & { k: 'request.person'; request: string; at: number; person: string })
  /** A stretch that was no rest (spec „W rytuale możesz oznaczyć odcinek, który odpoczynkiem nie był”): [from, to). */
  | (EventBase & { k: 'rest.not'; at: number; from: number; to: number })
  /** The felt cost of a category of the day, in the ritual (D319, optional): against its cost in the settings. */
  | (EventBase & { k: 'cost.felt'; at: number; category: string; feel: FeltCost })
  /**
   * The felt cost of blocks of the day (D908, D910, D911; T5000): blocks or requests by id (the ritual's bulk rating gives several), against
   * their costs in the settings; null – no rating of its own (taken off). `src` – where it was given (the bar shows „z paska HH:MM”).
   */
  | (EventBase & { k: 'block.felt'; at: number; ids: string[]; feel: FeltCost | null; src?: FeltSource })
  /**
   * „Jak minął dzień?” of the ritual (D907, D909; T5000): the rating of the day's blocks without one of their own; null – taken off. `byDefault`
   * (1.53.0, D929, T5142): the default „jak zwykle” written by „Zamknij dzień” for the question left untouched – a field 1.52 does not check, so
   * it reads the line as a plain answer „jak zwykle”.
   */
  | (EventBase & { k: 'day.felt'; at: number; feel: FeltCost | null; byDefault?: true })
  /**
   * A routine's steps ticked off (D328, spec „Rutyna”: after you are back at the computer, all at once or one by one):
   * the routine of a block of the plan, the version picked with it and the steps done (their ids). Only a record – the
   * block's times stay as the timer and the plan have them.
   */
  | (EventBase & { k: 'routine.done'; block: string; at: number; routine: string; version: RoutineVersion; steps: string[] })
  /**
   * The day frozen by the leader (spec „Ocena dnia”): the last event of every computer it counted (`know` – the grade
   * counts only up to them), the computers whose records were missing (frozen without waiting after 72 h), and the grade.
   */
  | (EventBase & { k: 'day.freeze'; at: number; how: 'ready' | 'timeout'; know: Record<string, number>; missing: string[]; grade: Record<string, unknown> })

/** How a day was closed: the evening ritual, or the morning's „Jak zapisano”, „Wolne”, „Nie pamiętam”. */
export type CloseHow = 'ritual' | 'asWritten' | 'free' | 'unknown'
/** The felt cost of a category against its settings (D319): lighter, as usual, heavier. */
export const FELT_COSTS = ['lighter', 'usual', 'heavier'] as const
export type FeltCost = (typeof FELT_COSTS)[number]
/** Where a block's felt cost was given (T5000): the bar after its end, the block's panel, the ritual. */
export const FELT_SOURCES = ['bar', 'panel', 'ritual'] as const
export type FeltSource = (typeof FELT_SOURCES)[number]
/** The most ids one `block.felt` names (a day's blocks and requests rated at once). */
export const MAX_FELT_IDS = 200

export const CLOSE_HOWS: readonly CloseHow[] = ['ritual', 'asWritten', 'free', 'unknown']

export type PresenceEvent =
  /**
   * The first presence of the logical day on a computer – or on the phone, the app on its foreground (D822): a day with your presence (the
   * ritual, the freeze, the summaries, the window of corrections). Never a use of a computer: the energy, the regeneration and the activity
   * read the observation and the gaps (D809).
   */
  | (EventBase & { k: 'presence.first'; at: number })
  /** A gap in input (any input) or in use (spec „Użycie komputera”) from 2 min: opened when it reaches 2 min, closed at the next input. */
  | (EventBase & { k: 'gap.open'; gap: string; kind: 'input' | 'use'; from: number; lastOutside: number | null })
  | (EventBase & { k: 'gap.close'; gap: string; to: number })
  /** Observed stretches: „from” at the start and wake, „alive” every 5 min, „to” at the quit and sleep. */
  | (EventBase & { k: 'observe.from'; at: number; why: 'start' | 'resume' | 'unlock' })
  | (EventBase & { k: 'observe.alive'; at: number })
  | (EventBase & { k: 'observe.to'; at: number; why: 'quit' | 'suspend' | 'crash' | 'system' })

/** An answer of the check-in: no, a little, yes (spec „Pierwszy check-in”). */
export type Answer = 0 | 1 | 2
/** „Okulary”, „Zatyczki”, „Więcej bujania”, „Drażnią pytania” (spec „Sygnały w ciągu dnia”). */
export type Signal = 'glasses' | 'earplugs' | 'rocking' | 'questions'
export const SIGNALS: readonly Signal[] = ['glasses', 'earplugs', 'rocking', 'questions']

/**
 * Energy (spec „Model energii”). A check-in and the signals are anchors: a signal carries the exact state before it as
 * its computer knew it, so corrections of times before it never change the state after it.
 */
export type EnergyEvent =
  /** The answers of a check-in by pool (D521: two of the body since 1.27; an older version's has none – T1522). */
  | (EventBase & { k: 'energy.checkin'; at: number; answers: LoggedPools<[Answer, Answer]> })
  /**
   * D1111: the check-in „jak zwykle” accepted by itself (`acceptCheckinAt`): `at` – the start of the day's first block of work. The energy counts from it (from that start
   * as corrected later) while the day has work begun and no check-in of yours (`acceptedCheckin`); the leader takes it back (`undo`) once the work was (T6540).
   * It is no answer: no evidence of costs, no reward for the reserve, no row of „Statystyki” nor of the CSV.
   */
  | (EventBase & { k: 'energy.checkinAuto'; at: number; answers: LoggedPools<[Answer, Answer]> })
  /** `before` – the state before it as its computer knew it (an older version's has no body – T1523). */
  | (EventBase & { k: 'energy.signal'; at: number; signal: Signal; before: LoggedPools<number> | null })
  /** The relative assessment: a pool worse, the same or better. */
  | (EventBase & { k: 'energy.relative'; at: number; pool: Pool; delta: -10 | 0 | 10; before: LoggedPools<number> | null })
  /** A descent to the reserve as the leader registered it: it stays whatever later corrections say. */
  | (EventBase & { k: 'energy.reserve'; at: number; pool: Pool; silent: boolean })
  /** The energy module switched on or off (a shared setting that works at once), with the state before. */
  | (EventBase & { k: 'energy.module'; at: number; on: boolean; was?: boolean })
  /** `block.cost` as the first builds of 1.24 wrote it (the energy's domain) – read the same, never written (T1300). */
  | (EventBase & { k: 'energy.cost'; at: number; block: string; costs: LoggedPools<number> | null })

/** An event of a kind this version does not know: kept, skipped by the rules. */
export type UnknownEvent = EventBase & { k: string; unknown: true; raw: Record<string, unknown> }

/**
 * A module switched on or off (spec „Moduły”: it works at once; its rewards of that day count neither way) – the day's
 * record of it (energy has its own `energy.module`, which the energy engine reads).
 */
export type MetaEvent = EventBase & { k: 'module.set'; at: number; module: string; on: boolean; was: boolean }

/**
 * The game's facts that are no action of the timer. „Wymień” (spec „Wymiana”): the block added and the blocks that gave
 * way to it, each with its planned length then (the yielding ones are parked by their own `block.park`).
 */
export type GameEvent = EventBase & { k: 'block.exchange'; at: number; block: string; minutes: number; yielding: Array<{ block: string; minutes: number }> }

export type LogEvent = TimerEvent | PresenceEvent | EnergyEvent | MetaEvent | GameEvent
export type AnyEvent = LogEvent | UnknownEvent

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const DOMAINS = new Set(['timer', 'energy', 'game', 'meta'])
const isPool = (v: unknown): v is Pool => (POOLS as readonly unknown[]).includes(v)
/** A planned length: whole minutes, at most a day. */
const isLength = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) <= MAX_BLOCK_MIN
/** A change of a block's planned end („Przedłuż”, a shortening): minutes, more than 0, at most a block's longest. */
const isChange = (v: unknown): v is number => isNum(v) && v > 0 && v <= MAX_BLOCK_MIN
/** Every pool `ok` – the body may be missing (D520: an event of a version before it, ≤ 1.26, T1528); a body that is there is checked too. */
const allPools = (v: Record<string, unknown>, ok: (x: unknown) => boolean) => POOLS.every((p) => (p === 'body' && v[p] === undefined) || ok(v[p]))
const isAnswers = (v: unknown) => isPlain(v) && allPools(v, (x) => Array.isArray(x) && x.length === 2 && x.every((a) => a === 0 || a === 1 || a === 2))
/** The costs of the pools in the schema's range (`RANGES.cost`). */
const isCosts = (v: unknown) => isPlain(v) && allPools(v, isPoolCost)
const isValues = (v: unknown) => v == null || (isPlain(v) && allPools(v, (x) => isNum(x) && x >= 0 && x <= 100))

/** The fields every kind needs beyond the base: name → check. */
const NEEDS: Record<string, Record<string, (v: unknown) => boolean>> = {
  'day.create': { snapshot: isPlain },
  'day.reissue': { snapshot: isPlain },
  'day.snapshot': { at: isNum, dayType: isStr, settings: isPlain, max: (v) => v == null || isNum(v), minRegen: (v) => v == null || (isNum(v) && v >= 0 && v <= 24 * 60) },
  'block.start': { block: isStr, at: isNum, planned: isPlain },
  'block.told': { block: isStr, at: isNum, planned: isPlain },
  'block.pause': { block: isStr, at: isNum },
  'block.resume': { block: isStr, at: isNum },
  'block.end': { block: isStr, at: isNum },
  'block.extend': { block: isStr, at: isNum, minutes: isChange },
  'block.shorten': { block: isStr, at: isNum, minutes: isChange },
  'block.confirm': { block: isStr, at: isNum },
  'block.park': { block: isStr, at: isNum },
  'block.cancel': { block: isStr, at: isNum },
  'block.addConfirm': { block: isStr, at: isNum },
  'block.exchange': { at: isNum, block: isStr, minutes: isLength, yielding: (v) => Array.isArray(v) && v.length > 0 && v.every((y) => isPlain(y) && isStr(y.block) && isLength(y.minutes)) },
  'module.set': { at: isNum, module: isStr, on: (v) => typeof v === 'boolean', was: (v) => typeof v === 'boolean' },
  'block.fg': { block: isStr, at: isNum },
  'boundary.approve': { at: isNum, boundary: isNum, plan: (v) => v === undefined || (Array.isArray(v) && v.length <= 500 && v.every(isStr)) },
  'boundary.undo': { at: isNum },
  'boundary.exception': { at: isNum, minutes: (v) => isNum(v) && v > 0 && v <= 24 * 60 },
  'work.end': { at: isNum, end: isNum },
  'request.start': { request: isStr, at: isNum },
  'request.end': { request: isStr, at: isNum },
  'disconnect.start': { at: isNum },
  'disconnect.end': { at: isNum },
  'bedtime.recalc': { at: isNum, base: isNum },
  minutes: { from: isNum, to: isNum, cls: (v) => v === 'in' || v === 'after' || v === 'max' || v === 'empty', know: isPlain },
  'hardend.pass': { at: isNum, quiet: (v) => v == null || typeof v === 'boolean' },
  'selfend.seen': { block: isStr, at: isNum, kind: (v) => v === 'autoEnd' || v === 'off', due: isNum },
  undo: { at: isNum, target: isStr },
  'question.seen': { at: isNum, question: isStr, how: (v) => v === 'panel' || v === 'main' || v === 'notification' || v === 'bar' },
  'question.answer': { at: isNum, question: isStr, answer: isStr, value: (v) => v == null || isNum(v) },
  'plan.freed': { at: isNum, block: isStr, how: (v) => v === 'remove' || v === 'shorten', place: isNum, minutes: isLength, end: (v) => v == null || isNum(v) },
  'block.restart': { block: isStr, at: isNum },
  'fewer.start': { at: isNum },
  'fewer.end': { at: isNum },
  'water.drink': { at: isNum },
  'notice.shown': { at: isNum, notice: isStr },
  'ritual.close': { at: isNum, how: (v) => (CLOSE_HOWS as readonly unknown[]).includes(v), felt: (v) => v === undefined || v === true },
  'block.fix': { block: isStr, at: isNum, start: (v) => v == null || isNum(v), end: (v) => v == null || isNum(v) },
  'block.mark': { block: isStr, at: isNum, done: (v) => typeof v === 'boolean' },
  'request.person': { request: isStr, at: isNum, person: isStr },
  'rest.not': { at: isNum, from: isNum, to: isNum },
  'cost.felt': { at: isNum, category: isStr, feel: (v) => (FELT_COSTS as readonly unknown[]).includes(v) },
  'block.felt': { at: isNum, ids: (v) => Array.isArray(v) && v.length > 0 && v.length <= MAX_FELT_IDS && v.every(isStr), feel: (v) => v === null || (FELT_COSTS as readonly unknown[]).includes(v), src: (v) => v === undefined || (FELT_SOURCES as readonly unknown[]).includes(v) },
  'day.felt': { at: isNum, feel: (v) => v === null || (FELT_COSTS as readonly unknown[]).includes(v), byDefault: (v) => v === undefined || v === true },
  'routine.done': { block: isStr, at: isNum, routine: isStr, version: (v) => (ROUTINE_VERSIONS as readonly unknown[]).includes(v), steps: (v) => Array.isArray(v) && v.length <= MAX_STEPS && v.every(isStr) },
  'day.freeze': { at: isNum, how: (v) => v === 'ready' || v === 'timeout', know: isPlain, missing: Array.isArray, grade: isPlain },
  'presence.first': { at: isNum },
  'gap.open': { gap: isStr, kind: (v) => v === 'input' || v === 'use', from: isNum },
  'gap.close': { gap: isStr, to: isNum },
  'observe.from': { at: isNum },
  'observe.alive': { at: isNum },
  'observe.to': { at: isNum },
  'energy.checkin': { at: isNum, answers: isAnswers },
  'energy.checkinAuto': { at: isNum, answers: isAnswers },
  'energy.signal': { at: isNum, signal: (v) => (SIGNALS as readonly unknown[]).includes(v), before: isValues },
  'energy.relative': { at: isNum, pool: isPool, delta: (v) => v === -10 || v === 0 || v === 10, before: isValues },
  'energy.reserve': { at: isNum, pool: isPool },
  'energy.module': { at: isNum, on: (v) => typeof v === 'boolean', was: (v) => v === undefined || typeof v === 'boolean' },
  'energy.cost': { block: isStr, at: isNum, costs: (v) => v === null || isCosts(v) },
  'block.cost': { block: isStr, at: isNum, costs: (v) => v === null || isCosts(v) },
  'routine.cost': { routine: isStr, at: isNum, costs: (v) => v === null || isCosts(v), was: (v) => v === null || isCosts(v) },
  'tree.change': { at: isNum }
}

export const KNOWN_KINDS: ReadonlySet<string> = new Set(Object.keys(NEEDS))

export type Parsed = { ok: true; event: AnyEvent } | { ok: false; why: string }

/**
 * One line of a log. A line that is not an event of the base shape is broken (the reader reports it and goes on); an
 * event of a known kind with a wrong field is broken too; an unknown kind is kept as unknown.
 */
export function parseEvent(line: string): Parsed {
  let raw: unknown
  try {
    raw = JSON.parse(line)
  } catch {
    return { ok: false, why: 'składnia' }
  }
  if (!isPlain(raw)) return { ok: false, why: 'nie obiekt' }
  const { id, c, n, t, l, v, day, k, dom } = raw
  if (!isStr(id) || !isStr(c) || !Number.isInteger(n) || !isNum(t) || !isNum(l) || !Number.isInteger(v) || !isIsoDate(day) || !isStr(k)) return { ok: false, why: 'pola zdarzenia' }
  if (!DOMAINS.has(dom as string)) return { ok: false, why: 'dziedzina' }
  const needs = NEEDS[k]
  if (!needs) return { ok: true, event: { id, c, n: n as number, t, l, v: v as number, day, k, dom: dom as Domain, unknown: true, raw } }
  for (const [field, check] of Object.entries(needs)) if (!check(raw[field])) return { ok: false, why: `pole ${field}` }
  return { ok: true, event: raw as unknown as LogEvent }
}

export function isKnown(e: AnyEvent): e is LogEvent {
  return !('unknown' in e)
}

/** The full order of events (spec): logical clock, computer id, event number. */
export function compareEvents(a: Pick<EventBase, 'l' | 'c' | 'n'>, b: Pick<EventBase, 'l' | 'c' | 'n'>): number {
  return a.l - b.l || (a.c < b.c ? -1 : a.c > b.c ? 1 : 0) || a.n - b.n
}

/**
 * The day's snapshot in force: the last issued (a re-issue replaces the creation's), in the full order; null before. `bodiesAt` – your dated
 * settings at an instant of the day (`settingsOn`), asked only for a snapshot an older version wrote without the body (≤ 1.26, T1532): its
 * categories' and variants' costs take the body from them, not from the starting costs; none given – the rules of T1521.
 */
export function daySnapshotOf(events: readonly AnyEvent[], bodiesAt?: (at: number) => RulesSettings): DaySnapshot | null {
  let found: { e: EventBase; s: DaySnapshot } | null = null
  for (const e of events) {
    if (!isKnown(e) || (e.k !== 'day.create' && e.k !== 'day.reissue')) continue
    if (!found || compareEvents(e, found.e) > 0) found = { e, s: e.snapshot }
  }
  if (!found) return null
  // Settings written by an older version lack the fields added since: they take their defaults (tolerant schemas); the costs without the
  // body – your settings' body of the day at the instant it was made (T1532), its blocks' own costs – the starting body (T1520, T1527).
  const raw = found.s.settings
  const bodies = bodiesAt && settingsLackBody(raw) ? bodiesAt(found.e.t) : undefined
  // D697 p. 3: what it lacks – the starting settings of then (costs an hour, `HOURLY_SETTINGS`); a snapshot of this version lacks nothing.
  // The version of the event that wrote it says whether its costs are an hour – never a field carried over from a snapshot written again.
  const { hourly: _carried, ...snapshot } = found.s
  const hourly = found.e.v > 0 && found.e.v < WHOLE_COST_FROM
  return { ...snapshot, settings: settingsFrom(raw, HOURLY_SETTINGS, { bodies, whole: true }), blocks: withBodies(found.s.blocks), ...(hourly ? { hourly: true as const } : {}) }
}

/**
 * The blocks of a snapshot with their own costs read by the rule of a block's file (`ownCostsFrom`): the schema's range always (a cost out of
 * it – none, T1539), one an older version wrote without the body (three pools, T1527) – the starting body (T1520); the rest as written.
 */
function withBodies(blocks: DaySnapshot['blocks']): DaySnapshot['blocks'] {
  const owns = (b: DaySnapshot['blocks'][number]) => isPlain(b.costs)
  if (!Array.isArray(blocks) || !blocks.some(owns)) return blocks
  return blocks.map((b) => (owns(b) ? { ...b, costs: ownCostsFrom(b.costs, b.categoryId, b.variantId) } : b))
}

/** The kind's own instant (`at`, `from` …) – what the rules place the event at. */
export function eventAt(e: AnyEvent): number {
  const r = e as unknown as Record<string, unknown>
  for (const f of ['at', 'from', 'to']) if (isNum(r[f])) return r[f] as number
  return e.t
}
