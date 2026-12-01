/**
 * Przegląd całości 1.42.0 (silnik): elastyczny po planowanym końcu przy starcie stałego pauzuje (D350, T3346 – nie biegnie w tle bez końca),
 * „obok stałego” tylko z tego samego kliknięcia (T3346), biegnący stały w ostrzeżeniu o nakładaniu, „Wstałeś później? Tak” – blok pracy na
 * pierwszym stałym z ostrzeżeniem. Każdy test pada na 64641b4e.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, besideFixed, type AutoEvent } from '@shared/engine/auto'
import { computeDay } from '@shared/engine/day'
import { detectLateWake } from '@shared/engine/lateWake'
import { withBlock } from '@shared/engine/pushApart'
import { overlapAfter } from '@shared/engine/rigid'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

const flex = (id: string, at: string, min: number) => block({ id, cat: 'inne', at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number, cat = 'zajecia-zdalne') => block({ id, cat, at, min, fixed: true, origin: 'user' })
const day = (plan: ReturnType<typeof block>[]) => new Scenario({ date: DATE, plan }).observe('07:00', null)

function leader(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
  s.write(out, t)
  return out.filter((e) => e.autoRule !== 'boundary')
}

function click(s: Scenario, t: number, act: TimerAction) {
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (r.ok) s.write(r.events, t)
  return r
}

describe('T3346: elastyczny po planowanym końcu przy starcie stałego – pauza (D350), nie tło bez końca', () => {
  it('samoczynny start stałego 09:30, „Inne” 08:00–09:00 biegnie dalej: pauza, stały z przodu', () => {
    const s = day([flex('a', '08:00', 60), fixed('w', '09:30', 60)])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    const out = leader(s, '09:30')
    expect(out.map((e) => [e.k, e.block, e.autoRule])).toEqual([
      ['block.pause', 'a', 'fixedStart'],
      ['block.start', 'w', 'fixedStart']
    ])
    const t = timerNow(s.state('09:35'))
    expect(t.fg?.info.id).toBe('w')
    expect(t.bg).toEqual([])
    expect(t.paused.map((x) => x.info.id)).toEqual(['a'])
  })

  it('„Zacznij” stałego o 09:30 (kliknięte), „Inne” 08:00–09:00 biegnie dalej: pauza', () => {
    const s = day([flex('a', '08:00', 60), fixed('w', '09:30', 60)])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    const r = click(s, s.at('09:30'), { a: 'start', block: 'w' })
    expect(r.ok && r.events.map((e) => [e.k, e.block])).toEqual([
      ['block.pause', 'a'],
      ['block.start', 'w']
    ])
  })

  it('przed planowanym końcem – jak D701: w tło i koniec o planowanym końcu', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:30', 60)])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    expect(leader(s, '09:30').map((e) => [e.k, e.block])).toEqual([
      ['block.fg', 'a'],
      ['block.start', 'w']
    ])
    expect(leader(s, '10:00').filter((e) => e.block === 'a').map((e) => [e.k, e.autoRule])).toEqual([['block.end', 'fixedBeside']])
  })
})

describe('T3346: „obok stałego” tylko z tym samym kliknięciem, nie same równe minuty', () => {
  it('„Inne” wysłane w tło o 09:00:05, „Zacznij” stałego o 09:00:20 (ta sama minuta osi) – nie „obok stałego”: bez samoczynnego końca', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'inne')])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    const t1 = s.at('09:00') + 5_000
    s.write([{ k: 'block.fg', block: 'a', at: t1, bg: true }], t1)
    click(s, s.at('09:00') + 20_000, { a: 'start', block: 'w' })
    const st = s.state('09:05')
    expect(st.facts.blocks.get('w')!.runs[0]!.from).toBe(st.facts.blocks.get('a')!.runs.at(-1)!.from)
    expect(timerNow(st).fg?.info.id).toBe('w')
    expect(besideFixed(st, 'a', s.contextAt(s.at('09:05')).events)).toBe(false)
    expect(leader(s, '10:00').filter((e) => e.block === 'a')).toEqual([])
  })

  it('to samo kliknięcie („Zacznij” stałego przy biegnącym) – „obok stałego”', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'inne')])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    click(s, s.at('09:00') + 40_000, { a: 'start', block: 'w' })
    expect(besideFixed(s.state('09:05'), 'a', s.contextAt(s.at('09:05')).events)).toBe(true)
  })

  it('to samo kliknięcie, potem prośba dopisana po fakcie 08:50–09:10 tnąca „Inne” (`splits`): dalej „obok stałego” – koniec o planowanym końcu (`fixedBeside`)', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'inne')])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    click(s, s.at('09:00') + 40_000, { a: 'start', block: 'w' })
    s.raw({ k: 'request.start', request: 'r1', at: s.at('08:50'), mode: 'now', person: null, estimateMin: null, hardEndAt: null, splits: ['a'] }, '09:20')
    s.raw({ k: 'request.end', request: 'r1', at: s.at('09:10') }, '09:20')
    expect(besideFixed(s.state('09:25'), 'a', s.contextAt(s.at('09:25')).events)).toBe(true)
    // Its planned end: 120 min of running – the minutes the request took (08:50 to the click) come after 10:00.
    const end = leader(s, '10:15').filter((e) => e.block === 'a')
    expect(end.map((e) => [e.k, e.autoRule])).toEqual([['block.end', 'fixedBeside']])
    expect((end[0] as { at: number }).at).toBeGreaterThan(s.at('10:00'))
  })
})

describe('biegnący stały w ostrzeżeniu o nakładaniu (D701)', () => {
  it('stały 10:00–11:30 biegnie, blok dodany 10:45: „nakłada się na stały (10:00)”, nie do „Rozsuń”', () => {
    const s = day([fixed('f', '10:00', 90, 'inne')])
    click(s, s.at('10:00'), { a: 'start', block: 'f' })
    const t = s.at('10:20')
    const ctx = s.contextAt(t)
    const state = computeDay(ctx)
    const x = flex('x', '10:45', 30)
    expect(overlapAfter(ctx, state, withBlock(ctx.plan, x), new Set(['x']), 'forecast')).toEqual({ blocks: [], fixedAt: lm('10:00') })
  })
})

describe('„Wstałeś później? Tak” – blok pracy przesunięty na pierwszy stały (D708, D701)', () => {
  it('opóźnienie 45 min: „Analiza” 07:30 → 08:15 leży na stałym 08:30 – ostrzeżenie, nic nie przycięte', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'an', cat: 'analiza', at: '07:30', min: 60 }), fixed('f', '08:30', 60)]
    const s = new Scenario({ date: DATE, plan, settings: { transitionBufferMin: 0 } })
    const ctx = s.contextAt(s.at('07:00'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('06:45') } : b)) })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    expect(lw.delayMin).toBe(45)
    const an = lw.shifts.find((x) => x.block.id === 'an')!
    expect(an.toStartMin).toBe(lm('08:15'))
    expect(an.fixedAt).toBe(lm('08:30'))
    expect(lw.shortens.map((x) => x.block.id)).not.toContain('an')
  })

  it('przegląd r2: posiłek przesunięty na stały, który już biegnie (07:00–09:00) – ostrzeżenie od jego startu', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 30 }), block({ id: 'po', cat: 'posilek', at: '06:30', min: 30 }), fixed('f', '07:00', 120)]
    const s = new Scenario({ date: DATE, plan, settings: { transitionBufferMin: 0 } }).observe('06:00', null)
    click(s, s.at('07:00'), { a: 'start', block: 'f' })
    const ctx = s.contextAt(s.at('07:10'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('06:45') } : b)) })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    const po = lw.shifts.find((x) => x.block.id === 'po')!
    expect(po.toStartMin).toBe(lm('07:15'))
    expect(po.fixedAt).toBe(lm('07:00'))
  })

  it('przegląd r2: blok zaparkowany przez „Tak” (nie mieści się przed granicą) – bez ostrzeżenia', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'an', cat: 'analiza', at: '07:30', min: 60 }), fixed('f', '08:30', 60)]
    const s = new Scenario({ date: DATE, plan, settings: { transitionBufferMin: 0 } }).approve('08:20', '06:30')
    const ctx = s.contextAt(s.at('07:00'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('06:45') } : b)) })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    expect(lw.parks.map((b) => b.id)).toContain('an')
    expect(lw.shifts.find((x) => x.block.id === 'an')?.fixedAt).toBeUndefined()
  })
})

describe('przegląd r3: „obok stałego” po oryginalnym kliknięciu, ostrzeżenie z planowanym startem stałego', () => {
  it('„Zacznij” stałego 09:00:40 przy biegnącym „Inne” 08:00–10:00, potem korekta startu stałego na 09:00 (`block.fix`): „Inne” dalej kończy się o 10:00 (`fixedBeside`)', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'inne')])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    click(s, s.at('09:00') + 40_000, { a: 'start', block: 'w' })
    s.write([{ k: 'block.fix', block: 'w', at: s.at('09:20'), start: s.at('09:00'), end: null }], s.at('09:20'))
    expect(leader(s, '10:00').filter((e) => e.block === 'a').map((e) => [e.k, e.autoRule])).toEqual([['block.end', 'fixedBeside']])
  })

  it('prośba dopisana po fakcie zdejmuje cały bieg „Inne” z przodu (08:00–09:00:40): dalej „obok stałego” z tego kliknięcia', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'inne')])
    click(s, s.at('08:00'), { a: 'start', block: 'a' })
    click(s, s.at('09:00') + 40_000, { a: 'start', block: 'w' })
    s.raw({ k: 'request.start', request: 'r1', at: s.at('08:00'), mode: 'now', person: null, estimateMin: null, hardEndAt: null, splits: ['a'] }, '09:20')
    s.raw({ k: 'request.end', request: 'r1', at: s.at('09:00') + 40_000 }, '09:20')
    expect(s.state('09:25').facts.blocks.get('a')!.runs.filter((r) => !r.bg)).toEqual([])
    const out = [...leader(s, '10:00'), ...leader(s, '11:30')].filter((e) => e.block === 'a')
    expect(out.map((e) => [e.k, e.autoRule])).toEqual([['block.end', 'fixedBeside']])
  })

  it('„Wstałeś później? Tak”: posiłek przesunięty na stały 07:00 niezaczęty (o 07:35) – „nakłada się na stały (07:00)”, nie godzina teraz', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 30 }), block({ id: 'po', cat: 'posilek', at: '06:30', min: 30 }), fixed('f', '07:00', 120)]
    const s = new Scenario({ date: DATE, plan, settings: { transitionBufferMin: 0 } })
    const ctx = s.contextAt(s.at('07:35'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('06:45') } : b)) })
    const state = computeDay(ctx)
    expect(state.facts.blocks.get('f')?.startedAt ?? null).toBeNull()
    const lw = detectLateWake(ctx, state, null)!
    const po = lw.shifts.find((x) => x.block.id === 'po')!
    expect(po.toStartMin).toBe(lm('07:15'))
    expect(po.fixedAt).toBe(lm('07:00'))
  })
})
