/**
 * Ocena z biegu na pasku (D911, T5060–T5063): after a block's end („Skończyłem” or by itself) one quiet line „Jak poszło: <nazwa>?” with
 * „lżej · jak zwykle · ciężej · ×” – of the block that ended last; the end of the next one takes its place, never two at once; not after a park,
 * a block under a minute or a buffer, not with the energy module off, the day closed, in the night or „Odcinam się”, nor once the log rates the
 * block (also a rating taken off); „×” of this bar (`felt.skipped`) puts it away, „Zmień” (`felt.again`) asks again. D930 (T5170, T5171): without
 * a click gone 10 min after its block's end (its writing when later; brought back – from that click, `felt.back`). D928 (T5172, T5173): the answer that counts looks chosen.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { computeEnergy } from '@shared/engine/energy'
import { feltAskFact, feltAskOf, feltRated } from '@shared/engine/feltAsk'
import type { FeltHistory } from '@shared/engine/feltLearn'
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

function view(s: Scenario, time: string, o: { moduleOn?: boolean; felt?: EngineInput['felt']; feltHistory?: FeltHistory | null } = {}) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const energy = computeEnergy(ctx, state, { moduleOn: o.moduleOn ?? true })
  return engineView({ ctx, state, energy, drawn: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: (b) => NAMES[b.categoryId] ?? b.categoryId, care, modePrefs: { sessionMode: true, classMode: true }, pending: null, ...(o.felt ? { felt: o.felt } : {}), ...(o.feltHistory !== undefined ? { feltHistory: o.feltHistory } : {}) })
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
          // D928 (T5172, T5173): „jak zwykle” – what counts without a click – looks chosen, read „jak zwykle (domyślnie)”.
          { id: 'usual', label: 'jak zwykle', chosen: 'default', aria: 'jak zwykle (domyślnie)' },
          { id: 'heavier', label: 'ciężej' },
          { id: 'skip', label: '×', aria: FELT_SKIP_LABEL }
        ],
        dot: false
      }
    ])
    expect(view(s, '08:41').dot).toBe(false)
  })

  it('D930: bez kliknięcia linia znika sama 10 min po końcu bloku i nie wraca; nie ustępuje wtedy pytaniu o wcześniejszy blok', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:20', { a: 'finish', block: 'a' })
    click(s, '08:21', { a: 'start', block: 'c' })
    click(s, '08:40', { a: 'finish', block: 'c' })
    expect(feltLines(s, '08:49').map((l) => l.id)).toEqual([`felt:${DATE}:c`])
    // 08:40 + 10 min: gone – nothing in its place (a's question was passed by c's end).
    expect(feltLines(s, '08:50')).toEqual([])
    // This bar's memory as it is then: a's question passed by c's end (`saw`), c's never answered nor put away.
    expect(feltLines(s, '11:00', { felt: { passed: new Set([`${DATE}:a`]) } })).toEqual([])
    // A fresh engine (the app started again – an empty memory of the bar) counts from the log alone: not back either, though c is still the block asked of.
    expect(feltAskOf(s.state('11:00'))).toBe('c')
    expect(feltLines(s, '11:00', { felt: { skipped: new Set(), passed: new Set(), again: null, back: null } })).toEqual([])
  })

  it('D930: koniec zapisany później niż jego chwila (np. „Skończył się o …”) – 10 min od zapisu, linia nie znika, zanim mogła stanąć', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    // Written at 09:30: the block ended at 09:00.
    s.raw({ k: 'block.end', block: 'a', at: s.at('09:00'), done: true, rule: null }, '09:30')
    expect(feltLines(s, '09:31').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    expect(feltLines(s, '09:39').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    expect(feltLines(s, '09:40')).toEqual([])
  })

  it('D930: pytanie przywrócone „Zmień” albo „Oceń jednak” (`felt.back`) liczy 10 min od tego kliknięcia', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    s.raw({ k: 'block.felt', at: s.at('08:39'), ids: ['a'], feel: 'lighter', src: 'bar' }, '08:39')
    const key = `${DATE}:a`
    // „Zmień” at 08:39:30 – the question again though the block ended 9 min before.
    const back = { key, at: s.at('08:39') + 30_000 }
    expect(feltLines(s, '08:45', { felt: { again: key, back } }).map((l) => l.id)).toEqual([`felt:${key}`])
    expect(feltLines(s, '08:49', { felt: { again: key, back } }).map((l) => l.id)).toEqual([`felt:${key}`])
    expect(feltLines(s, '08:50', { felt: { again: key, back } })).toEqual([])
    // „Oceń jednak” after „×” – the same.
    const s2 = scenario()
    click(s2, '08:00', { a: 'start', block: 'a' })
    click(s2, '08:30', { a: 'finish', block: 'a' })
    expect(feltLines(s2, '08:45', { felt: { back } }).map((l) => l.id)).toEqual([`felt:${key}`])
    // A click of another block's question – nothing to do with this one.
    expect(feltLines(s2, '08:45', { felt: { back: { key: `${DATE}:b`, at: back.at } } })).toEqual([])
  })

  /** The answers of the line that look chosen: [id, chosen, aria]. */
  const chosen = (s: Scenario, time: string, o: Parameters<typeof view>[2] = {}) =>
    feltLines(s, time, o)[0]!.actions.filter((a) => a.chosen).map((a) => [a.id, a.chosen, a.aria])

  it('D928 (T5173): wyróżniona jest odpowiedź, która się liczy – „Zmień” po „lżej”: „lżej” bez „domyślnie”, „jak zwykle” zwykły', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    s.raw({ k: 'block.felt', at: s.at('08:31'), ids: ['a'], feel: 'lighter', src: 'bar' }, '08:31')
    const line = feltLines(s, '08:32', { felt: { again: `${DATE}:a` } })[0]!
    expect(line.actions.slice(0, 3)).toEqual([
      { id: 'lighter', label: 'lżej', chosen: 'own', aria: 'lżej (wybrane)' },
      { id: 'usual', label: 'jak zwykle' },
      { id: 'heavier', label: 'ciężej' }
    ])
    expect(JSON.stringify(line)).not.toContain('domyślnie')
  })

  it('D928 (T5173): bez własnej oceny – domyślna to odpowiedź kategorii sprzed 1.52 (`cost.felt`), potem dnia („Jak minął dzień?”), potem „jak zwykle”', () => {
    // „Jak minął dzień?” answered „ciężej” in the ritual (the day not closed), then a's end.
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    s.raw({ k: 'day.felt', at: s.at('08:10'), feel: 'heavier' }, '08:10')
    click(s, '08:30', { a: 'finish', block: 'a' })
    expect(chosen(s, '08:31')).toEqual([['heavier', 'default', 'ciężej (domyślnie)']])
    // The category's answer of the ritual before 1.52 – before the day's.
    s.raw({ k: 'cost.felt', at: s.at('08:32'), category: 'inne', feel: 'lighter' }, '08:32')
    expect(chosen(s, '08:33')).toEqual([['lighter', 'default', 'lżej (domyślnie)']])
    // Of another category – not this block's.
    const o = scenario()
    click(o, '08:00', { a: 'start', block: 'a' })
    o.raw({ k: 'cost.felt', at: o.at('08:10'), category: 'posilek', feel: 'heavier' }, '08:10')
    click(o, '08:30', { a: 'finish', block: 'a' })
    expect(chosen(o, '08:31')).toEqual([['usual', 'default', 'jak zwykle (domyślnie)']])
    // A rating taken off and asked again by „Zmień”: no rating of its own – the default again.
    s.raw({ k: 'block.felt', at: s.at('08:34'), ids: ['a'], feel: null, src: 'panel' }, '08:34')
    expect(chosen(s, '08:35', { felt: { again: `${DATE}:a` } })).toEqual([['lighter', 'default', 'lżej (domyślnie)']])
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
    click(s, '08:33', { a: 'park', block: 'b' })
    expect(feltRated(s.state('08:34'), 'b')).toBe(false)
    expect(feltLines(s, '08:34').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // A buffer the plan of 1.42 put in by itself, begun then – its start says so (`planned.decompress`), it is out of today's plan.
    s.raw({ k: 'block.start', block: 'buf', at: s.at('08:34'), bg: false, planned: { categoryId: 'regeneracja', variantId: null, durationMin: 10, fixed: false, decompress: true }, confirmUntil: null, how: 'click' }, '08:34')
    s.raw({ k: 'block.end', block: 'buf', at: s.at('08:36'), done: true, rule: null }, '08:36')
    expect(feltRated(s.state('08:37'), 'buf')).toBe(false)
    expect(feltLines(s, '08:37').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // A start by mistake, ended in the same minute.
    s.ran('c', '08:38', '08:38')
    expect(feltRated(s.state('08:39'), 'c')).toBe(false)
    expect(feltLines(s, '08:39').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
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
    s.raw({ k: 'block.start', block: 'absregen', at: s.at('08:31'), bg: false, planned: { categoryId: 'regeneracja', variantId: null, durationMin: 30, fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceRegen' }, '08:34')
    s.raw({ k: 'block.end', block: 'absregen', at: s.at('08:33'), done: true, rule: 'absenceRegen', autoRule: 'absenceRegen' }, '08:34')
    s.raw({ k: 'block.start', block: 'b', at: s.at('08:34'), bg: false, planned: { categoryId: 'posilek', variantId: null, durationMin: 30, fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceMeal' }, '08:37')
    s.raw({ k: 'block.end', block: 'b', at: s.at('08:36'), done: true, rule: 'absenceMeal', autoRule: 'absenceMeal' }, '08:37')
    const st = s.state('08:38')
    expect([feltRated(st, 'absregen'), feltRated(st, 'b')]).toEqual([true, true])
    expect(feltAskOf(st)).toBe('a')
    expect(feltLines(s, '08:38').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('blok „odbył się” wg planu (potwierdzenie minionych, szablon) nie pyta i nie zabiera pytania o blok skończony „Skończyłem”; panel go oceni', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    // „Odbył się wg planu” of c (08:31–08:35), written at 08:36 (D930: a's question stands 10 min).
    const t = s.at('08:36')
    const info = s.stateAt(t).blocks.find((b) => b.id === 'c')!
    s.write(happenedDrafts(info, s.contextAt(t).plan, s.at('08:31'), s.at('08:35')), t)
    expect(s.state('08:37').facts.blocks.get('c')?.startHow).toBe('plan')
    expect(feltRated(s.state('08:37'), 'c')).toBe(true)
    expect(feltAskOf(s.state('08:37'))).toBe('a')
    expect(feltLines(s, '08:37').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('nie przy wyłączonym module energii, w dniu zamkniętym, w nocy ani w „Odcinam się”', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    expect(feltLines(s, '08:31', { moduleOn: false })).toEqual([])
    s.disconnect('08:32', null)
    expect(feltLines(s, '08:34')).toEqual([])
    s.raw({ k: 'disconnect.end', at: s.at('08:35') }, '08:35')
    expect(feltLines(s, '08:36').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    s.raw({ k: 'ritual.close', at: s.at('08:37'), how: 'ritual' }, '08:37')
    expect(feltLines(s, '08:38')).toEqual([])
    // The night's quiet (after the bedtime, before the next wake): a block ended in it a minute before.
    const n = scenario()
    n.ran('c', '01:30+1', '01:50+1')
    expect(view(n, '01:51+1').night).toBe(true)
    expect(feltLines(n, '01:51+1')).toEqual([])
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
    click(s, '08:35', { a: 'pause' })
    const ids = view(s, '08:36').lines.map((l) => l.id)
    expect(ids).toContain('paused:b')
    expect(ids.indexOf(`felt:${DATE}:a`)).toBeGreaterThan(ids.indexOf('paused:b'))
  })
})

describe('blok przez 04:00 (T5067)', () => {
  const Y = '2026-10-27'
  const T = '2026-10-28'
  /**
   * Yesterday `wy` begun 23:30 and ended at `end` (of yesterday's clock: '07:55+1' – today's 07:55; D930 – asked of 10 min after it); today `dz` ran
   * from 09:00 to `dzEnd` (or not).
   */
  function twoDays(end: string, o: { dzEnd?: string; closeY?: boolean; frozenY?: boolean; wake?: string } = {}) {
    const y = new Scenario({ date: Y, plan: [block({ id: 'wy', cat: 'inne', at: '23:00', min: 60 })] }).observe('07:00', null)
    y.ran('wy', '23:30', end)
    // Yesterday's ritual done this morning, after the block's end; yesterday frozen this morning (a day gone by).
    if (o.closeY) y.raw({ k: 'ritual.close', at: y.at('07:57+1'), how: 'ritual' }, '07:57+1')
    if (o.frozenY) y.raw({ k: 'day.freeze', at: y.at('07:58+1'), how: 'ready', know: {}, missing: [], grade: {} }, '07:58+1')
    const t = new Scenario({ date: T, plan: [block({ id: 'dz', cat: 'posilek', at: '09:00', min: 60 })], ...(o.wake ? { wake: o.wake } : {}) }).observe('07:00', null)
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
    expect(todayView(twoDays('07:55+1'), '08:00')).toEqual([expect.objectContaining({ id: `felt:${Y}:wy`, text: feltAskText('Inne obowiązki') })])
    // D930: 10 min from its end (07:55 of today's clock).
    expect(todayView(twoDays('07:55+1'), '08:05')).toEqual([])
    const d = twoDays('03:50+1')
    const at = d.t.at('08:00')
    expect(feltAskFact(d.y.stateAt(at), d.t.stateAt(at).grid.start)).toBeNull()
    expect(feltAskFact(twoDays('04:40+1').y.stateAt(at), d.t.stateAt(at).grid.start)?.id).toBe('wy')
    // Through the bar's view at 04:01 of a day woken at 04:00 (no night's quiet): ended at 03:55 – yesterday's bar asked of it, not today's (`from`).
    expect(todayView(twoDays('03:55+1', { wake: '04:00' }), '04:01')).toEqual([])
    expect(todayView(twoDays('04:00+1', { wake: '04:00' }), '04:01').map((l) => l.id)).toEqual([`felt:${Y}:wy`])
  })

  it('dzisiejszy blok skończony później zastępuje pytanie; wczorajszy dzień zamknięty albo zamrożony – nie pyta; pamięć paska po kluczu dnia bloku', () => {
    expect(todayView(twoDays('04:40+1', { dzEnd: '09:30' }), '09:31').map((l) => l.id)).toEqual([`felt:${T}:dz`])
    expect(todayView(twoDays('07:55+1', { closeY: true }), '08:00')).toEqual([])
    // T5069: the day before frozen – no question of its block either.
    expect(todayView(twoDays('07:55+1', { frozenY: true }), '08:00')).toEqual([])
    expect(todayView(twoDays('07:55+1'), '08:00', { skipped: new Set([`${Y}:wy`]) })).toEqual([])
    expect(todayView(twoDays('07:55+1'), '08:00', { skipped: new Set([`${T}:wy`]) }).map((l) => l.id)).toEqual([`felt:${Y}:wy`])
  })
})

describe('D1071: „Jak poszło?” tylko o kategorię, która się uczy', () => {
  /** The history of the 28 days before today (the folder counts it): `inne` with `days` answers given by a click, the last `last`. */
  const history = (days: number, last: 'lighter' | 'usual' | 'heavier', o: { unsure?: boolean } = {}): FeltHistory => ({ to: DATE, categories: { inne: { days, last } }, unsure: o.unsure ?? false })
  function ended() {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:40', { a: 'finish', block: 'a' })
    return s
  }

  it('mniej niż 3 oceny kliknięte – pyta; co najmniej 3 i ostatnia „jak zwykle” – bez linii; ostatnia kliknięta „ciężej” albo „lżej” – pyta', () => {
    const s = ended()
    expect(feltLines(s, '08:41', { feltHistory: history(2, 'usual') }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    expect(feltLines(s, '08:41', { feltHistory: history(3, 'usual') })).toEqual([])
    expect(feltLines(s, '08:41', { feltHistory: history(12, 'usual') })).toEqual([])
    expect(feltLines(s, '08:41', { feltHistory: history(5, 'heavier') }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    expect(feltLines(s, '08:41', { feltHistory: history(5, 'lighter') }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // Another category stable – nothing to do with this block's.
    expect(feltLines(s, '08:41', { feltHistory: { to: DATE, categories: { posilek: { days: 9, last: 'usual' } }, unsure: false } }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('ostrożnie: bez historii (niepoliczona, stary widok) albo z dniem nieczytelnym w oknie – pyta jak dotąd', () => {
    const s = ended()
    expect(feltLines(s, '08:41').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    expect(feltLines(s, '08:41', { feltHistory: null }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    expect(feltLines(s, '08:41', { feltHistory: history(9, 'usual', { unsure: true }) }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
  })

  it('trzecia ocena kliknięta dziś zdejmuje pytanie z kolejnego bloku tej kategorii od razu; ocena dziś „ciężej” je przywraca', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:40', { a: 'finish', block: 'a' })
    const h = history(2, 'usual')
    expect(feltLines(s, '08:41', { feltHistory: h }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    s.raw({ k: 'block.felt', at: s.at('08:42'), ids: ['a'], feel: 'usual', src: 'bar' }, '08:42')
    click(s, '10:00', { a: 'start', block: 'c' })
    click(s, '10:20', { a: 'finish', block: 'c' })
    expect(feltLines(s, '10:21', { feltHistory: h })).toEqual([])
    // „ciężej” of the panel for c – the last answer given by a click: the next block of the category asks again.
    s.raw({ k: 'block.felt', at: s.at('10:22'), ids: ['c'], feel: 'heavier', src: 'panel' }, '10:22')
    s.ran('e', '10:30', '10:50', { cat: 'inne' })
    expect(feltLines(s, '10:51', { feltHistory: h }).map((l) => l.id)).toEqual([`felt:${DATE}:e`])
  })

  it('kategoria stabilna: blok nie zabiera pytania – brak linii, nigdy pytanie o wcześniejszy blok innej kategorii (D911)', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'b' })
    click(s, '08:20', { a: 'finish', block: 'b' })
    const h = history(4, 'usual')
    expect(feltLines(s, '08:21', { feltHistory: h }).map((l) => l.id)).toEqual([`felt:${DATE}:b`])
    click(s, '08:21', { a: 'start', block: 'a' })
    click(s, '08:40', { a: 'finish', block: 'a' })
    expect(feltAskOf(s.state('08:41'))).toBe('a')
    expect(feltLines(s, '08:41', { feltHistory: h })).toEqual([])
  })

  it('pytanie przywrócone tym paskiem („Zmień”, „Oceń jednak”) stoi także przy kategorii stabilnej', () => {
    const s = ended()
    const key = `${DATE}:a`
    s.raw({ k: 'block.felt', at: s.at('08:41'), ids: ['a'], feel: 'usual', src: 'bar' }, '08:41')
    const back = { key, at: s.at('08:42') }
    expect(feltLines(s, '08:43', { feltHistory: history(7, 'usual'), felt: { again: key, back } }).map((l) => l.id)).toEqual([`felt:${key}`])
    const u = ended()
    expect(feltLines(u, '08:43', { feltHistory: history(7, 'usual'), felt: { back } }).map((l) => l.id)).toEqual([`felt:${key}`])
  })
})

describe('D1072: „Jak poszło?” w „mniej pytań”', () => {
  it('w „mniej pytań” bez linii (domyślna trafia do zamknięcia dnia); po „Jest lepiej” – jak dotąd; pytanie przywrócone tym paskiem stoi', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:10', { a: 'fewer' })
    click(s, '08:40', { a: 'finish', block: 'a' })
    expect(view(s, '08:41').fewer).toBe(true)
    expect(feltLines(s, '08:41')).toEqual([])
    const key = `${DATE}:a`
    expect(feltLines(s, '08:41', { felt: { back: { key, at: s.at('08:41') } } }).map((l) => l.id)).toEqual([`felt:${key}`])
    click(s, '08:42', { a: 'better' })
    expect(feltLines(s, '08:43').map((l) => l.id)).toEqual([`felt:${key}`])
  })
})

