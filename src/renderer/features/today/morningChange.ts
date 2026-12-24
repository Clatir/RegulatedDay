/**
 * D1113: the two changes of a late morning the main process makes in one step – „Wstałem teraz” and „Zastosuj” of „Wstałeś później?” – said in the
 * window: one line with one „Cofnij”, whole or not at all.
 */
import type { TimerResult } from '@shared/api'
import type { LateWakeShown } from '@shared/engine/lateWakeApply'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { toast, undoToast } from '../../store/ui'

interface Made<U> extends Pick<TimerResult, 'ok' | 'why'> {
  text: string
  undo: U | null
}

const failed = (e: unknown) => ({ ok: false as const, why: e instanceof Error ? e.message : String(e), code: undefined })

/** Makes the change and says it; false – not made (`no` – how the refusal begins). */
async function say<U>(make: () => Promise<Made<U>>, undo: (change: U) => Promise<Pick<TimerResult, 'ok' | 'why' | 'code'>>, no: string): Promise<boolean> {
  const r = await make().catch((e: unknown): Made<U> => ({ ...failed(e), text: '', undo: null }))
  const change = r.undo
  if (!r.ok || !change) {
    toast(`${no}: ${r.why ?? 'spróbuj za chwilę'}`, 'error', 6000)
    return false
  }
  const back = async (): Promise<typeof UNDO_DONE | typeof UNDO_KEPT | undefined> => {
    const u = await undo(change).catch(failed)
    if (u.ok) return UNDO_DONE
    const why = `Nie cofnięto: ${u.why ?? 'spróbuj za chwilę'}`
    // Refused for good (you changed the morning since) – the change leaves the stack; a failure keeps it, with „Cofnij” for another try.
    if (u.code === 'clickGone') return void toast(why, 'error', 8000)
    toast(why, 'error', 8000, { label: 'Cofnij', run: back })
    return UNDO_KEPT
  }
  undoToast(r.text, back)
  return true
}

export const sayWokeNow = (day: string): Promise<boolean> =>
  say(
    () => window.rd.wokeNow(day),
    (u) => window.rd.undoWokeNow(u),
    'Nie zmieniono pobudki'
  )

export const sayLateWake = (day: string, shown: LateWakeShown): Promise<boolean> =>
  say(
    () => window.rd.lateWake(day, shown),
    (u) => window.rd.undoLateWake(u),
    'Nie przesunięto poranka'
  )
