/**
 * Parallel blocks (D476, D492, D495; T1160–T1169): a block dragged onto another one stands beside it – a group of blocks in
 * the same time. A group is its first block (the one the others were dropped on) and the blocks whose `alongside` names it;
 * each starts with the first one and keeps its own length, and the group takes its time once (`forecast.ts`). Any block may be
 * in a group (D495). At most `parallelMax` blocks at once (Ustawienia, D476): one more stands right after the group (D492).
 * Pure – the window counts the drop with these, the day's file keeps the group in the blocks' fields (`dayEdits.ts`).
 */
import { besideAt, besideMinOf, PLAN_MAX, type PlanBlock } from '../model/plan'

/** A block as its group knows it: whom it stands beside, and how long after that one it starts (D963 – left out: with it). */
type Linked = Pick<PlanBlock, 'id' | 'alongside'> & Partial<Pick<PlanBlock, 'besideOf' | 'besideMin'>>

/**
 * The first block of the group of block `id` (T1161): the one its `alongside` names, followed on to a block beside none (a
 * file written by another computer may chain them). The block named is not in the plan (moved to another day, taken out of
 * the file): the first block of the plan beside it stands for it – the group stays together (T1166, D497); D965 (T5282): of the blocks
 * beside it the one that starts first (its own offset, D963 – the plan's order at a tie), so the others keep their starts after it. Null –
 * it is beside no block of the plan: none named, it stands for the block that left, or the chain comes back to itself.
 */
export function groupRootOf(plan: ReadonlyMap<string, Linked>, id: string): string | null {
  const seen = new Set([id])
  let next = plan.get(id)?.alongside ?? null
  while (next != null) {
    if (seen.has(next)) return null
    const x = plan.get(next)
    if (!x) {
      const gone = next
      let first: Linked | null = null
      for (const b of plan.values()) if (b.alongside === gone && (first == null || besideMinOf(b) < besideMinOf(first))) first = b
      return first == null || first.id === id ? null : first.id
    }
    if (x.alongside == null) return next
    seen.add(next)
    next = x.alongside
  }
  return null
}

type Placing = Pick<PlanBlock, 'id' | 'alongside' | 'anchor'>

/**
 * Whether the planned start of block `from` depends on block `id` (T1164): followed through the first block of its group and
 * its anchor („po bloku”). Dropping `id` beside such a block would make the two wait for each other (no planned start at all).
 */
export function placedAfter(plan: ReadonlyMap<string, Placing>, from: string, id: string): boolean {
  let cur: string | null = from
  for (let depth = 0; cur != null && depth < 40; depth++) {
    if (cur === id) return true
    const b: Placing | undefined = plan.get(cur)
    if (!b) return false
    cur = groupRootOf(plan, cur) ?? b.anchor
  }
  return false
}

const mapOf = (plan: readonly Linked[]): Map<string, Linked> => new Map(plan.map((b) => [b.id, b]))

/**
 * D963, D965 (T5281): how many minutes after the first block of its group block `id` starts – its own offset less that of a block standing
 * for a first block gone (`groupRootOf`: the earliest of them, so never below 0); 0 – with it, or a block of no group.
 */
export function besideOffset(plan: ReadonlyMap<string, Linked>, id: string): number {
  const b = plan.get(id)
  const root = b ? groupRootOf(plan, id) : null
  if (!b || root == null) return 0
  const r = plan.get(root)
  return Math.max(0, besideMinOf(b) - (r ? besideMinOf(r) : 0))
}

/**
 * The planned start of a block, a logical minute (`planEdit.plannedStartMin` with groups): beside another block – that block's
 * (D963, D965: and its own offset after it), anchored – its anchor's planned end; null when unknown. Here, not in `planEdit`, so that
 * `blocks.ts` may import this module.
 */
