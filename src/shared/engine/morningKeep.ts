/**
 * What the morning plan's „Zatwierdź” writes (D1076): the answer „bez zmian” to every card of the plan not answered yet, then the boundary's approval.
 * „Bez zmian” is the plan as its template made it – nothing added, nothing taken away without a click: the session asked of stays („Tak”), the
 * holiday's sessions and lectures stay („Tak, zostaw”), the occurrence of a series stays („Zostaw”), yesterday's block left behind runs on („Zostaw”),
 * the day's type stays („Rozumiem”), the sprawy of „Terminy” are left out today („Pomiń”), the order of the blocks stays („Zostaw” of „Ułóż pod
 * energię”), no „Gorszy dzień” („×” – „Nie dziś”). Each card answered another way first is gone from the plan – and from here. A card with no such
 * answer (the calibration – its „Później” counts a deferral, D568; the notices; the queue's choice) is not „Zatwierdź”'s, nor the check-in.
 * Pure: the card's button, its words beforehand and the palette's „Zatwierdź plan” (Ctrl K) read one answer – the write is `approveMorning`.
 */
import { dayRaw, setAsked, setSessionAnswer, type Raw } from '../data/dayEdits'
import { deadlineSkippedRaw } from './caseDates'
import { behindAskKey } from './morning'
import { seriesAnswerRaw } from './series'
import { WORSE_DAY_ASKED } from './worseDay'

/** The key of the morning plan's answer „Zostaw” to „Ułóż pod energię” in the day's `asked` (D377). */
export const ENERGY_ORDER_ASKED = 'energyOrder'

/** The cards of the plan waiting for an answer, as the card shows them (names counted by the window). */
export interface MorningKeepInput {
  date: string
  /** „Gorszy dzień?” proposed (D570) and not answered. */
  worseDay: boolean
  /** Yesterday's blocks left running behind (D715 – `behindQuestions`): their day, id and name. */
  behind: ReadonlyArray<{ day: string; block: string; name: string }>
  /** The sessions asked of today (`sessionQuestions`). */
  sessions: ReadonlyArray<{ id: string; name: string }>
  /** The holidays ahead asked of (`holidayQuestions`) – each in its own day's file. */
  holidays: ReadonlyArray<{ date: string }>
  /** The occurrences of series asked of today (D382 – `seriesQuestions`), with their names. */
  series: ReadonlyArray<{ blockId: string; name: string }>
  /** „Wczoraj był zjazd stacjonarny – może lżejszy dzień?” (`lighterDay`). */
  lighter: boolean
  /** The sprawy of the card „Terminy” (D409). */
  deadlines: readonly string[]
  /** „Ułóż pod energię” proposed (D369) and not left. */
  energyOrder: boolean
}

/** What „Zatwierdź” writes besides the approval. */
export interface MorningKeep {
  /** Its words beforehand, one per card in the card's order („Sesja NY – jak w planie”); empty – no card to answer. */
  parts: string[]
  /** Today's file with every answer of today – null: none. */
  today: ((raw: Raw | null) => Raw) | null
  /** The other days' files (the holidays ahead): each day's answer. */
  days: Array<{ date: string; edit: (raw: Raw | null) => Raw }>
}

const ddmm = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}`

export function morningKeep(i: MorningKeepInput): MorningKeep {
  const parts: string[] = []
  const today: Array<(raw: Raw) => Raw> = []
  if (i.worseDay) {
    parts.push('gorszy dzień – nie')
    today.push((r) => setAsked(r, WORSE_DAY_ASKED, 'no'))
  }
  for (const b of i.behind) {
    parts.push(`„${b.name}” – biegnie dalej`)
    today.push((r) => setAsked(r, behindAskKey(b.day, b.block), 'keep'))
  }
  for (const s of i.sessions) {
    parts.push(`Sesja ${s.name} – jak w planie`)
    today.push((r) => setSessionAnswer(r, s.id, 'yes'))
  }
  const days = i.holidays.map((h) => {
    parts.push(`święto ${ddmm(h.date)} – jak w planie`)
    return { date: h.date, edit: (raw: Raw | null) => setAsked(dayRaw(raw, h.date), 'holiday', 'yes') }
  })
  for (const s of i.series) {
    parts.push(`${s.name} – jak w planie`)
    today.push((r) => seriesAnswerRaw(r, i.date, s.blockId, true))
  }
  if (i.lighter) {
    parts.push('typ dnia – bez zmian')
    today.push((r) => setAsked(r, 'lighterDay', 'seen'))
  }
  if (i.deadlines.length) {
    parts.push('Terminy – pominięte')
    for (const id of i.deadlines) today.push((r) => deadlineSkippedRaw(r, i.date, id))
  }
  if (i.energyOrder) {
    parts.push('kolejność – bez zmian')
    today.push((r) => setAsked(r, ENERGY_ORDER_ASKED, 'leave'))
  }
  return { parts, today: today.length ? (raw) => today.reduce((r, f) => f(r), dayRaw(raw, i.date)) : null, days }
}

/** The words of „Zatwierdź” beforehand (D1076): „Sesja NY – jak w planie · Terminy – pominięte”; empty – nothing but the approval. */
export const keepText = (k: Pick<MorningKeep, 'parts'>): string => k.parts.join(' · ')
