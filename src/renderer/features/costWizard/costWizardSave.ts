/**
 * The cost configurator's reads and writes (D729, D730, D732 p. 2; T3482, T3485): the draft, the scale and the hint as leaf fields of rd.json,
 * and the ONE save of the costs with its „Cofnij” (the pattern of `settings/costScale.ts` `applyCostScale`).
 *
 * CONTRACT (written first by the coordinator, T3480): the screens call only these; the implementer may add, never rename or drop without
 * telling the coordinator.
 *
 * The fields (T3491): `costWizard.draft`, `costWizard.scale`, `costWizard.hint` – each written WHOLE as one field of rd.json with its base (the
 * window's own edit, made in its turn from rd.json as the view has it, T517), never leaf by leaf of the draft: two computers never mix two drafts.
 * An older version keeps the field (its edits of rd.json are field by field, `recordEdit`). The save: one `edit` – the dated change of the
 * settings (subcategories and variants, from the bar's „Zmiana od”), the routines' records (their one cost, at once), and rd.json's
 * `costWizard` fields (the draft removed, the hint written) as an entry of its own after them – a question about the draft never holds the
 * costs back.
 */
import { useMemo } from 'react'
import type { EditEntry, EditOutcome, RawRecord } from '@shared/api'
import { deepEqual, valueAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import {
  draftFrom,
  hintFrom,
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
import { POOLS, type Pool } from '@shared/model/categories'
import { settingsOn } from '@shared/model/settings'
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

/** One field written in the window's turn; false – not saved (the toast said why) or no data folder. */
async function saveField(fields: Partial<Record<WizardField, unknown>>): Promise<boolean> {
  if (!useData.getState().view) return false
  return isSaved(await trySaveWith(() => [wizardEntry(rawRecord(paths.settings), fields)]))
}

/** The draft saved (T3482: the screens call it on a step change and after 1.5 s without a move); false – not saved (the toast said why). */
export async function saveDraft(draft: WizardDraft): Promise<boolean> {
  return saveField({ draft })
}

/** The scale remembered (D725) – on leaving the first step with a valid scale. */
export async function saveScale(scale: WizardScale): Promise<boolean> {
  return saveField({ scale: [...scale] })
}

/** The draft dropped (a new run started over it, T3486). */
export async function dropDraft(): Promise<boolean> {
  return saveField({ draft: undefined })
}

/** „Zapisano koszty 3 wydarzeń” (as `costsCount`: 1 wydarzenia, 2 / 5 wydarzeń); the items not saved (a question, a refusal) after it. */
export function wizardLineText(n: number, unsaved = 0): string {
  return [`Zapisano koszty ${countLabel(n, 'wydarzenia', 'wydarzeń', 'wydarzeń')}`, ...(unsaved ? [`${unsaved} ${plural(unsaved, 'niezapisane', 'niezapisane', 'niezapisanych')}`] : [])].join(' · ')
}

/** The hint of the next run (D730, T3492): the patterns, and the places of the rows the save writes (a „Zostaw”, an unticked row, no change – none). */
function hintOf(draft: WizardDraft, rows: readonly SummaryRow[], saved: string): WizardHint {
  const values: WizardHint['values'] = {}
  for (const r of rows) {
    if (!r.writes || !Object.hasOwn(draft.values, r.key)) continue
    const own = Object.fromEntries(POOLS.flatMap((p) => (draft.values[r.key]![p] != null ? [[p, draft.values[r.key]![p]]] : []))) as Partial<Record<Pool, number>>
    if (Object.keys(own).length) values[r.key] = own
  }
  return { saved, patterns: draft.patterns, values }
}

/** The entries of one edit and where each item's part of it is (by its place – two entries of rd.json may go together). */
interface Entries {
  list: EditEntry[]
  /** The place of the change of the settings (subcategories and variants); null – none. */
  settings: number | null
  routines: Map<string, number>
}

/**
 * The entries of `w`, each made on the record as it is in the turn: rd.json with one dated change from `f` (`made` – its instant of making), the
 * routines' records (a cost given up – the field as it was before the save: none, or null – `absent`), and rd.json's `costWizard` fields after
 * them (`fields`; none – nothing of them). A routine gone meanwhile is never made again.
 */
function entriesOf(w: WizardWrite, f: ScaleFrom, made: number, fields: Partial<Record<WizardField, unknown>> | null, absent: ReadonlySet<string>): Entries {
  const list: EditEntry[] = []
  let settings: number | null = null
  const routines = new Map<string, number>()
  const push = (e: EditEntry | null): number | null => {
    if (!e) return null
    list.push(e)
    return list.length - 1
  }
  const raw = rawRecord(paths.settings)
  if (!raw) {
    // No rd.json yet: one new record with the change and the fields (two entries making it would refuse each other).
    const made0: RawRecord = w.settingsPatch ? withSettingsChange({ schema: 1 }, w.settingsPatch, f.from, f.at, made) : { schema: 1 }
    const cw = fields ? Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) : {}
    const at = w.settingsPatch || Object.keys(cw).length ? push(editOf(paths.settings, null, Object.keys(cw).length ? { ...made0, [WIZARD_FIELD]: cw } : made0)) : null
    if (w.settingsPatch) settings = at
  } else if (w.settingsPatch) settings = push(editOf(paths.settings, raw, withSettingsChange({ ...raw }, w.settingsPatch, f.from, f.at, made)))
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
  if (raw && fields) push(wizardEntry(raw, fields))
  return { list, settings, routines }
}

/** What became of each saved item's part of the edit: saved, a question, refused (`outcomeFate`); no answer – refused. */
function fateOf(it: WizardSaved, e: Entries, out: readonly EditOutcome[] | null): OutcomeFate {
  const at = it.kind === 'routine' ? e.routines.get(it.id) : e.settings
  return at == null || !out ? 'refused' : outcomeFate(out[at])
}

/**
 * „Zapisz N wydarzeń” (D729): the rows that write – one edit (costs from the settings' „Zmiana od”, the draft removed, the hint saved);
 * the line „Zapisano koszty N wydarzeń · Cofnij”. Returns how many items were saved (0 – nothing; null – nothing sent, the toast said why).
 *
 * The rows are made again in the save's turn (T517) from the settings in force from the change's date and the routines then – of the items the
 * screen listed (`items`: one only the other computer's list has is never written unseen).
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
  const made = Date.now()
  let saved: WizardSaved[] = []
  let entries: Entries = { list: [], settings: null, routines: new Map() }
  const absent = new Set<string>()
  const out = await trySaveWith(() => {
    const s = useData.getState()
    const settings = settingsOn(s.rd.settings, f.from, f.at)
    const now = wizardItems(wizardSourcesOf(settings, s.rd, s.routines)).filter((it) => shown.has(it.key))
    const rows = summaryRows(now, draft)
    const plan = wizardWrite(rows, settings, s.routines)
    saved = plan.saved
    absent.clear()
    for (const r of plan.write.routines) if (!('costs' in (rawRecord(paths.record('routine', r.id)) ?? { costs: null }))) absent.add(r.id)
    entries = entriesOf(plan.write, f, made, { draft: undefined, hint: hintOf(draft, rows, new Date(made).toISOString()) }, absent)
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
  // Its „Cofnij” reads the day's snapshot before its save and may write the log: it is not done again (Ctrl+Y, N23).
  showGroupLine('settings', { text: wizardLineText(done.length, saved.length - done.length), undo: undoOf(f, done, absent) })
  return done.length
}

/**
 * The line's „Cofnij” (T3485, as `costScale.ts` `undoOf`): each saved item back while it still stands as the save left it – the subcategories and
 * variants by a new dated change of the same date and instant, a variant or a routine without costs of its own before – without again; what
 * stayed is said (`scaleKeptText`). A part not saved now (a question, a refusal) – the line stays for another try, with only those
 * (`UndoNotDone`; the save said why).
 */
function undoOf(f: ScaleFrom, items: readonly WizardSaved[], absent: ReadonlySet<string>): () => Promise<GroupAnswer> {
  let pending = [...items]
  let kept = 0
  let savedAll = 0
  return async () => {
    const type = await snapshotType(f)
    if (type === undefined) throw new UndoNotDone()
    let stayed = 0
    let restored: WizardSaved[] = []
    let entries: Entries = { list: [], settings: null, routines: new Map() }
    const made = Date.now()
    const out = await trySaveWith(() => {
      const s = useData.getState()
      const u = wizardUndo({ settings: settingsOn(s.rd.settings, f.from, f.at), routines: s.routines }, pending)
      stayed = u.kept.length
      restored = u.restored
      entries = entriesOf(u.write, f, made, null, absent)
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