export function plannedStart(b: PlanBlock, plan: ReadonlyMap<string, PlanBlock>, depth = 0): number | null {
  if (depth > 20) return null
  const root = groupRootOf(plan, b.id)
  if (root != null) {
    const s = plannedStart(plan.get(root)!, plan, depth + 1)
    return s == null ? null : s + besideOffset(plan, b.id)
  }
  if (b.startMin != null) return b.startMin
  const a = b.anchor ? plan.get(b.anchor) : undefined
  const s = a ? plannedStart(a, plan, depth + 1) : null
  return s == null || !a ? null : s + a.durationMin
}

/** The blocks of the group of block `id` in the plan's order – its first block, then the others; a block of no group: itself alone. */
export function groupOf(plan: readonly Linked[], id: string): string[] {
  const map = mapOf(plan)
  if (!map.has(id)) return []
  const root = groupRootOf(map, id) ?? id
  return [root, ...plan.filter((b) => b.id !== root && groupRootOf(map, b.id) === root).map((b) => b.id)]
}

/**
 * D963 (T5286): copy `c` beside `head` – the copy of its group's block (`copyHeads`): that many minutes after it as it starts after it (its own
 * start, D965), never before it – 0, with it.
 */
export const besideCopy = (c: PlanBlock, head: Pick<PlanBlock, 'id' | 'startMin'>): PlanBlock => ({
  ...c,
  ...besideAt(head.id, head.startMin != null && c.startMin != null ? Math.max(0, c.startMin - head.startMin) : 0)
})

/** Whether block `id` is in a group of two blocks or more. */
export const inGroup = (plan: readonly Linked[], id: string): boolean => groupOf(plan, id).length > 1

/** A block of the plan with the fields a change writes (the others as they are). */
export interface BlockPatch {
  id: string
  patch: Partial<PlanBlock>
}

/** The fields of a block that stands beside no block (its pair of D963 goes with `alongside`). */
export const NOT_BESIDE = { alongside: null, besideOf: undefined, besideMin: undefined } as const satisfies Partial<PlanBlock>

/**
 * Blocks `ids` of one group (`start` – the group's planned start, null – not known) as a group of their own that keeps each where it stands
 * (D497, D965; T5282): the one that starts first (its offset, D963; the order of `ids` at a tie) is its first block – at the group's start
 * and its offset –, the others beside it with what is left of theirs. Its patches first, the first block's before the others.
 */
export function regrouped(plan: ReadonlyMap<string, PlanBlock>, ids: readonly string[], start: number | null): BlockPatch[] {
  if (!ids.length) return []
  const off = new Map(ids.map((x) => [x, besideOffset(plan, x)]))
  const head = ids.reduce((a, x) => (off.get(x)! < off.get(a)! ? x : a))
  const base = off.get(head)!
  const at = (x: string) => (start != null ? { startMin: Math.min(PLAN_MAX, start + off.get(x)!), anchor: null } : {})
  return [{ id: head, patch: { ...NOT_BESIDE, ...at(head) } }, ...ids.filter((x) => x !== head).map((x) => ({ id: x, patch: { ...besideAt(head, off.get(x)! - base), ...at(x) } }))]
}

/**
 * What block `id` leaving its group changes in the other blocks of it (D492, T1166): it was the group's first block – the
 * next block of the group in the plan's order is the first one now (at the group's start), the others stand beside it (D963, D965 – of
 * blocks with starts of their own the one that starts first, each where it stood: `regrouped`); it was beside one – nothing in the others.
 * Not in a group – nothing.
 */
export function leaveGroup(plan: readonly PlanBlock[], id: string): BlockPatch[] {
  const map = new Map(plan.map((x) => [x.id, x]))
  const b = map.get(id)
  if (!b || groupRootOf(map, id) != null) return []
  const rest = plan.filter((x) => x.id !== id && groupRootOf(map, x.id) === id)
  if (!rest.length) return []
  return regrouped(map, rest.map((x) => x.id), plannedStart(b, map))
}

/**
 * A change of a block's place by hand (D492, T1166: a drag to another place, the start or „po bloku” in its panel): a block of a
 * group leaves it – its own `alongside` goes and the others stay together (`leaveGroup`). A change that does not touch its place,
 * or a block of no group – the patch as it is. D963 (T5283): a block with a start of its own beside another leaves it the same way (D497,
 * D498 – also to another hour inside that block).
 */
