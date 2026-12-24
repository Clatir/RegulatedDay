/**
 * Kopiowanie bloków Ctrl+C / Ctrl+V (D707) in the window: Ctrl+C on the selected blocks of „Dziś”, „Tydzień”, „3 dni” or „Szablony” (D1103; also several, also
 * of several days) puts their keys into the app's clipboard (`useBlockClip`); Ctrl+V on a day – „Dziś”: the day shown, „Tydzień” / „3 dni”: the day under the
 * pointer – pastes them there at the same hours (`pasteBlocks`), in „Szablony” into the version shown of the template open (`pasteIntoTemplate`). On a day each a copy as Ctrl + drag makes it (D513, `engine/copy.ts` `blockCopy` – all but the run, a block of yours;
 * the sprawy it is for copied as new ones going with the day, T923; its attachments' files copied in the background), standing at its hour – nothing pushed
 * apart (D708 p. 4); what they lie on is said. One edit of the day; one line of the view „Wklejono N bloków[ · pominięto …][ · Nakłada się …] · Cofnij”
 * – its „Cofnij” takes the day back while it stands as the paste left it (`undoCopies`, as the copy of a group). The blocks are read from their days (or
 * templates) at the paste (the clipboard holds their keys). Without a DOM (tests in `tests/web`).
 */
import { dayRaw, putBlock } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { nameWithoutCases } from '@shared/blockName'
import { clipSource, pasteJudge, type ClipKey, type PasteSkip } from '@shared/engine/blockPaste'
import { blockCopy } from '@shared/engine/copy'
import { SESSION_ANCHOR } from '@shared/engine/createDay'
import { groupEnergy, type EnergyChange } from '@shared/engine/groupEdit'
import { copiedBlock } from '@shared/engine/planEdit'
import { overlapAfter, overlapWords } from '@shared/engine/rigid'
import { groupLineText, VERB } from '@shared/groupText'
import { attachmentsOfBlock, type AttachmentOwner, type BlockPlace } from '@shared/model/attachment'
import type { RawRecord } from '@shared/api'
import { templateJson } from '@shared/model/defaults'
import { newId } from '@shared/model/ids'
import { isSessionEntry, sessionIdOf, templateCostsOn, templateDurationOn, templateFrom, withTemplateVersion, type PlanBlock } from '@shared/model/plan'
import { settingsOn } from '@shared/model/settings'
import { sessionEntries } from '@shared/model/templateSessions'
import { logicalDayOf } from '@shared/time/day'
import { copyAttachments } from '../../store/attachments'
import { change } from '../../store/cases'
import { rawRecord, useData } from '../../store/data'
import { dayTypeNow, type DayModel } from '../../store/day'
import { showGroupLine, UndoNotDone, type GroupView } from '../../store/groupLine'
import { UNDO_KEPT } from '../../lib/undoStack'
import { toast } from '../../store/ui'
import { dayPlace } from '../attachments/attachView'
import { axisSources } from '../templates/sessionChoices'
import { sampleDay, templateDayOf, versionFrom } from '../templates/templateDay'
import { templateStartAt } from '../templates/templatePush'
import { energyOptions } from '../today/groupActions'
import { undoCopy } from './blockCopy'
import { countedAll, undoCopies } from './groupDrag'

/** Said after Ctrl+C of blocks: „Skopiowano do schowka: 2 bloki”. */
export const clipCopiedText = (n: number): string => groupLineText({ verb: 'Skopiowano do schowka:', n })
/** Ctrl+V onto a day gone by (a day gone is history). */
export const PASTE_PAST_TEXT = 'Na miniony dzień nie wkleisz – wybierz dzisiejszy albo późniejszy.'
/** A copy (Ctrl + drag) of a block gone by of today dropped before now (D706, D707): refused – said (its ghost was rose). */
export const COPY_BEFORE_NOW_TEXT = 'Kopia minionego bloku staje najwcześniej „teraz”.'
/** Ctrl+V in „Tydzień” / „3 dni” with the pointer over no day. */
export const PASTE_WHERE_TEXT = 'Wskaż kursorem dzień, na który wkleić bloki.'

/** The words of the paste's line: „Wklejono 2 bloki · pominięto 1: sesja · najniższa energia 52 → 44 · Nakłada się na 1 blok”. */
export function pastedText(o: { n: number; skipped: readonly PasteSkip[]; energy?: EnergyChange | null; lies?: string | null }): string {
  const text = groupLineText({ verb: VERB.pasted, n: o.n, skipped: o.skipped, energy: o.energy ? { from: o.energy.before, to: o.energy.after } : null })
  return o.lies ? `${text} · ${o.lies}` : text
}

/** What a paste came to: written, how many, the words of its line. */
export interface PasteDone {
  saved: boolean
  pasted: number
  text: string
}

interface PasteMade {
  n: number
  skipped: PasteSkip[]
  energy: EnergyChange | null
  lies: string | null
  files: Array<{ blockId: string; ids: string[] }>
}

