/**
 * „Pokaż na skali” – the reads and the ONE save (1.46.0, D734, T3560–): the pattern of `costWizardSave.ts` `applyWizard`, with the block's own cost
 * in the same edit (a day's file, a template's version, a series), and the calibration's felt costs for the marks on the axes (D734 p. 2, D735 p. 4).
 *
 * CONTRACT (written first by the coordinator, T3560): the screens call only these; the implementer may add, never rename or drop without telling.
 *
 * The save (K3, T3562–T3564, T3568–T3572): in the window's turn (T517) the list is made again from the settings in force from the bar's „Zmiana od”
 * and the routines, the plan of `onScalePlan` written by the configurator's code (`wizardWrite`, `entriesOf` – one dated change of rd.json, the
 * routines' records), and the block's own cost with it: a day's block not begun – its day's file (`patchedBlock`, as the tile's window), a begun one –
 * `block.cost` in its log (D501, the same way as the tile's window – an event, not an entry; written in the same turn once the edit has its answer –
 * T3580, T3607; nothing sent – nothing in the log), a template's – its version from `version` (`withOwnTemplateCosts`, as „Szablony” writes a tile's
 * cost; its numbers as the tile shows them – on the version's sample day, T3606), a series' – a version from the change's date (`changedFrom`). A block that may
 * not change any more (ended, a day gone by, gone from the plan, a template or series gone) refuses the whole save – nothing written, the toast says
 * why, the window stays (the choice „źródło” still can). „Cofnij” takes back only what still stands as the save left it.
 */
import { useEffect, useState } from 'react'
import type { EditEntry, EventIn, RawRecord } from '@shared/api'
import { dayRaw } from '@shared/data/dayEdits'
import { deepEqual } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import type { FeltEstimate } from '@shared/engine/calibration'
import { wizardItems, wizardSourcesOf, wizardUndo, wizardWrite, type WizardItem, type WizardSaved } from '@shared/engine/costWizard'
import { onScalePlan, type BlockChoice, type OnScaleTarget, type OnScaleValues } from '@shared/engine/onScale'
import { changedFrom } from '@shared/engine/series'
import { templateCostGoneText } from '@shared/engine/templateCost'
import { baseCosts, costNumber, sameCosts } from '@shared/model/blockCosts'
import type { Costs, Pool } from '@shared/model/categories'
import { templateJson } from '@shared/model/defaults'
import { sameOwnCosts, templateCostsOn, templateFrom, withOwnTemplateCosts, withTemplateVersion, type PlanBlock } from '@shared/model/plan'
import { routineCostApplies, routineCostOf, routineCostsOf } from '@shared/model/routines'
import { seriesFrom, seriesJson, seriesVersionOn, type Series } from '@shared/model/series'
import { settingsOn, type DayTypeId, type SettingsChange } from '@shared/model/settings'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { brokenRels, BROKEN_FILE_TEXT, editOf, logEvents, outcomeFate, rawRecord, trySaveWith, unreadableRels, useData, type EditSender } from '../../store/data'
import { showGroupLine, UNDO_FAILED_TEXT, UndoNotDone, undoneWith, type GroupAnswer, type GroupView } from '../../store/groupLine'
import { toast, UNDO_MS, useUi, type Page } from '../../store/ui'
import { blockNowOf } from '../plan/costSave'
import { scaleKeptText, type ScaleFrom } from '../settings/costScale'
import { changeFrom, todayTypeNow } from '../settings/settingsStore'
import { sampleDay } from '../templates/templateDay'
import { patchedBlock } from '../today/dayActions'
import { moveUncountedText, moveUnreadableText } from '../week/weekMove'
import { coveredOf, entriesOf, fateOf, wizardLineText, type Entries } from './costWizardSave'

type BlockTarget = Extract<OnScaleTarget, { kind: 'block' }>

/** What the save wrote of a block's own cost – for „Cofnij”: where, the own cost before (null – none) and after. */
interface BlockSaved {
  target: BlockTarget
  before: Costs | null
  after: Costs
  /** A template's: the version's date and its block as it was before (its steps of cost from dates too – put back whole). */
  template?: { from: string; was: PlanBlock }
  /** A series': the change's date and the record before. */
  series?: { at: string; was: Series }
}

/** One part of an edit made of a block: an entry, or an event of its log (a begun block, D501); none – nothing to write. */
interface BlockPart {
  entry?: EditEntry
  log?: EventIn
}

