/**
 * Edits of a day's file (days/RRRR/RRRR-MM-DD.json – only your changes, spec „Przyszłe dni przechowują tylko Twoje
 * zmiany”) as new versions of its raw JSON: fields this version does not know stay, every change touches only its own
 * field (a block by its id, a cancel and a move by the block's id), so the queue sends field edits that merge with a
 * change of another field on another computer.
 */
import { besideJson, besideMinOf, dayBlocksFrom, dayFileFrom, dayGoneFrom, PLAN_MAX, planBlockFrom, selfRunJson, type PlanBlock } from '../model/plan'
import { besideOffset, groupRootOf } from '../engine/parallel'
import { ROUTINE_STEPS, routineStepsEntries } from '../model/routineSteps'
import { routineCostOf, type RoutineCosts } from '../model/routines'
import { sameStepList, stepsFrom, stepsJson, withStepsJson, type Step } from '../model/steps'
import { deepEqual } from './merge'

export type Raw = Record<string, unknown>

/** A plain object (a record, a block) – not an array, not null. */
export const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)
const isPlain = isRaw

/** The day's raw file, or a new one (schema and date). */
export function dayRaw(raw: Raw | null | undefined, date: string): Raw {
  return isPlain(raw) ? { ...raw } : { schema: 1, date }
}

/** The raw blocks of a day's file: a list (E1, and as the app writes it), or a map by id. */
export function dayBlocks(raw: Raw): unknown[] {
  return Array.isArray(raw.blocks) ? (raw.blocks as unknown[]) : isPlain(raw.blocks) ? Object.values(raw.blocks) : []
}

/** A raw block put into the day as it is (replacing the one with its id) – a block taken back as it was before. */
export function putRawBlock(raw: Raw, b: Raw): Raw {
  const list = dayBlocks(raw)
  const i = list.findIndex((x) => isPlain(x) && x.id === b.id)
  const next = [...list]
  if (i >= 0) next[i] = b
  else next.push(b)
  return { ...raw, blocks: next }
}

/**
 * A block as written: the file's block with only the fields you changed (A3-16) – a value this version cannot show (a
 * newer `tag`, a newer shape of `costs`) reads as its default and, untouched, stays as the file holds it; fields this
 * version does not know stay too.
 */
export function blockJson(block: PlanBlock, before?: Raw): Raw {
  // A buffer of decompression written by a change of yours is yours (D582, T2450): without what the plan counted it by.
  const { decompress: _counted, ...b } = block
  // Its steps (D440, T786, T787): the list without the day's ticks, in the file's order; none and none before – no field.
  // D963 (T5280): the pair of a start of its own beside another block – only one that counts is written (`besideJson`).
  // T6251: its own „Zaczyna i kończy się sam” with the mirror `autoEnd` an older version reads (`selfRunJson`).
  if (!before) return besideJson(withStepsJson({ ...b, ...selfRunJson(b.autoStart) } as Raw, b.steps), b)
  // Read as the day's file reads its blocks (an origin unknown to this version is „user” there too).
  const was = planBlockFrom(before) as unknown as Raw | null
  const out: Raw = { ...before }
  for (const [k, v] of Object.entries(b)) {
    if (k === 'steps' || k === 'besideOf' || k === 'besideMin' || k === 'autoStart') continue
    if (!was || !(k in before) || !deepEqual(was[k], v)) out[k] = v
  }
  // T6251: its own „Zaczyna i kończy się sam” changed – written with its mirror (a legacy `autoEnd` of the file goes with it).
  const own = b.autoStart ?? null
  if ((was?.autoStart ?? null) !== own) Object.assign(out, selfRunJson(own))
  const paired = besideJson(out, b)
  // The list changed (ids, titles, order) – the ticks of the day are never the list's.
  const steps = b.steps ?? []
  const wasSteps = stepsFrom(before.steps)
  if (!sameStepList(wasSteps, steps) || wasSteps.some((s, i) => s.order !== steps[i]!.order)) return withStepsJson(paired, steps, before.steps)
  return paired
}