/** What the copied blocks come from, read in the turn of the write. */
interface PasteSources {
  files: Record<string, RawRecord | null>
  days: Map<string, DayModel>
  /** By `clipSource`: each day's plan as counted, each template's version's blocks. */
  plans: Map<string, { ctx: { plan: readonly PlanBlock[] } }>
  /** Where a copied block's attachments are seen. */
  placeOf: (x: { date: string; template?: ClipKey['template'] }) => BlockPlace | null
}

/**
 * The days of the copied blocks counted (and `also` – the day pasted to), their templates' versions with each block's cost and length on
 * `on` (D640, D649; left out – the version's sample day, as its axis shows it). A block after a session written by the session („po sesji NY” –
 * `session:<id>`, as „Zapisz jako szablon…” writes it) is anchored to that session's entry, so its hour is known (T6461).
 */
async function readSources(keys: readonly ClipKey[], at: number, o: { also?: string; on?: string } = {}): Promise<PasteSources> {
  const sources = new Set(keys.flatMap((k) => (k.template ? [] : [k.date])))
  const dates = [...new Set([...sources, ...(o.also ? [o.also] : [])])].sort()
  const { files, days } = dates.length ? await countedAll(dates, sources, at) : { files: {}, days: new Map<string, DayModel>() }
  const { templates } = useData.getState()
  const plans = new Map<string, { ctx: { plan: readonly PlanBlock[] } }>(days)
  for (const k of keys) {
    const t = k.template ? templates.find((x) => x.id === k.template!.id) : undefined
    if (!k.template || !t) continue
    const on = o.on ?? sampleDay(t, k.template.from)
    const version = versionFrom(t, k.template.from)
    const entryOf = new Map(sessionEntries(version).map((e) => [`${SESSION_ANCHOR}${sessionIdOf(e)}`, e.id]))
    plans.set(clipSource(k), { ctx: { plan: version.blocks.map((b) => ({ ...b, anchor: (b.anchor && entryOf.get(b.anchor)) ?? b.anchor, costs: templateCostsOn(b, on), durationMin: templateDurationOn(b, on) })) } })
  }
  const placeOf: PasteSources['placeOf'] = (x) => {
    if (x.template) return { scope: 'template', templateId: x.template.id }
    const day = days.get(x.date)
    return day ? dayPlace(x.date, day.snapshot.templateId, templates, dayTypeNow(day)) : null
  }
  return { files, days, plans, placeOf }
}

/** The copies of the attachments go on after the save (the window is free at once); a failure says itself. */
const copyFiles = (files: PasteMade['files'], owner: (blockId: string) => AttachmentOwner): Promise<string[]> =>
  Promise.all(files.map((f) => (f.ids.length ? copyAttachments(owner(f.blockId), f.ids).then((a) => a.added, (): string[] => []) : Promise.resolve([] as string[])))).then((x) => x.flat())

/**
 * Ctrl+V (D707): the blocks of `keys` copied onto the day `to` at the hours of their plans – one edit (the day read and counted in its turn, the source days
 * too); the line of `view` says it with its „Cofnij”; nothing pasted – a message.
 */
export async function pasteBlocks(o: { view: Extract<GroupView, 'today' | 'week'>; keys: readonly ClipKey[]; to: string; at?: number }): Promise<PasteDone> {
  let made: PasteMade | null = null
  const r = await change(async (put) => {
    made = null
    const at = o.at ?? Date.now()
    const today = logicalDayOf(at)
    if (o.to < today) return PASTE_PAST_TEXT
    const { files, days, plans, placeOf } = await readSources(o.keys, at, { also: o.to, on: o.to })
    const judged = pasteJudge(plans, o.keys, { toDay: true })
    if (!judged.take.length) {
      made = { n: 0, skipped: judged.skipped, energy: null, lies: null, files: [] }
      return null
    }
    const rel = paths.day(o.to)
    const before = files[o.to] ?? null
    const { attachments } = useData.getState()
    let raw = dayRaw(before, o.to)
    const copies: PlanBlock[] = []
    const fileIds: PasteMade['files'] = []
    const cases: Array<{ id: string; raw: RawRecord }> = []
    for (const t of judged.take) {
      const c = blockCopy(t.block, t.startMin, { date: o.to, at, caseOf: (id) => rawRecord(paths.record('request', id)) })
      raw = putBlock(raw, c.block)
      copies.push(c.block)
      cases.push(...c.cases)
      const place = placeOf(t)
      fileIds.push({ blockId: c.block.id, ids: place ? attachmentsOfBlock(attachments, t.block, place).map((a) => a.id) : [] })
    }
    // The day's file first: a new sprawa goes with it (T923 – `change` links a file only to an owner put before it).
    put(rel, before, raw)
    for (const x of cases) put(paths.record('request', x.id), null, x.raw, rel)
    // D708 p. 4: they stand at their hours – what they lie on is said (no „Rozsuń”); today – the lowest energy before and after.
    const target = days.get(o.to)
    const plan = target ? [...target.ctx.plan, ...copies] : null
    const lies = target && plan ? overlapWords(overlapAfter(target.ctx, target.state, plan, new Set(copies.map((c) => c.id)), o.to === today ? 'forecast' : 'plan')) : null
    const energy = target && plan && o.to === today ? groupEnergy(target, { plan }, energyOptions()) : null
    made = { n: copies.length, skipped: judged.skipped, energy, lies, files: fileIds }
    return null
  })
  const m = made as PasteMade | null
  if (!r.saved || !m) return { saved: false, pasted: 0, text: '' }
  const text = pastedText({ n: m.n, skipped: m.skipped, energy: m.energy, lies: m.lies })
  if (!m.n) {
    toast(text, 'info')
    return { saved: true, pasted: 0, text }
  }
  const copies = copyFiles(m.files, (blockId) => ({ scope: 'day', date: o.to, blockId }))
  const counts = new Map([[paths.day(o.to), m.n]])
  showGroupLine(o.view, { text, undo: () => undoCopies(r.undo, counts, copies), redo: false })
  return { saved: true, pasted: m.n, text }
}