/** A block's file that cannot be read now – the save waits (the toast says it); never „gone”. */
const NOT_NOW_TEXT = 'nie mogę teraz odczytać pliku – spróbuj za chwilę.'

/** The record `rel` (a template, a series) as the view has it now; why not – thrown (the save's toast says it). */
function recordNow(rel: string, gone: string): RawRecord {
  if (brokenRels([rel]).length) throw new Error(BROKEN_FILE_TEXT)
  const raw = rawRecord(rel)
  if (!raw) throw new Error(unreadableRels([rel]).length ? NOT_NOW_TEXT : gone)
  return raw
}

const TEMPLATE_GONE_TEXT = 'tego szablonu już nie ma.'
const SERIES_GONE_TEXT = 'tej serii już nie ma.'
/** A series ended before the change's date (or removed): its cost from that date changes nothing. */
const SERIES_ENDED_TEXT = 'seria kończy się przed datą zmiany – jej koszt się nie zmienia.'

/** The series' date of the change: the bar's date, its start when it starts later. */
const seriesFromDate = (s: Series, from: string): string => (from < s.start ? s.start : from)

/**
 * The cost a block of a template or a series has from `date` without its own (T3577): its routine's (a subcategory of the kind „rutyna”), variant's or
 * subcategory's in the settings in force then; a subcategory gone – null.
 */
function baseOn(b: { categoryId: string; variantId: string | null; routine: string | null }, date: string): Costs | null {
  const s = useData.getState()
  const categories = settingsOn(s.rd.settings, date).categories
  const rules = categories[b.categoryId]
  if (!rules) return null
  const routine = routineCostApplies(categories, b.categoryId) ? (routineCostOf(routineCostsOf(s.routines), b.routine) ?? null) : null
  return baseCosts(categories, b.categoryId, b.variantId, rules, routine)
}

/** The block's numbers after the save: the pools moved over the cost it has in the save's turn (T3577). */
const laid = (now: Costs, moved: Partial<Record<Pool, number>>): Costs => ({ ...now, ...moved })

/**
 * The block's own costs written (choice „tylko ten blok”): the pools `moved` over the cost the block has in the save's turn (T3577 – its own, else
 * what it costs as; never the numbers of the window's opening, T517), made from its file as it is then; null – it costs that already. Refused (it may
 * not change now) – thrown with why.
 */
async function blockWrite(t: BlockTarget, moved: Partial<Record<Pool, number>>, f: ScaleFrom, at: number | undefined): Promise<{ part: BlockPart; saved: BlockSaved } | null> {
  if (t.where === 'day') {
    // The tile's window's checks and read (`blockNowOf`: a day gone by, a block ended, passed by the clock, taken off, gone – refused).
    const now = await blockNowOf(t.ref, t.blockId, at)
    if (typeof now === 'string') throw new Error(now)
    const before = now.own()
    const inForce = now.costs() ?? before ?? t.costs
    const costs = laid(inForce, moved)
    if (sameCosts(costs, inForce)) return null
    const saved: BlockSaved = { target: t, before, after: costs }
    // D501: a begun block – from this minute to its end (the main process stamps the instant; written once the edit's answer is known, T3580).
    if (now.begun) return { part: { log: { k: 'block.cost', day: t.ref, block: t.blockId, costs } }, saved }
    const entry = editOf(paths.day(t.ref), now.file, patchedBlock(dayRaw(now.file, t.ref), t.ref, now.block!, { costs }))
    return entry ? { part: { entry }, saved } : null
  }
  if (t.where === 'template') {
    const rel = paths.record('template', t.ref)
    const raw = recordNow(rel, TEMPLATE_GONE_TEXT)
    const tpl = templateFrom(raw)
    if (!tpl) throw new Error(TEMPLATE_GONE_TEXT)
    const from = t.version ?? f.from
    // The version from the date (made from the one in force then) – its block as it is in the turn.
    const was = withTemplateVersion(tpl, from, {}).versions.find((v) => v.from === from)?.blocks.find((b) => b.id === t.blockId)
    if (!was) throw new Error(templateCostGoneText(tpl.name))
    // T3606 (r2): the numbers the tile shows – the version's day the axis of „Szablony” counts (`sampleDay`): its own cost then, else its source's then.
    const shown = sampleDay(tpl, from)
    const inForce = templateCostsOn(was, shown) ?? baseOn(was, shown) ?? t.costs
    const costs = laid(inForce, moved)
    if (sameCosts(costs, inForce) && !was.costsFrom) return null
    // As „Szablony” writes a tile's cost (`patchBlock`): the block's one own cost in the version.
    const next = withTemplateVersion(tpl, from, (v) => ({ blocks: v.blocks.map((b) => (b.id === t.blockId ? withOwnTemplateCosts({ ...b, costs }, costs) : b)) }))
    const entry = editOf(rel, raw, templateJson(next, raw))
    return entry ? { part: { entry }, saved: { target: t, before: was.costs, after: costs, template: { from, was } } } : null
  }
  const rel = paths.record('series', t.ref)
  const raw = recordNow(rel, SERIES_GONE_TEXT)
  const s = seriesFrom(raw)
  if (!s) throw new Error(SERIES_GONE_TEXT)
  const at0 = seriesFromDate(s, f.from)
  const last = useData.getState().seriesPlans.find((p) => p.series.id === s.id)?.last ?? s.until
  if (s.archived || (last != null && last < at0)) throw new Error(SERIES_ENDED_TEXT)
  const version = seriesVersionOn(s, at0)
  const before = version?.block.costs ?? null
  const inForce = before ?? (version ? baseOn(version.block, at0) : null) ?? t.costs
  const costs = laid(inForce, moved)
  // „Cała seria” from the change's date (`changedFrom`, T715): a version from it, the later ones take the cost too.
  const next = changedFrom(s, at0, { block: { costs } })
  const entry = deepEqual(next.versions, s.versions) ? null : editOf(rel, raw, seriesJson(next, raw))
  return entry ? { part: { entry }, saved: { target: t, before, after: costs, series: { at: at0, was: s } } } : null
}

