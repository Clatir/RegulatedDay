/**
 * Ocena z biegu na pasku (D911, T5060–T5063): after a block's end („Skończyłem” or by itself) one quiet line „Jak poszło: <nazwa>?” with
 * „lżej · jak zwykle · ciężej · ×” – of the block that ended last; the end of the next one takes its place, never two at once; not after a park,
 * a block under a minute or a buffer, not with the energy module off, the day closed, in the night or „Odcinam się”, nor once the log rates the
 * block (also a rating taken off); „×” of this bar (`felt.skipped`) puts it away, „Zmień” (`felt.again`) asks again.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { computeEnergy } from '@shared/engine/energy'
import { feltAskOf, feltRated } from '@shared/engine/feltAsk'
import { happenedDrafts } from '@shared/engine/happened'
import { planBlockFrom } from '@shared/model/plan'
import { timerAction, type TimerAction } from '@shared/engine/timer'
import { engineView, type EngineInput } from '@shared/engineView'
import { FELT_SKIP_LABEL, feltAskText } from '@shared/widget'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'
const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 0, solitudeAfterMin: 0 }
const NAMES: Record<string, string> = { inne: 'Inne obowiązki', posilek: 'Posiłek', regeneracja: 'Regeneracja' }

/** A buffer of decompression a day's file holds („Wstaw” of 1.42): read as a block of Regeneracja as any (D712, `planBlockFrom`). */
const FILE_BUFFER = planBlockFrom({ id: 'd', categoryId: 'regeneracja', anchor: 'b', durationMin: 10, origin: 'decompress', sourceId: 'b', name: 'Dekompresja' })!

function scenario() {
  return new Scenario({
    date: DATE,
    plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'posilek', at: '09:00', min: 30 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 }), FILE_BUFFER]
  }).observe('07:00', null)
}

function view(s: Scenario, time: string, o: { moduleOn?: boolean; felt?: EngineInput['felt'] } = {}) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const energy = computeEnergy(ctx, state, { moduleOn: o.moduleOn ?? true })
  return engineView({ ctx, state, energy, drawn: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: (b) => NAMES[b.categoryId] ?? b.categoryId, care, modePrefs: { sessionMode: true, classMode: true }, pending: null, ...(o.felt ? { felt: o.felt } : {}) })
}

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (!r.ok) throw new Error(r.why ?? 'odmowa')
  s.write(r.events, t)
}

const feltLines = (s: Scenario, time: string, o: Parameters<typeof view>[2] = {}) => view(s, time, o).lines.filter((l) => l.id.startsWith('felt:'))

