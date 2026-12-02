/**
 * Oś suwaka konfiguratora kosztów (T3483): punkty −100, −słowa…, 0, słowa…, 100 w równych odstępach, ostatni odcinek o połowę krótszy;
 * liczba całkowita w −100…100, przyciąganie do słowa w promieniu 6 px, krok klawiatury ±1.
 */
import { describe, expect, it } from 'vitest'
import { axisPoints, nudged, posOf, SNAP_PX, valueAt } from '@renderer/features/costWizard/axis'
import type { WizardScale } from '@shared/engine/costWizard'

const SCALE: WizardScale = [3, 6, 10, 15, 25, 40]
/** 13 równych odcinków (dwa skrajne po pół) – `UNIT` = szerokość jednego w jednostkach 0..1. */
const UNIT = 1 / 13

describe('oś suwaka (T3483)', () => {
  it('15 punktów: ±100, ±słowa, 0; odstępy równe, skrajne odcinki o połowę krótsze', () => {
    const pts = axisPoints(SCALE)
    expect(pts.map((p) => p.value)).toEqual([-100, -40, -25, -15, -10, -6, -3, 0, 3, 6, 10, 15, 25, 40, 100])
    expect(pts[0]!.pos).toBe(0)
    expect(pts[14]!.pos).toBe(1)
    expect(pts[1]!.pos).toBeCloseTo(0.5 * UNIT, 10)
    expect(pts[2]!.pos - pts[1]!.pos).toBeCloseTo(UNIT, 10)
    expect(pts[13]!.pos).toBeCloseTo(1 - 0.5 * UNIT, 10)
    expect(pts[7]!.pos).toBeCloseTo(0.5, 10)
    // Tylko słowa i 0 niosą przyciąganie; ±100 – nie.
    expect(pts.map((p) => p.snaps)).toEqual([false, ...Array<boolean>(13).fill(true), false])
  })

  it('posOf: punkty na swoich miejscach, między nimi liniowo, poza zakresem przycięte', () => {
    expect(posOf(0, SCALE)).toBeCloseTo(0.5, 10)
    expect(posOf(10, SCALE)).toBeCloseTo(0.5 + 3 * UNIT, 10)
    expect(posOf(-100, SCALE)).toBe(0)
    expect(posOf(100, SCALE)).toBe(1)
    // Pół drogi między 10 a 15.
    expect(posOf(12.5, SCALE)).toBeCloseTo(0.5 + 3.5 * UNIT, 10)
    // Ostatni odcinek (40 → 100) – pół jednostki na 60 liczb.
    expect(posOf(70, SCALE)).toBeCloseTo(0.5 + 6.25 * UNIT, 10)
    expect(posOf(500, SCALE)).toBe(1)
    expect(posOf(-500, SCALE)).toBe(0)
  })

  it('ostatnie słowo 100: odcinek do ±100 bez długości w liczbach, a pozycja nadal rośnie', () => {
    const wide: WizardScale = [5, 10, 20, 40, 70, 100]
    expect(posOf(100, wide)).toBe(1)
    expect(valueAt(1, wide, 800)).toBe(100)
    expect(valueAt(0, wide, 800)).toBe(-100)
  })

  it('valueAt: liczba całkowita, przycięta do −100…100', () => {
    expect(valueAt(-0.2, SCALE, 800)).toBe(-100)
    expect(valueAt(1.4, SCALE, 800)).toBe(100)
    const v = valueAt(0.5 + 3.5 * UNIT, SCALE, 10_000)
    expect(Number.isInteger(v)).toBe(true)
    expect(v).toBe(13) // 12,5 zaokrąglone od zera – jak `roundHalfAway`
    expect(valueAt(0.5 - 3.5 * UNIT, SCALE, 10_000)).toBe(-13)
  })

  it('valueAt przyciąga do słowa w promieniu 6 px, dalej – nie', () => {
    const width = 780 // 60 px na jednostkę
    const at = (px: number) => 0.5 + 3 * UNIT + px / width // 10 = słowo „normalnie”, px od niego
    expect(valueAt(at(5.9), SCALE, width)).toBe(10)
    expect(valueAt(at(-5.9), SCALE, width)).toBe(10)
    expect(valueAt(at(14), SCALE, width)).not.toBe(10)
    expect(valueAt(at(-14), SCALE, width)).not.toBe(10)
    expect(SNAP_PX).toBe(6)
    // Środek osi – „obojętne” (0) też przyciąga.
    expect(valueAt(0.5 + 4 / width, SCALE, width)).toBe(0)
  })

  it('przyciąganie wybiera najbliższe słowo przy ciasnej osi', () => {
    // Oś 60 px: jedna jednostka to ~4,6 px – oba sąsiednie słowa w promieniu, wygrywa bliższe.
    const width = 60
    const pos = posOf(10, SCALE) + 0.3 * UNIT
    expect(valueAt(pos, SCALE, width)).toBe(10)
    const pos2 = posOf(15, SCALE) - 0.3 * UNIT
    expect(valueAt(pos2, SCALE, width)).toBe(15)
  })

  it('valueAt i posOf są prawie odwrotne (bez przyciągania: szerokie piksele)', () => {
    for (const v of [-100, -77, -33, -14, -1, 1, 4, 8, 12, 20, 33, 55, 99, 100]) expect(valueAt(posOf(v, SCALE), SCALE, 1_000_000)).toBe(v)
  })

  it('krok klawiatury ±1, bez wyjścia poza −100…100', () => {
    expect(nudged(0, 1)).toBe(1)
    expect(nudged(0, -1)).toBe(-1)
    expect(nudged(100, 1)).toBe(100)
    expect(nudged(-100, -1)).toBe(-100)
    expect(nudged(7.4, 1)).toBe(8)
  })
})