/**
 * The block put into the day (replacing one with its id, keeping its unknown fields). The blocks of the file beside it
 * (`alongside`, D492, T1161) get its start too: the window places them with it whatever they hold, a version that does not
 * know the field shows them at their own start – with the group, not where it stood once. One with a start of its own inside it
 * (D963, D965) – its start that many minutes later (`besideOffset`): it goes with the block. A first block out of the file is no block
 * gone (a template's): which block stands for one gone is the engine's, on the day's plan – the file's blocks keep their starts (T5296).
 */
export function putBlock(raw: Raw, b: PlanBlock): Raw {
  const blocks = dayBlocks(raw)
  // T5304 (review r3): a block the file cancels or moves away is no first block of the day (`dayPlan` leaves it out – one beside it stands for it).
  const gone = dayGoneFrom(raw)
  // T5296 (review r2): beside its first block of the file with a start of its own – at that block's start and the offset, never at its very start
  // (that is how a version without the pair writes a block of its group – `dayBlocksFrom` takes the pair for none then).
  const root =
    b.alongside != null && besideMinOf(b) > 0 && !gone.has(b.alongside) ? (blocks.find((x) => isPlain(x) && x.id === b.alongside && x.id !== b.id) as Raw | undefined) : undefined
  const at = root && typeof root.startMin === 'number' && root.anchor == null ? Math.min(PLAN_MAX, root.startMin + besideMinOf(b)) : null
  const put = at != null ? { ...b, startMin: at } : b
  const before = blocks.find((x) => isPlain(x) && x.id === b.id) as Raw | undefined
  const out = putRawBlock(raw, before ? blockJson(put, before) : blockJson(put))
  if (put.startMin == null) return out
  // Never past the day's last start (a later one is no start of the file: the block would leave it). Its pair is written again at the new start
  // (T5296: `besideStart`) – one that no longer counts goes. The pairs as the file read them before this write (`dayBlocksFrom` – T5300, review r3:
  // read after it, a block beside it at its new start would lose its pair as 1.54's mirror; this block as written); a first block not in it – there.
  const parsed = new Map(dayBlocksFrom(blocks, gone).map((p) => [p.id, p]))
  parsed.set(put.id, put)
  const linked = new Map<string, Pick<PlanBlock, 'id' | 'alongside' | 'besideOf' | 'besideMin'>>(parsed)
  for (const p of parsed.values()) if (p.alongside != null && !linked.has(p.alongside)) linked.set(p.alongside, { id: p.alongside, alongside: null })
  const startOf = (id: string): number => Math.min(PLAN_MAX, put.startMin! + besideOffset(linked, id))
  const beside = dayBlocks(out).filter((x): x is Raw => isPlain(x) && x.id !== b.id && groupRootOf(linked, String(x.id)) === b.id && x.startMin !== startOf(String(x.id)))
  return beside.reduce((r, x) => putRawBlock(r, besideJson({ ...x, startMin: startOf(String(x.id)) }, parsed.get(String(x.id)) ?? { alongside: null })), out)
}

/** A block as the day's file holds it now (a change of it made before), or as the window knows it. */
export function blockNow(raw: Raw, date: string, b: PlanBlock): PlanBlock {
  return dayFileFrom(raw, date).blocks.find((x) => x.id === b.id) ?? b
}

/** T6694: a block put in after the fact (its entry holds `chosenRoutineCosts`) with what its routine costs now noted there – the first one noted stays (D512), one not known now is not noted (T1432). */
export function routineCostNoted(b: PlanBlock, routines: RoutineCosts | undefined): PlanBlock {
  const noted = b.chosenRoutineCosts
  const cost = noted && b.routine && !Object.hasOwn(noted, b.routine) ? routineCostOf(routines, b.routine) : undefined
  return cost === undefined ? b : { ...b, chosenRoutineCosts: { ...noted, [b.routine!]: cost } }
}

