/**
 * UX-PC-17 (D1011): the axis of „Dziś” as one stop of Tab (roving tabindex) and ↑ / ↓ between its blocks – the pure rules: which tile is the stop,
 * where an arrow goes, which key presses are the axis' own.
 */
import { describe, expect, it } from 'vitest'
import { arrowTarget, axisKeyStep, axisOrder, tabStopOf, type AxisKeyItem } from '@renderer/features/plan/axisKeys'

const it_ = (id: string, startMin: number, endMin: number, dim = false): AxisKeyItem => ({ id, startMin, endMin, dim })
// Out of order on purpose: the order of the axis is the order of the start.
const ITEMS = [it_('c', 12 * 60, 13 * 60), it_('a', 8 * 60, 9 * 60, true), it_('b', 10 * 60, 11 * 60), it_('d', 14 * 60, 15 * 60)]

describe('kolejność osi', () => {
  it('po starcie, przy równym starcie po końcu, potem w kolejności listy', () => {
    expect(axisOrder(ITEMS)).toEqual(['a', 'b', 'c', 'd'])
    expect(axisOrder([it_('x', 60, 120), it_('y', 60, 90), it_('z', 60, 90)])).toEqual(['y', 'z', 'x'])
  })
})

describe('przystanek Tab osi (tabindex 0 ma jeden kafelek)', () => {
  it('zaznaczony blok', () => {
    expect(tabStopOf(ITEMS, 'c', 10 * 60 + 30)).toBe('c')
  })

  it('bez zaznaczenia – trwający (nie przyciemniony)', () => {
    expect(tabStopOf(ITEMS, null, 10 * 60 + 30)).toBe('b')
    // Zaznaczony, którego nie ma na osi (inny dzień, ukryty kalendarz) – jak bez zaznaczenia.
    expect(tabStopOf(ITEMS, 'zniknął', 10 * 60 + 30)).toBe('b')
  })

  it('bez trwającego – pierwszy od teraz (nie minięty)', () => {
    expect(tabStopOf(ITEMS, null, 11 * 60 + 30)).toBe('c')
    expect(tabStopOf(ITEMS, null, 8 * 60 + 30)).toBe('b')
  })

  it('bez zaznaczenia – kafelek z fokusem (Esc panelu czyści zaznaczenie, fokus zostaje – Tab idzie do jego kosztu, 1.61.0-DW.3); zaznaczony ma pierwszeństwo', () => {
    expect(tabStopOf(ITEMS, null, 10 * 60 + 30, 'd')).toBe('d')
    expect(tabStopOf(ITEMS, 'c', 10 * 60 + 30, 'd')).toBe('c')
    // Kafelek z fokusem, którego już nie ma na osi – reguła jak dotąd.
    expect(tabStopOf(ITEMS, null, 10 * 60 + 30, 'zniknął')).toBe('b')
  })

  it('po ostatnim, bez „teraz” (inny dzień) albo bez nieprzyciemnionych – pierwszy', () => {
    expect(tabStopOf(ITEMS, null, 16 * 60)).toBe('a')
    expect(tabStopOf(ITEMS, null, null)).toBe('a')
    expect(tabStopOf([], null, 600)).toBeNull()
  })
})

describe('strzałki ↑ / ↓ osi', () => {
  it('poprzedni / następny w kolejności startu; na końcach nic', () => {
    expect(arrowTarget(ITEMS, 'b', 1)).toBe('c')
    expect(arrowTarget(ITEMS, 'b', -1)).toBe('a')
    expect(arrowTarget(ITEMS, 'd', 1)).toBeNull()
    expect(arrowTarget(ITEMS, 'a', -1)).toBeNull()
    expect(arrowTarget(ITEMS, 'nie ma', 1)).toBeNull()
  })

  it('klawisz – tylko goła strzałka pionowa; z Ctrl, Alt, Shift i Meta zostaje skrótom (Shift+strzałka rozszerza zaznaczenie)', () => {
    const k = (key: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) => axisKeyStep({ key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods })
    expect(k('ArrowDown')).toBe(1)
    expect(k('ArrowUp')).toBe(-1)
    expect(k('ArrowLeft')).toBe(0)
    expect(k('Home')).toBe(0)
    expect(k('ArrowDown', { ctrlKey: true })).toBe(0)
    expect(k('ArrowDown', { altKey: true })).toBe(0)
    expect(k('ArrowUp', { shiftKey: true })).toBe(0)
    expect(k('ArrowUp', { metaKey: true })).toBe(0)
  })
})