/**
 * „Cofnij” of a block's own cost, made in its turn: back to `before` only while it still has `after`; `kept` – changed since (or it may not change any
 * more – ended, a day gone by: the line says it stayed); a file not readable now – thrown (the line stays for another try).
 */
async function blockBack(b: BlockSaved, at: number | undefined): Promise<BlockPart | 'kept'> {
  const t = b.target
  if (t.where === 'day') {
    const now = await blockNowOf(t.ref, t.blockId, at)
    if (typeof now === 'string') {
      if (now === moveUnreadableText(t.ref) || now === moveUncountedText(t.ref)) throw new Error(now)
      return 'kept'
    }
    if (!sameOwnCosts(now.own(), b.after)) return 'kept'
    if (now.begun) return { log: { k: 'block.cost', day: t.ref, block: t.blockId, costs: b.before } }
    return entryOr(editOf(paths.day(t.ref), now.file, patchedBlock(dayRaw(now.file, t.ref), t.ref, now.block!, { costs: b.before })))
  }
  if (t.where === 'template') {
    const rel = paths.record('template', t.ref)
    if (brokenRels([rel]).length) return 'kept'
    const raw = rawRecord(rel)
    if (!raw) {
      if (unreadableRels([rel]).length) throw new Error(NOT_NOW_TEXT)
      return 'kept'
    }
    const tpl = templateFrom(raw)
    const { from, was } = b.template!
    const v = tpl?.versions.find((x) => x.from === from)
    const now = v?.blocks.find((x) => x.id === t.blockId)
    if (!tpl || !now || !sameOwnCosts(now.costs, b.after) || now.costsFrom) return 'kept'
    // Its cost as it was (its steps of cost from dates too); the rest of the block as it is now (a name, a length changed since stay).
    const back = (y: PlanBlock): PlanBlock => {
      const { costsFrom: _steps, ...rest } = y
      return { ...rest, costs: was.costs, ...(was.costsFrom ? { costsFrom: was.costsFrom } : {}) }
    }
    const next = withTemplateVersion(tpl, from, (x) => ({ blocks: x.blocks.map((y) => (y.id === t.blockId ? back(y) : y)) }))
    return entryOr(editOf(rel, raw, templateJson(next, raw)))
  }
  const rel = paths.record('series', t.ref)
  if (brokenRels([rel]).length) return 'kept'
  const raw = rawRecord(rel)
  if (!raw) {
    if (unreadableRels([rel]).length) throw new Error(NOT_NOW_TEXT)
    return 'kept'
  }
  const s = seriesFrom(raw)
  const { at: from, was } = b.series!
  if (!s || !sameOwnCosts(seriesVersionOn(s, from)?.block.costs ?? null, b.after)) return 'kept'
  // Each version from the date gets back the cost the series had on its date before the save.
  const next: Series = { ...s, versions: s.versions.map((v) => (v.from < from ? v : { ...v, block: { ...v.block, costs: seriesVersionOn(was, v.from)?.block.costs ?? null } })) }
  return entryOr(editOf(rel, raw, seriesJson(next, raw)))
}

