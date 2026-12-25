/**
 * Próba losowa „Na stałe w szablonie” (D1119, T6664): losowy szablon (łańcuchy „po bloku”, grupy równoległe, bloki stałe, miejsce i długość od daty, blok dołożony
 * i odwołany od daty, dwie wersje, sesja, seria i wykład), dni następne zmienione ręcznie i jedna–trzy zmiany na stałe pod rząd – przez prawdziwy zapis okna. Po każdej
 * plan dnia z silnika (`plannedDay`) przed zmianą i po niej: w dniu z własnym plikiem każdy inny blok jest w planie dokładnie wtedy, gdy był, i stoi o tej samej
 * godzinie; idzie za przesuniętym na jego nową godzinę tylko ten, który w tym dniu dalej idzie „po” nim albo stoi obok. Potem „Cofnij”.
 */
import { patchedBlock, setCancelled, setMovedTo, setSessionAnswer } from '@shared/data/dayEdits'
import { deepEqual } from '@shared/data/merge'
import { dayWakeMin, dropLost, morningBound, SESSION_ANCHOR, templateBlockId } from '@shared/engine/createDay'
import type { DayContext } from '@shared/engine/day'
import { groupOf, groupRootOf, plannedStart } from '@shared/engine/parallel'
import { releasedInDay } from '@shared/engine/templatePermanent'
import { lectureJson, templateJson } from '@shared/model/defaults'
import { dayFileFrom, planBlock, samePlace, templateBlockIn, templateBlocksOn, templateFrom, templatePlaceOn, withPlaceSteps, type BlockPlace, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { addDays } from '@shared/time/zone'

export type Raw = Record<string, unknown>
type Kind = 'hour' | 'add' | 'cancel'

/** The app the probe drives: its records (written by hand between the saves) and its window. */
export interface ProbeApp {
  today: string
  /** The day today may be the day of a change too (it is made – its snapshot is in the log). */
  withToday: boolean
  read: (rel: string) => Raw | null
  write: (rel: string, v: Raw) => void | Promise<unknown>
  /** The window sees what was written. */
  settle: () => Promise<void>
  /** The day read for an edit (`plannedDay`). */
  day: (date: string) => Promise<{ ctx: DayContext; file: Raw | null }>
  /** The button of the block's panel clicked. */
  pick: (date: string, id: string, kind: Kind) => Promise<unknown>
  undo: () => Promise<unknown>
}

/** A small seeded generator (mulberry32) – a failure names its seed. */
export function random(seed: number) {
  let a = seed
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (n: number) => Math.floor(next() * n)
  return { int, chance: (p: number) => next() < p, pick: <T,>(l: readonly T[]): T => l[int(l.length)]! }
}
export type Random = ReturnType<typeof random>

const IDS = ['A', 'B', 'C', 'D', 'E'] as const
const H = 60
/** The days after today the probe looks at; the days changed by hand and the days of the changes are among the first of them. */
const SPAN = 14
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const hourAt = (startMin: number): BlockPlace => ({ startMin, anchor: null, alongside: null, besideMin: 0 })
const after = (anchor: string): BlockPlace => ({ startMin: null, anchor, alongside: null, besideMin: 0 })
const beside = (alongside: string, besideMin: number): BlockPlace => ({ startMin: 10 * H, anchor: null, alongside, besideMin })
/** A place among the blocks; one with a fixed hour never stands beside another (its copy of that hour would bound the morning of the wake). */
const somePlace = (r: Random, id: string, session: boolean, fixed: boolean): BlockPlace => {
  const other = r.pick(IDS.filter((x) => x !== id))
  if (r.chance(0.35)) return hourAt(6 * H + r.int(56) * 15)
  if (session && r.chance(0.1)) return after('session:proba')
  return r.chance(0.6) || fixed ? after(other) : beside(other, r.int(3) * 10)
}

function someTemplate(r: Random, id: string, today: string): Template {
  const session = r.chance(0.3)
  const froms = [-20, ...(r.chance(0.35) ? [3 + r.int(6)] : [])]
  const versions = froms.map((from, i): TemplateVersion => {
    const blocks = IDS.filter(() => i === 0 || r.chance(0.85)).map((x) => {
      const days = r.chance(0.35) ? [from + 1 + r.int(SPAN + (i ? 0 : 20))] : []
      const fixed = r.chance(0.15)
      const b = withPlaceSteps(planBlock({ id: x, name: x, categoryId: 'inne', startMin: 10 * H, durationMin: 15 * (1 + r.int(6)), origin: 'template', fixed }), somePlace(r, x, session, fixed), days.map((d) => ({ until: addDays(today, d), place: somePlace(r, x, session, fixed) })))
      const since = r.chance(0.08) ? from + 1 + r.int(SPAN + 20) : null
      const until = r.chance(0.08) ? (since ?? from) + 1 + r.int(SPAN + 20) : null
      return { ...b, ...(r.chance(0.1) ? { durationFrom: { steps: [{ until: addDays(today, r.int(SPAN)), durationMin: 45 }], after: b.durationMin } } : {}), ...(since != null ? { since: addDays(today, since) } : {}), ...(until != null ? { until: addDays(today, until) } : {}) }
    })
    const entry = planBlock({ id: 'S', name: 'S', categoryId: 'sesja', startMin: 15 * H + 30, durationMin: 90, origin: 'template', fixed: true })
    return { from: addDays(today, from), budgetMin: null, maxMin: null, blocks: [...blocks, ...(session ? [{ ...entry, session: { id: 'proba', zone: 'America/New_York', markets: ['NYSE'], days: Array(7).fill('yes') } } as PlanBlock] : [])] }
  })
  return templateFrom(JSON.parse(JSON.stringify(templateJson({ id, name: id, dayType: 'zwykly', weekdays: [], archived: false, versions }))) as Raw)!
}

/** Blocks of a day that wait for each other, or one beside a block that is not there or stands beside another itself: no app writes such a template. */
function broken(t: Template, dates: readonly string[]): boolean {
  return dates.some((x) => {
    const v = t.versions.findLast((y) => y.from <= x)!
    const byId = new Map(templateBlocksOn(v, x).map((b) => [b.id, b]))
    return [...byId.values()].some((b) => {
      if (b.alongside != null && byId.get(b.alongside)?.alongside !== null) return true
      const seen = new Set([b.id])
      for (let y: PlanBlock | undefined = b; y; ) {
        const next: string | null = y.anchor ?? y.alongside
        if (next == null) return false
        if (seen.has(next)) return true
        seen.add(next)
        y = byId.get(next)
      }
      return false
    })
  })
}

const linked = (map: ReadonlyMap<string, PlanBlock>, b: PlanBlock, id: string): boolean => b.anchor === id || b.alongside === id || groupRootOf(map, b.id) === id
const mapOf = (plan: readonly PlanBlock[]) => new Map(plan.map((b) => [b.id, b]))
/** The blocks a block goes by, through any chain. */
function goesBy(map: ReadonlyMap<string, PlanBlock>, id: string): Set<string> {
  const out = new Set<string>()
  for (let y = map.get(id); y; ) {
    const next: string | null = y.anchor ?? y.alongside
    if (next == null || out.has(next)) break
    out.add(next)
    y = map.get(next)
  }
  return out
}

/** The day changed by hand once more – as the app writes it, and as another version or computer may leave it (one called off, what followed it lost with it). */
function byHand(r: Random, templateId: string, date: string, ctx: DayContext, raw0: Raw): Raw {
  const map = mapOf(ctx.plan)
  const ofTemplate = ctx.plan.filter((x) => x.origin === 'template' && plannedStart(x, map) != null)
  const b = ofTemplate.length ? r.pick(ofTemplate) : undefined
  if (!b || r.chance(0.15)) return { ...raw0, wakeMin: Math.max(4 * H, Math.min(12 * H, ctx.snapshot.templateWakeMin + r.pick([-90, -60, -45, 30, 60, 120]))) }
  let raw = raw0
  const letGo = () => {
    for (const p of releasedInDay(ctx.plan, b.id)) raw = patchedBlock(raw, date, map.get(p.id)!, p.patch)
  }
  const own = { categoryId: 'inne', durationMin: 30, origin: 'user' as const }
  const kind = r.pick(['note', 'note', 'hour', 'hour', 'off', 'offAlone', 'offAlone', 'moved', 'after', 'beside', 'mineAfter', 'mineBeside', 'session'])
  if (kind === 'note') return patchedBlock(raw, date, b, { note: 'inna' })
  if (kind === 'offAlone') return setCancelled(raw, b.id, true)
  if (kind === 'moved') return setMovedTo(raw, b.id, addDays(date, 30))
  if (kind === 'session') return setSessionAnswer(raw, 'proba', 'no')
  if (kind === 'mineAfter') return patchedBlock(raw, date, planBlock({ ...own, id: `m${r.int(3)}`, name: 'M', startMin: null, anchor: b.id }), {})
  if (kind === 'mineBeside') return patchedBlock(raw, date, planBlock({ ...own, id: `m${r.int(3)}`, name: 'M', startMin: plannedStart(b, map), alongside: groupRootOf(map, b.id) ?? b.id }), {})
  if (kind === 'off') {
    letGo()
    return setCancelled(raw, b.id, true)
  }
  // One put beside another takes no group of its own there (`leaveGroup`): the app keeps every block of a group beside its first one.
  if (kind === 'beside' || r.chance(0.5)) letGo()
  const place = kind === 'hour' ? hourAt(5 * H + r.int(180) * 5) : manualPlace(r, templateId, date, ctx, b)
  return place ? patchedBlock(raw, date, b, patchOf(place)) : raw0
}
const patchOf = (p: BlockPlace): Partial<PlanBlock> => ({ startMin: p.startMin, anchor: p.anchor, alongside: p.alongside, besideOf: p.besideMin ? p.alongside! : undefined, besideMin: p.besideMin || undefined })
/** Another block of the day the block `b` may stand after or beside (by the day's ids); null – none that does not wait for it. */
function manualPlace(r: Random, templateId: string, date: string, ctx: DayContext, b: PlanBlock): BlockPlace | null {
  const map = mapOf(ctx.plan)
  const free = IDS.map((x) => map.get(templateBlockId(date, templateId, x))).filter((x): x is PlanBlock => !!x && x.id !== b.id && plannedStart(x, map) != null && !goesBy(map, x.id).has(b.id))
  if (!free.length) return null
  const to = r.pick(free)
  const root = groupRootOf(map, to.id) ?? to.id
  if (r.chance(0.6) || b.fixed || goesBy(map, root).has(b.id) || root === b.id) return after(to.id)
  const min = r.int(3) * 10
  return { ...beside(root, min), startMin: plannedStart(map.get(root)!, map)! + min }
}

/** Whether the group of the block stands beside a block the day does not have. */
function headless(map: ReadonlyMap<string, PlanBlock>, id: string): boolean {
  let y = map.get(id)
  for (let n = 0; y?.alongside != null && n < 20; n++) y = map.get(y.alongside)
  return y == null
}

/** The blocks of the version of the day `d` with their hours by the template alone – without those that wait for a block it does not have. */
function alone(t: Template, d: string) {
  const all = mapOf(templateBlocksOn(t.versions.findLast((v) => v.from <= d)!, d))
  const map = new Map(all)
  dropLost(map, (a) => a.startsWith(SESSION_ANCHOR))
  return { all, map, start: (id: string) => (map.has(id) ? plannedStart(map.get(id)!, map) : null) }
}

/**
 * What the template itself keeps of the days changed by hand (`held` – by date, the ids there of the blocks the file has and of those the plan does not show):
 * the blocks of a day never wait for each other nor stand beside one that stands beside another; where the days around it have a new place of the block changed
 * (`id`), or of a block that left it, the day has no old one – neither an hour the app itself kept for that day once, nor „po bloku” of a block the file only
 * hides („Szablony” show it).
 */
function strays(was: Template, then: Template, dates: readonly string[], from: string, id: string, held: ReadonlyMap<string, { file: ReadonlySet<string>; off: ReadonlySet<string> }>): string[] {
  const out: string[] = []
  for (const d of dates.filter((x) => x >= from)) {
    const { all, map } = alone(then, d)
    for (const b of all.values()) {
      const to = map.get(b.alongside ?? '')
      if (goesBy(all, b.id).has(b.id) || (to?.alongside != null && map.has(to.alongside))) out.push(`${d}: ${b.id} w szablonie czeka na siebie albo stoi obok stojącego obok`)
    }
    const own = held.get(d)
    if (!own) continue
    const i = then.versions.findLastIndex((v) => v.from <= d)
    const [first, end] = [then.versions[i]!.from, then.versions[i + 1]?.from ?? '9999-12-31']
    const near = [-1, 1].flatMap((step) => {
      let x = addDays(d, step)
      while (held.has(x)) x = addDays(x, step)
      return x >= from && x >= first && x < end ? [x] : []
    })
    for (const b of then.versions[i]!.blocks) {
      const old = was.versions[i]!.blocks.find((x) => x.id === b.id)
      if (!old || !near.length || ![d, ...near].every((x) => templateBlockIn(b, x) && templateBlockIn(old, x))) continue
      const [there, before] = [templatePlaceOn(b, d), templatePlaceOn(old, d)]
      const now = near.map((x) => templatePlaceOn(b, x))
      if (!samePlace(there, before) || now.some((p, n) => samePlace(p, there) || samePlace(p, templatePlaceOn(old, near[n]!)))) continue
      // The hour the block changed has where the day does not have the one it goes by now, or has its own copy of it (T6677), may be the old one; so may the end of that one.
      const mine = !own.file.has(id) && !now.some((p) => [own.off, own.file].some((l) => l.has(p.anchor ?? p.alongside ?? ''))) && !near.some((x) => alone(then, x).start(id) === there.startMin)
      const left = own.file.has(b.id) && (before.anchor === id || before.alongside === id) && alone(was, d).start(b.id) != null && near.every((x) => samePlace(templatePlaceOn(old, x), before))
      if (b.id === id ? mine : left) out.push(`${d}: ${b.id} w szablonie dalej ${JSON.stringify(there)}`)
    }
  }
  return out
}

interface Seen {
  ctx: DayContext
  file: Raw | null
  map: Map<string, PlanBlock>
  start: (id: string) => number | null
}
const see = (d: { ctx: DayContext; file: Raw | null }): Seen => {
  const map = mapOf(d.ctx.plan)
  return { ...d, map, start: (id) => (map.has(id) ? plannedStart(map.get(id)!, map) : null) }
}

export interface ProbeCount {
  /** Changes for good checked, by their kind, and the days with a file checked after them. */
  changes: Record<Kind, number>
  days: number
  /** Blocks at an hour no hour of the template shows on that day (the last minutes before the first fixed block of a day of an earlier wake). */
  hidden: number
  /** Blocks moved by the room an occurrence of a series makes (D401), and occurrences moved by another first fixed block of the morning: no place of the template keeps them. */
  series: number
  /** Blocks of the file itself in a group whose first block the day has lost (an older version called it off alone): the place of one is the others', and the file stays. */
  headless: number
}

/** One seed: the template, the days, the changes for good – each problem found in words (none – []). */
export async function probe(app: ProbeApp, seed: number, count: ProbeCount): Promise<string[]> {
  const r = random(seed)
  const { today } = app
  const dates = Array.from({ length: SPAN + 1 }, (_, i) => addDays(today, i))
  const tid = 'proba'
  const rel = `templates/${tid}.json`
  const dayRel = (d: string) => `days/${d.slice(0, 4)}/${d}.json`
  const t = someTemplate(r, tid, today)
  if (broken(t, dates)) return []
  const problems: string[] = []
  await app.write(rel, templateJson(t))
  // A series every day, or one that ended before today (the same two records for every seed – a folder keeps them).
  const live = r.chance(0.3)
  const occurrence = { categoryId: 'inne', name: 'Seria', startMin: live ? 7 * H + r.int(40) * 15 : 7 * H, durationMin: 45, fixed: live && r.chance(0.3) }
  await app.write('series/seria.json', { schema: 1, id: 'seria', root: 'seria', start: addDays(today, -5), until: live ? null : addDays(today, -4), count: null, archived: !live, versions: [{ from: addDays(today, -5), special: 'held', rule: { kind: 'daily' }, block: occurrence }] })
  const lecture = { id: 'wyklad', name: 'Wykład', categoryId: 'nauka', variantId: null, weekday: 1 + r.int(7), startMin: 9 * H + r.int(20) * 15, durationMin: 90, from: addDays(today, -5), to: addDays(today, 60), exceptions: [], recorder: null, background: null, archived: !r.chance(0.4) }
  await app.write('schedule/wyklad.json', lectureJson(lecture))
  // Every day an ordinary one of this template – the files say only that; three of the later days changed by hand.
  const plainDay = (d: string): Raw => ({ schema: 1, date: d, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [] })
  for (const d of dates) await app.write(dayRel(d), plainDay(d))
  await app.settle()
  for (let i = 0; i < 3; i++) {
    const d = dates[1 + r.int(8)]!
    for (let n = 1 + r.int(3); n > 0; n--) {
      const { ctx, file } = await app.day(d)
      await app.write(dayRel(d), byHand(r, tid, d, ctx, file!))
      await app.settle()
    }
  }

  const mine: string[] = []
  const story: string[] = []
  for (let step = 1 + r.int(3); step > 0; step--) {
    const kind = r.pick<Kind>(['hour', 'hour', 'cancel', 'cancel', 'add'])
    const date = dates[(app.withToday ? 0 : 1) + r.int(app.withToday ? 5 : 4)]!
    const first = see(await app.day(date))
    const known = first.ctx.plan.filter((b) => b.origin === 'template' && first.start(b.id) != null)
    let id: string
    let left = new Set<string>()
    if (kind === 'add') {
      id = `n${step}-${seed}`
      const probeBlock = planBlock({ id, name: id, categoryId: 'inne', startMin: 10 * H, durationMin: 30, origin: 'user', fixed: r.chance(0.15) })
      const place = (r.chance(0.7) ? manualPlace(r, tid, date, first.ctx, probeBlock) : null) ?? hourAt(5 * H + r.int(60) * 15)
      await app.write(dayRel(date), patchedBlock(first.file!, date, probeBlock, patchOf(place)))
    } else {
      if (!known.length) continue
      const b = r.pick(known)
      id = b.id
      if (kind === 'hour') {
        let raw = first.file!
        const alone = r.chance(0.7)
        if (alone) for (const p of releasedInDay(first.ctx.plan, id)) raw = patchedBlock(raw, date, first.map.get(p.id)!, p.patch)
        await app.write(dayRel(date), raw)
        await app.settle()
        const now = see(await app.day(date))
        const to = r.chance(0.6) ? manualPlace(r, tid, date, now.ctx, b) : null
        const place = to && (alone || to.alongside == null) ? to : hourAt(5 * H + r.int(180) * 5)
        await app.write(dayRel(date), patchedBlock(raw, date, b, patchOf(place)))
      }
    }
    await app.settle()
    const at = see(await app.day(date))
    if (at.start(id) == null) return problems
    // Those the day itself left behind: they went with the block in the template of that day, and in the day they do not.
    const was = templateFrom(app.read(rel)!)!
    const blockId = at.map.get(id)!.sourceId ?? id
    if (kind === 'hour') {
      const v = was.versions.findLast((x) => x.from <= date)!
      const there = mapOf(templateBlocksOn(v, date))
      left = new Set([...there.values()].filter((b) => linked(there, b, blockId)).map((b) => b.id).filter((x) => {
        const y = at.map.get(templateBlockId(date, tid, x))
        return y != null && !linked(at.map, y, id)
      }))
    }
    const plans = async () => new Map(await Promise.all(dates.map(async (d) => [d, see(await app.day(d))] as const)))
    // The hour a file keeps of a block beside another follows that one – the app writes it anew (`putBlock`); the plans say whether it counts.
    const ofDay = (d: string) => {
      const f = dayFileFrom(app.read(dayRel(d))!, d)
      return { ...f, blocks: f.blocks.map((b) => (b.alongside ? { ...b, startMin: null } : b)) }
    }
    const records = () => [templateFrom(app.read(rel)!)!.versions.map((v) => ({ ...v, blocks: [...v.blocks].sort((a, b) => (a.id < b.id ? -1 : 1)) })), ...dates.map(ofDay)]
    const [before, files] = [await plans(), records()]
    let done: unknown
    try {
      done = await app.pick(date, id, kind)
    } catch {
      // The template has the block there already (nothing to save) – the button is not there.
      continue
    }
    if (done !== true) return [...problems, `${seed}: zapis odrzucony (${kind})`]
    story.push(`${kind} ${blockId} ${date}`)
    if (deepEqual(records(), files)) return [...problems, `${seed} ${story.join(', ')}: przycisk był, a nic nie zapisał`]
    const made = await plans()
    count.changes[kind]++
    for (const [d, now] of made) {
      if (d === today) continue
      const old = before.get(d)!
      const label = `${seed} ${story.join(', ')} | ${d}`
      const me = templateBlockId(d, tid, kind === 'add' ? '' : blockId)
      const file = dayFileFrom(now.file!, d)
      const own = new Set(file.blocks.map((b) => b.id))
      const changedByHand = own.size > 0 || file.cancelled.length > 0 || Object.keys(file.movedTo).length > 0 || file.wakeMin != null || file.sessions.proba != null
      if (kind === 'add') {
        const added = now.ctx.plan.filter((b) => b.name === id)
        if (d > date && (added.length !== 1 || now.start(added[0]!.id) == null)) problems.push(`${label}: nowego bloku nie ma w dniu`)
        if (d <= date && added.length !== (d === date ? 1 : 0)) problems.push(`${label}: nowy blok w dniu ${added.length} razy`)
      }
      if (d < date) {
        for (const x of new Set([...old.map.keys(), ...now.map.keys()])) if (old.start(x) !== now.start(x)) problems.push(`${label}: ${old.map.get(x)?.name} przed datą ${old.start(x)} → ${now.start(x)}`)
        continue
      }
      const holds = kind !== 'add' && own.has(me) && now.map.has(me)
      if (kind === 'cancel' && !holds && now.map.has(me)) problems.push(`${label}: odwołany dalej w planie`)
      if (kind === 'cancel' && holds && d === date) problems.push(`${label}: odwołany dalej w swoim dniu`)
      if (kind === 'hour' && old.start(me) != null && now.start(me) == null) problems.push(`${label}: przesunięty zniknął`)
      if (!changedByHand) continue
      count.days++
      const delta = dayWakeMin(now.ctx.snapshot, file) - now.ctx.snapshot.templateWakeMin
      const bound = morningBound(now.ctx.snapshot, file)
      const unseen = new Set<string>()
      /** Whether the series pushed the block out of the hour its template has. */
      const pushed = (x: string, s: Seen, t1: Template): boolean => {
        const b = s.ctx.snapshot.blocks.find((y) => y.id === x)
        const of = b && templateBlocksOn(t1.versions.findLast((v) => v.from <= d)!, d).find((y) => y.id === b.sourceId)
        return b != null && of != null && b.anchor == null && b.startMin !== of.startMin && s.ctx.plan.some((y) => y.origin === 'series')
      }
      const then = templateFrom(app.read(rel)!)!
      for (const pass of ['template', 'own']) {
        for (const x of new Set([...old.map.keys(), ...now.map.keys()])) {
          const b = now.map.get(x) ?? old.map.get(x)!
          if ((pass === 'own') !== own.has(x)) continue
          if ((x === me && !holds) || (kind === 'add' && b.name === id)) continue
          const [s0, s1] = [old.start(x), now.start(x)]
          if (s0 === s1) continue
          const goes = goesBy(now.map, x)
          if (kind === 'hour' && !holds && now.map.has(me) && s1 != null && goes.has(me) && !(pass === 'template' && left.has(b.sourceId ?? '') && (b.anchor === me || b.alongside === me))) continue
          // A flexible block of the morning on a day of an earlier wake: no hour of the template is shown in the last minutes before the first fixed block.
          if (pass === 'template' && b.origin === 'template' && s0 != null && s1 != null && !b.fixed && ((delta < 0 && s0 < bound && s0 >= bound + delta) || (delta > 0 && s0 < bound && s0 - delta < 4 * H))) {
            unseen.add(x)
            count.hidden++
            continue
          }
          if ((b.origin === 'series' && delta !== 0 && !b.fixed && bound !== morningBound(old.ctx.snapshot, dayFileFrom(old.file!, d))) || (pass === 'template' && (pushed(x, now, then) || pushed(x, old, was)))) {
            unseen.add(x)
            count.series++
            continue
          }
          if (pass === 'own' && headless(old.map, x) && !(kind === 'cancel' && b.alongside === me)) {
            unseen.add(x)
            count.headless++
            continue
          }
          if ([...goes].some((y) => unseen.has(y))) continue
          problems.push(`${label}: ${b.name} ${s0} → ${s1}${holds ? ' (dzień ma swój blok)' : ''}`)
        }
      }
    }
    const held = new Map(
      [...made].flatMap(([d, x]) => {
        const f = dayFileFrom(x.file!, d)
        const hand = f.blocks.length > 0 || f.cancelled.length > 0 || Object.keys(f.movedTo).length > 0 || f.wakeMin != null || f.sessions.proba != null
        const ids = (has: (dayId: string) => boolean) => new Set(IDS.filter((y) => has(templateBlockId(d, tid, y))))
        return hand && d !== today ? [[d, { file: ids((y) => f.blocks.some((b) => b.id === y)), off: ids((y) => x.start(y) == null) }] as const] : []
      })
    )
    problems.push(...strays(was, templateFrom(app.read(rel)!)!, dates, date, blockId, held).map((x) => `${seed} ${story.join(', ')} | ${x}`))
    if (kind === 'add') mine.push(id)
    // The same hours and the same groups after „Cofnij”, and after the save made again (which block of a group is its first one goes by the order of the list, and „Cofnij” puts a block back at its end).
    const shape = (l: Iterable<Seen>) => [...l].map((x) => Object.fromEntries(x.ctx.plan.map((b) => [b.id, [x.start(b.id), ...groupOf(x.ctx.plan, b.id).sort()]])))
    await app.undo()
    if (!deepEqual(records(), files) || !deepEqual(shape((await plans()).values()), shape(before.values()))) problems.push(`${seed} ${story.join(', ')}: „Cofnij” nie oddało wszystkiego`)
    // Again – the next change is made over it.
    if ((await app.pick(date, id, kind)) !== true) problems.push(`${seed} ${story.join(', ')}: drugi zapis odrzucony`)
    if (!deepEqual(shape((await plans()).values()), shape(made.values()))) problems.push(`${seed} ${story.join(', ')}: drugi zapis dał inny plan`)
    if (problems.length) return problems
  }
  return problems
}
