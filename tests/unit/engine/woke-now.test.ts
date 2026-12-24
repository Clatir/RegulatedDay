/**
 * D1113: „Wstałem teraz” – pobudka na teraz, starty zrobione przez aplikację podczas snu cofnięte, poranne bloki o tyle samo później, stałe bez zmian;
 * jedno „Cofnij”, całość albo nic. Zdarzenia dnia są prawdziwe: pisze je przebieg prowadzącego (`autoActions`), kliknięcia – `timerAction`.
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { activityOf } from '@shared/engine/activity'
import { autoActions } from '@shared/engine/auto'
import { dayContextOf } from '@shared/engine/context'
import { computeDay } from '@shared/engine/day'
import { OPEN } from '@shared/engine/facts'
import { detectLateWake } from '@shared/engine/lateWake'
import { lateWakeBack, lateWakeChange, lateWakeShown, lateWakeUndoOf } from '@shared/engine/lateWakeApply'
import { timerAction, type TimerAction } from '@shared/engine/timer'
import { WOKE_TEXT, wokeNow, wokeNowBack, wokeNowBackRaw, wokeNowHint, wokeNowRaw, wokeNowText, wokeNowUndoFrom, wokeNowUndoOf } from '@shared/engine/wokeNow'
import { RULES_VERSION, type AnyEvent } from '@shared/model/events'
import { blockJson, dayRaw, putBlock, setCancelled, type Raw } from '@shared/data/dayEdits'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { block, lm, Scenario, type ScenarioOptions } from './dsl'

const DATE = '2026-10-28' // a Wednesday
const MORNING = [
  block({ id: 'ru', cat: 'rutyny', at: '07:00', min: 30 }),
  block({ id: 'sn', cat: 'posilek', at: '07:30', min: 30 }),
  block({ id: 'sp', cat: 'regeneracja', variant: 'spacer', at: '08:00', min: 30 }),
  block({ id: 'ob', cat: 'inne', at: '08:30', min: 45 }),
  block({ id: 'st', cat: 'inne', at: '10:00', min: 60, fixed: true }),
  block({ id: 'po', cat: 'inne', at: '11:00', min: 30 })
]
const DAY = { dayTypes: { zwykly: { wakeMin: lm('07:00') } }, awayChain: true }

/** The day with its file: the plan is the snapshot's blocks with the file laid on them, as the app counts it. */
class Day extends Scenario {
  json: Raw | null = null
  constructor(o: Partial<ScenarioOptions> = {}) {
    super({ date: DATE, plan: MORNING, settings: DAY, ...o })
  }
  get file() {
    return this.json ? dayFileFrom(this.json, DATE) : null
  }
  /** The day as made at 04:00 – for `dayContextOf`, which lays the file over it. */
  private readonly made = { id: 'made', c: 'pca', n: 0, t: this.at('04:00'), l: 0, v: RULES_VERSION, day: DATE, dom: 'meta', k: 'day.create', snapshot: this.snapshot } as unknown as AnyEvent
  private ctx(t: number) {
    const { plan, wakeMin, sleptFrom } = dayContextOf({ changes: [], templates: [], lectures: [], series: [], routines: [] }, { date: DATE, events: [this.made], dayFile: this.file, nextFile: null }, marketDay, t)
    return this.contextAt(t, { plan, wakeMin, ...(sleptFrom != null ? { sleptFrom } : {}) })
  }
  now(time: string) {
    const ctx = this.ctx(this.at(time))
    return { ctx, state: computeDay(ctx) }
  }
  /** The leader's passes, minute by minute. */
  leader(from: string, to: string): this {
    for (let t = this.at(from); t <= this.at(to); t += 60_000) {
      const ctx = this.ctx(t)
      const state = computeDay(ctx)
      this.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t }), t)
    }
    return this
  }
  click(time: string, act: TimerAction): this {
    const { ctx, state } = this.now(time)
    const r = timerAction(ctx, state, act, this.at(time))
    if (!r.ok) throw new Error(r.why)
    return this.write(r.events, this.at(time))
  }
  offer(time: string) {
    const { ctx, state } = this.now(time)
    return wokeNow(ctx, state, this.file)
  }
  /** „Wstałem teraz” as the main process writes it: the file, then the events. */
  press(time: string) {
    const w = this.offer(time)!
    const undo = { ...wokeNowUndoOf(DATE, this.file, w, []) }
    this.json = wokeNowRaw(this.json, DATE, w)
    return { w, undo: { ...undo, written: this.took(time, w.drafts) } }
  }
  /** The events of the change written by a device – their ids. */
  took(time: string, drafts: NonNullable<ReturnType<Day['offer']>>['drafts'], c = 'pca') {
    const from = this.events.length
    this.write(drafts, this.at(time), c)
    return this.events.slice(from).map((e) => e.id)
  }
  back(time: string, undo: ReturnType<Day['press']>['undo']) {
    const { ctx, state } = this.now(time)
    const r = wokeNowBack(ctx, state, this.file, undo, this.at(time))
    if (typeof r === 'string') return r
    this.json = wokeNowBackRaw(dayRaw(this.json, DATE), undo)
    this.write(r.drafts, this.at(time))
    return r
  }
  hours(time: string) {
    return Object.fromEntries(this.now(time).ctx.plan.map((b) => [b.id, b.startMin]))
  }
  /** What the log makes of the begun blocks: from, to, the runs (from, to, behind). */
  course(time: string) {
    return Object.fromEntries([...this.now(time).state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id, f]) => [id, [f.startedAt, f.endedAt, f.runs.map((x) => [x.from, x.to === OPEN ? 'trwa' : x.to, x.bg])]]))
  }
  begun(time: string) {
    return [...this.now(time).state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id]) => id)
  }
}