/** The day's file with fields of a block changed over the block as the file holds it then (a change made a moment before stays, A6-01), a routine chosen – with what it costs by `routines` (`routineCostNoted`). */
export function patchedBlock(raw: Raw, date: string, b: PlanBlock, patch: Partial<PlanBlock>, routines?: RoutineCosts): Raw {
  const next = { ...blockNow(raw, date, b), ...patch }
  return putBlock(raw, patch.routine && routines ? routineCostNoted(next, routines) : next)
}

/**
 * A block of your own taken out of the file (a new block you added and then removed). The blocks beside it keep naming it: the
 * first of them stands for it while it is gone (`groupRootOf`, T1166), and its „Cofnij” brings the whole group back.
 */
export function takeBlock(raw: Raw, id: string): Raw {
  return { ...raw, blocks: dayBlocks(raw).filter((x) => !(isPlain(x) && x.id === id)) }
}

/** The map of cancelled blocks (a list written by E1 becomes the map, id → true). */
function cancelledMap(raw: Raw): Raw {
  if (Array.isArray(raw.cancelled)) return Object.fromEntries(raw.cancelled.filter((x): x is string => typeof x === 'string').map((id) => [id, true]))
  return isPlain(raw.cancelled) ? { ...raw.cancelled } : {}
}

/** A block of the snapshot cancelled for this day (or back again). */
export function setCancelled(raw: Raw, id: string, on: boolean): Raw {
  const m = cancelledMap(raw)
  if (on) m[id] = true
  else delete m[id]
  return { ...raw, cancelled: m }
}

/** A block moved to another day (or back). */
export function setMovedTo(raw: Raw, id: string, date: string | null): Raw {
  const m = isPlain(raw.movedTo) ? { ...raw.movedTo } : {}
  if (date) m[id] = date
  else delete m[id]
  return { ...raw, movedTo: m }
}

/** D1040 (T5943): the rest of a begun parked block sent to another day (`date`), or back (null). */
export function setRestMoved(raw: Raw, id: string, date: string | null): Raw {
  const m = isPlain(raw.restMoved) ? { ...raw.restMoved } : {}
  if (date) m[id] = date
  else delete m[id]
  return { ...raw, restMoved: m }
}

/** D1051 (T5951): where the move at 04:00 took a parked block of this day (`DayFile.carried`); null – the entry taken off. */
export function setCarried(raw: Raw, id: string, entry: { to: string; block: string; restMin: number; moves: number; workEnd: boolean } | null): Raw {
  const m = isPlain(raw.carried) ? { ...raw.carried } : {}
  if (entry) m[id] = { ...entry }
  else delete m[id]
  return { ...raw, carried: m }
}

/**
 * D1051 (T5959): the entries of `DayFile.carried` of blocks back in this day (`ids` – moved here: the block carried away, or the block its rest became) taken
 * off – its ritual row is an ordinary one again. The same object when there is none.
 */
export function clearCarried(raw: Raw, ids: readonly string[]): Raw {
  if (!isPlain(raw.carried)) return raw
  const back = new Set(ids)
  const m = Object.fromEntries(Object.entries(raw.carried).filter(([k, v]) => !back.has(k) && !(isPlain(v) && typeof v.block === 'string' && back.has(v.block))))
  return Object.keys(m).length === Object.keys(raw.carried).length ? raw : { ...raw, carried: m }
}

/** A session of the layer kept („yes”) or not („no”) on this day, or the layer's own choice again (null). */
export function setSessionAnswer(raw: Raw, sessionId: string, answer: 'yes' | 'no' | null): Raw {
  const m = isPlain(raw.sessions) ? { ...raw.sessions } : {}
  if (answer) m[sessionId] = answer
  else delete m[sessionId]
  return { ...raw, sessions: m }
}

/** A question asked once for this day, answered. */
export function setAsked(raw: Raw, key: string, answer: string): Raw {
  const m = isPlain(raw.asked) ? { ...raw.asked } : {}
  m[key] = answer
  return { ...raw, asked: m }
}

