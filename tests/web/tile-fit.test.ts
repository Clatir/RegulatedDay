// Paczka H (D1005): czysta reguła kafelka osi telefonu przy tekście 115 / 130 % – nazwa pierwsza, godziny i słupki kosztu ustępują.
import { describe, expect, it } from 'vitest'
import { fitsLines, tileFit, WRAP_SLACK_PX } from '@renderer/features/plan/tileFitRules'

describe('tileFit (D1005): nazwa ma pierwszeństwo przed godzinami i słupkami kosztu', () => {
  const base = { rowW: 150, nameW: 80, others: 0, lines: 2, hoursW: null, barsRoom: 28 } as const

  it('godziny tylko gdy linia mieści się cała', () => {
    expect(tileFit({ ...base, hoursW: 140, barsRoom: null }).hours).toBe(true)
    expect(tileFit({ ...base, hoursW: 151, barsRoom: null }).hours).toBe(false)
    expect(tileFit({ ...base, hoursW: null, barsRoom: null }).hours).toBe(false)
  })

  it('niski kafelek: słupki tylko gdy nazwa mieści się obok nich w swoich liniach', () => {
    expect(tileFit({ ...base, nameW: 80 }).bars).toBe(true)
    // Dwie linie po 150 − 28 = 122 px: do 228 px nazwy.
    expect(tileFit({ ...base, nameW: 228 }).bars).toBe(true)
    expect(tileFit({ ...base, nameW: 260 }).bars).toBe(false)
    // Jedna linia: 122 px.
    expect(tileFit({ ...base, lines: 1, nameW: 120 }).bars).toBe(true)
    expect(tileFit({ ...base, lines: 1, nameW: 130 }).bars).toBe(false)
  })

  it('znaczki obok nazwy (seria, kroki, załączniki) zmniejszają jej miejsce', () => {
    expect(tileFit({ ...base, lines: 1, nameW: 100, others: 0 }).bars).toBe(true)
    expect(tileFit({ ...base, lines: 1, nameW: 100, others: 40 }).bars).toBe(false)
  })

  it('wysoki kafelek: słupki w rogu obok linii godzin – tylko gdy godziny mieszczą się obok nich (albo ich nie ma)', () => {
    expect(tileFit({ ...base, hoursW: 100 })).toEqual({ hours: true, bars: true })
    expect(tileFit({ ...base, hoursW: 140 })).toEqual({ hours: true, bars: false })
    expect(tileFit({ ...base, hoursW: 200 })).toEqual({ hours: false, bars: true })
  })

  it('fitsLines: zawijanie traci na każdej linii poza ostatnią', () => {
    expect(fitsLines(100, 100, 1)).toBe(true)
    expect(fitsLines(101, 100, 1)).toBe(false)
    expect(fitsLines(200 - WRAP_SLACK_PX, 100, 2)).toBe(true)
    expect(fitsLines(200, 100, 2)).toBe(false)
    expect(fitsLines(10, 0, 2)).toBe(false)
  })
})

