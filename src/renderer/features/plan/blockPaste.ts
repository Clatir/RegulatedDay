/**
 * Kopiowanie bloków Ctrl+C / Ctrl+V (D707) in the window: Ctrl+C on the selected blocks of „Dziś”, „Tydzień” or „3 dni” (also several, also of several days)
 * puts their keys into the app's clipboard (`useBlockClip`); Ctrl+V on a day – „Dziś”: the day shown, „Tydzień” / „3 dni”: the day under the pointer – pastes
 * them there at the same hours (`pasteBlocks`): each a copy as Ctrl + drag makes it (D513, `engine/copy.ts` `blockCopy` – all but the run, a block of yours;
 * the sprawy it is for copied as new ones going with the day, T923; its attachments' files copied in the background), standing at its hour – nothing pushed
 * apart (D708 p. 4); what they lie on is said. One edit of the day; one line of the view „Wklejono N bloków[ · pominięto …][ · Nakłada się …] · Cofnij”
 * – its „Cofnij” takes the day back while it stands as the paste left it (`undoCopies`, as the copy of a group). The blocks are read from their days at
 * the paste (the clipboard holds their keys). Without a DOM (tests in `tests/web`).
 */
import { dayRaw, putBlock } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { pasteJudge, type ClipKey, type PasteSkip } from '@shared/engine/blockPaste'
import { blockCopy } from '@shared/engine/copy'
import { groupEnergy, type EnergyChange } from '@shared/engine/groupEdit'
import { overlapAfter, overlapWords } from '@shared/engine/rigid'
import { groupLineText, VERB } from '@shared/groupText'
import { attachmentsOfBlock, type BlockPlace } from '@shared/model/attachment'
import type { RawRecord } from '@shared/api'
import type { PlanBlock } from '@shared/model/plan'
import { logicalDayOf } from '@shared/time/day'
import { copyAttachments } from '../../store/attachments'
import { change } from '../../store/cases'
import { rawRecord, useData } from '../../store/data'
import { dayTypeNow } from '../../store/day'
import { showGroupLine, type GroupView } from '../../store/groupLine'
import { toast } from '../../store/ui'
import { dayPlace } from '../attachments/attachView'
import { energyOptions } from '../today/groupActions'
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
    const sources = new Set(o.keys.map((k) => k.date))
    const dates = [...new Set([...sources, o.to])].sort()
    const { files, days } = await countedAll(dates, sources, at)
    const judged = pasteJudge(days, o.keys)
    if (!judged.take.length) {
      made = { n: 0, skipped: judged.skipped, energy: null, lies: null, files: [] }
      return null
    }
    const rel = paths.day(o.to)
    const before = files[o.to] ?? null
    const { attachments, templates } = useData.getState()
    const placeOf = (date: string): BlockPlace | null => {
      const day = days.get(date)
      return day ? dayPlace(date, day.snapshot.templateId, templates, dayTypeNow(day)) : null
    }
    let raw = dayRaw(before, o.to)
    const copies: PlanBlock[] = []
    const fileIds: PasteMade['files'] = []
    const cases: Array<{ id: string; raw: RawRecord }> = []
    for (const t of judged.take) {
      const c = blockCopy(t.block, t.startMin, { date: o.to, at, caseOf: (id) => rawRecord(paths.record('request', id)) })
      raw = putBlock(raw, c.block)
      copies.push(c.block)
      cases.push(...c.cases)
      const place = placeOf(t.date)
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
  // The copies of the attachments go on after the save (the window is free at once); a failure says itself.
  const copies = Promise.all(m.files.map((f) => (f.ids.length ? copyAttachments({ scope: 'day', date: o.to, blockId: f.blockId }, f.ids).then((a) => a.added, (): string[] => []) : Promise.resolve([] as string[])))).then((x) => x.flat())
  const counts = new Map([[paths.day(o.to), m.n]])
  showGroupLine(o.view, { text, undo: () => undoCopies(r.undo, counts, copies), redo: false })
  return { saved: true, pasted: m.n, text }
}
