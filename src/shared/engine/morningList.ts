/**
 * The morning plan as one list „do decyzji” (D1108, D1110): a row for each matter of the morning with its answers, „bez zmian” chosen beforehand, and what
 * „Zatwierdź” writes for the answers as they stand (`morningWrite`). Nothing here changes the plan without a click: every answer chosen beforehand leaves the
 * plan as its template made it (the session stays, the occurrence of a series stays, the order stays, a due sprawa is left out today, …). A matter only you
 * know has none chosen (`preset` null): a day whose end of work is not clear waits – „Zatwierdź” leaves it out and says so (`waits`).
 *
 * Pure, without React and without the names of the window: the card (computer, phone), the palette's „Zatwierdź plan” (Ctrl K) and the main process read one
 * answer – `morningWrite(input)` with no picks is „the rest without a change”. The writes themselves are the caller's (`morningApprove.ts` in the window).
 */
import { dayRaw, isRaw, setAsked, setCancelled, setSessionAnswer, type Raw } from '../data/dayEdits'
import { logicalClock, plDayMonth, plural, WEEKDAY_OF, WEEKDAY_SHORT } from '../format'
import type { LoggedPools, Pool } from '../model/categories'
import type { Answer, CloseHow } from '../model/events'
import type { GoalsPatch } from '../model/goals'
import type { DayTypeId } from '../model/settings'
import { DAY_TYPE_NAMES } from '../model/settings'
import { WORSE_DAY_KEY } from '../model/worseDay'
import { seriesAskText } from '../seriesText'
import { logicalMinuteOf } from '../time/day'
import { addDays, weekday } from '../time/zone'
import { deadlineAskKey, deadlineSkippedRaw } from './caseDates'
import { ANNOYED_Q, checkinPools, checkinPreset, CHECKIN_ACCEPTED_SHORT, CHECKIN_ACCEPTED_TEXT, CHECKIN_CHANGE_LABEL, CHECKIN_LINE_TEXT, CHECKIN_QUESTIONS_LABEL, CHECKIN_SHORT_LABEL, CHECKIN_USUAL_LABEL } from './checkin'
import { atOf, gridOf } from './grid'
import { behindAskKey, behindText } from './morning'
import type { CloseOptions, DayEnd } from './ritual'
import { seriesAnswerRaw, seriesAskKey } from './series'
import type { WeekFix } from './weekFixes'
import { WORSE_DAY_ASKED } from './worseDay'

/** The keys of today's `asked` the list writes besides those of the questions themselves: „Zostaw” of „Ułóż pod energię” (D377), „Strona B” seen, „Cele” – not now (D1108). */
export const ENERGY_ORDER_ASKED = 'energyOrder'
export const SIDE_B_ASKED = 'sideB'
export const GOALS_ASKED = 'goals'

/** A day not closed as its row needs it (D318, D1110). */
export interface MorningDay {
  date: string
  /** The app saw you that day; without it an unanswered day freezes as free (D124). */
  presence: boolean
  /** How its work ended (`DayEnd` of `ritual.ts`); absent – not known: asked. */
  end?: DayEnd
  /** The time after the end of work to explain: where „Pracowałem do …” starts (an instant), `asProject` – „Projekt do …” too. */
  explain?: { from: number; asProject: boolean } | null
}

/** What waits for a decision this morning – everything counted by the caller, in its own words where a name is needed. */
export interface MorningListInput {
  /** The day of the plan (today). */
  date: string
  /**
   * The check-in to do; `shortNight` – the words of the short night (D571), null – an ordinary one; `accepted` – it accepted itself (D1111): the row only says so,
   * with „Zmień”. Null – done, skipped or the energy off.
   */
  checkin: { shortNight: string | null; accepted?: true } | null
  days: readonly MorningDay[]
  /** „Gorszy dzień?” proposed (D570) – the pools worse; null – none. */
  worse: readonly Pool[] | null
  /** Yesterday's blocks left running (D715 – `behindQuestions`): `from`, `end` – logical minutes of that day, `task` – the block's task. */
  behind: ReadonlyArray<{ day: string; block: string; name: string; from: number; behind: boolean; end: number; task: string | null }>
  sessions: ReadonlyArray<{ id: string; name: string }>
  /** The holidays ahead (each answered in its own day's file). */
  holidays: ReadonlyArray<{ date: string; text: string; sessions: readonly string[]; lectures: readonly string[] }>
  series: ReadonlyArray<{ blockId: string; name: string }>
  dayType: DayTypeId
  lighter: boolean
  /** The sprawy of „Terminy” (D409) – one row each; `due` – „dziś”, „po terminie”. */
  deadlines: ReadonlyArray<{ id: string; title: string; due: string | null }>
  /** „Ułóż pod energię” proposed (D369) – its words. */
  order: string | null
  /** „Strona B tygodnia” of Monday – the week's words; null – none. */
  sideB: string | null
  /**
   * D1129: „Co poprawić” of that week under „Strona B” – the hours and lengths of the templates (`weekFixes`). Empty or left out – none: the row is the table alone;
   * null – not counted (yet, or the week cannot be read now): nothing is written of the row („Zatwierdź” never closes a list you have not seen).
   */
  fixes?: readonly WeekFix[] | null
  /** … the days of that week still open whose close would bring a fix the list has not (`fixesOpen`) – said under the list. */
  fixesOpen?: readonly string[]
  /** „Cele na <miesiąc>” not set (D360). */
  goals: { month: string; name: string } | null
  /** The boundary „Zatwierdź” approves, as the clock shows it; null – nothing to approve (no work, or approved). */
  boundary: string | null
  /** „Rutyny” are put away (D1130): no word of them. */
  noRoutines?: true
}