/**
 * Ctrl+V in „Szablony” (D1103): the blocks of `keys` (of templates or days) as blocks of the version from `from` of the template `templateId`, at
 * their hours – a day's hour as its axis shows it (`templateStartAt`), a template's as written; nothing pushed apart (D708), what they lie on
 * is said. Sessions, lectures and classes of a day are left out (their layer makes them); a template's session pasted into another template
 * stays that session (as a copy of a template, D511) – where it is already, one of its own (T1461). A block of a task or a request keeps the name it
 * has on its day – a template has no sprawy (T6462, `nameWithoutCases`). One edit of the template; the line of
 * „Szablony” with „Cofnij” (the template back while it stands as the paste left it).
 */
export async function pasteIntoTemplate(o: { keys: readonly ClipKey[]; templateId: string; from: string; at?: number }): Promise<PasteDone> {
  const rel = paths.record('template', o.templateId)
  let made: PasteMade | null = null
  const r = await change(async (put) => {
    made = null
    const { plans, placeOf } = await readSources(o.keys, o.at ?? Date.now())
    const before = rawRecord(rel)
    const t = before ? templateFrom(before) : null
    if (!before || !t) return 'Tego szablonu już nie ma.'
    const judged = pasteJudge(plans, o.keys)
    if (!judged.take.length) {
      made = { n: 0, skipped: judged.skipped, energy: null, lies: null, files: [] }
      return null
    }
    const { rd, lectures, routines, requests, attachments } = useData.getState()
    const inputs = { changes: rd.settings, lectures, routines }
    const sample = sampleDay(t, o.from)
    const target = templateDayOf(t, versionFrom(t, o.from), sample, inputs)
    const sessions = new Set(versionFrom(t, o.from).blocks.filter(isSessionEntry).map(sessionIdOf))
    const copies = judged.take.map((x) => {
      const start = x.template ? x.startMin : templateStartAt(target, x.block, x.startMin)
      const copied = copiedBlock(x.block, start, { id: newId(10), origin: 'template' })
      const copy = x.template ? copied : { ...copied, name: nameWithoutCases(x.block, { rd, settings: settingsOn(rd.settings, x.date), routines, requests }) }
      if (!x.template || !isSessionEntry(x.block) || !copy.session || sessions.has(sessionIdOf(x.block))) return copy
      sessions.add(sessionIdOf(x.block))
      return { ...copy, session: { ...copy.session, id: sessionIdOf(x.block) } }
    })
    const next = withTemplateVersion(t, o.from, (v) => ({ blocks: [...v.blocks, ...copies] }))
    put(rel, before, templateJson(next, before))
    // What the copies lie on the day the new version makes (D708 – as a paste onto a day).
    const version = versionFrom(next, o.from)
    const day = templateDayOf(next, version, sample, inputs)
    const added = new Set(copies.map((c) => c.id))
    const moved = new Set([...axisSources(day.ctx.plan, version.blocks)].flatMap(([dayId, of]) => (added.has(of) ? [dayId] : [])))
    made = {
      n: copies.length,
      skipped: judged.skipped,
      energy: null,
      lies: overlapWords(overlapAfter(day.ctx, day.state, day.ctx.plan, moved, 'plan')),
      files: judged.take.map((x, i) => {
        const place = placeOf(x)
        return { blockId: copies[i]!.id, ids: place ? attachmentsOfBlock(attachments, x.block, place).map((a) => a.id) : [] }
      })
    }
    return null
  })
  const m = made as PasteMade | null
  if (!r.saved || !m) return { saved: false, pasted: 0, text: '' }
  const text = pastedText({ n: m.n, skipped: m.skipped, lies: m.lies })
  if (!m.n) {
    toast(text, 'info')
    return { saved: true, pasted: 0, text }
  }
  const files = copyFiles(m.files, (blockId) => ({ scope: 'template', templateId: o.templateId, blockId }))
  const undo = async () => {
    const answer = await undoCopy(r.undo, rel, files)
    if (answer === UNDO_KEPT) throw new UndoNotDone()
    return answer
  }
  showGroupLine('template', { text, undo, redo: false })
  return { saved: true, pasted: m.n, text }
}