/** An entry of „Cofnij”; none (the file is as it was already) – nothing to take back: as kept. */
const entryOr = (entry: EditEntry | null): BlockPart | 'kept' => (entry ? { entry } : 'kept')

/** The views with a line of their own (`GroupLine` on their page); any other screen – a toast with „Cofnij”. */
const LINE_VIEWS: Partial<Record<Page, GroupView>> = { today: 'today', templates: 'template', week: 'week', calendar: 'calendar', settings: 'settings' }

/** T3570: the line of the save on the screen the dialog stands over (`GroupLine` of its page); none (e.g. „Rutyny”) – null: a toast with „Cofnij”. */
export const onScaleView = (page: Page): GroupView | null => LINE_VIEWS[page] ?? null

/** The line „Zapisano koszty N wydarzeń · Cofnij”: on its screen's line, or as a toast whose „Cofnij” says what the undo says (the stack has it either way). */
function showLine(text: string, undo: () => Promise<GroupAnswer>): void {
  const view = onScaleView(useUi.getState().page)
  if (view) return void showGroupLine(view, { text, undo })
  toast(text, 'info', UNDO_MS, {
    label: 'Cofnij',
    run: async () => {
      let a: GroupAnswer
      try {
        a = await undo()
      } catch (e) {
        if (!(e instanceof UndoNotDone)) toast(UNDO_FAILED_TEXT, 'error')
        return UNDO_KEPT
      }
      const text = typeof a === 'string' ? a : typeof a === 'object' && a ? a.text : null
      if (text) toast(text)
      return a === UNDO_DONE || (typeof a === 'object' && a != null) ? UNDO_DONE : undefined
    }
  })
}

/** T3571: a block with its own cost whose numbers went to its source keeps its own (it never follows the source) – the line says it. */
export const keptOwnText = (name: string): string => `blok „${name}” zostaje przy własnym koszcie`

/** T3581: today cannot be read for its type – a change of the settings „od dziś” is never saved with a guessed one (as `snapshotType`). */
export const TODAY_TYPE_UNREAD_TEXT = 'nie da się teraz odczytać dzisiejszego dnia – zmiana „od dziś” nie została zapisana. Spróbuj za chwilę albo wybierz „od jutra”.'

/** T3608 (r2): „Cofnij” of a change „od dziś” without today's type – the line stays for another try (no „od jutra” to choose there). */
export const UNDO_TODAY_UNREAD_TEXT = 'nie da się teraz odczytać dzisiejszego dnia – spróbuj cofnąć za chwilę.'

/**
 * Today's type for the snapshot of a change of the settings „od dziś” (T3581, r1): read in the save's turn only when its edit has that change (a form's
 * own numbers, a block's own cost never need the day); null – not „od dziś” or no such change. Not readable – thrown (nothing is sent).
 */
async function snapshotTypeOf(f: ScaleFrom, settingsChanged: boolean, unread = TODAY_TYPE_UNREAD_TEXT): Promise<DayTypeId | null> {
  const today = useData.getState().view?.today
  if (!settingsChanged || f.at == null || !today || f.from !== today) return null
  const type = await todayTypeNow(today)
  if (!type) throw new Error(unread)
  return type
}

/**
 * T3607 (r2): the edit's sender that writes a begun block's `block.cost` in the same turn, right after the queue answered (an answer of every entry; the
 * bridge failed – nothing): the window's order of writes (T517) holds the event too – a write of another path in the turn's read of the view comes after it.
 * `logged` – what became of the event (null – not written).
 */
function sendWith(log: () => EventIn | null, logged: { ok: boolean | null }): EditSender {
  return async (list) => {
    const out = await window.rd.edit(list)
    const ev = log()
    if (ev && Array.isArray(out) && out.length === list.length) logged.ok = await logEvents([ev])
    return out
  }
}

