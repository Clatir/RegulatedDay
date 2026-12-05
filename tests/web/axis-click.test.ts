// @vitest-environment jsdom
/**
 * D496: in „Dziś” a bare click on an empty place of the axis makes nothing (no draft) – only a drag creates a block;
 * „Szablony” keep the click of D366 (a block on the quarter). `Timeline` `clickCreates`.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Timeline } from '@renderer/features/plan/Timeline'
import { AXIS_HINT } from '@renderer/features/today/TodayPage'
import { CompactContext } from '@renderer/components/compact'
import { installEscape } from '@renderer/lib/escape'

let root: Root | null = null
let host: HTMLDivElement | null = null

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

async function clickHours(clickCreates: boolean | undefined): Promise<ReturnType<typeof vi.fn>> {
  const onCreate = vi.fn()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  const props = { items: [], markers: [], selected: null, onSelect: () => undefined, onCreate, from: 6 * 60, to: 22 * 60, ...(clickCreates === undefined ? {} : { clickCreates }) }
  await act(async () => root!.render(createElement(Timeline, props)))
  const hours = host.querySelector<HTMLElement>('[data-testid="timeline-hours"]')!
  expect(hours).not.toBeNull()
  await act(async () => {
    hours.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 200 }))
  })
  return onCreate
}

describe('goły klik osi (D496)', () => {
  it('„Dziś” (clickCreates false): klik nie tworzy szkicu', async () => {
    expect(await clickHours(false)).not.toHaveBeenCalled()
  })

  it('domyślnie (Szablony, D366): klik daje blok na kwadrans', async () => {
    const onCreate = await clickHours(undefined)
    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(onCreate.mock.calls[0]![0]! % 15).toBe(0)
  })

  it('podpowiedź w panelu „Dziś” nie każe klikać osi (nowy blok: przeciągnięcie, „+ Blok”, Ctrl+N)', () => {
    expect(AXIS_HINT).not.toMatch(/klik/i)
    expect(AXIS_HINT).toContain('Przeciągnij')
    expect(AXIS_HINT).toContain('+ Blok')
    expect(AXIS_HINT).toContain('Ctrl+N')
  })
})

/** A Timeline of „Dziś” with the offer of „+ Blok” (D952, D953 b): `axis` – the phone's (a tap of the axis too), else the computer's (the column of hours only). */
async function offerAxis(axis: boolean, compact = axis) {
  const pick = vi.fn()
  const onCreate = vi.fn()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  const props = { items: [], markers: [], selected: null, onSelect: () => undefined, onCreate, clickCreates: false, offer: { axis, pick }, from: 6 * 60, to: 22 * 60 }
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Timeline, props))))
  return { pick, onCreate, hours: host.querySelector<HTMLElement>('[data-testid="timeline-hours"]')!, axisEl: host.querySelector<HTMLElement>('[data-testid="timeline-axis"]')! }
}
const tap = async (el: Element, clientY: number) => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY }))
  })
}
const offerEl = () => document.querySelector<HTMLElement>('[data-testid="axis-offer"]')

describe('„+ Blok 9:15” – dotknięcie osi i kolumny godzin (D952, D953 b)', () => {
  it('komputer: klik w kolumnę godzin pokazuje „+ Blok HH:MM” na kwadransie, jego klik daje tę minutę; goły klik osi – nic (D496)', async () => {
    const { pick, onCreate, hours, axisEl } = await offerAxis(false)
    await tap(axisEl, 200)
    expect(offerEl()).toBeNull()
    expect(onCreate).not.toHaveBeenCalled()
    await tap(hours, 200)
    const btn = offerEl()!
    // 6:00 + 200 px at 66 px an hour – 9:01, on the quarter 9:00.
    expect(btn.textContent).toBe('+ Blok 09:00')
    await act(async () => void btn.click())
    expect(pick).toHaveBeenCalledWith(9 * 60, true)
    expect(offerEl()).toBeNull()
    expect(onCreate).not.toHaveBeenCalled()
  })

  it('telefon: dotknięcie wolnego miejsca osi pokazuje przycisk; przewinięcie i dotknięcie gdzie indziej go chowają, szkicu nie ma', async () => {
    const { pick, onCreate, axisEl } = await offerAxis(true)
    await tap(axisEl, 200)
    expect(offerEl()).not.toBeNull()
    await act(async () => void window.dispatchEvent(new Event('scroll')))
    expect(offerEl()).toBeNull()
    await tap(axisEl, 300)
    expect(offerEl()!.textContent).toBe('+ Blok 10:30')
    await act(async () => void document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(offerEl()).toBeNull()
    expect(pick).not.toHaveBeenCalled()
    expect(onCreate).not.toHaveBeenCalled()
  })

  it('Esc chowa przycisk', async () => {
    const off = installEscape()
    try {
      const { axisEl } = await offerAxis(true)
      await tap(axisEl, 200)
      expect(offerEl()).not.toBeNull()
      await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
      expect(offerEl()).toBeNull()
    } finally {
      off()
    }
  })
})

describe('przegląd r1 – przycisk „+ Blok” nie przeżywa trybu zaznaczania ani zmiany dnia (T5287)', () => {
  async function shown(offer: { axis: boolean; pick: () => void; scope?: string } | undefined) {
    const props = { items: [], markers: [], selected: null, onSelect: () => undefined, onCreate: () => undefined, clickCreates: false, from: 6 * 60, to: 22 * 60, ...(offer ? { offer } : {}) }
    await act(async () => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(Timeline, props))))
  }

  it('oferta zdjęta („Zaznacz”) i wrócona – przycisk nie wraca sam; inny dzień (Ctrl+→) – też nie', async () => {
    const pick = vi.fn()
    const { axisEl } = await offerAxis(true)
    await shown({ axis: true, pick, scope: '2026-12-05' })
    await tap(axisEl, 200)
    expect(offerEl()).not.toBeNull()
    await shown(undefined)
    expect(offerEl()).toBeNull()
    await shown({ axis: true, pick, scope: '2026-12-05' })
    expect(offerEl()).toBeNull()
    await tap(axisEl, 200)
    expect(offerEl()).not.toBeNull()
    await shown({ axis: true, pick, scope: '2026-12-06' })
    expect(offerEl()).toBeNull()
  })
})

describe('znaczniki na osi (D5, UX7)', () => {
  it('scalony napis „propozycja · maksimum” ma oba identyfikatory: marker-propozycja i marker-maksimum, na tej samej wysokości', async () => {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    const markers = [{ at: 19 * 60, label: 'propozycja · maksimum 19:00', tone: 'lamp' as const, dashed: true, also: 'maksimum' }]
    await act(async () => root!.render(createElement(Timeline, { items: [], markers, selected: null, onSelect: () => undefined, from: 6 * 60, to: 22 * 60 })))
    const first = host.querySelector<HTMLElement>('[data-testid="marker-propozycja"]')
    const second = host.querySelector<HTMLElement>('[data-testid="marker-maksimum"]')
    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(first!.contains(second)).toBe(true)
    expect(host.querySelectorAll('[data-testid="marker-maksimum"]')).toHaveLength(1)
  })
})