export function placePatch(plan: readonly PlanBlock[], id: string, patch: Partial<PlanBlock>): { patch: Partial<PlanBlock>; others: BlockPatch[] } {
  if (!('startMin' in patch) && !('anchor' in patch)) return { patch, others: [] }
  // Beside a block that is no group now (it left the day, it is cancelled): the field goes too – it would bring it back there.
  const named = plan.find((b) => b.id === id)?.alongside != null
  if (!named && !inGroup(plan, id)) return { patch, others: [] }
  return { patch: { ...patch, ...NOT_BESIDE }, others: leaveGroup(plan, id) }
}

/** What a block dropped on another one does (D492): nothing (the same group), joins its group, or stands after it (the group is full). */
export type ParallelDrop =
  | { kind: 'same' }
  | { kind: 'join'; root: string; patch: Partial<PlanBlock>; others: BlockPatch[] }
  | { kind: 'full'; root: string; patch: Partial<PlanBlock>; others: BlockPatch[] }

/**
 * Block `id` dragged and dropped onto block `target` (D492, T1164, T1165): it leaves its own group (`leaveGroup`) and stands
 * beside the target's group – at the start of its first block, with its own length – while the group has fewer than `max`
 * blocks; a full group – it stands right after it (`endMin`: the logical minute the group ends where the axis shows it) as a
 * block of its own. A target of its own group – nothing changes. Null: either block is not in the plan, or the group's start
 * is not known (a chain of anchors that leads nowhere). `offsetMin` (D963): it starts that many minutes after the group's first
 * block (a new block from the column of hours inside it) – 0, with it.
 */
export function parallelDrop(plan: readonly PlanBlock[], id: string, target: string, max: number, endMin: (root: string) => number, offsetMin = 0): ParallelDrop | null {
  const map = new Map(plan.map((x) => [x.id, x]))
  if (!map.has(id) || !map.has(target)) return null
  // D712: a regeneration put in after a block (a buffer of a file read as one) is a block as any – one may be dropped beside it (T2482 gone).
  const root = groupRootOf(map, target) ?? target
  if (root === (groupRootOf(map, id) ?? id)) return { kind: 'same' }
  // The group's start waits for the dragged block itself (anchored after it): no drop there.
  if (placedAfter(map, root, id)) return null
  const others = leaveGroup(plan, id)
  if (groupOf(plan, root).length + 1 > max) return { kind: 'full', root, patch: { startMin: endMin(root), anchor: null, ...NOT_BESIDE }, others }
  const start = plannedStart(map.get(root)!, map)
  if (start == null) return null
  const off = Math.max(0, Math.round(offsetMin))
  return { kind: 'join', root, patch: { startMin: Math.min(PLAN_MAX, start + off), anchor: null, ...besideAt(root, off) }, others }
}

/** Where an axis has a group now (D970, T5295): its first block's place there (`base` – running: where it began; null – the plan's), and now (`nowMin`; null – a day not today). */
export interface GroupAt {
  base?: number | null
  nowMin?: number | null
}

/**
 * D953, D963 (T5284): where a new block beside block `target` stands – the rule of a block dropped onto it (D492, `parallelDrop`): in its
 * group, `offsetMin` minutes after the group's first block (0 – with it: „Dodaj blok równolegle”; the minute of the column of hours inside a
 * block – D963), or – the group holding `max` blocks – right after it (`endMin`) as a block of its own. Null – no place (the target is not in
 * the plan, the group's start is not known). D970 (T5295): `at` – the group as the axis has it: the start is counted from there, never before now
 * (a group begun: from now, as `besidePlace`) – the block stands where the forecast puts it (`forecast.ts` `putBeside`).
 */