/** A begun block's event with no entry to wait for: written in the save's turn at once (as the tile's window's `writeCost`). */
async function logNow(ev: EventIn | null, entries: readonly EditEntry[], logged: { ok: boolean | null }): Promise<void> {
  if (ev && !entries.length) logged.ok = await logEvents([ev])
}

/**
 * „Zapisz N wydarzeń”: one edit – the others (subcategories, variants, routines; from the settings' „Zmiana od”) and the target: an item – as the others;
 * a block – `choice` 'block' its own cost in its file, 'source' its source item; a form – nothing (the dialog gives `self` to the form's `onPick`).
 * The line „Zapisano koszty N wydarzeń · Cofnij”. Returns how many were saved (0 – nothing; null – nothing sent, a toast said why).
 *
 * Added (K3): `o.at` – the instant a day's block is judged at (tests; left out – the clock at the save). A form whose numbers alone change – 0 without a
 * toast (they go back to the form); anything else with nothing to write – „Nic się nie zmienia”. r1: today's type read only for a change of the settings
 * „od dziś” (T3581); a begun block's `block.cost` written only once the edit has its answer (T3580 – nothing sent, nothing in the log).
 */
export async function applyOnScale(target: OnScaleTarget, items: readonly WizardItem[], values: OnScaleValues, choice: BlockChoice, o: { at?: number } = {}): Promise<number | null> {
  const today = useData.getState().view?.today
  if (!today) {
    toast('Nie zapisano: folder danych nie jest otwarty.', 'error', 8000)
    return null
  }
  const f = changeFrom(today)
  // Only the items the screen listed (one only the other computer's list has is never written unseen, T3494) – and an item that is the target.
  const shown = new Set(items.map((i) => i.key))
  if (target.kind === 'item') shown.add(target.key)
  const made: { saved: WizardSaved[]; entries: Entries; absent: Set<string>; at: number; type: DayTypeId | null; block: { saved: BlockSaved; place: number | null; log: EventIn | null } | null } = {
    saved: [],
    entries: { list: [], settings: null, routines: new Map() },
    absent: new Set(),
    at: 0,
    type: null,
    block: null
  }
  const logged: { ok: boolean | null } = { ok: null }
  const out = await trySaveWith(async () => {
    logged.ok = null
    const s = useData.getState()
    const settings = settingsOn(s.rd.settings, f.from, f.at)
    const now = wizardItems(wizardSourcesOf(settings, s.rd, s.routines)).filter((it) => shown.has(it.key))
    const p = onScalePlan(target, now, values, choice)
    const w = wizardWrite(p.rows, settings, s.routines)
    made.saved = w.saved
    made.absent.clear()
    for (const r of w.write.routines) if (!('costs' in (rawRecord(paths.record('routine', r.id)) ?? { costs: null }))) made.absent.add(r.id)
    // As the configurator's (T3547): `made` – the clock in the save's turn.
    made.at = Date.now()
    made.entries = entriesOf(w.write, f, made.absent, made.at)
    made.type = await snapshotTypeOf(f, made.entries.settings != null)
    made.block = null
    if (target.kind === 'block' && p.block) {
      // Read and judged after the settings' part is made: a refusal (thrown) sends nothing at all.
      const b = await blockWrite(target, p.block, f, o.at)
      if (b?.part.entry) {
        made.entries.list.push(b.part.entry)
        made.block = { saved: b.saved, place: made.entries.list.length - 1, log: null }
      } else if (b?.part.log) made.block = { saved: b.saved, place: null, log: b.part.log }
    }
    await logNow(made.block?.log ?? null, made.entries.list, logged)
    return made.entries.list
  }, undefined, sendWith(() => made.block?.log ?? null, logged))
  if (out == null) return null
  const { saved, entries, block, type } = made
  if (!saved.length && !block) {
    // A form's numbers go back to the form (its own save) – nothing to say here.
    if (target.kind !== 'form') toast('Nic się nie zmienia – koszty zostały, jakie były.', 'info')
    return 0
  }
  const done = saved.filter((it) => fateOf(it, entries, out) === 'saved')
  const blockDone = block != null && (block.log ? logged.ok === true : block.place != null && outcomeFate(out[block.place]) === 'saved')
  if (type && entries.settings != null && outcomeFate(out[entries.settings]) === 'saved') await logEvents([{ k: 'day.snapshot', day: f.from, at: f.at!, dayType: type, reason: 'today' }])
  const n = done.length + (blockDone ? 1 : 0)
  if (!n) return 0
  // T3565: the felt costs are read again at the next window.
  forgetFeltCosts()
  // T3554: what lies under a later change is saved all the same – its „Cofnij” goes from the cost it shows now.
  const covered = coveredOf(done, f, made.at)
  const undoable = done.map((it) => (covered.has(it.key) ? { ...it, after: covered.get(it.key) ?? it.after } : it))
  const keeps = target.kind === 'block' && choice === 'source' && target.own && done.some((it) => it.key === target.sourceKey)
  const text = [wizardLineText(n, saved.length + (block ? 1 : 0) - n, covered.size), ...(keeps ? [keptOwnText(target.name)] : [])].join(' · ')
  showLine(text, undoOf(f, undoable, made.absent, made.at, blockDone ? block.saved : null, o.at))
  return n
}