/** Slept until 08:10: the computer is on and nobody touches it; the app began the routine, the breakfast and the walk by itself. */
const slept = (o: Partial<ScenarioOptions> = {}) => new Day(o).observe('04:00', null).gap('04:05', null).leader('07:00', '08:10')

describe('D1113: „Wstałem teraz”', () => {
  it('8:10 zamiast 7:00: starty zrobione we śnie cofnięte, 4 bloki o 70 min później, stały i dalszy zostają', () => {
    const d = slept()
    expect(d.begun('08:10').sort()).toEqual(['ru', 'sn', 'sp'])
    const { w } = d.press('08:10')
    expect(w).toMatchObject({ wakeMin: lm('08:10'), byMin: 70 })
    expect(w.taken.sort()).toEqual(['ru', 'sn', 'sp'])
    expect(wokeNowText(w)).toBe('Przesunięto 4 bloki o 70 min')
    expect(wokeNowHint(w)).toBe('Pobudka 08:10, poranne bloki 70 min później; stałe zostają')
    expect(d.begun('08:10')).toEqual([])
    expect(d.hours('08:10')).toEqual({ ru: lm('08:10'), sn: lm('08:40'), sp: lm('09:10'), ob: lm('09:40'), st: lm('10:00'), po: lm('11:00') })
    // The routine then begins by itself at its new hour, as any morning.
    expect(d.leader('08:11', '08:21').begun('08:21')).toEqual(['ru'])
  })

  it('„Cofnij” przywraca pobudkę, godziny i starty – także gdy rutyna zdążyła zacząć się sama o nowej godzinie', () => {
    const d = slept()
    const before = { hours: d.hours('08:10'), facts: [...d.now('08:10').state.facts.blocks].map(([id, f]) => [id, f.startedAt, f.endedAt]) }
    const { undo } = d.press('08:10')
    d.leader('08:11', '08:21')
    expect(d.begun('08:21')).toEqual(['ru'])
    expect(typeof d.back('08:22', undo)).toBe('object')
    expect(d.hours('08:22')).toEqual(before.hours)
    expect([...d.now('08:22').state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id, f]) => [id, f.startedAt, f.endedAt])).toEqual(before.facts)
    // The answer of „Wstałeś później?” went back too: the button is there again.
    expect(d.offer('08:22')).not.toBeNull()
  })

  it('bez „jednym ciągiem”: rutyna biegnie sama od 7:00, aplikacja ją kończy – start i koniec cofnięte razem, „Cofnij” oddaje oba', () => {
    const d = new Day({ settings: { ...DAY, awayChain: false } }).observe('04:00', null).gap('04:05', '08:10').leader('07:00', '08:12')
    const ran = () => d.now('08:13').state.facts.blocks.get('ru')
    expect(ran()).toMatchObject({ startedAt: 180, endedAt: 240 })
    const { w, undo } = d.press('08:12')
    expect(w).toMatchObject({ taken: ['ru', 'sp'], byMin: 70 })
    expect(w.blocks).toEqual(['ru', 'sn', 'sp', 'ob'])
    expect(ran()?.startedAt ?? null).toBeNull()
    expect(typeof d.back('08:13', undo)).toBe('object')
    expect(ran()).toMatchObject({ startedAt: 180, endedAt: 240 })
  })

  it('blok stały zaczęty sam o swojej godzinie zostaje, a poranne przed nim jadą (wstałeś po nim)', () => {
    const plan = MORNING.map((b) => (b.id === 'st' ? block({ id: 'st', cat: 'dojazd', variant: 'zajecia', at: '10:00', min: 60, fixed: true }) : b))
    const d = new Day({ plan }).observe('04:00', null).gap('04:05', null).leader('07:00', '11:20')
    expect(d.begun('11:20')).toContain('st')
    const { w } = d.press('11:20')
    expect(w.byMin).toBe(260)
    expect(w.taken).not.toContain('st')
    expect(d.begun('11:20')).toContain('st')
    expect(d.hours('11:20')).toMatchObject({ ru: lm('11:20'), st: lm('10:00'), po: lm('11:00') })
  })

  it('Twoje bloki dnia (z pliku) jadą tak samo i wracają na swoje godziny', () => {
    const d = slept()
    const own = (id: string, at: string): PlanBlock => ({ ...block({ id, cat: 'inne', at, min: 30, origin: 'user' }) })
    d.json = { schema: 1, date: DATE, wakeMin: lm('07:10'), blocks: [blockJson(own('moj', '09:15')), blockJson(own('pozny', '12:00'))] }
    const { w, undo } = d.press('08:12')
    expect(w).toMatchObject({ wakeMin: lm('08:10'), byMin: 60 })
    expect(d.hours('08:12')).toMatchObject({ moj: lm('10:15'), pozny: lm('12:00'), ru: lm('08:10') })
    expect(typeof d.back('08:13', undo)).toBe('object')
    expect(d.json).toMatchObject({ wakeMin: lm('07:10') })
    expect(d.hours('08:13')).toMatchObject({ moj: lm('09:15'), ru: lm('07:10') })
  })

  it('„Cofnij” całe albo nic: od tamtej pory zacząłeś przesunięty blok, zmieniłeś pobudkę albo godzinę – odmowa ze słowem dlaczego', () => {
    const begun = slept()
    const a = begun.press('08:10')
    begun.click('08:12', { a: 'start', block: 'ru' })
    expect(begun.back('08:13', a.undo)).toBe(WOKE_TEXT.begun)

    const paused = slept()
    const b = paused.press('08:10')
    paused.leader('08:11', '08:21').click('08:22', { a: 'finish', block: 'ru' })
    expect(paused.back('08:23', b.undo)).toBe(WOKE_TEXT.begun)

    const wake = slept()
    const c = wake.press('08:10')
    wake.json = { ...wake.json!, wakeMin: lm('08:30') }
    expect(wake.back('08:13', c.undo)).toBe(WOKE_TEXT.wake)

    const own = slept()
    own.json = { schema: 1, date: DATE, blocks: [blockJson(block({ id: 'moj', cat: 'inne', at: '09:15', min: 30, origin: 'user' }))] }
    const e = own.press('08:10')
    own.json = { ...own.json!, blocks: [blockJson(block({ id: 'moj', cat: 'inne', at: '09:00', min: 30, origin: 'user' }))] }
    expect(own.back('08:13', e.undo)).toBe(WOKE_TEXT.hours)
  })

  it('„Cofnij” całe albo nic także dla bloków szablonu: przeciągnięty, zmieniony w panelu, odwołany albo zaparkowany od tamtej pory – odmowa, nic nie wraca', () => {
    const after = (id: string, more: Partial<PlanBlock> = {}) => (d: Day) => void (d.json = putBlock(d.json!, { ...d.now('08:11').ctx.plan.find((b) => b.id === id)!, ...more }))
    const changes: Array<[string, (d: Day) => void, string]> = [
      ['śniadanie (zaczęte we śnie) przeciągnięte', after('sn', { startMin: lm('09:15') }), WOKE_TEXT.hours],
      ['niezaczęty blok przeciągnięty', after('ob', { startMin: lm('11:30') }), WOKE_TEXT.hours],
      // The same hour, a new length: its copy in the day's file no longer follows the wake.
      ['blok dłuższy, ta sama godzina', after('ob', { durationMin: 60 }), WOKE_TEXT.hours],
      ['odwołany', (d) => void (d.json = setCancelled(d.json!, 'sn', true)), WOKE_TEXT.hours],
      ['zaparkowany', (d) => void d.click('08:12', { a: 'park', block: 'ob' }), WOKE_TEXT.begun]
    ]
    for (const [what, change, why] of changes) {
      const d = slept()
      const { undo } = d.press('08:10')
      change(d)
      const [file, events] = [structuredClone(d.json), d.events.length]
      expect(d.back('08:13', undo), what).toBe(why)
      expect(d.json, what).toEqual(file)
      expect(d.events.length, what).toBe(events)
    }
    // A block that does not move is yours to change: „Cofnij” still works.
    const d = slept()
    const { undo } = d.press('08:10')
    after('po', { startMin: lm('11:30') })(d)
    expect(typeof d.back('08:13', undo)).toBe('object')
    expect(d.hours('08:13')).toMatchObject({ ru: lm('07:00'), sn: lm('07:30'), po: lm('11:30') })
  })

  it('stały dojazd zaczął się sam po kliknięciu i odesłał przesunięty blok w tło: „Cofnij” działa, dojazd trwa dalej', () => {
    for (const awayChain of [false, true]) {
      const plan = [block({ id: 'sp', cat: 'sprawy', at: '07:00', min: 60 }), block({ id: 'st', cat: 'dojazd', variant: 'dojazd', at: '08:22', min: 60, fixed: true })]
      const d = new Day({ plan, settings: { ...DAY, awayChain } }).observe('04:00', null).gap('04:05', '08:10').gap('08:12', null).leader('07:00', '08:11')
      const before = d.course('08:12')
      const { w, undo } = d.press('08:12')
      expect(w.taken).toEqual(['sp'])
      d.leader('08:13', '08:25')
      // The app's own events: the chores once you left the computer (08:12), then the commute that sent them behind at 08:22.
      expect(d.course('08:25')).toEqual({ sp: [252, null, [[252, 262, false], [262, 'trwa', true]]], st: [262, null, [[262, 'trwa', false]]] })
      expect(typeof d.back('08:25', undo), `jednym ciągiem: ${awayChain}`).toBe('object')
      expect(d.course('08:25')).toEqual({ ...before, st: [262, null, [[262, 'trwa', false]]] })
      expect(d.hours('08:25')).toEqual({ sp: lm('07:00'), st: lm('08:22') })
    }
  })

  it('cofnięty start jeszcze trwał, a stały zaczął się od tamtej pory: po „Cofnij” blok biegnie w tle obok niego, jak bez kliknięcia', () => {
    const plan = [block({ id: 'sp', cat: 'sprawy', at: '07:00', min: 120 }), block({ id: 'st', cat: 'dojazd', variant: 'dojazd', at: '08:22', min: 60, fixed: true })]
    // Clicked on the phone: nobody comes back to the computer.
    const make = () => new Day({ plan, settings: { ...DAY, awayChain: false } }).observe('04:00', null).gap('04:05', null).leader('07:00', '08:11')
    const d = make()
    const { undo } = d.press('08:12')
    d.leader('08:13', '08:25')
    expect(typeof d.back('08:25', undo)).toBe('object')
    const never = make().leader('08:12', '08:25')
    expect(never.course('08:25')).toEqual({ sp: [180, null, [[180, 262, false], [262, 'trwa', true]]], st: [262, null, [[262, 'trwa', false]]] })
    expect(d.course('08:25')).toEqual(never.course('08:25'))
    // It ends by itself at its planned end, as beside any fixed block (D701).
    expect(d.leader('08:26', '09:02').course('09:02')).toEqual(never.leader('08:26', '09:02').course('09:02'))
  })

  it('stały dojazd zaczął się we śnie i odesłał blok w tło: nic nie zaczęto ręcznie – przycisk stoi, blok wraca do planu i „Cofnij” oddaje cały jego przebieg', () => {
    const plan = [
      block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 30 }),
      block({ id: 'sp', cat: 'sprawy', at: '06:30', min: 60 }),
      block({ id: 'st', cat: 'dojazd', variant: 'dojazd', at: '07:15', min: 45, fixed: true })
    ]
    const d = new Day({ plan, settings: { ...DAY, dayTypes: { zwykly: { wakeMin: lm('06:00') } } } }).observe('04:00', null).gap('04:05', null).leader('05:50', '08:10')
    const before = d.course('08:10')
    expect(before.sp).toEqual([150, 210, [[150, 195, false], [195, 210, true]]])
    const { w, undo } = d.press('08:10')
    expect(w).toMatchObject({ blocks: ['ru', 'sp'], byMin: 130 })
    expect(w.taken.sort()).toEqual(['ru', 'sp'])
    expect(d.course('08:10')).toEqual({ st: before.st })
    expect(typeof d.back('08:11', undo)).toBe('object')
    expect(d.course('08:11')).toEqual(before)
  })

  it('karta „Wstałeś później?” tak samo: blok odesłany w tło przez stały dojazd jest na liście, „Zastosuj” cofa jego start, a „Cofnij” oddaje', () => {
    const plan = [
      block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 30 }),
      block({ id: 'sp', cat: 'sprawy', at: '06:30', min: 60 }),
      block({ id: 'st', cat: 'dojazd', variant: 'dojazd', at: '07:15', min: 45, fixed: true })
    ]
    const d = new Day({ plan, settings: { ...DAY, dayTypes: { zwykly: { wakeMin: lm('06:00') } } } }).observe('04:00', null).gap('04:05', null).leader('05:50', '08:10')
    const start = d.now('08:10').state.facts.autos.find((a) => a.k === 'block.start' && a.block === 'ru')!
    d.click('08:10', { a: 'undo', target: start.id })
    d.json = { schema: 1, date: DATE, blocks: [blockJson({ ...plan[0]!, startMin: lm('08:15') })] }
    const before = d.course('08:11')
    const { ctx, state } = d.now('08:11')
    const shown = lateWakeShown(detectLateWake(ctx, state, d.file)!)
    expect(shown.moves).toEqual([{ id: 'sp', from: lm('06:30'), to: lm('08:45') }])
    const [raw, change] = [d.json, lateWakeChange(ctx, state, d.file, d.json, shown)!]
    const from = d.events.length
    d.json = change.after
    d.write(change.drafts, d.at('08:11'))
    expect(d.course('08:11')).toEqual({ st: before.st })
    const undo = lateWakeUndoOf(ctx, raw, change.after, shown, d.events.slice(from) as Array<{ id: string; k: string }>)
    const now = d.now('08:12')
    const back = lateWakeBack(now.ctx, now.state, d.json, undo, d.at('08:12'))
    if (typeof back === 'string') throw new Error(back)
    d.json = back.after
    d.write(back.drafts, d.at('08:12'))
    expect(d.course('08:12')).toEqual(before)
    expect(d.hours('08:12')).toMatchObject({ sp: lm('06:30') })
  })

  it('nieobecność, którą aplikacja sama odliczyła, nie jest Twoim kliknięciem: przycisk stoi i „Cofnij” działa', () => {
    const plan = [block({ id: 'ob', cat: 'analiza', at: '07:00', min: 60, autoStart: true }), block({ id: 'st', cat: 'inne', at: '10:20', min: 60, fixed: true })]
    const settings = { ...DAY, absenceQuestionMin: 10 }
    const d = new Day({ plan, settings }).observe('04:00', null).gap('04:05', '08:10').leader('07:00', '08:11')
    const { undo } = d.press('08:12')
    d.gap('08:13', '08:31').leader('08:13', '08:33')
    expect(d.course('08:33').ob).toEqual([250, null, [[250, 253, false], [271, 'trwa', false]]])
    expect(typeof d.back('08:33', undo)).toBe('object')
    expect(d.begun('08:33')).toEqual([])
    // Before the click: the same absence of a block that began by itself.
    const e = new Day({ plan, settings }).observe('04:00', '04:05').observe('06:58', null).gap('07:10', '07:28').leader('07:00', '07:40')
    expect(e.course('07:40').ob).toEqual([180, null, [[180, 190, false], [208, 'trwa', false]]])
    expect(e.offer('07:40')?.taken).toEqual(['ob'])
  })

  it('zaczęte we śnie po pierwszym stałym też wracają do planu, na swojej godzinie; wynik to mówi, „Cofnij” oddaje', () => {
    const plan = [
      block({ id: 'ru', cat: 'rutyny', at: '07:00', min: 30 }),
      block({ id: 'st', cat: 'dojazd', variant: 'dojazd', at: '07:45', min: 15, fixed: true }),
      block({ id: 'sn', cat: 'posilek', at: '08:00', min: 30 }),
      block({ id: 'sp', cat: 'regeneracja', variant: 'spacer', at: '08:30', min: 30 }),
      block({ id: 'ob', cat: 'inne', at: '10:00', min: 30 })
    ]
    const d = new Day({ plan }).observe('04:00', null).gap('04:05', null).leader('07:00', '09:10')
    const before = d.course('09:10')
    expect(Object.keys(before).sort()).toEqual(['ru', 'sn', 'sp', 'st'])
    const { w, undo } = d.press('09:10')
    expect(w.blocks).toEqual(['ru'])
    expect(w.taken.sort()).toEqual(['ru', 'sn', 'sp'])
    expect(wokeNowText(w)).toBe('Przesunięto 1 blok o 130 min · 2 bloki wracają do planu')
    expect(wokeNowHint(w)).toBe('Pobudka 09:10, poranne bloki 130 min później, 2 bloki wracają do planu; stałe zostają')
    expect(d.course('09:10')).toEqual({ st: before.st })
    expect(d.hours('09:10')).toEqual({ ru: lm('09:10'), st: lm('07:45'), sn: lm('08:00'), sp: lm('08:30'), ob: lm('10:00') })
    expect(typeof d.back('09:11', undo)).toBe('object')
    expect(d.course('09:11')).toEqual(before)
  })

  it('blok po pierwszym stałym, którego godzinę przespałeś, nie zaczyna się sam po kliknięciu (ani wstecz); rutyna zaczyna się o nowej godzinie', () => {
    const plan = (autoStart?: boolean) => [
      block({ id: 'ru', cat: 'rutyny', at: '07:00', min: 30 }),
      block({ id: 'st', cat: 'dojazd', variant: 'dojazd', at: '07:45', min: 15, fixed: true }),
      block({ id: 'sn', cat: 'posilek', at: '08:00', min: 30, ...(autoStart ? { autoStart } : {}) }),
      block({ id: 'sp', cat: 'regeneracja', variant: 'spacer', at: '08:50', min: 60, ...(autoStart ? { autoStart } : {}) }),
      block({ id: 'ob', cat: 'posilek', at: '10:00', min: 30, ...(autoStart ? { autoStart } : {}) })
    ]
    // „Jednym ciągiem” off (the default): the routine runs in front all the while, so the breakfast behind the commute has not begun yet.
    const d = new Day({ plan: plan(), settings: { ...DAY, awayChain: false } }).observe('04:00', null).gap('04:05', null).leader('07:00', '09:10')
    const before = d.course('09:10')
    expect(Object.keys(before).sort()).toEqual(['ru', 'st'])
    const { undo } = d.press('09:10')
    d.leader('09:11', '09:25')
    expect(d.course('09:25')).toEqual({ st: before.st, ru: [310, null, [[310, 'trwa', false]]] })
    expect(typeof d.back('09:25', undo)).toBe('object')
    expect(d.course('09:25')).toEqual(before)
    // The same of „Zaczyna i kończy się sam: tak” – the computer switched on at 09:08, nothing of the morning written yet.
    const off = new Day({ plan: plan(true), settings: { ...DAY, awayChain: false } }).observe('09:08', null)
    off.press('09:10')
    expect(off.leader('09:11', '09:25').begun('09:25')).not.toContain('sp')
    // The commute called off for the day bounds the morning all the same (`morningBound`): the walk neither moves nor begins.
    const none = new Day({ plan: plan(true), settings: { ...DAY, awayChain: false } }).observe('09:08', null)
    none.json = setCancelled({ schema: 1, date: DATE }, 'st', true)
    expect(none.press('09:10').w.blocks).toEqual(['ru'])
    expect(none.leader('09:11', '09:25').begun('09:25')).not.toContain('sp')
    // The next block of its own hour begins by itself as any day.
    expect(off.leader('09:26', '10:05').begun('10:05')).toContain('ob')
  })

  it('dwa urządzenia kliknięte, zanim się zobaczyły: „Cofnij” na jednym oddaje starty naprawdę', () => {
    const d = slept()
    const before = d.course('08:10')
    const [w, phone] = [d.offer('08:11')!, d.offer('08:12')!]
    expect(phone.wakeMin).toBe(w.wakeMin)
    const undo = wokeNowUndoOf(DATE, d.file, w, [])
    d.json = wokeNowRaw(d.json, DATE, w)
    const written = d.took('08:11', w.drafts)
    d.took('08:12', phone.drafts, 'phone')
    expect(typeof d.back('08:14', { ...undo, written })).toBe('object')
    expect(d.course('08:14')).toEqual(before)
    expect(d.hours('08:14')).toMatchObject({ ru: lm('07:00') })
  })

  it('start kliknięty i cofnięty od tamtej pory to żadna zmiana – „Cofnij” działa', () => {
    const d = slept()
    const before = d.course('08:10')
    const { undo } = d.press('08:10')
    const at = d.events.length
    d.click('08:12', { a: 'start', block: 'ru' })
    d.write([{ k: 'undo', at: d.at('08:12'), target: d.events[at]!.id, reason: 'user' }], d.at('08:12'))
    expect(d.begun('08:13')).toEqual([])
    expect(typeof d.back('08:13', undo)).toBe('object')
    expect(d.course('08:13')).toEqual(before)
  })

  it('tylko do 12:00, od 20 min po pobudce i tylko, gdy nic nie zaczęto ręcznie', () => {
    const d = new Day().observe('04:00', null).gap('04:05', null)
    expect(d.offer('07:19')).toBeNull()
    expect(d.offer('07:20')).toMatchObject({ wakeMin: lm('07:20'), byMin: 20 })
    expect(d.offer('11:59')).toMatchObject({ wakeMin: lm('11:55') })
    expect(d.offer('12:00')).toBeNull()
    // Begun by your click – also one already ended, a block begun by the app that you ended, a request, „Odcinam się”.
    expect(new Day().observe('06:55', null).click('07:05', { a: 'start', block: 'ob' }).offer('08:10')).toBeNull()
    expect(new Day().observe('06:55', null).ran('ob', '07:00', '07:10').offer('08:10')).toBeNull()
    expect(slept().click('08:10', { a: 'finish', block: 'sp' }).offer('08:15')).toBeNull()
    expect(new Day().observe('06:55', null).request('p', '07:10', '07:15').offer('08:10')).toBeNull()
    expect(new Day().observe('06:55', null).disconnect('07:10', '07:15').offer('08:10')).toBeNull()
  })

  it('nie w dniu wolnym ani zjazdu stacjonarnego, nie w innym dniu, nie gdy stoi albo padła odpowiedź na „Wstałeś później?”', () => {
    for (const dayType of ['wolne', 'zjazd-stacjonarny'] as const) expect(new Day({ dayType, settings: { ...DAY, dayTypes: { [dayType]: { wakeMin: lm('07:00') } } } }).offer('08:10')).toBeNull()
    const d = new Day()
    const ctx = d.contextAt(d.at('08:10') + 24 * 3_600_000)
    expect(wokeNow(ctx, computeDay(ctx), null)).toBeNull()
    // The routine dragged to 08:00: the card asks – the button would move the morning twice.
    d.json = { schema: 1, date: DATE, blocks: [blockJson({ ...MORNING[0]!, startMin: lm('08:00') })] }
    expect(d.offer('08:10')).toBeNull()
    d.json = { schema: 1, date: DATE, asked: { lateWake: 'no' } }
    expect(d.offer('08:10')).toBeNull()
    // Pressed once – not again the same day, and the card does not ask of it either.
    const once = slept()
    once.press('08:10')
    expect(once.offer('09:00')).toBeNull()
  })

  it('pusty poranek: sama pobudka', () => {
    const d = new Day({ plan: [block({ id: 'st', cat: 'inne', at: '10:00', min: 60, fixed: true })] })
    const w = d.offer('08:10')!
    expect(w).toMatchObject({ blocks: [], own: [], drafts: [] })
    expect(wokeNowText(w)).toBe('Pobudka 08:10')
  })

  it('dane „Cofnij” z okna są czytane ostrożnie', () => {
    const u = { day: DATE, was: null, wakeMin: 490, blocks: [{ id: 'ru', at: 490 }, { id: 'be', at: null }], moved: [{ id: 'moj', from: 555, to: 625 }], follow: ['ru'], written: ['pca-1'] }
    expect(wokeNowUndoFrom(u)).toEqual(u)
    expect(wokeNowUndoFrom({ ...u, blocks: ['ru', { id: 'x', at: '8' }], moved: [{ id: 1 }], follow: null, written: [2, 'x'] })).toMatchObject({ blocks: [], moved: [], follow: [], written: ['x'] })
    for (const bad of [null, {}, { ...u, day: 'dziś' }, { ...u, wakeMin: '8' }, { ...u, was: undefined }]) expect(wokeNowUndoFrom(bad)).toBeNull()
  })
})