describe('ocena z biegu – linia paska (D911)', () => {
  it('po „Skończyłem” jedna cicha linia „Jak poszło: <nazwa>?” z „lżej · jak zwykle · ciężej · ×” (× – „Pomiń”); przed końcem – nic', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    expect(feltLines(s, '08:30')).toEqual([])
    click(s, '08:40', { a: 'finish', block: 'a' })
    const lines = feltLines(s, '08:41')
    expect(lines).toEqual([
      {
        id: `felt:${DATE}:a`,
        text: feltAskText('Inne obowiązki'),
        actions: [
          { id: 'lighter', label: 'lżej' },
          { id: 'usual', label: 'jak zwykle' },
          { id: 'heavier', label: 'ciężej' },
          { id: 'skip', label: '×', aria: FELT_SKIP_LABEL }
        ],
        dot: false
      }
    ])
    expect(view(s, '08:41').dot).toBe(false)
    // It stands until an answer, „×” or the next end – also long after.
    expect(feltLines(s, '11:00').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('koniec sam (według planu, „Dalej”) też pyta; koniec następnego bloku zastępuje linię nim – nigdy dwie naraz', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    // „Dalej” ends a and begins b.
    click(s, '08:50', { a: 'next' })
    expect(feltLines(s, '08:51').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    click(s, '09:10', { a: 'finish', block: 'b' })
    expect(feltLines(s, '09:11').map((l) => l.id)).toEqual([`felt:${DATE}:b`])
    expect(feltAskOf(s.state('09:11'))).toBe('b')
  })

  it('zaparkowanie biegnącego, blok krótszy niż minuta i bufor dekompresji zaczęty przez 1.42 nie pytają i nie zabierają pytania o poprzedni', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    click(s, '08:31', { a: 'start', block: 'b' })
    click(s, '08:45', { a: 'park', block: 'b' })
    expect(feltRated(s.state('08:46'), 'b')).toBe(false)
    expect(feltLines(s, '08:46').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // A buffer the plan of 1.42 put in by itself, begun then – its start says so (`planned.decompress`), it is out of today's plan.
    s.raw({ k: 'block.start', block: 'buf', at: s.at('08:46'), bg: false, planned: { categoryId: 'regeneracja', variantId: null, durationMin: 10, fixed: false, decompress: true }, confirmUntil: null, how: 'click' }, '08:46')
    s.raw({ k: 'block.end', block: 'buf', at: s.at('08:56'), done: true, rule: null }, '08:56')
    expect(feltRated(s.state('08:57'), 'buf')).toBe(false)
    expect(feltLines(s, '08:57').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // A start by mistake, ended in the same minute.
    s.ran('c', '09:00', '09:00')
    expect(feltRated(s.state('09:01'), 'c')).toBe(false)
    expect(feltLines(s, '09:01').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('bufor z pliku dnia (D712 – zwykły blok Regeneracji po `planBlockFrom`) pyta jak każdy blok i zastępuje pytanie o poprzedni', () => {
    expect(FILE_BUFFER.origin).toBe('user')
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    s.ran('d', '08:31', '08:41')
    expect(feltRated(s.state('08:42'), 'd')).toBe(true)
    expect(feltLines(s, '08:42').map((l) => l.id)).toEqual([`felt:${DATE}:d`])
  })

  it('bloki zapisane przez aplikację po nieobecności (posiłek, regeneracja – `absenceMeal`, `absenceRegen`) nie pytają i nie zabierają pytania o blok sprzed odejścia; panel je oceni', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    // The answers „regeneracja” and „posiłek” of two absences, as `auto.ts` writes them (`absenceWhat`).
    s.raw({ k: 'block.start', block: 'absregen', at: s.at('08:35'), bg: false, planned: { categoryId: 'regeneracja', variantId: null, durationMin: 30, fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceRegen' }, '09:06')
    s.raw({ k: 'block.end', block: 'absregen', at: s.at('09:05'), done: true, rule: 'absenceRegen', autoRule: 'absenceRegen' }, '09:06')
    s.raw({ k: 'block.start', block: 'b', at: s.at('09:10'), bg: false, planned: { categoryId: 'posilek', variantId: null, durationMin: 30, fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceMeal' }, '09:41')
    s.raw({ k: 'block.end', block: 'b', at: s.at('09:40'), done: true, rule: 'absenceMeal', autoRule: 'absenceMeal' }, '09:41')
    const st = s.state('09:42')
    expect([feltRated(st, 'absregen'), feltRated(st, 'b')]).toEqual([true, true])
    expect(feltAskOf(st)).toBe('a')
    expect(feltLines(s, '09:42').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('blok „odbył się” wg planu (potwierdzenie minionych, szablon) nie pyta i nie zabiera pytania o blok skończony „Skończyłem”; panel go oceni', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    // „Odbył się wg planu” of c (10:00–10:30), written at 11:00.
    const t = s.at('11:00')
    const info = s.stateAt(t).blocks.find((b) => b.id === 'c')!
    s.write(happenedDrafts(info, s.contextAt(t).plan, s.at('10:00'), s.at('10:30')), t)
    expect(s.state('11:01').facts.blocks.get('c')?.startHow).toBe('plan')
    expect(feltRated(s.state('11:01'), 'c')).toBe(true)
    expect(feltAskOf(s.state('11:01'))).toBe('a')
    expect(feltLines(s, '11:01').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('nie przy wyłączonym module energii, w dniu zamkniętym, w nocy ani w „Odcinam się”', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    expect(feltLines(s, '08:31', { moduleOn: false })).toEqual([])
    s.disconnect('08:35', null)
    expect(feltLines(s, '08:40')).toEqual([])
    s.raw({ k: 'disconnect.end', at: s.at('08:50') }, '08:50')
    expect(feltLines(s, '08:51').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // The night's quiet (after the bedtime, before the next wake).
    expect(feltLines(s, '02:00+1')).toEqual([])
    expect(feltLines(s, '20:59').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    s.raw({ k: 'ritual.close', at: s.at('21:00'), how: 'ritual' }, '21:00')
    expect(feltLines(s, '21:01')).toEqual([])
  })


  it('ocena w logu zdejmuje pytanie – także zdjęta (null); „×” tego paska chowa je, „Zmień” pyta jeszcze raz mimo oceny', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    expect(feltLines(s, '08:31', { felt: { skipped: new Set([`${DATE}:a`]) } })).toEqual([])
    // A question the bar showed and a later block's end took the place of (T5066) – never back.
    expect(feltLines(s, '08:31', { felt: { passed: new Set([`${DATE}:a`]) } })).toEqual([])
    // The memory of another day – nothing to do with this question.
    expect(feltLines(s, '08:31', { felt: { skipped: new Set(['2026-10-27:a']), passed: new Set(['2026-10-27:a']) } }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    s.raw({ k: 'block.felt', at: s.at('08:32'), ids: ['a'], feel: 'heavier', src: 'panel' }, '08:32')
    expect(feltLines(s, '08:33')).toEqual([])
    expect(feltLines(s, '08:33', { felt: { again: `${DATE}:a` } }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // „Zmień” of another block than the one asked – nothing.
    expect(feltLines(s, '08:33', { felt: { again: `${DATE}:b` } })).toEqual([])
    s.raw({ k: 'block.felt', at: s.at('08:34'), ids: ['a'], feel: null, src: 'panel' }, '08:34')
    expect(feltLines(s, '08:35')).toEqual([])
  })

  it('kolejność: po liniach silnika z kropką („Wznów · Zaparkuj”) – pytania paska idą pierwsze', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    click(s, '08:31', { a: 'start', block: 'b' })
    click(s, '08:40', { a: 'pause' })
    const ids = view(s, '08:41').lines.map((l) => l.id)
    expect(ids).toContain('paused:b')
    expect(ids.indexOf(`felt:${DATE}:a`)).toBeGreaterThan(ids.indexOf('paused:b'))
  })
})

describe('blok przez 04:00 (T5067)', () => {
  const Y = '2026-10-27'
  const T = '2026-10-28'
  /** Yesterday `wy` begun 23:30 and ended at `end` (of yesterday's clock: '04:40+1' – today's 04:40); today `dz` ran from 09:00 to `dzEnd` (or not). */
  function twoDays(end: string, o: { dzEnd?: string; closeY?: boolean; frozenY?: boolean } = {}) {
    const y = new Scenario({ date: Y, plan: [block({ id: 'wy', cat: 'inne', at: '23:00', min: 60 })] }).observe('07:00', null)
    y.ran('wy', '23:30', end)
    // Yesterday's ritual done this morning, after the block's end; yesterday frozen this morning (a day gone by).
    if (o.closeY) y.raw({ k: 'ritual.close', at: y.at('05:00+1'), how: 'ritual' }, '05:00+1')
    if (o.frozenY) y.raw({ k: 'day.freeze', at: y.at('07:30+1'), how: 'ready', know: {}, missing: [], grade: {} }, '07:30+1')
    const t = new Scenario({ date: T, plan: [block({ id: 'dz', cat: 'posilek', at: '09:00', min: 60 })] }).observe('07:00', null)
    if (o.dzEnd) t.ran('dz', '09:00', o.dzEnd)
    return { y, t }
  }
  function todayView(d: ReturnType<typeof twoDays>, time: string, felt?: EngineInput['felt']) {
    const at = d.t.at(time)
    const ctx = d.t.contextAt(at)
    const state = d.t.stateAt(at)
    const before = { ctx: d.y.contextAt(at), state: d.y.stateAt(at) }
    return engineView({ ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }), drawn: null, activity: activityOf(ctx.events, state.grid.start, at, 'pca'), now: at, name: (b) => NAMES[b.categoryId] ?? b.categoryId, care, modePrefs: { sessionMode: true, classMode: true }, pending: null, feltBefore: before, ...(felt ? { felt } : {}) })
      .lines.filter((l) => l.id.startsWith('felt:'))
  }

  it('na pasku dziś pytanie o wczorajszy blok skończony po 04:00 – z dniem bloku w id; skończony przed 04:00 – nie', () => {
    expect(todayView(twoDays('04:40+1'), '08:00')).toEqual([expect.objectContaining({ id: `felt:${Y}:wy`, text: feltAskText('Inne obowiązki') })])
    expect(todayView(twoDays('03:50+1'), '08:00')).toEqual([])
  })

  it('dzisiejszy blok skończony później zastępuje pytanie; wczorajszy dzień zamknięty albo zamrożony – nie pyta; pamięć paska po kluczu dnia bloku', () => {
    expect(todayView(twoDays('04:40+1', { dzEnd: '09:30' }), '09:31').map((l) => l.id)).toEqual([`felt:${T}:dz`])
    expect(todayView(twoDays('04:40+1', { closeY: true }), '08:00')).toEqual([])
    // T5069: the day before frozen – no question of its block either.
    expect(todayView(twoDays('04:40+1', { frozenY: true }), '08:00')).toEqual([])
    expect(todayView(twoDays('04:40+1'), '08:00', { skipped: new Set([`${Y}:wy`]) })).toEqual([])
    expect(todayView(twoDays('04:40+1'), '08:00', { skipped: new Set([`${T}:wy`]) }).map((l) => l.id)).toEqual([`felt:${Y}:wy`])
  })
})
