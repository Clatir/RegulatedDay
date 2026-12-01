/**
 * Kopiowanie bloków Ctrl+C / Ctrl+V (D707) – what a paste takes: the blocks copied (their days and ids, „Dziś”, „Tydzień”, „3 dni”; also several at once)
 * go onto the day chosen at the same hours – the hour of each one's plan (a block after another or beside one – where its plan puts it). The copy takes
 * all but the run (the name, the category, the variant, the cost, the length, the hour, the steps unticked, the note, the links – `engine/copy.ts`
 * `blockCopy`, as Ctrl + drag, D513) and is a block of yours (never of a series or a template). Left out: a block of a layer (a session, a lecture, a class
 * of a „zjazd” – its day's layer makes it), one of no hour, one no longer in its day's plan. Pure – the window writes it (`plan/blockPaste.ts`).
 */
import type { PlanBlock } from '../model/plan'
import { plannedStart } from './parallel'

/** A block of the clipboard: its day and its id. */
export interface ClipKey {
  date: string
  id: string
}

/** Why a copied block is not pasted (the words of the line after „pominięto N: …”). */
export type PasteSkip = 'sesja' | 'wykład' | 'zjazd' | 'bez godziny' | 'nie ma w planie'

/** What a paste takes: each block with its day and the hour it goes to (logical minutes), in the order copied; and why the others are left out. */
export interface PasteJudged {
  take: Array<{ date: string; block: PlanBlock; startMin: number }>
  skipped: PasteSkip[]
}

const LAYER: Partial<Record<PlanBlock['origin'], PasteSkip>> = { session: 'sesja', lecture: 'wykład', zjazd: 'zjazd' }

/** The blocks of `keys` a paste takes (`days` – each source day's plan as counted; a day missing – its blocks are not in the plan). */
export function pasteJudge(days: ReadonlyMap<string, { ctx: { plan: readonly PlanBlock[] } }>, keys: readonly ClipKey[]): PasteJudged {
  const out: PasteJudged = { take: [], skipped: [] }
  const seen = new Set<string>()
  for (const k of keys) {
    const key = `${k.date}|${k.id}`
    if (seen.has(key)) continue
    seen.add(key)
    const plan = days.get(k.date)?.ctx.plan
    const b = plan?.find((x) => x.id === k.id)
    if (!plan || !b) {
      out.skipped.push('nie ma w planie')
      continue
    }
    const layer = LAYER[b.origin]
    if (layer) {
      out.skipped.push(layer)
      continue
    }
    const start = plannedStart(b, new Map(plan.map((x) => [x.id, x])))
    if (start == null) {
      out.skipped.push('bez godziny')
      continue
    }
    out.take.push({ date: k.date, block: b, startMin: start })
  }
  return out
}

/** The text of the clipboard of the system after Ctrl+C of blocks: one line each – „10:00–11:00 Pisanie”. */
export const clipText = (blocks: ReadonlyArray<{ startMin: number; endMin: number; name: string }>, clock: (m: number) => string): string =>
  blocks.map((b) => `${clock(b.startMin)}–${clock(b.endMin)} ${b.name}`).join('\n')
