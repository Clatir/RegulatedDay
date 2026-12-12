// @vitest-environment jsdom
/**
 * Upuszczenie sprawy na oś „Dziś” (D384, `axisDrop.ts`) przy przyklejonych pasach B+ (T5717, T5860): oś przewinięta pod pasy nie przyjmuje sprawy
 * w części, której nie widać – puszczenie nad pasami (albo nad pudłem dnia) nic nie planuje; pod nimi – minuta jak dotąd.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { axisPoint, dropMinute } from '@renderer/features/plan/axisDrop'

const rect = (top: number, bottom: number, left = 0, right = 800): DOMRect => ({ top, bottom, left, right, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect

afterEach(() => {
  document.body.innerHTML = ''
})

/** The day's scrolled box (100–700 on the screen) with the bands' height in `--sticky-head`, the axis in it scrolled 400 px up (06:00 at −300). */
function day(head: number | null): void {
  const box = document.createElement('div')
  box.style.overflowY = 'auto'
  if (head != null) box.style.setProperty('--sticky-head', `${head}px`)
  box.getBoundingClientRect = () => rect(100, 700)
  const axis = document.createElement('div')
  axis.dataset.testid = 'timeline-axis'
  Object.assign(axis.dataset, { lo: '360', hi: '1440', ppm: '1' })
  axis.getBoundingClientRect = () => rect(-300, 780, 100, 700)
  box.append(axis)
  document.body.append(box)
}

describe('upuszczenie sprawy pod przyklejonymi pasami B+ (T5860)', () => {
  it('nad pasami (górne 138 px pudła dnia) – nic; tuż pod nimi – minuta osi pod wskaźnikiem', () => {
    day(138)
    const p = axisPoint()!
    expect(p.shown).toEqual({ top: 238, bottom: 700 })
    // y 200: pod pasami leży 06:00 + 500 min – niewidoczne.
    expect(dropMinute(p, 400, 200)).toBeNull()
    expect(dropMinute(p, 400, 237)).toBeNull()
    expect(dropMinute(p, 400, 240)).toBe(360 + 540)
  })

  it('nad pudłem dnia (oś wystaje poza jego górę) i pod nim – nic; bez pasów – od górnej krawędzi pudła', () => {
    day(null)
    const p = axisPoint()!
    expect(p.shown).toEqual({ top: 100, bottom: 700 })
    expect(dropMinute(p, 400, 50)).toBeNull()
    expect(dropMinute(p, 400, 750)).toBeNull()
    expect(dropMinute(p, 400, 100)).toBe(360 + 400)
  })

  it('oś bez przewijanego pudła – cały jej prostokąt jak dotąd', () => {
    const axis = document.createElement('div')
    axis.dataset.testid = 'timeline-axis'
    Object.assign(axis.dataset, { lo: '360', hi: '1440', ppm: '1' })
    axis.getBoundingClientRect = () => rect(-300, 780, 100, 700)
    document.body.append(axis)
    const p = axisPoint()!
    expect(p.shown).toBeUndefined()
    expect(dropMinute(p, 400, -100)).toBe(360 + 200)
  })
})