/**
 * The line's „Cofnij” (as `costWizardSave.ts` `undoOf`, with the block): each saved item and the block's own cost back while it still stands as the save
 * left it – in one edit (a begun block – `block.cost` with the cost before, D501, once the edit is answered); what stayed is said (`scaleKeptText`); a
 * part not saved now (a question, a refusal, a file not readable) – the line stays for another try with only those (`UndoNotDone`).
 */
function undoOf(f: ScaleFrom, items: readonly WizardSaved[], absent: ReadonlySet<string>, savedMade: number, block: BlockSaved | null, at: number | undefined): () => Promise<GroupAnswer> {
  let pending = [...items]
  let blockPending = block
  let lastMade = savedMade
  let kept = 0
  let savedAll = 0
  return async () => {
    const turn: { stayed: number; restored: WizardSaved[]; entries: Entries; type: DayTypeId | null; block: { place: number | null; log: EventIn | null } | 'kept' | null } = {
      stayed: 0,
      restored: [],
      entries: { list: [], settings: null, routines: new Map() },
      type: null,
      block: null
    }
    const logged: { ok: boolean | null } = { ok: null }
    const out = await trySaveWith(async () => {
      logged.ok = null
      const s = useData.getState()
      const u = wizardUndo({ settings: settingsOn(s.rd.settings, f.from, f.at), routines: s.routines }, pending)
      turn.stayed = u.kept.length
      turn.restored = u.restored
      const made = Math.max(Date.now(), lastMade + 1)
      turn.entries = entriesOf(u.write, f, absent, made)
      turn.type = await snapshotTypeOf(f, turn.entries.settings != null, UNDO_TODAY_UNREAD_TEXT)
      if (turn.entries.settings != null) lastMade = made
      turn.block = null
      if (blockPending) {
        const back = await blockBack(blockPending, at)
        if (back === 'kept') turn.block = 'kept'
        else if (back.entry) {
          turn.entries.list.push(back.entry)
          turn.block = { place: turn.entries.list.length - 1, log: null }
        } else if (back.log) turn.block = { place: null, log: back.log }
      }
      const ev = turn.block && turn.block !== 'kept' ? turn.block.log : null
      await logNow(ev, turn.entries.list, logged)
      return turn.entries.list
    }, undefined, sendWith(() => (turn.block && turn.block !== 'kept' ? turn.block.log : null), logged))
    if (out == null) throw new UndoNotDone()
    const b = turn.block
    kept += turn.stayed
    const done = turn.restored.filter((it) => fateOf(it, turn.entries, out) === 'saved')
    savedAll += done.length
    if (turn.type && turn.entries.settings != null && outcomeFate(out[turn.entries.settings]) === 'saved') await logEvents([{ k: 'day.snapshot', day: f.from, at: f.at!, dayType: turn.type, reason: 'today' }])
    pending = turn.restored.filter((it) => !done.includes(it))
    if (b === 'kept') {
      kept++
      blockPending = null
    } else if (b && (b.log ? logged.ok === true : b.place != null && outcomeFate(out[b.place]) === 'saved')) {
      savedAll++
      blockPending = null
    }
    if (pending.length || blockPending) throw new UndoNotDone()
    const words = kept ? scaleKeptText(kept) : undefined
    return savedAll > 0 ? undoneWith(words) : words
  }
}