export function besideNew(plan: readonly PlanBlock[], target: string, max: number, endMin: (root: string) => number, offsetMin = 0, at: GroupAt = {}): Exclude<ParallelDrop, { kind: 'same' }> | null {
  const t = plan.find((b) => b.id === target)
  if (!t) return null
  // The new block for the rule of the drop only (never written): a block of no group, after nothing, nothing after it.
  const probe: PlanBlock = { ...t, id: `${target}\u0000new`, origin: 'user', anchor: null, ...NOT_BESIDE, startMin: 0 }
  const drop = parallelDrop([...plan, probe], probe.id, target, max, endMin, offsetMin)
  if (!drop || drop.kind === 'same') return null
  if (drop.kind === 'full' || (at.base == null && at.nowMin == null)) return drop
  const off = Math.max(0, Math.round(offsetMin))
  const from = at.base != null ? at.base + off : drop.patch.startMin!
  return { ...drop, patch: { ...drop.patch, startMin: Math.min(PLAN_MAX, Math.max(at.nowMin ?? Number.NEGATIVE_INFINITY, from)) } }
}

/** Where the group of block `root` ends on an axis (`endOf` – each block's end there, by id; null – not on it): its longest block. */
export function groupEndMin(plan: readonly Linked[], root: string, endOf: (id: string) => number | null): number {
  return Math.max(...groupOf(plan, root).map((x) => endOf(x) ?? Number.NEGATIVE_INFINITY))
}

/**
 * What a planning of a new block beside block `target` (D694: „Równolegle z „…”” of „Zaplanuj…” of a sprawa) knows of the day – each as the
 * window's axis has the day the planning counts on: the preview counts with it and gives the write the same one (oś = zapis).
 */
export interface BesideSpec {
  /** The block chosen. */
  target: string
  /** „Najwięcej bloków naraz” (`general.parallelMax`, D476): a group that holds as many already is full. */
  max: number
  /** Where the axis shows each block's end (logical minutes; null – not on it): the end of a full group (`groupEndMin`). */
  endOf: (id: string) => number | null
  /** The block has begun (by the day's log). */
  begun: (id: string) => boolean
  /** The block is past (ended, parked or cancelled before it began, its time gone by not begun; on a day gone by – every one): nothing beside it. */
  past: (id: string) => boolean
}

/** Where a new block planned beside a block stands (D694): its start, and the first block of the group it joins (`alongside` null – after a full group). */
export interface BesidePlace {
  kind: 'join' | 'full'
  /** The first block of the target's group. */
  root: string
  startMin: number
  alongside: string | null
}

/**
 * Whether a planning beside `target` changes nothing (D694 – `same` of `parallelDrop`): a block it takes out of the day (`taken` – the
 * sprawa's own block of before, T764) is `target` or stands in its group in `plan` (the day before the planning) – they are together already.
 */
export function besideSame(plan: readonly Linked[], target: string, taken: ReadonlySet<string>): boolean {
  return taken.size > 0 && groupOf(plan, target).some((id) => taken.has(id))
}

/**
 * Whether anything may stand beside `s.target` of `plan` (D694): it is in the plan, not a buffer of decompression (T2482) and not past – asked
 * before any planning beside it (`besidePlace`, and the sprawa beside it already: `besideSame` / `besideLength`), else nothing is planned.
 */
export function besideOpen(plan: readonly Pick<PlanBlock, 'id' | 'origin'>[], s: Pick<BesideSpec, 'target' | 'past'>): boolean {
  const target = plan.find((b) => b.id === s.target)
  // D712 (replaces D694's exception of a buffer): a block of Regeneracja put in after a block is a target as any.
  return target != null && !s.past(s.target)
}

/**
 * A sprawa beside the target already (`besideSame`) planned with another length (D694, the user's answer 30.11): it stays in the group – its
 * block `old` gets `durationMin` (the length typed, else the sprawa's estimate); the same length – nothing changes (null: `same`).
 */
export const besideLength = (old: PlanBlock, durationMin: number): PlanBlock | null => (old.durationMin === durationMin ? null : { ...old, durationMin })