/** Your answers so far. */
export interface MorningPicks {
  /** Row → its answer; none – the one chosen beforehand. */
  choice?: Readonly<Record<string, string>>
  /** The answers of the check-in's questions, question by question; null – the one beforehand. */
  answers?: ReadonlyArray<Answer | null>
  /** „mniej pytań” with the check-in (after „Drażnią mnie pytania” – tak). */
  fewer?: boolean
  /** The time of „Pracowałem do …” / „Projekt do …” by the day: an instant, or why the text typed is none; none – where the field starts. */
  until?: Readonly<Record<string, number | { refused: string }>>
  /** The goals typed (or taken from the month before). */
  goals?: GoalsPatch
  /** The fixes of „Co poprawić” you ticked or unticked, by their ids (D1129) – no answer of the list: only „Przyjmij zaznaczone” reads them. */
  fixes?: Readonly<Record<string, boolean>>
}

export type MorningKind = 'checkin' | 'day' | 'worse' | 'behind' | 'session' | 'holiday' | 'series' | 'lighter' | 'deadline' | 'order' | 'sideB' | 'goals'

export interface MorningChoice {
  id: string
  label: string
  /** Its longer words (a tooltip). */
  title?: string
  /** Chosen, it unfolds its details in place: the questions, a time, the table, the fields of the goals. */
  opens?: true
}

export interface MorningRow {
  id: string
  kind: MorningKind
  /** What the row is about: the day, the block, the session, the sprawa; null – one of its kind. */
  ref: string | null
  label: string
  note: string | null
  choices: MorningChoice[]
  /** The answer chosen beforehand; null – asked, nothing is written without your click. */
  preset: string | null
  /** D1111: it only says something (the check-in accepted by itself) – no decision: not counted in „do decyzji N”, never „bez odpowiedzi”; its answer is only yours. */
  info?: true
}

/** One answer in a day's file at the click: only over a file with no answer of it yet – one answered meanwhile (another computer) keeps it. */
export interface MorningFileEdit {
  date: string
  /** The rows it answers. */
  asks: string[]
  /** `rows` – the ones it wrote (fewer – answered meanwhile; empty – the file stays as it is); `leave` – a row the click does not write after all (`fixesLeave`). */
  edit: (raw: Raw | null, leave?: string | null) => { raw: Raw; rows: string[] }
}

/** What „Zatwierdź” writes for the answers as they stand – besides the boundary's approval. */
export interface MorningWrite {
  checkin: { answers: LoggedPools<[Answer, Answer]>; fewer: boolean } | null
  /** Yesterday's blocks ended at their planned end – before their day is closed. */
  finish: Array<{ row: string; day: string; block: string; end: number; task: string | null }>
  /** The days closed, the oldest first. */
  closes: Array<{ row: string; date: string; how: Exclude<CloseHow, 'ritual'>; options: CloseOptions }>
  /** The answers in the days' files – today's first, then the holidays' ahead. */
  files: MorningFileEdit[]
  /** The sprawy of „Terminy” moved to „Dziś”. */
  today: Array<{ row: string; id: string }>
  goals: { row: string; month: string; patch: GoalsPatch } | null
  /** The changes of the plan you chose: the day of regeneration, „Gorszy dzień”, „Ułóż”. */
  regenDay: boolean
  worseDay: boolean
  order: boolean
  /** The rows answered – what the click writes („Zapisano 5 odpowiedzi”). */
  rows: string[]
  /** The rows it leaves waiting: no answer chosen, or one that cannot be written yet (`why`); `more` – a sentence of its own after it (`fixesMoreText`). */
  waits: Array<{ row: string; label: string; why: string | null; more?: string }>
  /** The words beforehand: „check-in jak zwykle”, „wczoraj jak zapisano”, „granica 17:45”, „termin pominięty”. */
  words: string[]
}

