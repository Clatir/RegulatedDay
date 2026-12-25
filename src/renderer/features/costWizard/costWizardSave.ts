/**
 * The cost configurator's reads and writes (D729, D730, D732 p. 2; T3482, T3485): the draft, the scale and the hint as leaf fields of rd.json,
 * and the ONE save of the costs with its „Cofnij” (the pattern of `settings/costScale.ts` `applyCostScale`).
 *
 * CONTRACT (written first by the coordinator, T3480): the screens call only these; the implementer may add, never rename or drop without
 * telling the coordinator.
 *
 * The fields (T3491): `costWizard.draft`, `costWizard.scale`, `costWizard.hint` – each written WHOLE as one field of rd.json with its base (the
 * window's own edit, made in its turn from rd.json as the view has it, T517), never leaf by leaf of the draft: two computers never mix two drafts;
 * the later write wins without a question (T3501), and no version of the history is kept for them alone (T3534). An older version keeps the field
 * (its edits of rd.json are field by field, `recordEdit`). The save: one `edit` of the costs – the dated change of the settings (subcategories
 * and variants, from the bar's „Zmiana od”) and the routines' records (their one cost, at once); then, only once a cost is saved, a save of its own
 * of rd.json's `costWizard` fields – the draft removed, the hint written (T3535; not saved – said, T3547).
 */
