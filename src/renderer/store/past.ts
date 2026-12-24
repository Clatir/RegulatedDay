/**
 * D1114: the past of a day corrected from the window – one way for the axis of „Dziś”, the columns of „Tydzień” and „3 dni”, the panel and the phone. The
 * main process judges and writes it whole (`pastChange`); what it did stands 10 s as a line with „Cofnij” over the axis it was done on. The line goes only
 * once the change is taken back: a refusal that may pass keeps it, one for good (`clickGone` – you changed the block since) says why and lets it go.
 */
import type { PastResult, TimerResult } from '@shared/api'
import type { PastAct, PastHours, PastUndo } from '@shared/engine/pastFix'
import { UNDO_DONE } from '../lib/undoStack'
import { reloadData } from './data'
import { showGroupLine, UndoNotDone, type GroupAnswer, type GroupView } from './groupLine'
import { toast, undoToast } from './ui'

/** The change sent; null – not made (said: „`not`: why”). */
export async function sendPast(day: string, act: PastAct, not = 'Nie poprawiono'): Promise<PastResult | null> {
  let r: PastResult
  try {
    r = await window.rd.pastChange(day, act)
  } catch (e) {
    console.warn('Poprawka przeszłości: zapis nie powiódł się', e)
    toast(`${not} – sprawdź oś.`, 'error')
    return null
  }
  if (!r.ok) {
    toast(`${not}: ${r.why ?? 'nie udało się zapisać'}`, 'error', 6000)
    // The axis may show what is no longer there.
    await reloadData()
    return null
  }
  await reloadData()
  return r
}

/** Its „Cofnij”: `UNDO_DONE`, or the words of a refusal for good; not taken back for now – said, `UndoNotDone`. */
export async function undoPast(u: PastUndo): Promise<GroupAnswer> {
  let r: TimerResult
  try {
    r = await window.rd.undoPastChange(u)
  } catch (e) {
    console.warn('Poprawka przeszłości: cofnięcie nie powiodło się', e)
    toast('Nie cofnięto – sprawdź oś.', 'error')
    throw new UndoNotDone()
  }
  if (!r.ok) {
    const said = `Nie cofnięto: ${r.why ?? 'nie udało się zapisać'}`
    if (r.code === 'clickGone') return said
    toast(said, 'error', 6000)
    throw new UndoNotDone()
  }
  await reloadData()
  return UNDO_DONE
}

/** A change of the past with its line in `view`: `text` – from the hours as written. False – not made. */
export async function changePast(view: GroupView, day: string, act: PastAct, text: (hours: PastHours) => string): Promise<boolean> {
  const r = await sendPast(day, act)
  if (!r) return false
  const { undo, hours } = r
  if (undo && hours) showGroupLine(view, { text: text(hours), undo: () => undoPast(undo) })
  return true
}

/** The blocks put in at hours gone by, still to be told of by „Dodano blok · Cofnij” (`newBlocksToast`). */
const added = new Map<string, PastUndo>()
/** The blocks this window put in so – told apart only until the day read again says it itself (`addedPast`, `pastAddsSeen`). */
const mine = new Set<string>()
const keyOf = (date: string, id: string): string => `${date}/${id}`

/** A block put into a day at hours gone by: in the plan and done. False – not made (said). */
export async function addPast(date: string, act: Extract<PastAct, { k: 'add' }>): Promise<boolean> {
  const key = keyOf(date, act.block.id)
  // Before the day is read again: what it says from then on is the word (`pastAddsSeen`), never this.
  mine.add(key)
  const r = await sendPast(date, act)
  if (!r) {
    mine.delete(key)
    return false
  }
  if (r.undo) added.set(key, r.undo)
  return true
}

/** Whether this window put the block in at hours gone by (for the moment before the day read again says so). */
export const wasPastAdd = (date: string, id: string): boolean => mine.has(keyOf(date, id))

/**
 * The day read again has the run of these blocks: from now on only what it says counts. A block put in after the fact and dragged ahead since (its run off
 * the day, D706) is a plan again – its hours in the panel are the plan's.
 */
export function pastAddsSeen(date: string, ids: Iterable<string>): void {
  for (const id of ids) mine.delete(keyOf(date, id))
}

/** „Usuń” of blocks put in after the fact: out of the plan with all they ran (nothing „poza planem” stays) – its „Cofnij”; null – not made (said). */
export async function removePastAdds(date: string, ids: readonly string[]): Promise<(() => Promise<GroupAnswer>) | null> {
  const r = await sendPast(date, { k: 'remove', blocks: [...ids] }, 'Nie usunięto')
  const undo = r?.undo
  return undo ? () => undoPast(undo) : null
}

/** What takes back such a block with its facts – once: the message told of it holds it from then on. Null – none (a plan's block, or told already). */
export function takePastAdd(date: string, id: string): PastUndo | null {
  const u = added.get(keyOf(date, id)) ?? null
  added.delete(keyOf(date, id))
  return u
}

/**
 * A message of changes of the past with one „Cofnij” of all – „Dodano blok – odbyty”, „Usunięty: Posiłek” (`undos` – each its own; `also` – takes back
 * what went with them the ordinary way). Not taken back for now – the message stands again (the phone has no Ctrl+Z to try it with).
 */
export function pastToast(text: string, undos: ReadonlyArray<() => Promise<GroupAnswer>>, also?: () => unknown): void {
  let left = [...undos]
  let done = also != null
  const offer = (): void =>
    void undoToast(text, async () => {
      try {
        for (const u of undos) {
          if (!left.includes(u)) continue
          const said = await u()
          left = left.filter((x) => x !== u)
          if (typeof said === 'string') toast(said)
          else done = true
        }
      } catch (e) {
        if (!(e instanceof UndoNotDone)) throw e
        offer()
        return undefined
      }
      await also?.()
      // Refused for good, each of them (said): nothing was taken back.
      return done ? UNDO_DONE : undefined
    })
  offer()
}