export const CHECKIN_ROW = 'checkin'
export const WORSE_ROW = 'worse'
export const LIGHTER_ROW = 'lighter'
export const ORDER_ROW = 'order'
export const SIDE_B_ROW = 'sideB'
export const GOALS_ROW = 'goals'
export const dayRow = (date: string): string => `day:${date}`
export const behindRow = (day: string, block: string): string => `behind:${day}:${block}`
export const sessionRow = (id: string): string => `session:${id}`
export const holidayRow = (date: string): string => `holiday:${date}`
export const seriesRow = (blockId: string): string => `series:${blockId}`
export const deadlineRow = (id: string): string => `deadline:${id}`

const POOL_WORDS: Record<Pool, string> = { head: 'głowa', emotions: 'emocje', senses: 'bodźce', body: 'ciało' }

/** The day of a row: „Wczoraj”, an older one „pt 18.12”. */
export const morningDayName = (date: string, today: string): string => (date === addDays(today, -1) ? 'Wczoraj' : `${WEEKDAY_SHORT[weekday(date) - 1]} ${plDayMonth(date)}`)

const clockOf = (date: string, at: number) => logicalClock(logicalMinuteOf(date, at))

/** The row of a day not closed (D1110): its end of work on the row; clear – „jak zapisano” chosen, otherwise a question („koniec pracy 16:45?”). */
function dayRowOf(d: MorningDay, today: string): MorningRow {
  const name = morningDayName(d.date, today)
  const clear = d.end?.clear === true && d.presence
  const end = d.end?.at != null ? clockOf(d.date, atOf(gridOf(d.date), d.end.at)) : null
  const what = end ? `koniec pracy ${end}${clear ? '' : '?'}` : d.end?.noWork ? 'bez pracy' : 'koniec pracy niezapisany'
  return {
    id: dayRow(d.date),
    kind: 'day',
    ref: d.date,
    label: `${name}: ${what}`,
    note: d.presence ? null : 'bez Twojej obecności – bez odpowiedzi zamrozi się jako wolny',
    choices: [
      { id: 'asWritten', label: 'jak zapisano' },
      ...(d.explain ? [{ id: 'workedUntil', label: 'pracowałem do …', opens: true as const }] : []),
      ...(d.explain?.asProject ? [{ id: 'projectUntil', label: 'projekt do …', opens: true as const }] : []),
      { id: 'free', label: 'wolne' },
      { id: 'unknown', label: 'nie pamiętam' }
    ],
    preset: clear ? 'asWritten' : null
  }
}

