/**
 * The caption of energy live (N19, D593, D594): „najniższa energia 52 → 44 (G)” – the lowest energy of the day before a change not written yet
 * (a drag, an edge, the window of a tile's cost) and with it, the pool that is the lowest after it in the letter of the tiles (G · E · B · C).
 * A day counted from the assumed check-in (a day to come, today before its own) says „· przyjęte” (D593, as beside the curve); a number that is
 * not the newest change's yet (the newest is being counted) is dimmed; a change that does not change the lowest says nothing (D594, as the line
 * after a change, D529). The numbers come from `useTrialLowest` (`plan/trialEnergy.ts`).
 */
import { cx } from '../../components/ui'
import { Whole } from '../../components/Whole'
import { ASSUMED_CAPTION, POOL_LETTER } from './energyDraw'
import type { TrialShown } from './trialEnergy'

type Trial = Pick<TrialShown, 'before' | 'after' | 'pool' | 'assumed'>

/** The parts of the caption: the words before the numbers, the numbers „52 → 44 (G)” (one whole), the words after them; null – nothing to say. */
function trialParts(t: Trial | null): { lead: string; numbers: string; tail: string } | null {
  if (!t || t.after === t.before) return null
  return { lead: 'najniższa energia ', numbers: `${t.before} → ${t.after} (${POOL_LETTER[t.pool]})`, tail: t.assumed ? ` · ${ASSUMED_CAPTION}` : '' }
}

/** The words of the caption; null – nothing to say (D594: the lowest stays as it is). */
export function trialText(t: Trial | null): string | null {
  const p = trialParts(t)
  return p && p.lead + p.numbers + p.tail
}

/**
 * The caption as a line of a hint (`className` places it; dimmed while the newest change is counted). T5862: only the numbers are a whole (`num`,
 * `<Whole>`) – the caption wraps between its words in a narrow column („Tydzień”, the phone's 96 px), never cut by it.
 */
export function TrialCaption({ shown, className, testId = 'energy-trial' }: { shown: TrialShown | null; className?: string; testId?: string }) {
  const p = trialParts(shown)
  if (!p) return null
  return (
    <span className={cx(shown!.fresh ? 'text-fg' : 'text-muted', className)} data-testid={testId} data-fresh={shown!.fresh ? 'true' : 'false'} data-after={shown!.after} data-before={shown!.before} data-pool={shown!.pool}>
      {p.lead}
      <Whole className="num">{p.numbers}</Whole>
      {p.tail}
    </span>
  )
}
