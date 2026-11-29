/**
 * „Też w szablonie „X”” (D640) – the button of a tile's window of cost in „Dziś”, „3 dni” and „Tydzień”: the cost the block has on its day goes to its block
 * in the template's version that makes the day, from that day on (`templateWithCost`, T2970–T2973). One edit of the template's record in the turn of the
 * window's saves – from the template as it is then; „Cofnij” in the toast (and Ctrl+Z, N23) writes the record as it was before it.
 */
import type { RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { templateWithCost, tileTemplateOf } from '@shared/engine/templateCost'
import { plDayMonth } from '@shared/format'
import type { Costs } from '@shared/model/categories'
import { templateJson } from '@shared/model/defaults'
import { costsText } from '@shared/model/blockCosts'
import { costSteps, templateFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { addDays } from '@shared/time/zone'
import { BROKEN_FILE_TEXT, brokenRels, editOf, isSaved, rawRecord, saveAnswer, saveRecord, trySaveWith, unreadableRels, type SaveAnswer, type SendState } from '../../store/data'
import { undoToast } from '../../store/ui'

/** What the window of a tile knows of the template of its block: its name (the button says it), whether it has the cost already, and the save. */
export interface TileTemplate {
  name: string
  /** The template gives this cost (null – „jak podkategoria”) from the block's day on already: the button has nothing to do. */
  holds: (costs: Costs | null) => boolean
  save: (costs: Costs | null) => Promise<SaveAnswer>
}

/**
 * The block of the day `date` as the template's button sees it (none – no button, D640). `today` – the logical day of the view: the one day both the
 * button's state and its write count from.
 */
export function tileTemplate(templates: readonly Template[], b: Pick<PlanBlock, 'id' | 'origin' | 'sourceId'> | null | undefined, date: string, today: string): TileTemplate | undefined {
  const target = tileTemplateOf(templates, b, date)
  if (!target) return undefined
  const at = { date, blockId: target.block.id, today }
  return {
    name: target.template.name,
    holds: (costs) => {
      const r = templateWithCost(target.template, at, costs)
      return typeof r !== 'string' && r.template === target.template
    },
    save: (costs) => saveTemplateCost({ templateId: target.template.id, date, blockId: target.block.id }, costs, { today })
  }
}

/** The template's block a cost goes to: the template, the day of the block (the change is from it, never before today) and the block's id in the version. */
export interface TemplateCostTarget {
  templateId: string
  date: string
  blockId: string
}

/**
 * Writes the cost (null – „jak podkategoria”) to the template's block in the turn of the window's saves; `today` – the logical day of the view (the
 * button's). True – written, or nothing to write (the template has it already); refused – the toast says why (the template archived, the block gone).
 */
export async function saveTemplateCost(t: TemplateCostTarget, costs: Costs | null, o: { today: string }): Promise<SaveAnswer> {
  const rel = paths.record('template', t.templateId)
  const made: { before: RawRecord | null; after: RawRecord | null; name: string; from: string } = { before: null, after: null, name: '', from: '' }
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(() => {
    if (brokenRels([rel]).length) throw new Error(BROKEN_FILE_TEXT)
    const raw = rawRecord(rel)
    const tpl = raw ? templateFrom(raw) : null
    if (!raw || !tpl) throw new Error(unreadableRels([rel]).length ? 'nie mogę teraz odczytać szablonu – spróbuj za chwilę.' : 'tego szablonu już nie ma.')
    const r = templateWithCost(tpl, { date: t.date, blockId: t.blockId, today: o.today }, costs)
    if (typeof r === 'string') throw new Error(r)
    if (r.template === tpl) return []
    made.before = raw
    made.after = templateJson(r.template, raw)
    made.name = tpl.name
    made.from = r.from
    return [editOf(rel, raw, made.after)]
  }, state)
  const { before, after } = made
  if (!before || !after) return out == null ? false : true
  if (isSaved(out)) undoToast(`Zapisano koszt w szablonie „${made.name}” od ${made.from === o.today ? 'dziś' : plDayMonth(made.from)}`, () => saveRecord(rel, after, before), { redo: true })
  return saveAnswer(out, state)
}

/**
 * The note of „Szablony” on a block whose cost changed from dates inside its version (D640): the cost of each period of the version shown (from
 * `shownFrom`, the date of „Zmiany od”, to `nextFrom` – the start of the next version, none – no end) before its last step, then the block's own from it;
 * the part „od …” left out when the next version starts by then. None – no step reaches those days. The tile and the window say the cost of the day shown.
 */
export function costsBeforeNote(b: Pick<PlanBlock, 'costs' | 'costsFrom'>, shownFrom: string, nextFrom: string | null = null): string | null {
  const steps = costSteps(b, shownFrom)
  if (!steps.length || (nextFrom != null && nextFrom <= shownFrom)) return null
  const text = (c: Costs | null) => (c ? costsText(c) : 'jak podkategoria')
  const parts: string[] = []
  for (const s of steps) {
    if (nextFrom != null && s.until >= nextFrom) {
      parts.push(`do ${plDayMonth(addDays(nextFrom, -1))}: ${text(s.costs)}`)
      return `Koszt bloku – ${parts.join('; ')}.`
    }
    parts.push(`do ${plDayMonth(addDays(s.until, -1))}: ${text(s.costs)}`)
  }
  parts.push(`od ${plDayMonth(steps.at(-1)!.until)}: ${text(b.costs)}`)
  return `Koszt bloku – ${parts.join('; ')}.`
}