/** The rows of the card, in the order of the morning: you, the days before, today's plan, the week and the month. */
export function morningRows(i: MorningListInput): MorningRow[] {
  const rows: MorningRow[] = []
  const add = (id: string, kind: MorningKind, ref: string | null, label: string, note: string | null, preset: string, ...choices: MorningChoice[]) => rows.push({ id, kind, ref, label, note, choices, preset })
  if (i.checkin?.accepted) rows.push({ id: CHECKIN_ROW, kind: 'checkin', ref: null, label: CHECKIN_ACCEPTED_TEXT, note: null, choices: [{ id: 'ask', label: CHECKIN_CHANGE_LABEL, opens: true, title: 'Odpowiedz na pytania o objawy – Twoja odpowiedź zastąpi przyjętą' }], preset: null, info: true })
  else if (i.checkin)
    add(
      CHECKIN_ROW,
      'checkin',
      null,
      CHECKIN_LINE_TEXT,
      i.checkin.shortNight,
      i.checkin.shortNight ? 'short' : 'usual',
      { id: 'usual', label: CHECKIN_USUAL_LABEL },
      { id: 'short', label: CHECKIN_SHORT_LABEL, title: '„Spałem krócej niż zwykle?” – tak, reszta pytań – nie' },
      { id: 'ask', label: CHECKIN_QUESTIONS_LABEL, opens: true }
    )
  for (const d of i.days) rows.push(dayRowOf(d, i.date))
  if (i.worse) add(WORSE_ROW, 'worse', null, 'Gorszy dzień?', `check-in: gorzej – ${i.worse.map((p) => POOL_WORDS[p]).join(', ')}`, 'no', { id: 'no', label: 'nie' }, { id: 'yes', label: 'przyjmij', title: i.noRoutines ? 'Wcześniejsza granica' : 'Rutyny na gorsze dni i wcześniejsza granica' })
  for (const b of i.behind)
    add(behindRow(b.day, b.block), 'behind', b.block, behindText(b.name, b.from, b.behind), null, 'keep', { id: 'keep', label: 'biegnie dalej' }, { id: 'finish', label: `skończyłem o ${logicalClock(b.end)}`, title: 'Skończyłem o planowanym końcu' })
  for (const s of i.sessions) add(sessionRow(s.id), 'session', s.id, `Sesja ${s.name} dziś?`, null, 'yes', { id: 'yes', label: 'tak' }, { id: 'no', label: 'nie' })
  for (const h of i.holidays) add(holidayRow(h.date), 'holiday', h.date, h.text, null, 'yes', { id: 'yes', label: 'tak, zostaw' }, { id: 'no', label: 'nie' })
  for (const s of i.series) add(seriesRow(s.blockId), 'series', s.blockId, seriesAskText(s.name), `dziś: ${DAY_TYPE_NAMES[i.dayType].toLowerCase()}`, 'keep', { id: 'keep', label: 'zostaw' }, { id: 'cancel', label: 'odwołaj' })
  if (i.lighter) add(LIGHTER_ROW, 'lighter', null, 'Wczoraj był zjazd stacjonarny – może lżejszy dzień?', null, 'keep', { id: 'keep', label: 'zostaw' }, { id: 'change', label: 'zmień na regeneracyjny' })
  for (const d of i.deadlines) add(deadlineRow(d.id), 'deadline', d.id, `Termin: ${d.title}`, d.due, 'skip', { id: 'skip', label: 'pomiń', title: 'Dziś nie wraca' }, { id: 'today', label: 'na dziś', title: 'Na listę „Dziś”' })
  if (i.order) add(ORDER_ROW, 'order', null, i.order, null, 'leave', { id: 'leave', label: 'zostaw' }, { id: 'apply', label: 'ułóż' })
  if (i.sideB) {
    // D1129: with fixes under it, or while they are not known, the row waits for their own button – the table only unfolds („pomiń” would close a list not seen).
    const waits = fixesWait(i) != null
    const table: MorningChoice = { id: 'show', label: i.fixes?.length ? 'Cała tabela ▸' : 'pokaż ▸', opens: true }
    rows.push({ id: SIDE_B_ROW, kind: 'sideB', ref: null, label: 'Strona B tygodnia', note: i.sideB, choices: waits ? [table] : [{ id: 'skip', label: 'pomiń' }, table], preset: waits ? null : 'skip' })
  }
  if (i.goals)
    add(
      GOALS_ROW,
      'goals',
      i.goals.month,
      `Cele na ${i.goals.name}`,
      null,
      'later',
      { id: 'later', label: 'nie teraz', title: 'Zapyta następnym razem' },
      { id: 'set', label: 'ustaw ▸', opens: true },
      { id: 'skip', label: 'pomiń w tym miesiącu' }
    )
  return rows
}

/** No answer of yours to a row that may have none (`answerOf`). */
export const NO_ANSWER = ''

/**
 * The answer of a row as it stands: yours while the row still has it, else the one chosen beforehand; null – none. A day not closed may be left open by you
 * (`NO_ANSWER` – its chosen answer clicked again): „Zatwierdź” closes yesterday only while „jak zapisano” stands chosen (D72).
 */
export function answerOf(row: MorningRow, picks: MorningPicks = {}): string | null {
  const own = picks.choice?.[row.id]
  if (own === NO_ANSWER && (row.kind === 'day' || row.info)) return null
  return own != null && row.choices.some((c) => c.id === own) ? own : row.preset
}

/** The open list „Sprawy do planu” as a row of the click – no row of the list (T6501). */
export const QUEUE_ROW = 'queue'

/** Whether a row's day (`dayRow`) is one of `rows`. */
const ofDay = (rows: ReadonlySet<string>) => (date: string) => rows.has(dayRow(date))
const some = <T>(o: Readonly<Record<string, T>> = {}, keep: (key: string) => boolean): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => keep(k)))

/**
 * The answers without those of the rows written (D1108): a question of the same kind that comes back that day has „bez zmian” chosen again – nothing that
 * changes the plan stands chosen but by a click after it. With the choice go the details under it (the time of a day, the goals typed, „mniej pytań”).
 */
export function picksWithout(picks: MorningPicks, written: readonly string[]): MorningPicks {
  const rows = new Set(written)
  const { goals, fewer, ...rest } = picks
  return {
    ...rest,
    choice: some(picks.choice, (id) => !rows.has(id)),
    until: some(picks.until, (d) => !ofDay(rows)(d)),
    ...(goals && !rows.has(GOALS_ROW) ? { goals } : {}),
    ...(fewer && !rows.has(CHECKIN_ROW) ? { fewer } : {})
  }
}

