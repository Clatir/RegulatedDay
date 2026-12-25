/**
 * „Zapisz na stałe w szablonie „X”” (D640, D649) – the template's button of a tile's window of cost in „Dziś”, „3 dni” and „Tydzień” and of the panel's length
 * in „Dziś”: the cost or the length the block has on its day goes to its block in the template's version that makes the day, from that day on
 * (`templateWithCost`, `templateWithDuration`, T2970–T2973, T3024). One edit of the template's record in the turn of the window's saves – from the template as
 * it is then; „Cofnij” in the toast (and Ctrl+Z, N23) writes the record as it was before it.
 */
import type { RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { templateWithCost, templateWithDuration, tileTemplateOf, type TemplateCostChange } from '@shared/engine/templateCost'
import { fromWords, linkedOn, stayedWords } from '@shared/engine/templatePermanent'
import { durationLabel, logicalClock, plDayMonth } from '@shared/format'
import type { Costs } from '@shared/model/categories'
import { templateJson } from '@shared/model/defaults'
import { costsText } from '@shared/model/blockCosts'
import { costSteps, dayFileFrom, durationSteps, placeOf, placeSteps, templateBlockIn, templateCostsOn, templateDurationOn, templateFrom, type BlockPlace, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { addDays } from '@shared/time/zone'
import { BROKEN_FILE_TEXT, brokenRels, editOf, isSaved, rawRecord, saveAnswer, saveRecord, trySaveWith, unreadableRels, type SaveAnswer, type SendState } from '../../store/data'
import { plannedDay } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { LENGTH_WAITS_TEXT } from './CostSourceButton'
import { moveUncountedText, moveUnreadableText } from '../week/weekMove'
import { patchedBlock, saveDay } from '../today/dayActions'

/** What the window of a tile knows of the template of its block: its name (the button says it), whether it has the cost already, and the save. */
export interface TileTemplate {
  name: string
  /** The template gives this cost (null – „jak podkategoria”) from the block's day on already: the button has nothing to do. */
  holds: (costs: Costs | null) => boolean
  save: (costs: Costs | null) => Promise<SaveAnswer>
  /** D656: the cost the template's block has of its own on that day (`templateCostsOn`; none – „jak podkategoria”: „Jak …” of the window is the way back). */
  restore?: Costs
}

/**
 * The block of the day `date` as the template's button sees it (none – no button, D640). `today` – the logical day of the view: the one day both the
 * button's state and its write count from.
 */
export function tileTemplate(templates: readonly Template[], b: Pick<PlanBlock, 'id' | 'origin' | 'sourceId'> | null | undefined, date: string, today: string): TileTemplate | undefined {
  const target = tileTemplateOf(templates, b, date)
  if (!target) return undefined
  const at = { date, blockId: target.block.id, today }
  const gives = templateCostsOn(target.block, date)
  return {
    name: target.template.name,
    holds: (costs) => {
      const r = templateWithCost(target.template, at, costs)
      return typeof r !== 'string' && r.template === target.template
    },
    save: (costs) => saveTemplateCost({ templateId: target.template.id, date, blockId: target.block.id }, costs, { today }),
    ...(gives ? { restore: gives } : {})
  }
}

/** The template's block a cost goes to: the template, the day of the block (the change is from it, never before today) and the block's id in the version. */
export interface TemplateCostTarget {
  templateId: string
  date: string
  blockId: string
}

/** The template's record and the template as they are in the turn of a save; what cannot be read or is gone throws (the save's „Nie zapisano: …”). */
export function templateNow(templateId: string): { raw: RawRecord; tpl: Template } {
  const rel = paths.record('template', templateId)
  if (brokenRels([rel]).length) throw new Error(BROKEN_FILE_TEXT)
  const raw = rawRecord(rel)
  const tpl = raw ? templateFrom(raw) : null
  if (!raw || !tpl) throw new Error(unreadableRels([rel]).length ? 'nie mogę teraz odczytać szablonu – spróbuj za chwilę.' : 'tego szablonu już nie ma.')
  return { raw, tpl }
}

/**
 * Writes `change` of the template (the cost or the length of its block, D1119: its hour, a new block) in the turn of the window's saves; `what` – the toast's
 * word („koszt”, „długość”, „godzinę”, „blok”). True – written, or nothing to write (the template has it already – `nothing` says so when given); refused –
 * the toast says why (the template archived, the block gone). D1119: the blocks that kept their hours beside it are told in the toast (`stayed`).
 */
export async function saveTemplateChange(
  templateId: string,
  change: (tpl: Template) => (TemplateCostChange & { stayed?: readonly string[] }) | string | Promise<(TemplateCostChange & { stayed?: readonly string[] }) | string>,
  what: string,
  today: string,
  o: { nothing?: (name: string) => string } = {}
): Promise<SaveAnswer> {
  const rel = paths.record('template', templateId)
  const made: { before: RawRecord | null; after: RawRecord | null; name: string; from: string; stayed: number } = { before: null, after: null, name: '', from: '', stayed: 0 }
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(async () => {
    const { raw, tpl } = templateNow(templateId)
    const r = await change(tpl)
    if (typeof r === 'string') throw new Error(r)
    made.name = tpl.name
    if (r.template === tpl) return []
    made.before = raw
    made.after = templateJson(r.template, raw)
    made.from = r.from
    made.stayed = r.stayed?.length ?? 0
    return [editOf(rel, raw, made.after)]
  }, state)
  const { before, after } = made
  if (!before || !after) {
    if (out != null && o.nothing) toast(o.nothing(made.name), 'info')
    return out == null ? false : true
  }
  if (isSaved(out)) undoToast(`Zapisano ${what} na stałe w szablonie „${made.name}” ${fromWords(made.from, today)}${stayedWords(made.stayed)}`, () => saveRecord(rel, after, before), { redo: true })
  return saveAnswer(out, state)
}

/**
 * D649 (T3026): the template a day's block's length can go to – a block of a template whose length on its day is not its block's there; null – none (no
 * button: not a template's block, the template archived or gone, the same length).
 */
export function templateLengthOf(
  templates: readonly Template[],
  b: (Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'durationMin'> & { byVariant?: boolean }) | null | undefined,
  date: string,
  made?: Pick<PlanBlock, 'durationMin'> | null
): (TemplateCostTarget & { name: string; dayBlockId: string }) | null {
  const t = tileTemplateOf(templates, b, date)
  if (!t || !b || b.byVariant || templateDurationOn(t.block, date) === b.durationMin) return null
  // The day changed the length (przegląd 3): its block in the day's snapshot (`made`) had another – none (a copy in the file) – the template's of that day.
  if ((made ? made.durationMin : templateDurationOn(t.block, date)) === b.durationMin) return null
  return { templateId: t.template.id, date, blockId: t.block.id, dayBlockId: b.id, name: t.template.name }
}

/**
 * D656 (T3086): the template's length a day's block can go back to – a block of a template whose length on its day is not the template's of that day
 * (whatever changed it – the day, or the template after the day was made); null – none: not a template's block, the template archived or gone, a length a
 * variant set (D313), the same length.
 */
export function templateLengthBack(
  templates: readonly Template[],
  b: (Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'durationMin'> & { byVariant?: boolean }) | null | undefined,
  date: string
): { name: string; durationMin: number } | null {
  const t = tileTemplateOf(templates, b, date)
  if (!t || !b || b.byVariant) return null
  const durationMin = templateDurationOn(t.block, date)
  return durationMin === b.durationMin ? null : { name: t.template.name, durationMin }
}

/** What „Przywróć długość z szablonu” said after its save (D656) – „Cofnij” writes the length before it. */
export const lengthRestoredText = (name: string): string => `Przywrócono długość z szablonu „${name}”`
/** „Cofnij” of „Przywróć długość z szablonu” once the block's length changed since: it stays. */
export const LENGTH_KEPT_TEXT = 'Długość tego bloku zmieniła się od tego czasu – została.'

/**
 * D656 (T3086): „Przywróć długość z szablonu” of the panel – after the panel's change of the block still on its way at the click (the field the click left),
 * the block as the day has it then (`plannedDay` – never the panel's render, przegląd 1, uwaga 4) is given the template's length by the panel's own save
 * (`change` – as the field); its „Cofnij” – after the panel's change of the block still on its way (przegląd 3, uwaga 2) – writes the length read then to the
 * day's file, only while the block there still has the template's length in the turn of that write (the mirror of `CostAsk.expect`): another one stays.
 */
export async function restoreTemplateLength(o: {
  date: string
  blockId: string
  back: { name: string; durationMin: number }
  panel: { current: PanelSave | null }
  change: (b: PlanBlock, patch: Partial<PlanBlock>) => Promise<SaveAnswer>
}): Promise<SaveAnswer> {
  const settled = async () => {
    const s = o.panel.current
    if (s && s.block === o.blockId && s.pending) await s.promise.catch(() => false)
  }
  await settled()
  const read = async (): Promise<PlanBlock | null> => {
    const day = await plannedDay(o.date)
    if (day === 'file' || day === 'log') {
      toast(`Nie zapisano: ${day === 'file' ? moveUnreadableText(o.date) : moveUncountedText(o.date)}.`, 'error', 8000)
      return null
    }
    return day.ctx.plan.find((x) => x.id === o.blockId) ?? null
  }
  const b = await read()
  if (!b) return false
  if (b.durationMin === o.back.durationMin) return true
  const before = b.durationMin
  const answer = await notePanelSave(o.panel, o.blockId, o.change(b, { durationMin: o.back.durationMin }))
  if (answer !== true) return answer as SaveAnswer
  undoToast(lengthRestoredText(o.back.name), async () => {
    await settled()
    const now = await read()
    if (!now) return
    if (now.durationMin !== o.back.durationMin) return void toast(LENGTH_KEPT_TEXT, 'info')
    let kept = false
    const out = await saveDay(o.date, null, (raw) => {
      // In the turn: the block as the day's file holds it then – a length written since (on any computer) stays.
      const cur = dayFileFrom(raw, o.date).blocks.find((x) => x.id === o.blockId)
      if (!cur || cur.durationMin !== o.back.durationMin) {
        kept = true
        return raw
      }
      return patchedBlock(raw, o.date, now, { durationMin: before })
    })
    if (kept) toast(LENGTH_KEPT_TEXT, 'info')
    return out
  })
  return true
}

/** The panel's last change of a block (D649): its block, its save and whether it still runs (`pending` – off when it is over). */
export interface PanelSave {
  block: string
  promise: Promise<unknown>
  pending: boolean
}

/** Notes the panel's change of `block` (its save) – the length's button waits only for one that still runs at its click. */
export function notePanelSave(ref: { current: PanelSave | null }, block: string, promise: Promise<unknown>): Promise<unknown> {
  const s: PanelSave = { block, promise, pending: true }
  ref.current = s
  void promise.catch(() => undefined).finally(() => (s.pending = false))
  return promise
}

/**
 * D649 (T3026): the length's button of the block `block` after the panel's change of it still on its way at the click; one that became a question (or
 * whose result is not known) – nothing written, said (`LENGTH_WAITS_TEXT`), the next click writes; one over before the click, or of another block – does
 * not count. Else `save`.
 */
export async function afterPanelSave(ref: { current: PanelSave | null }, block: string, save: () => Promise<SaveAnswer>): Promise<SaveAnswer> {
  const s = ref.current
  if (s && s.block === block && s.pending) {
    const answer = await s.promise.catch(() => false)
    if (answer === 'asked') {
      toast(LENGTH_WAITS_TEXT, 'info', 8000)
      return false
    }
  }
  return save()
}

/** The cost (null – „jak podkategoria”) to the template's block (D640); `today` – the logical day of the view (the button's). */
export const saveTemplateCost = (t: TemplateCostTarget, costs: Costs | null, o: { today: string }): Promise<SaveAnswer> =>
  saveTemplateChange(t.templateId, (tpl) => templateWithCost(tpl, { date: t.date, blockId: t.blockId, today: o.today }, costs), 'koszt', o.today)

/**
 * The length to the template's block (D649, T3024) – the same rule as the cost. The length is the block's in the day's plan as it is in the turn of the
 * save (`dayBlockId` – its id in the day): the panel's field left by the click is saved before it (T3026).
 */
export const saveTemplateDuration = (t: TemplateCostTarget & { dayBlockId: string }, o: { today: string }): Promise<SaveAnswer> =>
  saveTemplateChange(
    t.templateId,
    async (tpl) => {
      const day = await plannedDay(t.date)
      if (day === 'file') return moveUnreadableText(t.date)
      if (day === 'log') return moveUncountedText(t.date)
      const b = day.ctx.plan.find((x) => x.id === t.dayBlockId)
      return b ? templateWithDuration(tpl, { date: t.date, blockId: t.blockId, today: o.today }, b.durationMin) : 'tego bloku nie ma już w planie.'
    },
    'długość',
    o.today
  )

/**
 * The periods of a template's block in the version shown (D640, D649): from `shownFrom` (the date of „Zmiany od”) to `nextFrom` (the next version's start;
 * none – no end) – each step's value, then the block's own from the last one; the part „od …” left out when the next version starts by then.
 */
function periodsNote<T>(steps: ReadonlyArray<{ until: string; value: T }>, own: T, text: (v: T) => string, nextFrom: string | null): string {
  const parts: string[] = []
  for (const s of steps) {
    if (nextFrom != null && s.until >= nextFrom) {
      parts.push(`do ${plDayMonth(addDays(nextFrom, -1))}: ${text(s.value)}`)
      return parts.join('; ')
    }
    parts.push(`do ${plDayMonth(addDays(s.until, -1))}: ${text(s.value)}`)
  }
  parts.push(`od ${plDayMonth(steps.at(-1)!.until)}: ${text(own)}`)
  return parts.join('; ')
}

/**
 * The note of „Szablony” on a block whose cost changed from dates inside its version (D640): the cost of each period of the version shown. None – no step
 * reaches those days. The tile and the window say the cost of the day shown.
 */
export function costsBeforeNote(b: Pick<PlanBlock, 'costs' | 'costsFrom'>, shownFrom: string, nextFrom: string | null = null): string | null {
  const steps = costSteps(b, shownFrom)
  if (!steps.length || (nextFrom != null && nextFrom <= shownFrom)) return null
  const text = (c: Costs | null) => (c ? costsText(c) : 'jak podkategoria')
  return `Koszt bloku – ${periodsNote(steps.map((s) => ({ until: s.until, value: s.costs })), b.costs, text, nextFrom)}.`
}

/** The same note of its length (D649, T3027): „Długość bloku – do DD.MM: 45 min; od DD.MM: 1 h”. */
export function durationBeforeNote(b: Pick<PlanBlock, 'durationMin' | 'durationFrom'>, shownFrom: string, nextFrom: string | null = null): string | null {
  const steps = durationSteps(b, shownFrom)
  if (!steps.length || (nextFrom != null && nextFrom <= shownFrom)) return null
  return `Długość bloku – ${periodsNote(steps.map((s) => ({ until: s.until, value: s.durationMin })), b.durationMin, durationLabel, nextFrom)}.`
}

/** Where a template's block stands, in words (D1119): its hour, after or beside another block (`nameOf` – by its id in the template; null – it has none: a day without that block, T6676). */
const placeText = (p: BlockPlace, nameOf: (id: string) => string | null): string => {
  const to = p.anchor ?? p.alongside
  if (to == null) return logicalClock(p.startMin ?? 0)
  const name = nameOf(to)
  return `${p.anchor ? 'po bloku' : 'obok bloku'}${name == null ? ', którego szablon już nie ma' : ` „${name}”`}`
}

/** The same note of its hour (D1119): „Godzina bloku – do 27.12: 13:00; od 28.12: 14:00.” – steps of the same words (beside one block at two hours, T6675) are one. */
export function placeBeforeNote(b: PlanBlock, shownFrom: string, nextFrom: string | null, nameOf: (id: string) => string | null): string | null {
  const own = placeText(placeOf(b), nameOf)
  const all = placeSteps(b, shownFrom).map((s) => ({ until: s.until, value: placeText(s.place, nameOf) }))
  const steps = all.filter((s, i) => s.value !== (all[i + 1]?.value ?? own))
  if (!steps.length || (nextFrom != null && nextFrom <= shownFrom)) return null
  return `Godzina bloku – ${periodsNote(steps, own, (words) => words, nextFrom)}.`
}

/**
 * The blocks that come into the version shown or leave it from a date inside it (D1119 – „Zapisz blok na stałe w szablonie”, „Odwołaj na stałe w szablonie”):
 * the days from `shownFrom` to the `next` version's start only; in the order of the dates. The axis draws one of those days (`sample`), so the page says the
 * others – also a block that day does not draw, though the version has it: its place there is „po” a block the day does not have (T6676), from the first day
 * it stands (the next version's first one, when none of this version is left).
 */
export function datedBlocks(blocks: readonly PlanBlock[], shownFrom: string, next: Pick<TemplateVersion, 'from' | 'blocks'> | null = null, sample = shownFrom): Array<{ block: PlanBlock; date: string; out: boolean }> {
  const inside = (d: string | undefined): d is string => d != null && d > shownFrom && (next == null || d < next.from)
  const drawn = (b: PlanBlock, date: string, of = blocks): boolean => linkedOn({ blocks: [...of] }, date).some((x) => x.id === b.id)
  const cuts = [...new Set(blocks.flatMap((b) => [b.since, b.until, ...placeSteps(b).map((s) => s.until)]))].filter(inside).sort()
  return blocks
    .flatMap((b) => {
      const missing = templateBlockIn(b, sample) && !drawn(b, sample)
      const back = missing ? (cuts.find((d) => d > sample && drawn(b, d)) ?? (next && drawn(b, next.from, next.blocks) ? next.from : undefined)) : undefined
      return [...[inside(b.since) ? b.since : null, back].flatMap((date) => (date ? [{ block: b, date, out: false }] : [])), ...(inside(b.until) ? [{ block: b, date: b.until, out: true }] : [])]
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** What the page says of them: „Od 28.12 dochodzi blok „Spacer”. Od 30.12 bez bloku „Obiad”.” */
export const datedBlocksText = (list: ReadonlyArray<{ block: PlanBlock; date: string; out: boolean }>, nameOf: (b: PlanBlock) => string): string =>
  list.map((d) => `Od ${plDayMonth(d.date)} ${d.out ? 'bez bloku' : 'dochodzi blok'} „${nameOf(d.block)}”.`).join(' ')