/** D734 p. 2, D735 p. 4: what an event actually cost by the check-ins – per pool, with the number of blocks it is from. */
export interface FeltCost {
  /** The estimate per pool (a whole number −100…100); absent – no estimate for the pool. */
  costs: Partial<Costs>
  /** The blocks with a check-in after them that the estimate is from. */
  blocks: number
}

/** D735 p. 4: a mark only from this many blocks; fewer – „za mało danych (n/5)”. */
export const FELT_MIN_BLOCKS = 5

const NO_FELT: ReadonlyMap<string, FeltCost> = new Map()

/** The calibration's keys (`subcategory`, `subcategory:variant` – `costKey`) as the items' (`c:`, `v:<subcategory>/<variant>`). */
export function feltByItem(raw: Readonly<Record<string, FeltEstimate>> | undefined): Map<string, FeltCost> {
  const out = new Map<string, FeltCost>()
  for (const [key, e] of Object.entries(raw ?? {})) {
    const at = key.indexOf(':')
    out.set(at < 0 ? `c:${key}` : `v:${key.slice(0, at)}/${key.slice(at + 1)}`, { costs: { ...e.costs }, blocks: e.blocks })
  }
  return out
}

/** T3567: the felt costs read are kept this long (a window opened again, the configurator's next step) – counted again after a save of costs. */
const FELT_KEEP_MS = 5 * 60_000

/** What tells a change of the dated settings (a new change, one made again): their number and the newest `made`. */
const settingsSig = (list: readonly SettingsChange[]): string => `${list.length}:${list.reduce((m, c) => Math.max(m, c.made ?? 0), 0)}`

/** The one read on its way or done (`key` – the folder, the day and the settings it was read with): shared by every window that opens meanwhile. */
let feltRead: { key: string; at: number; read: Promise<ReadonlyMap<string, FeltCost>> } | null = null

/** The felt costs read again at the next window (a save of costs changed what they are counted against; tests). */
export function forgetFeltCosts(): void {
  feltRead = null
}

function readFelt(key: string): Promise<ReadonlyMap<string, FeltCost>> {
  const now = Date.now()
  if (feltRead && feltRead.key === key && now - feltRead.at < FELT_KEEP_MS) return feltRead.read
  const mine = {
    key,
    at: now,
    read: Promise.resolve()
      .then(() => window.rd.calibration({ felt: true }))
      .then((c) => feltByItem(c?.feltCosts) as ReadonlyMap<string, FeltCost>)
      .catch(() => {
        // Not read (no folder, the count failed): none now, never kept – the next window asks again.
        if (feltRead === mine) feltRead = null
        return NO_FELT
      })
  }
  feltRead = mine
  return mine.read
}

/**
 * The felt costs by item key (`c:`/`v:` – routines have none: the calibration keys no routine), read once a window opens (a hook; none yet – an empty
 * map). T3567: one read shared by the windows opened within `FELT_KEEP_MS` on the same day, folder and dated settings; again after a save of costs.
 */
export function useFeltCosts(): ReadonlyMap<string, FeltCost> {
  // T3567: the felt costs are counted against the costs in force – a change of the settings (here, in the configurator, on another computer) reads them again.
  const key = useData((s) => `${s.view?.folder ?? ''}|${s.view?.today ?? ''}|${settingsSig(s.rd.settings)}`)
  const [felt, setFelt] = useState<ReadonlyMap<string, FeltCost>>(NO_FELT)
  useEffect(() => {
    let alive = true
    void readFelt(key).then((m) => {
      if (alive) setFelt(m)
    })
    return () => {
      alive = false
    }
  }, [key])
  return felt
}

/**
 * The mark of a row's axis: the number, or the text „za mało danych (3/5)”; none – null. From `FELT_MIN_BLOCKS` blocks: `value` and „faktycznie ok. N
 * (z K bloków)”; 1–4 – `value` null, „za mało danych (K/5)”; no block, or no estimate for the pool – null.
 */
export function feltMark(felt: ReadonlyMap<string, FeltCost>, key: string, pool: Pool): { value: number | null; title: string } | null {
  const f = felt.get(key)
  if (!f || !(f.blocks > 0)) return null
  if (f.blocks < FELT_MIN_BLOCKS) return { value: null, title: `za mało danych (${f.blocks}/${FELT_MIN_BLOCKS})` }
  const v = f.costs[pool]
  return v == null ? null : { value: v, title: `faktycznie ok. ${costNumber(v)} (z ${f.blocks} bloków)` }
}