/** The answers with those of the rows `back` as they were at the click (`kept`) – „Cofnij” brings the rows back with them; one you gave since wins. */
export function picksBack(now: MorningPicks, kept: MorningPicks, back: readonly string[]): MorningPicks {
  const rows = new Set(back)
  const again = (id: string) => rows.has(id) && now.choice?.[id] == null
  return {
    ...now,
    choice: { ...some(kept.choice, again), ...now.choice },
    until: { ...some(kept.until, ofDay(rows)), ...now.until },
    ...(kept.goals && again(GOALS_ROW) && !now.goals ? { goals: kept.goals } : {}),
    ...(kept.fewer && again(CHECKIN_ROW) ? { fewer: true } : {})
  }
}

/** The answers of the check-in for the choice `how`: eight „nie”, „krótko spałem”, or the questions' – yours over the ones beforehand (D571). */
export function checkinAnswersFor(how: string, shortNight: boolean, own: ReadonlyArray<Answer | null> = []): Answer[] {
  if (how !== 'ask') return checkinPreset(how === 'short')
  return checkinPreset(shortNight).map((p, i) => own[i] ?? p)
}

/**
 * The words of „Strona B” left waiting (D1129): its fixes go in only by their own button – „Zatwierdź” of the card, of the bar and of the palette says so and leaves
 * the list standing; not counted yet, it waits too. Null – no fixes: the row is written as any other.
 */
export function fixesWait(i: Pick<MorningListInput, 'fixes' | 'fixesOpen'>): { label: string; why: string; more?: string } | null {
  if (i.fixes === null) return { label: 'Strona B tygodnia', why: 'poprawki szablonu nie są jeszcze policzone' }
  const n = i.fixes?.length ?? 0
  const more = i.fixesOpen?.length ? { more: fixesMoreText(i.fixesOpen) } : {}
  return n ? { label: `${n} ${plural(n, 'poprawka', 'poprawki', 'poprawek')} szablonu`, why: `${n === 1 ? 'przyjmuje ją' : 'przyjmuje je'} tylko „Przyjmij zaznaczone”`, ...more } : null
}

/** „Po zamknięciu piątku może dojść jeszcze poprawka.” – the list stands without the fixes only the close of these days (of one week) would bring. */
export function fixesMoreText(days: readonly string[]): string {
  const names = [...days].sort().map((d) => WEEKDAY_OF[weekday(d) - 1]!)
  return `Po zamknięciu ${[names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' i ')} może dojść jeszcze poprawka.`
}

/** „3 poprawki szablonu” – what „Zatwierdź” leaves of the week's list, for a place that says only what it writes (the palette's hint); null – nothing. */
export const fixesLeft = (w: Pick<MorningWrite, 'waits'>): string | null => w.waits.find((x) => x.row === SIDE_B_ROW)?.label ?? null

/** „Przyjmij zaznaczone” and „Nie teraz” of the fixes (D1129) – the row answered in today's file: always the same value, so two devices never meet over it. */
export const sideBSeenRaw = (raw: Raw): Raw => setAsked(raw, SIDE_B_ASKED, 'seen')
export const sideBAnswered = (raw: Raw | null): boolean => raw != null && askedOf(raw)[SIDE_B_ASKED] != null

const askedOf = (raw: Raw): Raw => (isRaw(raw.asked) ? raw.asked : {})
/** No answer to `key` in the day's `asked` yet. */
const unasked = (key: string) => (raw: Raw) => askedOf(raw)[key] == null

interface FileAnswer {
  date: string
  row: string
  open: (raw: Raw) => boolean
  write: (raw: Raw) => Raw
}

const CLOSE_WORDS: Record<Exclude<CloseHow, 'ritual'>, string> = { asWritten: 'jak zapisano', free: 'wolne', unknown: 'nie pamiętam' }