/**
 * Where a new block planned beside block `s.target` of `plan` stands (D694) – the rule of a block dropped onto another one (D492,
 * `parallelDrop`): while the target's group has fewer than `max` blocks, it joins it (`alongside` its first block) at the group's start with
 * its own length – a group begun (any block of it, `begun`) from `nowMin`: it stands beside it from now and waits for its
 * „Zacznij” (nothing starts, D72); a full group – a block of its own right after it (`endOf`), after the blocks this same planning stood
 * there before (one after another). `plan` – the day as the planning leaves it so far (without the sprawa's block of before, with the new
 * blocks of `made`); `made` – the blocks the same planning put into `plan` before this one (a group of sprawy, in order – new ones, and a
 * sprawa's own block of the group given its new length, `besideLength`): one in the group counts in it and ends where it stands in `plan` now
 * (`endOf` knows it as it was, or not at all). Null – no place beside it: the target is not in the plan, is a buffer of decompression (T2482)
 * or past, or the group's start or end is not known.
 */
export function besidePlace(plan: readonly PlanBlock[], s: BesideSpec, nowMin: number, made: readonly string[] = []): BesidePlace | null {
  const target = plan.find((b) => b.id === s.target)
  if (!target || !besideOpen(plan, s)) return null
  // The new block for the rule of the drop only (never written): a block of no group, after nothing, nothing after it.
  const probe: PlanBlock = { ...target, id: `${s.target}\u0000beside`, origin: 'user', anchor: null, ...NOT_BESIDE, startMin: 0 }
  const mine = new Set(made)
  const byId = new Map(plan.map((b) => [b.id, b]))
  /** Where a block beside the group of `root` starts: a group begun (any block of it, the target too) – now; else its first block's planned start. */
  const groupStart = (root: string): number | null => (s.begun(s.target) || groupOf(plan, root).some((id) => s.begun(id)) ? nowMin : plannedStart(byId.get(root)!, byId))
  /** The end of a block: one this planning put – in the group from the group's start, after it where it stands; another – where the axis has it. */
  const endIn = (root: string) => (id: string): number | null => {
    const b = mine.has(id) ? byId.get(id) : undefined
    if (!b) return s.endOf(id)
    const start = groupRootOf(byId, id) === root ? groupStart(root) : b.startMin
    return start != null ? start + b.durationMin : s.endOf(id)
  }
  const drop = parallelDrop([...plan, probe], probe.id, s.target, s.max, (root) => groupEndMin(plan, root, endIn(root)))
  if (!drop || drop.kind === 'same') return null
  if (drop.kind === 'full') {
    // Right after the group – and after the blocks this planning stood there already (of no group), one after another.
    const group = new Set(groupOf(plan, drop.root))
    const after = made.filter((id) => !group.has(id)).map((id) => endIn(drop.root)(id) ?? Number.NEGATIVE_INFINITY)
    const start = Math.max(drop.patch.startMin ?? Number.NEGATIVE_INFINITY, ...after)
    return Number.isFinite(start) ? { kind: 'full', root: drop.root, startMin: start, alongside: null } : null
  }
  return { kind: 'join', root: drop.root, startMin: groupStart(drop.root) ?? drop.patch.startMin!, alongside: drop.root }
}

/** What a drop onto a block of its own group says (it changes nothing). */
export const PARALLEL_SAME_TEXT = 'Już razem – bez zmian'

/** What a drop beside a group says (D492): „Równolegle z <the name of its first block>”. */
export const parallelJoinText = (name: string): string => `Równolegle z ${name}`

/** „Najwyżej 3 bloki naraz” – the limit alone (D698: the toast after planning a sprawa after a full group). */
export const parallelMostText = (max: number): string => `Najwyżej ${max} ${max === 1 ? 'blok' : max >= 2 && max <= 4 ? 'bloki' : 'bloków'} naraz`

/** The note of a full group (D492): „Najwyżej 3 bloki naraz – zmienisz w Ustawieniach”. */
export const parallelFullText = (max: number): string => `${parallelMostText(max)} – zmienisz w Ustawieniach`