/** A field of the day (its type, its wake), or the default again (null). */
export function setDayField(raw: Raw, key: 'dayType' | 'wakeMin', value: unknown): Raw {
  const next = { ...raw }
  if (value == null) delete next[key]
  else next[key] = value
  return next
}

/** The ticks of a day's block in the file (D440, T786): `stepsDone.<block>.<step>` = true, or the field gone (not ticked). */
export function setStepDone(raw: Raw, blockId: string, stepId: string, done: boolean): Raw {
  const all = isPlain(raw.stepsDone) ? { ...raw.stepsDone } : {}
  const m = isPlain(all[blockId]) ? { ...(all[blockId] as Raw) } : {}
  if (done) m[stepId] = true
  else delete m[stepId]
  all[blockId] = m
  return { ...raw, stepsDone: all }
}

/**
 * A block's ticks in the file set to exactly `ids` (a block that comes to a day with its ticks, or leaves it – none): every
 * other tick of the block in the file goes (a block moved away and back never brings back a tick taken back meanwhile).
 */
export function setStepsDone(raw: Raw, blockId: string, ids: readonly string[]): Raw {
  const all = isPlain(raw.stepsDone) ? { ...raw.stepsDone } : {}
  if (!ids.length && !(blockId in all)) return raw
  // None: the block's key goes (no empty map left behind – its leaves go as removals, `LEAF_MAPS`).
  if (ids.length) all[blockId] = Object.fromEntries(ids.map((id) => [id, true]))
  else delete all[blockId]
  return { ...raw, stepsDone: all }
}

/**
 * The list of a block's routine the day keeps from now on (D473, T1100: `routineSteps.<block>` = `{ routine, version, steps }`,
 * the steps as a list is written – no `done`), or none any more (null: the field's entry goes, no empty map left behind).
 */
export function setRoutineSteps(raw: Raw, blockId: string, entry: { routine: string; version: string; steps: readonly Step[] } | null): Raw {
  const all = isPlain(raw[ROUTINE_STEPS]) ? { ...(raw[ROUTINE_STEPS] as Raw) } : {}
  if (!entry) {
    if (!(blockId in all)) return raw
    delete all[blockId]
    if (Object.keys(all).length) return { ...raw, [ROUTINE_STEPS]: all }
    const { [ROUTINE_STEPS]: _gone, ...rest } = raw
    return rest
  }
  all[blockId] = { routine: entry.routine, version: entry.version, steps: stepsJson(entry.steps) ?? [] }
  return { ...raw, [ROUTINE_STEPS]: all }
}

/**
 * A block's routine list as one day's file holds it, put into another's as it is (a move – T1118: it goes with the ticks it
 * keeps), or taken away (none in the source – the target's own goes too, as `setStepsDone` with none).
 */
export function moveRoutineSteps(from: Raw | null | undefined, to: Raw, blockId: string): Raw {
  const src = from && isPlain(from[ROUTINE_STEPS]) ? (from[ROUTINE_STEPS] as Raw)[blockId] : undefined
  // Only an entry that is one (T1123): an empty `{}` or a broken one is no list to take along.
  if (src === undefined || !routineStepsEntries({ [blockId]: src })[blockId]) return setRoutineSteps(to, blockId, null)
  const all = isPlain(to[ROUTINE_STEPS]) ? { ...(to[ROUTINE_STEPS] as Raw) } : {}
  all[blockId] = src
  return { ...to, [ROUTINE_STEPS]: all }
}

/** The ids of a block's steps ticked off in the day's file. */
export function stepsDoneIn(raw: Raw | null | undefined, blockId: string): string[] {
  const all = raw && isPlain(raw.stepsDone) ? raw.stepsDone : null
  const m = all && isPlain(all[blockId]) ? (all[blockId] as Raw) : null
  return m ? Object.keys(m).filter((k) => m[k] === true) : []
}