/** What „Zatwierdź” writes for the rows of `i` with your answers `picks` (none – everything „bez zmian”). */
export function morningWrite(i: MorningListInput, picks: MorningPicks = {}): MorningWrite {
  const date = i.date
  const out: MorningWrite = { checkin: null, finish: [], closes: [], files: [], today: [], goals: null, regenDay: false, worseDay: false, order: false, rows: [], waits: [], words: [] }
  const answers: FileAnswer[] = []
  const file = (row: string, on: string, open: FileAnswer['open'], write: FileAnswer['write']) => answers.push({ date: on, row, open, write })
  const asked = (row: string, key: string, answer: string) => file(row, date, unasked(key), (r) => setAsked(r, key, answer))
  // The words by their place in the sentence: you and the days, the boundary, then the plan's rows (as the card reads them).
  const first: string[] = []
  const rest: string[] = []
  let skipped = 0

  for (const row of morningRows(i)) {
    const a = answerOf(row, picks)
    const wait = (why: string | null) => out.waits.push({ row: row.id, label: row.label, why })
    const fixes = row.kind === 'sideB' ? fixesWait(i) : null
    if (fixes) {
      out.waits.push({ row: row.id, ...fixes })
      continue
    }
    if (a == null) {
      if (!row.info) wait(null)
      continue
    }
    const ref = row.ref ?? ''
    switch (row.kind) {
      case 'checkin': {
        const own = checkinAnswersFor(a, i.checkin!.shortNight != null, picks.answers)
        out.checkin = { answers: checkinPools(own), fewer: a === 'ask' && picks.fewer === true && own[ANNOYED_Q] === 2 }
        first.push(a === 'usual' ? 'check-in jak zwykle' : a === 'short' ? 'check-in: krótko spałem' : `check-in z pytań${out.checkin.fewer ? ' i „mniej pytań”' : ''}`)
        break
      }
      case 'day': {
        const d = i.days.find((x) => x.date === ref)!
        const name = morningDayName(ref, date)
        const said = name === 'Wczoraj' ? 'wczoraj' : name
        if (a === 'workedUntil' || a === 'projectUntil') {
          const at = picks.until?.[ref] ?? d.explain!.from
          if (typeof at !== 'number') {
            wait(at.refused)
            continue
          }
          out.closes.push({ row: row.id, date: ref, how: 'asWritten', options: { until: { choice: a, at } } })
          first.push(`${said}: ${a === 'workedUntil' ? 'praca' : 'projekt'} do ${clockOf(ref, at)}`)
          break
        }
        const how = a as Exclude<CloseHow, 'ritual'>
        // The end of work shown on the row goes with the close: another one meanwhile (another device) – refused, the row says the new one.
        out.closes.push({ row: row.id, date: ref, how, options: how === 'asWritten' && d.end ? { end: d.end.at } : {} })
        first.push(`${said} ${CLOSE_WORDS[how]}`)
        break
      }
      case 'worse':
        if (a === 'yes') out.worseDay = true
        else file(row.id, date, (r) => r[WORSE_DAY_KEY] == null && unasked(WORSE_DAY_ASKED)(r), (r) => setAsked(r, WORSE_DAY_ASKED, 'no'))
        rest.push(a === 'yes' ? 'gorszy dzień' : 'gorszy dzień – nie')
        break
      case 'behind': {
        const b = i.behind.find((x) => behindRow(x.day, x.block) === row.id)!
        if (a === 'finish') out.finish.push({ row: row.id, day: b.day, block: b.block, end: b.end, task: b.task })
        else asked(row.id, behindAskKey(b.day, b.block), 'keep')
        rest.push(a === 'finish' ? `„${b.name}” skończony o ${logicalClock(b.end)}${b.task ? ' (zadanie zrobione)' : ''}` : `„${b.name}” biegnie dalej`)
        break
      }
      case 'session': {
        const s = i.sessions.find((x) => x.id === ref)!
        file(row.id, date, (r) => !isRaw(r.sessions) || r.sessions[ref] == null, (r) => setSessionAnswer(r, ref, a === 'no' ? 'no' : 'yes'))
        rest.push(`sesja ${s.name} ${a === 'no' ? 'odwołana' : 'jak w planie'}`)
        break
      }
      case 'holiday': {
        const h = i.holidays.find((x) => x.date === ref)!
        file(row.id, ref, unasked('holiday'), (r) => {
          let next = setAsked(r, 'holiday', a === 'no' ? 'no' : 'yes')
          if (a !== 'no') return next
          for (const id of h.sessions) next = setSessionAnswer(next, id, 'no')
          for (const id of h.lectures) next = setCancelled(next, id, true)
          return next
        })
        rest.push(`święto ${plDayMonth(ref)} ${a === 'no' ? '– odwołane' : 'jak w planie'}`)
        break
      }
      case 'series': {
        const s = i.series.find((x) => x.blockId === ref)!
        file(row.id, date, unasked(seriesAskKey(ref)), (r) => seriesAnswerRaw(r, date, ref, a !== 'cancel'))
        rest.push(`${s.name} ${a === 'cancel' ? '– odwołany' : 'jak w planie'}`)
        break
      }
      case 'lighter':
        if (a === 'change') out.regenDay = true
        else asked(row.id, 'lighterDay', 'seen')
        rest.push(a === 'change' ? 'dzień regeneracyjny' : 'typ dnia bez zmian')
        break
      case 'deadline':
        if (a === 'today') {
          out.today.push({ row: row.id, id: ref })
          rest.push(`${i.deadlines.find((x) => x.id === ref)!.title} – na dziś`)
        } else {
          file(row.id, date, unasked(deadlineAskKey(ref)), (r) => deadlineSkippedRaw(r, date, ref))
          skipped++
        }
        break
      case 'order':
        if (a === 'apply') out.order = true
        else asked(row.id, ENERGY_ORDER_ASKED, 'leave')
        rest.push(a === 'apply' ? 'bloki ułożone pod energię' : 'kolejność bez zmian')
        break
      case 'sideB':
        asked(row.id, SIDE_B_ASKED, 'seen')
        rest.push(a === 'show' ? 'Strona B obejrzana' : 'Strona B pominięta')
        break
      case 'goals':
        if (a === 'set') {
          const patch = picks.goals ?? {}
          if (!Object.values(patch).some((v) => typeof v === 'number')) {
            wait('wpisz choć jedną liczbę')
            continue
          }
          out.goals = { row: row.id, month: ref, patch }
          rest.push(`cele na ${i.goals!.name}`)
        } else if (a === 'skip') {
          out.goals = { row: row.id, month: ref, patch: { skipped: true } }
          rest.push(`cele na ${i.goals!.name} pominięte`)
        } else {
          asked(row.id, GOALS_ASKED, 'later')
          rest.push('cele nie teraz')
        }
        break
    }
    out.rows.push(row.id)
  }
  if (skipped) rest.push(skipped === 1 ? 'termin pominięty' : `${skipped} ${plural(skipped, 'termin pominięty', 'terminy pominięte', 'terminów pominiętych')}`)
  out.words = [...first, ...(i.boundary ? [`granica ${i.boundary}`] : []), ...rest]
  out.closes.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
  out.files = [...new Set([date, ...answers.map((x) => x.date)])]
    .filter((d) => answers.some((x) => x.date === d))
    .map((d) => ({
      date: d,
      asks: answers.filter((x) => x.date === d).map((x) => x.row),
      edit: (raw: Raw | null, leave: string | null = null) => {
        let r = dayRaw(raw, d)
        const done: string[] = []
        for (const x of answers)
          if (x.date === d && x.row !== leave && x.open(r)) {
            r = x.write(r)
            done.push(x.row)
          }
        return { raw: r, rows: done }
      }
    }))
  return out
}

