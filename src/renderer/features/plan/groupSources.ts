/**
 * „Zapisz koszty na stałe w źródłach” (D657, T3087–T3094) – the entry of the menu „Zmień N bloków” of „Dziś”, „Tydzień” and „3 dni”: every manual cost of the
 * selection goes to its source at once (the plan – `planSourceSaves`, the rule of D649's button for each block), ONE edit in the window's turn (T517 – the
 * sources read then): the subcategories and the variants in one dated entry of the settings from today and this instant (today's snapshot after it is saved,
 * as „od dziś”), the routines' records, the templates' records (`templateWithCost` – from the day of each block, in place). The line of the view says how many
 * and where („Zapisano 3 koszty: 2 w szablonie „Dzień zwykły”, 1 w podkategorii „Analiza” · pominięto 1: bez zmiany”); its „Cofnij” takes back – in one edit –
 * what still stands as it was written (the settings by a new entry at a new instant, T3092), says what changed since and stayed; no „Ponów” (it writes the
 * log – today's snapshot, D639). The length is not written (T3095).
 */
import type { EditEntry, EditOutcome, RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { sameContentAs } from '@shared/data/merge'
import { planSourceSaves, type SourceBlock, type SourceSave, type SourceSavesFrom, type SourceSkipWhy } from '@shared/engine/costSource'
import { templateWithCost } from '@shared/engine/templateCost'
import { plural } from '@shared/format'
import { skippedText } from '@shared/groupText'
import { sameCosts } from '@shared/model/blockCosts'
import type { CategoryRules, Costs, Variant } from '@shared/model/categories'
import { changeVariant, type VariantEntry } from '@shared/model/categoryTree'
import { templateJson } from '@shared/model/defaults'
import { featureOn } from '@shared/model/features'
import { sameOwnCosts, templateFrom, type Template } from '@shared/model/plan'
import { settingsOn, type DayTypeId } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { editOf, logEvents, outcomeFate, rawRecord, trySaveWith, useData } from '../../store/data'
import { showGroupLine, UndoNotDone, undoneWith, type GroupAnswer } from '../../store/groupLine'
import { toast } from '../../store/ui'
import { costsCount, scaleKeptText } from '../settings/costScale'
import { TODAY_UNREAD_TEXT, todayTypeNow, withSettingsChange } from '../settings/settingsStore'

/** The selection's blocks read with the window's data now (`at` – the instant of the write „od dziś”): the categories of a day once each. */
export function sourcesFrom(at = Date.now()): SourceSavesFrom {
  const s = useData.getState()
  const today = s.view?.today ?? logicalDayOf(at)
  const days = new Map<string, Readonly<Record<string, CategoryRules | undefined>>>()
  const categoriesOn = (date: string) => days.get(date) ?? days.set(date, settingsOn(s.rd.settings, date, date === today ? at : null).categories).get(date)!
  return { templates: s.templates, routines: s.routines, rd: s.rd, settings: s.rd.settings, today, at, categoriesOn, ...(featureOn(s.rd, 'routines') ? {} : { noRoutines: true as const }) }
}

/** Why the entry is off – nothing of the selection to write (D72: the reason in its tooltip), by the reasons of the blocks left (T3094). */
export function sourcesWhy(skipped: ReadonlyArray<{ why: SourceSkipWhy }>): string {
  const whys = [...new Set(skipped.map((s) => s.why))]
  if (whys.every((w) => w === 'bez zmiany' || w === 'bez zmiany w dniu')) return 'Żaden z zaznaczonych bloków nie ma kosztu zmienionego w swoim dniu'
  if (whys.every((w) => w === 'miniony' || w === 'skończony' || w === 'zdjęty' || w === 'nie do zmiany')) return 'Kosztu tych bloków już nie zmienisz (minione, skończone albo zdjęte z planu)'
  if (whys.length === 1 && whys[0] === 'bez źródła') return 'Te bloki nie mają źródła kosztu (seria, bufor, blok poza planem albo rzecz w archiwum)'
  if (whys.length === 1 && whys[0] === 'z ukrytej rutyny') return 'Koszt tych bloków daje rutyna, a „Rutyny” są ukryte – włączysz je w Ustawieniach → Moduły'
  if (whys.length === 1 && whys[0] === 'różne koszty') return 'Bloki jednego źródła mają różne koszty – zapisz je pojedynczo w okienku kosztu'
  if (whys.length === 1 && whys[0] === 'bez własnego kosztu') return 'Te bloki szablonu mają w dniu koszt „Jak …” – zapis grupowy bierze tylko własny koszt bloku (zapiszesz go w okienku kosztu)'
  return `Żaden z zaznaczonych bloków nie ma kosztu do zapisania (${whys.join(', ')})`
}

/** The blocks a write took (its source's cost of each of them – the count of the line, as „pominięto”, przegląd 1). */
const blocksOf = (saves: readonly SourceSave[]): number => saves.reduce((n, s) => n + s.keys.length, 0)

/**
 * „2 w szablonie „Dzień zwykły”, 1 w podkategorii „Analiza”” – the blocks by the place they went to (`SourceSave.place`: a template, a routine, a variant with its
 * subcategory, a subcategory – never one place for two things of one name), in the order of the first of each.
 */
function whereText(saved: readonly SourceSave[]): string {
  const by = new Map<string, { text: string; n: number }>()
  for (const s of saved) {
    const at = by.get(s.place.key) ?? by.set(s.place.key, { text: s.place.text, n: 0 }).get(s.place.key)!
    at.n += s.keys.length
  }
  return [...by.values()].map((p) => `${p.n} ${p.text}`).join(', ')
}

/**
 * The line (T3093): „Zapisano 3 koszty: 2 w szablonie „Dzień zwykły”, 1 w podkategorii „Analiza” · pominięto 1: bez zmiany · 1 niezapisany” – every count is of
 * blocks (two blocks of one template's block with the same cost – „2 w szablonie”); `unsaved` – the blocks whose source was not written.
 */
export function sourcesLineText(saved: readonly SourceSave[], skipped: readonly SourceSkipWhy[], unsaved = 0): string {
  const parts = [`Zapisano ${costsCount(blocksOf(saved))}: ${whereText(saved)}`]
  const left = skippedText(skipped)
  if (left) parts.push(left)
  if (unsaved) parts.push(`${unsaved} ${plural(unsaved, 'niezapisany', 'niezapisane', 'niezapisanych')}`)
  return parts.join(' · ')
}

/** What a write of one source did: its file, the cost before (a subcategory's, a variant's or a routine's own), the template's record before and after. */
interface Written {
  save: SourceSave
  rel: string
  was: Costs | null
  record?: { before: RawRecord; after: RawRecord }
}

const isSettings = (s: SourceSave): boolean => s.source.kind === 'category' || s.source.kind === 'variant'

/** The settings' part of one edit: one dated entry from `today` at `at` with every subcategory's cost and every variants' list written (the list whole). */
function settingsEntry(saves: readonly SourceSave[], categories: Readonly<Record<string, CategoryRules | undefined>>, today: string, at: number, change: (s: SourceSave, list: readonly (Variant | VariantEntry)[]) => { list: VariantEntry[]; was: Costs | null } | null, costOf: (s: SourceSave, rules: CategoryRules) => { costs: Costs; was: Costs | null } | null): { entry: EditEntry | null; done: Array<{ save: SourceSave; was: Costs | null }> } {
  const patch: Record<string, Record<string, unknown>> = {}
  const lists = new Map<string, readonly (Variant | VariantEntry)[]>()
  const done: Array<{ save: SourceSave; was: Costs | null }> = []
  for (const s of saves) {
    const id = s.source.kind === 'category' || s.source.kind === 'variant' ? s.source.categoryId : ''
    const rules = categories[id]
    if (!rules) continue
    if (s.source.kind === 'category') {
      const c = costOf(s, rules)
      if (!c) continue
      patch[id] = { ...patch[id], costs: c.costs }
      done.push({ save: s, was: c.was })
    } else {
      const r = change(s, lists.get(id) ?? rules.variants)
      if (!r) continue
      lists.set(id, r.list)
      patch[id] = { ...patch[id], variants: r.list }
      done.push({ save: s, was: r.was })
    }
  }
  if (!done.length) return { entry: null, done }
  const raw = rawRecord(paths.settings)
  return { entry: editOf(paths.settings, raw, withSettingsChange(raw ? { ...raw } : { schema: 1 }, { categories: patch }, today, at)), done }
}

/** What became of each file of a save (`outcomeFate`); a file not sent – refused. */
function fatesOf(sent: readonly EditEntry[], out: readonly EditOutcome[] | null): Map<string, ReturnType<typeof outcomeFate>> {
  return new Map(sent.map((e, i) => [e.rel, out ? outcomeFate(out[i]) : 'refused']))
}

/** Today's snapshot after the settings were saved „od dziś” (as `saveSettingsChangeOutcome`). */
async function snapshotAfter(type: DayTypeId | null, today: string, at: number): Promise<void> {
  if (type) await logEvents([{ k: 'day.snapshot', day: today, at, dayType: type, reason: 'today' }])
}

/**
 * D657: the write of the selection's `blocks` (`view` – the line it is said in). Computed again in the turn from the records then; a change „od dziś” needs
 * today's type for its snapshot – a day that cannot be read now writes nothing (`TODAY_UNREAD_TEXT`, as Ustawienia). Resolves with the costs saved (null –
 * nothing sent).
 */
export async function saveGroupSources(view: 'today' | 'week', blocks: readonly SourceBlock[]): Promise<{ saved: number } | null> {
  const at = Date.now()
  const seen = sourcesFrom(at)
  const first = planSourceSaves(blocks, seen)
  const today = seen.today
  let type: DayTypeId | null = null
  if (first.saves.some(isSettings)) {
    type = await todayTypeNow(today)
    if (!type) {
      toast(TODAY_UNREAD_TEXT, 'error', 8000)
      return null
    }
  }
  let plan = first
  let sent: EditEntry[] = []
  let written: Written[] = []
  let dropped: string[] = []
  const out = await trySaveWith(async () => {
    const from = sourcesFrom(at)
    plan = planSourceSaves(blocks, from)
    // The turn's plan has a change of the settings the first one had not (the records changed meanwhile): today's type for its snapshot, read now (przegląd 3).
    if (type == null && plan.saves.some(isSettings)) type = await todayTypeNow(today)
    const r = entriesOf(plan.saves, from, type != null)
    sent = r.entries
    written = r.written
    dropped = r.dropped
    return sent
  })
  if (out == null) return null
  const fates = fatesOf(sent, out)
  const saved = written.filter((w) => fates.get(w.rel) === 'saved')
  if (saved.some((w) => isSettings(w.save))) await snapshotAfter(type, today, at)
  const skipped = plan.skipped.map((s) => s.why)
  if (!plan.saves.length) {
    toast(skipped.length ? `Bez zmian · ${skippedText(skipped)}` : 'Bez zmian', 'info')
    return { saved: 0 }
  }
  if (!saved.length) {
    // Nothing written: why – what the turn could not write (a record gone, today not readable); what was sent and not saved – the save said it (a question, a refusal).
    if (dropped.length) toast(`Nie zapisano: ${dropped.join(' ')}`, 'error', 8000)
    return { saved: 0 }
  }
  // The sources not written (a question, a refusal, a record gone in the turn) – their blocks said after the count.
  const done = plan.saves.filter((x) => saved.some((w) => w.save === x))
  showGroupLine(view, { text: sourcesLineText(done, skipped, blocksOf(plan.saves) - blocksOf(done)), undo: undoOf(saved, today) })
  return { saved: saved.length }
}

/** Why a write of the turn was not made (`entriesOf`) – said after „Nie zapisano: ” when nothing was written (przegląd 3). */
export const SOURCES_UNREAD_TEXT = 'dzisiejszego dnia nie da się teraz odczytać – zmiany „od dziś” podkategorii i wariantów czekają; spróbuj za chwilę.'
const goneText = (s: SourceSave): string => `${s.source.kind === 'template' ? 'szablonu' : s.source.kind === 'routine' ? 'rutyny' : s.source.kind === 'variant' ? 'wariantu' : 'podkategorii'} „${s.source.name}” już nie ma.`

/**
 * The entries of one edit for the writes `saves` (each on its record as it is now); `settings` – a change of the settings may be written (today's type known);
 * `dropped` – why the writes not made were not (a record gone, a template's refusal, today not readable).
 */
function entriesOf(saves: readonly SourceSave[], from: SourceSavesFrom, settings: boolean): { entries: EditEntry[]; written: Written[]; dropped: string[] } {
  const entries: EditEntry[] = []
  const written: Written[] = []
  const dropped: string[] = []
  const now = from.categoriesOn(from.today)
  if (!settings && saves.some(isSettings)) dropped.push(SOURCES_UNREAD_TEXT)
  if (settings) {
    const s = settingsEntry(
      saves.filter(isSettings),
      now,
      from.today,
      from.at,
      (x, list) => {
        if (x.source.kind !== 'variant') return null
        const id = x.source.variantId
        const v = list.find((y) => y.id === id)
        const next = v ? changeVariant(list, id, { costs: x.costs }) : null
        return next ? { list: next, was: v?.costs ?? null } : null
      },
      (x, rules) => ({ costs: x.costs, was: rules.costs })
    )
    if (s.entry) entries.push(s.entry)
    for (const d of s.done) written.push({ save: d.save, rel: paths.settings, was: d.was })
    for (const x of saves) if (isSettings(x) && !s.done.some((d) => d.save === x)) dropped.push(goneText(x))
  }
  for (const x of saves) {
    if (x.source.kind !== 'routine') continue
    const rel = paths.record('routine', x.source.routine.id)
    const raw = rawRecord(rel)
    const routineId = x.source.routine.id
    const routine = from.routines.find((r) => r.id === routineId)
    if (!raw || !routine) {
      dropped.push(goneText(x))
      continue
    }
    const e = editOf(rel, raw, { ...raw, costs: x.costs })
    if (!e) continue
    entries.push(e)
    written.push({ save: x, rel, was: routine.costs ?? null })
  }
  // The templates: each record once, its blocks' writes from the earliest day on (a later one over it from its own day).
  const byTemplate = new Map<string, SourceSave[]>()
  for (const x of saves) if (x.source.kind === 'template') byTemplate.set(x.source.template.id, [...(byTemplate.get(x.source.template.id) ?? []), x])
  for (const [id, list] of byTemplate) {
    const rel = paths.record('template', id)
    const raw = rawRecord(rel)
    let tpl: Template | null = raw ? templateFrom(raw) : null
    if (!raw || !tpl) {
      dropped.push(goneText(list[0]!))
      continue
    }
    const done: SourceSave[] = []
    for (const x of [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
      if (x.source.kind !== 'template') continue
      const r = templateWithCost(tpl, { date: x.date, blockId: x.source.block.id, today: from.today }, x.costs)
      if (typeof r === 'string') {
        dropped.push(r)
        continue
      }
      tpl = r.template
      done.push(x)
    }
    if (!done.length) continue
    const after = templateJson(tpl, raw)
    const e = editOf(rel, raw, after)
    if (!e) continue
    entries.push(e)
    for (const x of done) written.push({ save: x, rel, was: null, record: { before: raw, after } })
  }
  return { entries, written, dropped: [...new Set(dropped)] }
}

/**
 * The line's „Cofnij” (T3092): in one edit, each source back while it still has the cost written – a subcategory, a variant (a new entry of the settings from
 * today at a new instant: a list of the variants written later holds the cost too and would stand over one of the first instant), a routine; a template's
 * record back while it is as the write left it. What changed since stays (`scaleKeptText`); a part not saved now – the line stays for another try with it.
 */
function undoOf(items: readonly Written[], madeOn: string): () => Promise<GroupAnswer> {
  let pending = [...items]
  let kept = 0
  let savedAll = 0
  return async () => {
    // The entry and today's snapshot of the logical day of the undo (past 04:00 – the next one, przegląd 3).
    const today = useData.getState().view?.today ?? madeOn
    let type: DayTypeId | null = null
    if (pending.some((w) => isSettings(w.save))) {
      type = await todayTypeNow(today)
      if (!type) {
        toast(TODAY_UNREAD_TEXT, 'error', 8000)
        throw new UndoNotDone()
      }
    }
    const at = Date.now()
    let sent: EditEntry[] = []
    let back: Written[] = []
    let stayed = 0
    const out = await trySaveWith(() => {
      const s = useData.getState()
      const rules = settingsOn(s.rd.settings, today, at).categories
      const entries: EditEntry[] = []
      const restored: Written[] = []
      let left = 0
      const settings = settingsEntry(
        pending.filter((w) => isSettings(w.save)).map((w) => w.save),
        rules,
        today,
        at,
        (x, list) => {
          if (x.source.kind !== 'variant') return null
          const id = x.source.variantId
          const v = list.find((y) => y.id === id)
          const w = pending.find((p) => p.save === x)
          if (!v || !w || !sameOwnCosts(v.costs ?? null, x.costs)) return null
          const next = changeVariant(list, id, { costs: w.was })
          return next ? { list: next, was: x.costs } : null
        },
        (x, r) => {
          const w = pending.find((p) => p.save === x)
          return w?.was && sameCosts(r.costs, x.costs) ? { costs: w.was, was: x.costs } : null
        }
      )
      if (settings.entry) entries.push(settings.entry)
      for (const d of settings.done) restored.push(pending.find((p) => p.save === d.save)!)
      left += pending.filter((w) => isSettings(w.save)).length - settings.done.length
      for (const w of pending) {
        if (w.save.source.kind === 'routine') {
          const raw = rawRecord(w.rel)
          const routineId = w.save.source.routine.id
          const routine = s.routines.find((r) => r.id === routineId)
          if (!raw || !routine || !sameOwnCosts(routine.costs ?? null, w.save.costs)) {
            left++
            continue
          }
          const e = editOf(w.rel, raw, { ...raw, costs: w.was })
          if (e) entries.push(e)
          restored.push(w)
        }
      }
      // A template's record once: back to before only while it is as the write left it (anything changed since – every cost of it stays).
      const records = new Map<string, Written[]>()
      for (const w of pending) if (w.save.source.kind === 'template') records.set(w.rel, [...(records.get(w.rel) ?? []), w])
      for (const [rel, list] of records) {
        const raw = rawRecord(rel)
        const made = list[0]!.record!
        if (!raw || !sameContentAs(raw, made.after)) {
          left += list.length
          continue
        }
        const e = editOf(rel, raw, made.before)
        if (e) entries.push(e)
        restored.push(...list)
      }
      sent = entries
      back = restored
      stayed = left
      return entries
    })
    if (out == null) throw new UndoNotDone()
    const fates = fatesOf(sent, out)
    const done = back.filter((w) => fates.get(w.rel) === 'saved')
    if (done.some((w) => isSettings(w.save))) await snapshotAfter(type, today, at)
    kept += stayed
    savedAll += done.length
    pending = back.filter((w) => !done.includes(w))
    if (pending.length) throw new UndoNotDone()
    const words = kept ? scaleKeptText(kept) : undefined
    return savedAll > 0 ? undoneWith(words) : words
  }
}
