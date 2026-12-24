/**
 * What the card „Plan poranny” holds that is not written yet, told to the main process (D1109): the bar's „Zatwierdź” writes only „bez zmian” – it waits for an
 * answer of yours chosen on the card and leaves out the days put off by „Pomiń dni”. Told at the start of the window (a reload drops the answers) and at each
 * change, from whichever screen; the bar judges the rows itself (one answered meanwhile elsewhere waits for nothing).
 */
import { ownRows } from '@shared/engine/morningList'
import { useUi } from './ui'

type Held = { date: string; own: string[]; skipDays: boolean }

/** The card's state of the newest day it holds something of; null – nothing. */
export function morningHeld(ui: Pick<ReturnType<typeof useUi.getState>, 'morning' | 'unclosedSkipped'>): Held | null {
  const { morning, unclosedSkipped } = ui
  const own = morning ? ownRows(morning.picks, morning.queue) : []
  const date = [...(own.length ? [morning!.date] : []), ...(unclosedSkipped ? [unclosedSkipped] : [])].sort().at(-1)
  return date ? { date, own: morning?.date === date ? own : [], skipDays: unclosedSkipped === date } : null
}

/** Tells the main process now and at each change; the answer ends it. */
export function tellMorningHeld(): () => void {
  let told = ''
  const tell = () => {
    const held = morningHeld(useUi.getState())
    const key = JSON.stringify(held)
    if (key === told) return
    told = key
    void window.rd.morningCard(held).catch(() => undefined)
  }
  tell()
  return useUi.subscribe((s, prev) => {
    if (s.morning !== prev.morning || s.unclosedSkipped !== prev.unclosedSkipped) tell()
  })
}