/** A morning with nothing asked. */
const NOTHING: Omit<MorningListInput, 'date'> = { checkin: null, days: [], worse: null, behind: [], sessions: [], holidays: [], series: [], dayType: 'zwykly', lighter: false, deadlines: [], order: null, sideB: null, goals: null, boundary: null }

/**
 * How „Zatwierdź” closes each of `days` with your answers as they stand; a day it leaves open – not here. „Co poprawić” counts the week with these days closed so
 * (T6889, `morningHabits`): the click that closes Friday never finds a fix in it after the row „Strona B” was written.
 */
export const morningClosing = (date: string, days: readonly MorningDay[], picks: MorningPicks = {}): Record<string, CloseHow> =>
  Object.fromEntries(morningWrite({ ...NOTHING, date, days }, picks).closes.map((c) => [c.date, c.how]))

/** Whether the click writes the row „Strona B” („pomiń”, the table seen) – then the week is counted once more just before it (`fixesLeave`). */
export const writesSideB = (w: Pick<MorningWrite, 'files'>): boolean => w.files.some((f) => f.asks.includes(SIDE_B_ROW))

/**
 * The week counted at the click itself, after its closes (T6890): `fixes` – what „Co poprawić” has now (undefined – no such row any more). A list the row did not
 * show – or one not known – leaves the row unwritten: `row` – for `MorningFileEdit.edit`, `why` – the words. Null – written as shown.
 */
export function fixesLeave(fixes: readonly WeekFix[] | null | undefined): { row: string; why: string } | null {
  const w = fixesWait({ fixes })
  return w && { row: SIDE_B_ROW, why: `Strona B tygodnia czeka: ${fixes ? w.label : w.why}.` }
}

/** The state in the card's header: „do decyzji 5”, „zatwierdzony”, „do zatwierdzenia” (`approved` – by you, by the first work block, or null); `accepted` – the check-in accepted itself (D1111). */
export function morningHeadText(o: { rows: number; approved: 'you' | 'auto' | null; toApprove: boolean; accepted?: boolean }): string {
  const waits = o.rows > 0 ? `do decyzji ${o.rows}` : null
  const said = o.approved ? [o.approved === 'you' ? 'zatwierdzony' : 'zatwierdzony sam', ...(waits ? [waits] : [])].join(' · ') : (waits ?? (o.toApprove ? 'do zatwierdzenia' : 'nic do decyzji'))
  return o.accepted ? `${said} · ${CHECKIN_ACCEPTED_SHORT}` : said
}

/** The rows that wait for a decision (D1111: not the ones that only say something). */
export const decisions = (rows: readonly MorningRow[]): MorningRow[] => rows.filter((r) => !r.info)

