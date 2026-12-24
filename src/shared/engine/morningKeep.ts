/**
 * What the morning plan's „Zatwierdź” writes (D1076): the answer „bez zmian” to every card of the plan not answered yet, then the boundary's approval.
 * „Bez zmian” is the plan as its template made it – nothing added, nothing taken away without a click: the session asked of stays („Tak”), the
 * holiday's sessions and lectures stay („Tak, zostaw”), the occurrence of a series stays („Zostaw”), yesterday's block left behind runs on („Zostaw”),
 * the day's type stays („Zostaw” of the day after a „zjazd”), the sprawy of „Terminy” are left out today („Pomiń”), the order of the blocks stays („Zostaw” of „Ułóż pod
 * energię”), no „Gorszy dzień” („×” – „Nie dziś”). Each card answered another way first is gone from the plan – and from here; one answered
 * after these words were made (its write going, the view not refreshed yet) is left alone at the click – the file as it is then says (`files`). A card with no such
 * answer (the calibration – its „Później” counts a deferral, D568; the notices; the queue's choice) is not „Zatwierdź”'s, nor the check-in.
 * Pure: the card's button, its words beforehand and the palette's „Zatwierdź plan” (Ctrl K) read one answer – the write is `approveMorning`.
 */
import { dayRaw, isRaw, setAsked, setSessionAnswer, type Raw } from '../data/dayEdits'
import { WORSE_DAY_KEY } from '../model/worseDay'
import { deadlineAskKey, deadlineSkippedRaw } from './caseDates'
import { behindAskKey } from './morning'
import { seriesAnswerRaw, seriesAskKey } from './series'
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
  /**
   * The days' files it answers in – today's first, then the holidays' ahead (each in its own file). `edit` writes over the file as it is at the click
   * only the cards with no answer in it yet: a card answered meanwhile (its button's write still going, the view not yet refreshed, another computer)
   * keeps that answer – never overwritten, never in the click's „Cofnij”. `cards` – how many cards it answered (0 – the file stays as it is).
   */
  files: Array<{ date: string; edit: (raw: Raw | null) => { raw: Raw; cards: number } }>
}

/** One card's answer „bez zmian” in a day's file: whether the card still waits there (no answer to its key yet) and the answer. */
interface KeepAnswer {
  date: string
  /** Its card – the index of its words in `parts` (the card „Terminy” answers each of its sprawy). */
  part: number
  open: (raw: Raw) => boolean
  write: (raw: Raw) => Raw
}

const ddmm = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}`
const askedOf = (raw: Raw): Raw => (isRaw(raw.asked) ? raw.asked : {})
/** No answer to `key` in the day's `asked` yet. */
const unasked = (key: string) => (raw: Raw) => askedOf(raw)[key] == null

export function morningKeep(i: MorningKeepInput): MorningKeep {
  const parts: string[] = []
  const answers: KeepAnswer[] = []
  const card = (words: string, ...list: Array<Omit<KeepAnswer, 'part'>>) => {
    parts.push(words)
    for (const a of list) answers.push({ ...a, part: parts.length - 1 })
  }
  const date = i.date
  // Accepted (its mark in the file – also one taken back since, which answers „no” itself) or answered: the proposal is gone.
  if (i.worseDay) card('gorszy dzień – nie', { date, open: (r) => r[WORSE_DAY_KEY] == null && unasked(WORSE_DAY_ASKED)(r), write: (r) => setAsked(r, WORSE_DAY_ASKED, 'no') })
  for (const b of i.behind) card(`„${b.name}” – biegnie dalej`, { date, open: unasked(behindAskKey(b.day, b.block)), write: (r) => setAsked(r, behindAskKey(b.day, b.block), 'keep') })
  for (const s of i.sessions)
    card(`Sesja ${s.name} – jak w planie`, { date, open: (r) => !isRaw(r.sessions) || r.sessions[s.id] == null, write: (r) => setSessionAnswer(r, s.id, 'yes') })
  for (const h of i.holidays) card(`święto ${ddmm(h.date)} – jak w planie`, { date: h.date, open: unasked('holiday'), write: (r) => setAsked(r, 'holiday', 'yes') })
  for (const s of i.series) card(`${s.name} – jak w planie`, { date, open: unasked(seriesAskKey(s.blockId)), write: (r) => seriesAnswerRaw(r, date, s.blockId, true) })
  if (i.lighter) card('typ dnia – bez zmian', { date, open: unasked('lighterDay'), write: (r) => setAsked(r, 'lighterDay', 'seen') })
  if (i.deadlines.length) card('Terminy – pominięte', ...i.deadlines.map((id) => ({ date, open: unasked(deadlineAskKey(id)), write: (r: Raw) => deadlineSkippedRaw(r, date, id) })))
  if (i.energyOrder) card('kolejność – bez zmian', { date, open: unasked(ENERGY_ORDER_ASKED), write: (r) => setAsked(r, ENERGY_ORDER_ASKED, 'leave') })
  const dates = [...new Set([date, ...answers.map((a) => a.date)])].filter((d) => answers.some((a) => a.date === d))
  const files = dates.map((d) => ({
    date: d,
    edit: (raw: Raw | null) => {
      let r = dayRaw(raw, d)
      const done = new Set<number>()
      for (const a of answers)
        if (a.date === d && a.open(r)) {
          r = a.write(r)
          done.add(a.part)
        }
      return { raw: r, cards: done.size }
    }
  }))
  return { parts, files }
}

/** The words of „Zatwierdź” beforehand (D1076): „Sesja NY – jak w planie · Terminy – pominięte”; empty – nothing but the approval. */
export const keepText = (k: Pick<MorningKeep, 'parts'>): string => k.parts.join(' · ')