import { useMemo } from 'react'
import type { EditEntry, EditOutcome, RawRecord } from '@shared/api'
import { deepEqual, valueAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import {
  draftFrom,
  hintFrom,
  routineKey,
  scaleFrom,
  summaryRows,
  wizardItems,
  wizardSourcesOf,
  wizardUndo,
  wizardWrite,
  type SummaryRow,
  type WizardDraft,
  type WizardHint,
  type WizardItem,
  type WizardSaved,
  type WizardScale,
  type WizardWrite
} from '@shared/engine/costWizard'
import { countLabel, plural } from '@shared/format'
import { sameCosts } from '@shared/model/blockCosts'
import { POOLS, type Costs, type Pool } from '@shared/model/categories'
import { settingsOn } from '@shared/model/settings'
import { featureNow } from '../../store/features'
import { editOf, isSaved, logEvents, outcomeFate, rawRecord, trySaveWith, useData, type OutcomeFate } from '../../store/data'
import { showGroupLine, UndoNotDone, undoneWith, type GroupAnswer } from '../../store/groupLine'
import { toast } from '../../store/ui'
import { scaleKeptText, snapshotType, type ScaleFrom } from '../settings/costScale'
import { changeFrom, withSettingsChange } from '../settings/settingsStore'

/** What rd.json holds of the configurator now (the window's store): none – null each. */
export interface WizardStored {
  draft: WizardDraft | null
  scale: WizardScale | null
  hint: WizardHint | null
}

/** The rd.json object the fields live in (T3482). */
export const WIZARD_FIELD = 'costWizard'
type WizardField = 'draft' | 'scale' | 'hint'

/** Nothing stored – one value (a selector must give the same value for the same state, `interfejs.md`). */
const NONE: WizardStored = Object.freeze({ draft: null, scale: null, hint: null }) as WizardStored

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The stored state of rd.json's `costWizard` (as read: a bad field is none). */
export function storedFrom(raw: unknown): WizardStored {
  if (!isPlain(raw)) return NONE
  const draft = draftFrom(raw.draft)
  const scale = scaleFrom(raw.scale)
  const hint = hintFrom(raw.hint)
  return draft || scale || hint ? { draft, scale, hint } : NONE
}

/** The stored state now (outside a component: a command, a save). */
export const wizardStoredNow = (): WizardStored => storedFrom(rawRecord(paths.settings)?.[WIZARD_FIELD])

/** The stored state read from the window's rd.json (a hook – the settings and the configurator re-render when another computer writes it). */
export function useWizardStored(): WizardStored {
  // The raw object of the view (the same one while the view is the same); parsed again only when its content changes.
  const raw = useData((s) => (s.view?.rd ?? undefined)?.[WIZARD_FIELD])
  const json = raw === undefined ? '' : JSON.stringify(raw)
  // By content: a view read again gives a new object of the same fields – the same value then (no re-render of the screens).
  return useMemo(() => storedFrom(raw), [json])
}

/**
 * The entry of rd.json that sets the configurator's fields (`undefined` – the field removed), each whole with its base as `raw` has it
 * (T3491); none differs – null. No rd.json yet: it is made (`schema` and the fields), as every change of the settings makes it.
 */
export function wizardEntry(raw: RawRecord | null, fields: Partial<Record<WizardField, unknown>>): EditEntry | null {
  if (!raw) {
    const made = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
    return Object.keys(made).length ? editOf(paths.settings, null, { schema: 1, [WIZARD_FIELD]: made }) : null
  }
  const edits: EditEntry['edits'] = []
  for (const [k, value] of Object.entries(fields)) {
    const path = [WIZARD_FIELD, k]
    const base = valueAt(raw, path)
    if (!deepEqual(base, value)) edits.push({ path, base, value })
  }
  return edits.length ? { rel: paths.settings, edits } : null
}

/** T3538: what a save of a field says without the data folder's view (never a quiet „not saved”; the same words stand once – `toast`). */
export const DRAFT_NO_FOLDER_TEXT = 'Nie da się teraz zapisać szkicu – folder danych niedostępny.'
export const SCALE_NO_FOLDER_TEXT = 'Nie da się teraz zapisać skali – folder danych niedostępny.'

/** One field written in the window's turn; false – not saved (the toast said why: the queue's, or `noFolder` without the folder's view). */
async function saveField(fields: Partial<Record<WizardField, unknown>>, noFolder: string): Promise<boolean> {
  if (!useData.getState().view) {
    toast(noFolder, 'error', 8000)
    return false
  }
  return isSaved(await trySaveWith(() => [wizardEntry(rawRecord(paths.settings), fields)]))
}

/**
 * The draft saved – the screens call it on a step change, on „Przerwij – szkic zostaje” and on closing, and while the answers go on at most once in
 * 15 s (T3533, `DRAFT_SAVE_GAP_MS` of `wizardStore`); false – not saved (the toast said why).
 */
export async function saveDraft(draft: WizardDraft): Promise<boolean> {
  return saveField({ draft }, DRAFT_NO_FOLDER_TEXT)
}

/** The scale remembered (D725) – on leaving the first step with a valid scale. */
export async function saveScale(scale: WizardScale): Promise<boolean> {
  return saveField({ scale: [...scale] }, SCALE_NO_FOLDER_TEXT)
}

/** The draft dropped (a new run started over it, T3486). */
export async function dropDraft(): Promise<boolean> {
  return saveField({ draft: undefined }, DRAFT_NO_FOLDER_TEXT)
}

/** T3547: the costs saved, the draft's removal and the hint not (a question, a refusal, an answer not known) – the way to remove the draft. */
export const DRAFT_KEPT_TEXT = 'Koszty zapisane. Szkic i podpowiedź tego przebiegu nie zapisały się – w Ustawieniach „Konfigurator kosztów” → „Zacznij od nowa” usunie szkic.'

/**
 * „Zapisano koszty 3 wydarzeń” (as `costsCount`: 1 wydarzenia, 2 / 5 wydarzeń – those covered among them); the items not saved (a question, a refusal)
 * after it, and those saved but covered by a later change (T3554 – of another computer, or of this one after its clock went back).
 */
export function wizardLineText(n: number, unsaved = 0, covered = 0): string {
  return [
    `Zapisano koszty ${countLabel(n, 'wydarzenia', 'wydarzeń', 'wydarzeń')}`,
    ...(unsaved ? [`${unsaved} ${plural(unsaved, 'niezapisane', 'niezapisane', 'niezapisanych')}`] : []),
    ...(covered ? [`${covered} ${plural(covered, 'przykryte', 'przykryte', 'przykrytych')} przez późniejszą zmianę`] : [])
  ].join(' · ')
}

/**
 * T3550, T3554: the saved items of the settings whose cost the settings in force from the change's date do not have now – a later change from the same
 * date (`changeOrder`: another computer's clock ahead, this one's set back) lies over the configurator's. By key, the cost they show now (what „Cofnij”
 * finds them at as the save left them). A routine has no dated layers – never.
 */
export function coveredOf(saved: readonly WizardSaved[], f: ScaleFrom, made: number): Map<string, Costs | null> {
  const changes = useData.getState().rd.settings
  const out = new Map<string, Costs | null>()
  // The view read again after the save must hold this change (the same date, instant and `made`) – a view not read (its read failed) tells nothing.
  if (!changes.some((c) => c.from === f.from && c.at === f.at && c.made === made)) return out
  const s = settingsOn(changes, f.from, f.at)
  for (const it of saved) {
    if (it.kind === 'routine') continue
    const now = it.kind === 'category' ? s.categories[it.id]?.costs : s.categories[it.id]?.variants.find((v) => v.id === it.sub)?.costs
    if (!now || !sameCosts(now, it.after)) out.set(it.key, now ?? null)
  }
  return out
}

/**
 * The hint of the next run (D730, T3492): the patterns, and the places of the rows the save writes (a „Zostaw”, an unticked row, no change – none). „Rutyny” put
 * away (D1130): the run saved does not list them, so the numbers it held of them (else those of the hint before) wait here as the marks „ostatnio N”.
 */
function hintOf(draft: WizardDraft, rows: readonly SummaryRow[], saved: string): WizardHint {
  const values: WizardHint['values'] = {}
  for (const r of rows) {
    if (!r.writes || !Object.hasOwn(draft.values, r.key)) continue
    const own = Object.fromEntries(POOLS.flatMap((p) => (draft.values[r.key]![p] != null ? [[p, draft.values[r.key]![p]]] : []))) as Partial<Record<Pool, number>>
    if (Object.keys(own).length) values[r.key] = own
  }
  if (!featureNow('routines')) {
    const before = wizardStoredNow().hint?.values ?? {}
    for (const r of useData.getState().routines) {
      const key = routineKey(r.id)
      const kept = draft.choices[key] !== 'keep' ? (draft.values[key] ?? before[key]) : undefined
      if (kept) values[key] = kept
    }
  }
  return { saved, patterns: draft.patterns, values }
}

/** The entries of one edit and where each item's part of it is (by its place – two entries of rd.json may go together). */
export interface Entries {
  list: EditEntry[]
  /** The place of the change of the settings (subcategories and variants); null – none. */
  settings: number | null
  routines: Map<string, number>
}

/**
 * The entries of `w`, each made on the record as it is in the turn: rd.json with one dated change from `f` made at `made`, the routines' records (a
 * cost given up – the field as it was before the save: none, or null – `absent`). A routine gone meanwhile is never made again.
 */
export function entriesOf(w: WizardWrite, f: ScaleFrom, absent: ReadonlySet<string>, made: number): Entries {
  const list: EditEntry[] = []
  let settings: number | null = null
  const routines = new Map<string, number>()
  const push = (e: EditEntry | null): number | null => {
    if (!e) return null
    list.push(e)
    return list.length - 1
  }
  if (w.settingsPatch) {
    // No rd.json yet: made, as every change of the settings makes it.
    const raw = rawRecord(paths.settings)
    const base: RawRecord = raw ? { ...raw } : { schema: 1 }
    settings = push(editOf(paths.settings, raw, withSettingsChange(base, w.settingsPatch, f.from, f.at, made)))
  }
  for (const r of w.routines) {
    const rel = paths.record('routine', r.id)
    const before = rawRecord(rel)
    if (!before) continue
    let after: RawRecord
    if (r.costs) after = { ...before, costs: { ...r.costs } }
    else if (absent.has(r.id)) {
      const { costs: _c, ...rest } = before
      after = rest
    } else after = { ...before, costs: null }
    const at = push(editOf(rel, before, after))
    if (at != null) routines.set(r.id, at)
  }
  return { list, settings, routines }
}

/** What became of each saved item's part of the edit: saved, a question, refused (`outcomeFate`); no answer – refused. */
export function fateOf(it: WizardSaved, e: Entries, out: readonly EditOutcome[] | null): OutcomeFate {
  const at = it.kind === 'routine' ? e.routines.get(it.id) : e.settings
  return at == null || !out ? 'refused' : outcomeFate(out[at])
}

/**
 * „Zapisz N wydarzeń” (D729): the rows that write – one edit of the costs (from the settings' „Zmiana od”); the line „Zapisano koszty N wydarzeń ·
 * Cofnij”. Returns how many items were saved (0 – nothing; null – nothing sent, the toast said why).
 *
 * The rows are made again in the save's turn (T517) from the settings in force from the change's date and the routines then – of the items the
 * screen listed (`items`: one only the other computer's list has is never written unseen).
 *
 * T3535: the draft goes and the hint is written only once a cost is saved – a save of its own right after the costs' answer. Nothing to write, or
 * every cost a question or refused – the draft and the hint before stay (the run is not lost). Not `after` in the same edit (T923): an entry not
 * laid holds every later edit of rd.json behind it (T926) – a question about a routine's file would stop the settings till it is answered.
 */
export async function applyWizard(items: readonly WizardItem[], draft: WizardDraft): Promise<number | null> {
  const today = useData.getState().view?.today
  if (!today) {
    toast('Nie zapisano: folder danych nie jest otwarty.', 'error', 8000)
    return null
  }
  const f = changeFrom(today)
  const type = await snapshotType(f)
  if (type === undefined) return null
  const shown = new Set(items.map((i) => i.key))
  let saved: WizardSaved[] = []
  let entries: Entries = { list: [], settings: null, routines: new Map() }
  const absent = new Set<string>()
  let made = 0
  let rows: SummaryRow[] = []
  const savedAt = new Date().toISOString()
  const out = await trySaveWith(() => {
    const s = useData.getState()
    const settings = settingsOn(s.rd.settings, f.from, f.at)
    const now = wizardItems(wizardSourcesOf(settings, s.rd, s.routines)).filter((it) => shown.has(it.key))
    rows = summaryRows(now, draft)
    const plan = wizardWrite(rows, settings, s.routines)
    saved = plan.saved
    absent.clear()
    for (const r of plan.write.routines) if (!('costs' in (rawRecord(paths.record('routine', r.id)) ?? { costs: null }))) absent.add(r.id)
    // Its `made` – the clock in the save's turn, as every change of the settings (r2: never after a `made` of another computer's clock ahead,
    // which would put this change over the ordinary ones made after it; such a change over this one is said – T3550).
    made = Date.now()
    entries = entriesOf(plan.write, f, absent, made)
    return entries.list
  })
  if (out == null) return null
  if (!saved.length) {
    toast('Nic się nie zmienia – koszty zostały, jakie były.', 'info')
    return 0
  }
  const done = saved.filter((it) => fateOf(it, entries, out) === 'saved')
  if (type && entries.settings != null && outcomeFate(out[entries.settings]) === 'saved') await logEvents([{ k: 'day.snapshot', day: f.from, at: f.at!, dayType: type, reason: 'today' }])
  if (!done.length) return 0
  // T3554: what lies under a later change is saved all the same – counted, its draft goes, its „Cofnij” takes it back (from the cost it shows
  // now – as the save left it); only the hint leaves it out (the next run's mark would be a cost that never showed).
  const covered = coveredOf(done, f, made)
  const undoable = done.map((it) => (covered.has(it.key) ? { ...it, after: covered.get(it.key) ?? it.after } : it))
  // The run is saved (some of it at least – the rest is a question of the queue): its draft goes, its hint stays for the next one.
  await dropRun(hintOf(draft, rows.filter((r) => !covered.has(r.key)), savedAt))
  // Its „Cofnij” reads the day's snapshot before its save and may write the log: it is not done again (Ctrl+Y, N23).
  showGroupLine('settings', { text: wizardLineText(done.length, saved.length - done.length, covered.size), undo: undoOf(f, undoable, absent, made) })
  return done.length
}

/**
 * The draft removed and the hint written after the costs (T3535). Not saved – `DRAFT_KEPT_TEXT` always (T3547, r4), but for a broken file: its reason
 * only (the queue's question and an answer not known are not said apart – `saysPending`).
 */
async function dropRun(hint: WizardHint): Promise<void> {
  const out = await trySaveWith(() => [wizardEntry(rawRecord(paths.settings), { draft: undefined, hint })], { afterSend: false, saysPending: true })
  if (isSaved(out) || out?.some((o) => o.status === 'broken')) return
  toast(DRAFT_KEPT_TEXT, 'error', 8000)
}

/**
 * The line's „Cofnij” (T3485, as `costScale.ts` `undoOf`): each saved item back while it still stands as the save left it – the subcategories and
 * variants by a new dated change of the same date and instant, a variant or a routine without costs of its own before – without again; what
 * stayed is said (`scaleKeptText`). A part not saved now (a question, a refusal) – the line stays for another try, with only those
 * (`UndoNotDone`; the save said why).
 */
function undoOf(f: ScaleFrom, items: readonly WizardSaved[], absent: ReadonlySet<string>, savedMade: number): () => Promise<GroupAnswer> {
  let pending = [...items]
  // r3: a change taking one back never lies under it (a clock set back, the same millisecond) – after the save's and every try's `made`.
  let lastMade = savedMade
  let kept = 0
  let savedAll = 0
  return async () => {
    const type = await snapshotType(f)
    if (type === undefined) throw new UndoNotDone()
    let stayed = 0
    let restored: WizardSaved[] = []
    let entries: Entries = { list: [], settings: null, routines: new Map() }
    const out = await trySaveWith(() => {
      const s = useData.getState()
      const u = wizardUndo({ settings: settingsOn(s.rd.settings, f.from, f.at), routines: s.routines }, pending)
      stayed = u.kept.length
      restored = u.restored
      const made = Math.max(Date.now(), lastMade + 1)
      entries = entriesOf(u.write, f, absent, made)
      if (entries.settings != null) lastMade = made
      return entries.list
    })
    if (out == null) throw new UndoNotDone()
    kept += stayed
    const done = restored.filter((it) => fateOf(it, entries, out) === 'saved')
    savedAll += done.length
    if (type && entries.settings != null && outcomeFate(out[entries.settings]) === 'saved') await logEvents([{ k: 'day.snapshot', day: f.from, at: f.at!, dayType: type, reason: 'today' }])
    pending = restored.filter((it) => !done.includes(it))
    if (pending.length) throw new UndoNotDone()
    // Saved after reading the day's snapshot: the stack's „Cofnięto” only by this word (N23, T2839).
    const words = kept ? scaleKeptText(kept) : undefined
    // Only what the queue saved counts (a question is unsaved – the line stays); any of its tries (T2849).
    return savedAll > 0 ? undoneWith(words) : words
  }
}
