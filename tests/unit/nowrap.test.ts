import { describe, expect, it } from 'vitest'
import { NBSP, durationLabel } from '../../src/shared/format'
import { WORD_JOINER, whole } from '../../src/shared/nowrap'

const N = NBSP
const J = WORD_JOINER

describe('whole – a number with its unit (D1031)', () => {
  it('„40 min”, „3 h”, „3 h 10”, „1 h 30 min”', () => {
    expect(whole('40 min')).toBe(`40${N}min`)
    expect(whole('3 h')).toBe(`3${N}h`)
    expect(whole('3 h 10')).toBe(`3${N}h${N}10`)
    expect(whole('1 h 30 min')).toBe(`1${N}h${N}30${N}min`)
  })
  it('the text of `durationLabel` becomes a whole, and only its spaces change', () => {
    for (const m of [5, 40, 60, 190, 90]) {
      const label = durationLabel(m)
      expect(whole(label)).toBe(label.replaceAll(' ', N))
    }
  })
  it('the words around stay apart: „ok. 40 min dziennie”', () => {
    expect(whole('ok. 40 min dziennie')).toBe(`ok. 40${N}min dziennie`)
  })
  it('a unit that is the start of a word is not a unit: „5 minut”, „2 hamaki”', () => {
    expect(whole('5 minut')).toBe('5 minut')
    expect(whole('2 hamaki')).toBe('2 hamaki')
  })
  it('hours then a number that is not minutes: a clock keeps its own colon', () => {
    expect(whole('2 h 10:30')).toBe(`2${N}h 10:30`)
  })
})

describe('whole – a label with its value', () => {
  it('„o 17:30: 15”', () => {
    expect(whole('o 17:30: 15')).toBe(`o${N}17:30:${N}15`)
    expect(whole('Stan o 8:05: 100 w puli')).toBe(`Stan o${N}8:05:${N}100 w puli`)
  })
  it('„o 17:30” without a value keeps the time with its „o”', () => {
    expect(whole('koniec o 17:30')).toBe(`koniec o${N}17:30`)
  })
  it('„po pracy 15”, „koniec dnia 12”, „min 15”, „rezerwa 15”', () => {
    expect(whole('po pracy 15')).toBe(`po${N}pracy${N}15`)
    expect(whole('koniec dnia 12')).toBe(`koniec${N}dnia${N}12`)
    expect(whole('min 15')).toBe(`min${N}15`)
    expect(whole('rezerwa 15')).toBe(`rezerwa${N}15`)
  })
  it('a pool with its value: „Bodźce 36”', () => {
    expect(whole('Bodźce 36')).toBe(`Bodźce${N}36`)
    expect(whole('Głowa 80 · Emocje 61 · Ciało 7')).toBe(`Głowa${N}80 · Emocje${N}61 · Ciało${N}7`)
  })
  it('a word that only ends like a label is left alone: „Maksimum 15”, „Ciałowe 3”', () => {
    expect(whole('Maksimum 15')).toBe('Maksimum 15')
    expect(whole('Ciałowe 3')).toBe('Ciałowe 3')
  })
  it('a label without a value breaks as ever: „po pracy”', () => {
    expect(whole('po pracy')).toBe('po pracy')
  })
})

describe('whole – a range', () => {
  it('the en dash takes a word joiner on both sides: „13:30–15:00”', () => {
    expect(whole('13:30–15:00')).toBe(`13:30${J}–${J}15:00`)
    expect(whole('9–17')).toBe(`9${J}–${J}17`)
  })
  it('a dash between words is not a range', () => {
    expect(whole('Dziś – wolne')).toBe('Dziś – wolne')
    expect(whole('Głowa–Ciało')).toBe('Głowa–Ciało')
  })
  it('a range with units: „13:30–15:00 (1 h 30 min)”', () => {
    expect(whole('13:30–15:00 (1 h 30 min)')).toBe(`13:30${J}–${J}15:00 (1${N}h${N}30${N}min)`)
  })
})

describe('whole – the rest', () => {
  it('changes no other space or character', () => {
    for (const s of ['', 'Dziś jest wtorek', 'a  b', 'tab\tstop', 'Zażółć gęślą jaźń 12.11.2026', '20:15', '12 345,5']) {
      expect(whole(s)).toBe(s)
    }
  })
  it('is idempotent', () => {
    const s = 'o 17:30: 15 · po pracy 15 · min 15 · Bodźce 36 · 13:30–15:00 · 1 h 30 min · 3 h 10'
    expect(whole(whole(s))).toBe(whole(s))
    expect(whole(s)).not.toBe(s)
  })
  it('a sentence that holds every whole keeps plain spaces only between the wholes', () => {
    const out = whole('Bodźce 36 o 17:30: 15, po pracy 15 – 40 min')
    expect(out.split(' ')).toEqual([`Bodźce${N}36`, `o${N}17:30:${N}15,`, `po${N}pracy${N}15`, '–', `40${N}min`])
  })
})
