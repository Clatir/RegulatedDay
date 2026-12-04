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
import { timerAction, type TimerAction } from '@shared/engine/timer'
import { engineView, type EngineInput } from '@shared/engineView'
import { FELT_SKIP_LABEL, feltAskText } from '@shared/widget'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'
const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 0, solitudeAfterMin: 0 }
const NAMES: Record<string, string> = { inne: 'Inne obowiązki', posilek: 'Posiłek', regeneracja: 'Regeneracja' }

function scenario() {
  return new Scenario({
    date: DATE,
    plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'posilek', at: '09:00', min: 30 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 }), block({ id: 'd', cat: 'regeneracja', after: 'b', min: 10, origin: 'decompress', source: 'b' })]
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

  it('zaparkowanie biegnącego, blok krótszy niż minuta i bufor dekompresji nie pytają i nie zabierają pytania o poprzedni', () => {
    const s = scenario()
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'finish', block: 'a' })
    click(s, '08:31', { a: 'start', block: 'b' })
    click(s, '08:45', { a: 'park', block: 'b' })
    expect(feltRated(s.state('08:46'), 'b')).toBe(false)
    expect(feltLines(s, '08:46').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // A buffer of decompression ran and ended by itself.
    s.ran('d', '08:46', '08:56')
    expect(feltRated(s.state('08:57'), 'd')).toBe(false)
    expect(feltLines(s, '08:57').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // A start by mistake, ended in the same minute.
    s.ran('c', '09:00', '09:00')
    expect(feltRated(s.state('09:01'), 'c')).toBe(false)
    expect(feltLines(s, '09:01').map((l) => l.id)).toEqual([`felt:${DATE}:a`])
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
    expect(feltLines(s, '08:31', { felt: { skipped: new Set(['a']) } })).toEqual([])
    s.raw({ k: 'block.felt', at: s.at('08:32'), ids: ['a'], feel: 'heavier', src: 'panel' }, '08:32')
    expect(feltLines(s, '08:33')).toEqual([])
    expect(feltLines(s, '08:33', { felt: { again: 'a' } }).map((l) => l.id)).toEqual([`felt:${DATE}:a`])
    // „Zmień” of another block than the one asked – nothing.
    expect(feltLines(s, '08:33', { felt: { again: 'b' } })).toEqual([])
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