/** The toast after „Zatwierdź”: „Zapisano 5 odpowiedzi”; some not written – „Zapisano 2 z 5 odpowiedzi – reszta czeka”; the approval alone – „Plan zatwierdzony”. */
export function morningSavedText(o: { written: number; of: number; approved: boolean; boundary: string | null }): string {
  const answers = (n: number) => `${n} ${plural(n, 'odpowiedź', 'odpowiedzi', 'odpowiedzi')}`
  if (o.of === 0 || (o.written === 0 && o.approved)) return o.boundary ? `Plan zatwierdzony · granica ${o.boundary}` : 'Plan zatwierdzony'
  if (o.written < o.of) return `Zapisano ${o.written} z ${answers(o.of).replace('odpowiedź', 'odpowiedzi')} – reszta czeka`
  return `Zapisano ${answers(o.written)}`
}

/** The words of „Cofnij” when a part of the click stays (the card's toast, the bar). */
export const MORNING_PART_BACK = 'Cofnięto to, co się dało – reszta poranka zostaje.'
/** … and when a part could not be taken back now: it has its own „Cofnij” (the phone has no Ctrl+Z). */
export const MORNING_UNDO_LEFT = 'Poranek nie jest jeszcze cofnięty w całości.'

// ---- D1109: „Zatwierdź” on the bar

/** The bar's button and what it says while it writes. */
export const MORNING_APPROVE_TEXT = 'Zatwierdź'
export const MORNING_WRITING_TEXT = 'Zapisuję…'
/** Your answers chosen on the card wait there with its „Zatwierdź” – the bar only opens it. */
export const MORNING_OWN_TEXT = 'Zaznaczone odpowiedzi czekają na karcie „Plan poranny”.'
/** An answer met a change of another device – the question waits in the window, the rest stays unwritten. */
export const MORNING_MET = 'Zmiana spotkała się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.'

/** The most things „Zapisze: …” of the bar names – the first ones are of you and of the days before, then the boundary (`MorningWrite.words`). */
export const BAR_WORDS_MAX = 4
/** The most rows „Bez odpowiedzi zostaje: …” of the bar names. */
export const BAR_WAITS_MAX = 2

const cut = (list: readonly string[], max: number, join: string, rest: (n: number) => string) => (list.length <= max + 1 ? list.join(join) : `${list.slice(0, max).join(join)} ${rest(list.length - max)}`)

/**
 * What the bar's „Zatwierdź” writes, said beside it as the card says it (D1108, D1109): „Zapisze: check-in jak zwykle, wczoraj jak zapisano, granica 17:45” and the
 * rows left without an answer; `text` – cut to a line or two („… i jeszcze 3 bez zmian”), `whole` – all of it (for a reader of the screen).
 */
export function morningBarDetail(w: Pick<MorningWrite, 'words' | 'waits'>): { text: string; whole: string } {
  // D1129: why a row waits though nothing was chosen on it – the fixes of the week have a button of their own on the card.
  const waits = w.waits.map((x) => (x.why ? `${x.label} (${x.why})` : x.label))
  // The list itself is on the card – where the bar names it, what may still come to it is said too, in the card's sentence (T6897).
  const named = waits.length <= BAR_WAITS_MAX + 1 ? w.waits : w.waits.slice(0, BAR_WAITS_MAX)
  const more = (list: MorningWrite['waits']) => list.flatMap((x) => x.more ?? []).join(' ')
  const say = (words: string, left: string, after: string) => [words && `Zapisze: ${words}.`, left && `Bez odpowiedzi zostaje: ${left}${after && '.'}`, after].filter(Boolean).join(' ')
  return {
    text: say(cut(w.words, BAR_WORDS_MAX, ', ', (n) => `i jeszcze ${n} bez zmian`), cut(waits, BAR_WAITS_MAX, ' · ', (n) => `i jeszcze ${n}`), more(named)),
    whole: say(w.words.join(', '), waits.join(' · '), more(w.waits))
  }
}

/** The answers that leave everything as it is, by the kind of the row (`morningRows`: the ones chosen beforehand); a day not closed – none: its answer is always one of yours. */
const UNCHANGED: Readonly<Record<string, string>> = { [CHECKIN_ROW]: 'usual', [WORSE_ROW]: 'no', behind: 'keep', session: 'yes', holiday: 'yes', series: 'keep', [LIGHTER_ROW]: 'keep', deadline: 'skip', [ORDER_ROW]: 'leave', [SIDE_B_ROW]: 'skip', [GOALS_ROW]: 'later' }

/**
 * The rows with an answer of yours other than „bez zmian” on the card (D1109): the bar, which writes only „bez zmian”, never approves over them. `queue` – the open
 * list „Sprawy do planu” (`QUEUE_ROW`).
 */
export function ownRows(picks: MorningPicks, queue: readonly string[] | null): string[] {
  const rows = Object.entries(picks.choice ?? {}).flatMap(([row, a]) => (UNCHANGED[row.split(':')[0]!] === a ? [] : [row]))
  return queue ? [...rows, QUEUE_ROW] : rows
}
