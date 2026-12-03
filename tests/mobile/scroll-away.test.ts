// @vitest-environment jsdom
/**
 * D830: the content scrolled down hides the phone's sync line and its bar „Teraz”, scrolled up (or at its top) shows them – as Safari's
 * address bar. `awayStep` – the pure machine: travel past a threshold in one direction (hysteresis), the top always shows, a scroll not
 * moved by a finger (the axis set to „now”, an element seen for the first time) only re-anchors, the layout settling after a change (the
 * content grew by the chrome's height – a clamped `scrollTop`) never flips it back, and nothing changes while something holds it (an open
 * sheet, the unfolded bar). D831: the momentum after the finger's lift counts as the finger's (`flingStep` – the element it scrolled, no
 * pause, 2 s at most); a tap leaves none. `useScrollAway` – one capture listener on the shell's root.
 */
import { act, createElement, useRef, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { onModal } from '@renderer/lib/escape'
import { setBarOpen, usePhoneChrome } from '@renderer/store/phoneChrome'
import { AWAY_FLING_GAP_MS, AWAY_FLING_MS, AWAY_HIDE_PX, AWAY_ROOM_PX, AWAY_SETTLE_MS, AWAY_SHOW_PX, AWAY_START, AWAY_TOP_PX, awayStep, flingFrom, flingStep, useScrollAway, type Away, type AwaySample, type Fling } from '../../src/mobile/app/scrollAway'

const sample = (over: Partial<AwaySample>): AwaySample => ({ from: 0, to: 0, max: 2000, at: 10_000, user: true, hold: false, ...over })
/** One finger's scroll through the positions, 16 ms apart, starting at `at`. */
function run(s: Away, tops: number[], over: Partial<AwaySample> = {}, at = 10_000): Away {
  let prev: number | null = null
  tops.forEach((to, i) => {
    s = awayStep(s, sample({ from: prev, to, at: at + i * 16, ...over }))
    prev = to
  })
  return s
}

describe('awayStep (D830)', () => {
  it('w dół o więcej niż próg chowa, mniej – nie; w górę o próg pokazuje', () => {
    expect(run(AWAY_START, [300, 300 + AWAY_HIDE_PX - 1]).hidden).toBe(false)
    const hidden = run(AWAY_START, [300, 310, 320, 300 + AWAY_HIDE_PX + 4])
    expect(hidden.hidden).toBe(true)
    // Down a bit more, then up by less than the threshold from the lowest point: still hidden.
    const later = hidden.quietUntil + 1
    expect(run(hidden, [400, 500, 500 - AWAY_SHOW_PX + 1], {}, later).hidden).toBe(true)
    expect(run(hidden, [400, 500, 500 - AWAY_SHOW_PX], {}, later).hidden).toBe(false)
  })

  it('drobne wahania w obie strony nie migają (histereza od skrajnego punktu)', () => {
    let s = AWAY_START
    for (let i = 0; i < 40; i++) s = run(s, [300, 310, 300, 312, 302], {}, 10_000 + i * 100)
    expect(s.hidden).toBe(false)
  })

  it('na samej górze zawsze widoczne – także w trakcie układania się', () => {
    const hidden = run(AWAY_START, [300, 400])
    expect(hidden.hidden).toBe(true)
    expect(awayStep(hidden, sample({ from: 400, to: 0, at: 10_020 })).hidden).toBe(false)
  })

  it('treść, która przewija się mniej niż AWAY_ROOM_PX, nie chowa niczego', () => {
    expect(run(AWAY_START, [0, 40, 80], { max: AWAY_ROOM_PX - 1 }).hidden).toBe(false)
  })

  it('po zmianie stanu układ się układa (scrollTop przycięty o wysokość paska) – bez powrotu, potem od nowego miejsca', () => {
    const hidden = run(AWAY_START, [1000, 1100])
    // The content grew by the chrome's height at its end: the browser clamps the position up by 80 px – no show.
    const settled = awayStep(hidden, sample({ from: 1100, to: 1020, at: 10_100 }))
    expect(settled.hidden).toBe(true)
    expect(10_100).toBeLessThan(hidden.quietUntil)
    expect(hidden.quietUntil).toBe(10_016 + AWAY_SETTLE_MS)
    // After it, up by the threshold from there shows.
    expect(run(settled, [1020, 1020 - AWAY_SHOW_PX], {}, hidden.quietUntil + 1).hidden).toBe(false)
  })

  it('przewinięcie bez palca (oś ustawiona na „teraz”) i element nowy tylko kotwiczą', () => {
    expect(run(AWAY_START, [0, 600], { user: false }).hidden).toBe(false)
    expect(awayStep(AWAY_START, sample({ from: null, to: 900 })).hidden).toBe(false)
    expect(awayStep(AWAY_START, sample({ from: null, to: 900 })).anchor).toBe(900)
  })

  it('element z zapasem w pionie ≤ AWAY_TOP_PX (pasek przesuwany w bok) tylko kotwiczy – nie pokazuje góry (przegląd, runda 2)', () => {
    const hidden = run(AWAY_START, [300, 400])
    expect(hidden.hidden).toBe(true)
    const later = hidden.quietUntil + 1
    expect(awayStep(hidden, sample({ from: 2, to: 0, max: AWAY_TOP_PX, at: later })).hidden).toBe(true)
    expect(awayStep(hidden, sample({ from: 0, to: 2, max: 2, at: later })).hidden).toBe(true)
  })

  it('przewijanie w bok (scrollTop bez zmian) nic nie zmienia – także na górze', () => {
    const hidden = run(AWAY_START, [300, 400])
    expect(awayStep(hidden, sample({ from: 0, to: 0, at: 20_000 }))).toEqual(hidden)
  })

  it('arkusz, okno albo rozwinięty pasek trzyma stan (nic się nie chowa i nie wraca)', () => {
    expect(run(AWAY_START, [300, 400, 500], { hold: true }).hidden).toBe(false)
    const hidden = run(AWAY_START, [300, 400])
    expect(run(hidden, [400, 0], { hold: true }, 20_000).hidden).toBe(true)
  })
})

describe('flingStep – rozpęd po puszczeniu palca (D831)', () => {
  const el = new EventTarget()
  const other = new EventTarget()
  /** Scrolls of `target` every 16 ms from `from` to `to`: whether each was the fling's, and the fling after them. */
  function frames(f: Fling | null, target: EventTarget, from: number, to: number): { users: boolean[]; fling: Fling | null } {
    const users: boolean[] = []
    for (let at = from; at <= to; at += 16) {
      const s = flingStep(f, target, at)
      users.push(s.user)
      f = s.fling
    }
    return { users, fling: f }
  }

  it('przewinięcia tego elementu bez przerwy – palca; przerwa dłuższa niż AWAY_FLING_GAP_MS (rozpęd stanął) kończy go', () => {
    const { users, fling } = frames(flingFrom(el, 1000), el, 1016, 1500)
    expect(users.every(Boolean)).toBe(true)
    expect(flingStep(fling, el, fling!.at + AWAY_FLING_GAP_MS)).toMatchObject({ user: true })
    expect(flingStep(fling, el, fling!.at + AWAY_FLING_GAP_MS + 1)).toEqual({ fling: null, user: false })
  })

  it('najwyżej AWAY_FLING_MS od puszczenia', () => {
    const { users } = frames(flingFrom(el, 1000), el, 1016, 1000 + AWAY_FLING_MS + 32)
    expect(users.at(-3)).toBe(true)
    expect(users.at(-1)).toBe(false)
  })

  it('przewinięcie innego elementu (z kodu) nie jest rozpędu – a rozpęd zostaje; kółko – każdy element; bez rozpędu – nic', () => {
    const f = flingFrom(el, 1000)
    expect(flingStep(f, other, 1010)).toEqual({ fling: f, user: false })
    expect(flingStep(f, el, 1020).user).toBe(true)
    expect(flingStep(flingFrom(null, 1000), other, 1010).user).toBe(true)
    expect(flingStep(null, el, 1010)).toEqual({ fling: null, user: false })
  })
})

let root: Root | null = null
let host: HTMLElement | null = null

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => usePhoneChrome.setState({ barOpen: false, hidden: false }))
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
})

/** The shell's content: an element that scrolls (`scroll` false – an empty state in its place) and what is open over it (`children`). */
function Probe({ tab, children, scroll = true, held }: { tab: string; children?: ReactNode; scroll?: boolean; held?: () => boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useScrollAway(ref, tab, held)
  return createElement('div', { ref, 'data-testid': 'root' }, scroll ? createElement('div', { 'data-testid': 'scroll' }) : createElement('p', null, 'Pusto'), children)
}

async function mount(tab = 'main', children?: ReactNode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Probe, { tab, children })))
}
const touchAt = (target: EventTarget, type: string) => act(() => void target.dispatchEvent(new Event(type, { bubbles: true })))
/** A touch event with its list of the fingers on the screen (`touches.length`; `at` – where the first one is). */
function fingersAt(target: EventTarget, type: string, fingers: number, at?: { x: number; y: number }): void {
  const e = new Event(type, { bubbles: true })
  Object.defineProperty(e, 'touches', { value: { length: fingers, 0: at && fingers > 0 ? { clientX: at.x, clientY: at.y } : undefined } })
  act(() => void target.dispatchEvent(e))
}
/** The window's monotonic clock in the test's hands (`now.at`), from 10 s. */
function handClock(): { at: number; off: () => void } {
  const now = { at: 10_000, off: () => undefined as void }
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now.at)
  now.off = () => clock.mockRestore()
  return now
}
/** `el` scrolled `px` down a frame (16 ms) at a time, `n` frames – a momentum's or a smooth scroll's own scrolls (no finger). */
function frames(el: HTMLElement, now: { at: number }, n: number, px: number): void {
  for (let i = 0; i < n; i++) {
    now.at += 16
    Object.defineProperty(el, 'scrollTop', { configurable: true, value: el.scrollTop + px })
    act(() => void el.dispatchEvent(new Event('scroll')))
  }
}
/** The next frame (the top comes back after a lift on it). */
const nextFrame = () => act(async () => void (await new Promise((done) => requestAnimationFrame(() => done(null)))))
/** The window's monotonic clock moved `ms` on from now (a finger's move long past, the layout settled). */
function later(ms: number): () => void {
  const at = performance.now() + ms
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => at)
  return () => clock.mockRestore()
}
const box = () => document.querySelector<HTMLElement>('[data-testid="scroll"]')!
/** The content scrolled to `top` (jsdom has no layout: the sizes are the element's own); `finger` – by a finger's move (a pan). */
function scrollTo(el: HTMLElement, top: number, finger = true): void {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 3000 })
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: 600 })
  Object.defineProperty(el, 'scrollTop', { configurable: true, value: top })
  act(() => {
    if (finger) el.dispatchEvent(new Event('touchstart', { bubbles: true }))
    if (finger) el.dispatchEvent(new Event('touchmove', { bubbles: true }))
    el.dispatchEvent(new Event('scroll'))
    if (finger) el.dispatchEvent(new Event('touchend', { bubbles: true }))
  })
}

describe('useScrollAway – jeden nasłuch na korzeniu powłoki (D830)', () => {
  it('przewinięcie treści w dół chowa (stan `hidden` w pamięci telefonu), w górę pokazuje', async () => {
    await mount()
    scrollTo(box(), 0)
    scrollTo(box(), 200)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    // `scroll` does not bubble: the root hears it in the capture phase.
    scrollTo(box(), 0)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('bez palca i bez rozpędu – nic: przewinięcie z kodu, element przewinięty do widoku tuż po dotknięciu (dotknięcie nie przewija)', async () => {
    await mount()
    scrollTo(box(), 0, false)
    scrollTo(box(), 400, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
    // A tap ended: what scrolls after it is not the finger's.
    act(() => {
      box().dispatchEvent(new Event('touchstart', { bubbles: true }))
      box().dispatchEvent(new Event('touchend', { bubbles: true }))
    })
    scrollTo(box(), 900, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('rozpęd po puszczeniu palca, który przewijał, chowa jak sam palec (D831)', async () => {
    await mount()
    scrollTo(box(), 0, false)
    touchAt(box(), 'touchstart')
    touchAt(box(), 'touchmove')
    scrollTo(box(), 20, false)
    touchAt(box(), 'touchend')
    expect(usePhoneChrome.getState().hidden).toBe(false)
    // The finger is off; the content goes on by its momentum.
    scrollTo(box(), 120, false)
    expect(usePhoneChrome.getState().hidden).toBe(true)
  })

  it('dotyk bez ruchu nie zostawia rozpędu – przewinięcie z kodu w trakcie i po nim nic nie chowa', async () => {
    await mount()
    scrollTo(box(), 0, false)
    touchAt(box(), 'touchstart')
    scrollTo(box(), 300, false)
    touchAt(box(), 'touchend')
    scrollTo(box(), 600, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('dwa palce na tym samym elemencie, jeden podniesiony, potem drugi – przewinięcie z kodu nic nie chowa (przegląd, runda 3)', async () => {
    await mount()
    scrollTo(box(), 0, false)
    fingersAt(box(), 'touchstart', 1)
    fingersAt(box(), 'touchstart', 2)
    fingersAt(box(), 'touchend', 1)
    fingersAt(box(), 'touchend', 0)
    scrollTo(box(), 400, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('dotyk zaczęty poza treścią (dolne menu, arkusz w portalu), palec z treści podniesiony pierwszy – przewinięcie z kodu nic nie chowa (przegląd, runda 3)', async () => {
    await mount()
    const outside = document.createElement('nav')
    document.body.append(outside)
    scrollTo(box(), 0, false)
    fingersAt(outside, 'touchstart', 1)
    fingersAt(box(), 'touchstart', 2)
    fingersAt(box(), 'touchend', 1)
    fingersAt(outside, 'touchend', 0)
    scrollTo(box(), 400, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('palec z treści przewija, drugi poza nią – przewinięcie palca chowa, także gdy palec z treści podniesiony pierwszy (rozpęd)', async () => {
    await mount()
    const outside = document.createElement('nav')
    document.body.append(outside)
    scrollTo(box(), 0, false)
    fingersAt(outside, 'touchstart', 1)
    fingersAt(box(), 'touchstart', 2)
    touchAt(box(), 'touchmove')
    scrollTo(box(), 20, false)
    fingersAt(box(), 'touchend', 1)
    scrollTo(box(), 120, false)
    expect(usePhoneChrome.getState().hidden).toBe(true)
  })

  it('kółko myszy (przeglądarka na komputerze, testy) liczy się jak palec', async () => {
    await mount()
    scrollTo(box(), 0, false)
    act(() => void box().dispatchEvent(new Event('wheel', { bubbles: true })))
    scrollTo(box(), 300, false)
    expect(usePhoneChrome.getState().hidden).toBe(true)
  })

  it('otwarte okno (aria-modal) albo rozwinięty pasek – nic się nie chowa', async () => {
    await mount('main', createElement('div', { role: 'dialog', 'aria-modal': 'true' }))
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(false)
    act(() => root?.unmount())
    host?.remove()
    await mount()
    act(() => setBarOpen(true))
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('pod „Więcej” okno schowane razem z tym, co ma otwarte (okno dialogowe, warstwa Esc, rozwinięty pasek), nie trzyma góry (przegląd, runda 1)', async () => {
    // The window (`data-phone-window`, hidden under „Więcej”) left with a dialog open, its Esc layer and the bar unfolded.
    await mount('more', createElement('div', { 'data-phone-window': '' }, createElement('div', { role: 'dialog', 'aria-modal': 'true' })))
    const layer = onModal()
    act(() => setBarOpen(true))
    try {
      scrollTo(box(), 0)
      scrollTo(box(), 400)
      expect(usePhoneChrome.getState().hidden).toBe(true)
    } finally {
      layer.off()
    }
  })

  it('pod „Więcej” arkusz otwarty nad nim (poza oknem) trzyma górę', async () => {
    await mount('more', createElement('div', { role: 'dialog', 'aria-modal': 'true' }))
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('to, co schowało górę, znika (pusty stan zamiast osi) albo przestaje się przewijać – góra wraca sama (przegląd, runda 1)', async () => {
    await mount()
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    // The folder failed: an empty state in place of the axis – no scroll left to bring the top back.
    await act(async () => root!.render(createElement(Probe, { tab: 'main', scroll: false })))
    expect(usePhoneChrome.getState().hidden).toBe(false)
    // Back, away again (past the layout's settling); then the content shrinks below the screen (no change of the elements): the next
    // touch brings the top back.
    await act(async () => root!.render(createElement(Probe, { tab: 'main' })))
    const later = performance.now() + AWAY_SETTLE_MS + 1
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => later)
    try {
      scrollTo(box(), 0)
      scrollTo(box(), 400)
    } finally {
      clock.mockRestore()
    }
    expect(usePhoneChrome.getState().hidden).toBe(true)
    Object.defineProperty(box(), 'scrollHeight', { configurable: true, value: 600 })
    // Not under the finger going down (the content would jump under it) – after its lift, on the next frame (przegląd, runda 3).
    touchAt(box(), 'touchstart')
    expect(usePhoneChrome.getState().hidden).toBe(true)
    touchAt(box(), 'touchend')
    await nextFrame()
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('to, co trzyma górę, przycięte do braku zapasu (klawiatura, obrót) – jego przewinięcie (przycięte) pokazuje górę (przegląd, runda 3)', async () => {
    await mount()
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    const done = later(AWAY_SETTLE_MS + AWAY_FLING_MS + 1)
    try {
      Object.defineProperty(box(), 'scrollHeight', { configurable: true, value: 602 })
      Object.defineProperty(box(), 'scrollTop', { configurable: true, value: 2 })
      act(() => void box().dispatchEvent(new Event('scroll')))
    } finally {
      done()
    }
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('oś zniknęła pod szybkim wpisem (poza treścią) – góra wraca, gdy szybki wpis się zamknie (przegląd, runda 3)', async () => {
    let quick = false
    const held = () => quick
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const draw = (scroll: boolean) => act(async () => root!.render(createElement(Probe, { tab: 'main', scroll, held })))
    await draw(true)
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    // The quick entry's sheet (the shell's own, outside the content) opens; under it the axis gives way to an empty state.
    const sheet = document.createElement('div')
    quick = true
    await act(async () => void document.body.append(sheet))
    await draw(false)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    quick = false
    await act(async () => void sheet.remove())
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('arkusz otwarty nad schowaną górą: jego przewijanie jej nie przejmuje – zamknięty arkusz nie przywraca góry; pod nim nic nie wraca (przegląd, runda 2)', async () => {
    const sheet = createElement('div', { 'data-phone-sheet': '' }, createElement('div', { 'data-testid': 'sheet-body' }))
    const draw = (children?: ReactNode, scroll = true) => act(async () => root!.render(createElement(Probe, { tab: 'main', children, scroll })))
    await mount()
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    // The block's sheet over the axis: its body scrolls by a finger.
    await draw(sheet)
    const body = document.querySelector<HTMLElement>('[data-testid="sheet-body"]')!
    scrollTo(body, 0)
    scrollTo(body, 200)
    // Closed: the axis is still down – the top stays away.
    await draw()
    expect(usePhoneChrome.getState().hidden).toBe(true)
    // The sheet again; under it the axis gives way to an empty state: nothing comes back under the sheet – it does when the sheet closes.
    await draw(sheet)
    await draw(sheet, false)
    touchAt(document.querySelector('[data-testid="sheet-body"]')!, 'touchstart')
    touchAt(document.querySelector('[data-testid="sheet-body"]')!, 'touchend')
    await nextFrame()
    expect(usePhoneChrome.getState().hidden).toBe(true)
    await draw(undefined, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('pasek przesuwany w bok (pionowo 2 px zapasu), gdy góra schowana, nie przywraca jej przy zmianie treści (przegląd, runda 2)', async () => {
    await mount('main', createElement('div', { 'data-testid': 'strip' }))
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    const strip = document.querySelector<HTMLElement>('[data-testid="strip"]')!
    Object.defineProperty(strip, 'scrollHeight', { configurable: true, value: 42 })
    Object.defineProperty(strip, 'clientHeight', { configurable: true, value: 40 })
    const at = (top: number) => {
      Object.defineProperty(strip, 'scrollTop', { configurable: true, value: top })
      act(() => void strip.dispatchEvent(new Event('scroll')))
    }
    // Sideways (its `scrollTop` the same), then the 2 px it has up and down.
    touchAt(strip, 'touchstart')
    touchAt(strip, 'touchmove')
    at(0)
    at(0)
    touchAt(strip, 'touchmove')
    at(2)
    touchAt(strip, 'touchend')
    await act(async () => void strip.append(document.createElement('span')))
    touchAt(strip, 'touchstart')
    touchAt(strip, 'touchend')
    await nextFrame()
    expect(usePhoneChrome.getState().hidden).toBe(true)
  })

  it('element z zapasem przesuwany palcem w bok, gdy góra schowana, potem zniknął – góra zostaje (przegląd, runda 3)', async () => {
    const side = createElement('div', { 'data-testid': 'side' })
    const draw = (children?: ReactNode) => act(async () => root!.render(createElement(Probe, { tab: 'main', children })))
    await mount('main', side)
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    const el = document.querySelector<HTMLElement>('[data-testid="side"]')!
    // A finger moves it sideways: its `scrollTop` stays.
    scrollTo(el, 100)
    scrollTo(el, 100)
    await draw()
    expect(usePhoneChrome.getState().hidden).toBe(true)
  })

  it('element z zapasem przewinięty z kodu, gdy góra schowana, potem zniknął – góra zostaje (przegląd, runda 3)', async () => {
    const side = createElement('div', { 'data-testid': 'side' })
    const draw = (children?: ReactNode) => act(async () => root!.render(createElement(Probe, { tab: 'main', children })))
    await mount('main', side)
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    const el = document.querySelector<HTMLElement>('[data-testid="side"]')!
    // Long after the finger: the code scrolls it (a tile into view).
    const done = later(AWAY_FLING_MS + 1)
    try {
      scrollTo(el, 100, false)
      scrollTo(el, 300, false)
    } finally {
      done()
    }
    await draw()
    expect(usePhoneChrome.getState().hidden).toBe(true)
  })

  it('koniec dotyku, którego nikt nie usłyszał (element zniknął), i przejście aplikacji w tło – przewinięcie z kodu potem nic nie chowa (przegląd, rundy 1–3)', async () => {
    await mount()
    scrollTo(box(), 0, false)
    // The finger down on an element that leaves the page before the lift: its `touchend` reaches no ancestor and no window.
    const gone = document.createElement('span')
    document.querySelector('[data-testid="root"]')!.append(gone)
    touchAt(gone, 'touchstart')
    await act(async () => void gone.remove())
    touchAt(gone, 'touchend')
    scrollTo(box(), 400, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
    // A finger moved, then the app went to the background (its lift never heard) and back.
    touchAt(box(), 'touchstart')
    touchAt(box(), 'touchmove')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    scrollTo(box(), 900, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('rozpęd po krótkim ruchu palca liczy się dłużej niż AWAY_MOVE_MS od ostatniego ruchu (przegląd, runda 4)', async () => {
    await mount()
    const now = handClock()
    try {
      scrollTo(box(), 0, false)
      // A pan of 5 px, the lift 8 ms later; then the momentum, 2 px a frame.
      fingersAt(box(), 'touchstart', 1, { x: 100, y: 400 })
      fingersAt(box(), 'touchmove', 1, { x: 100, y: 380 })
      scrollTo(box(), 5, false)
      now.at += 8
      fingersAt(box(), 'touchend', 0)
      frames(box(), now, 60, 2)
      expect(usePhoneChrome.getState().hidden).toBe(true)
    } finally {
      now.off()
    }
  })

  it('płynne przewinięcie kółkiem (klatka po klatce, dłużej niż AWAY_MOVE_MS) chowa (przegląd, runda 4)', async () => {
    await mount()
    const now = handClock()
    try {
      scrollTo(box(), 0, false)
      act(() => void box().dispatchEvent(new Event('wheel', { bubbles: true })))
      frames(box(), now, 60, 2)
      expect(usePhoneChrome.getState().hidden).toBe(true)
    } finally {
      now.off()
    }
  })

  it('dotknięcie z drżeniem palca (ruch < AWAY_SLOP_PX) nic nie chowa – ani przewinięcie z kodu w trakcie (fokus), ani po nim (przegląd, runda 4)', async () => {
    await mount()
    scrollTo(box(), 0, false)
    fingersAt(box(), 'touchstart', 1, { x: 100, y: 100 })
    fingersAt(box(), 'touchmove', 1, { x: 103, y: 104 })
    // The focus scrolls the field into view while the finger is down.
    scrollTo(box(), 400, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
    fingersAt(box(), 'touchend', 0)
    // The click's handler scrolls (a section into view) right after the lift.
    scrollTo(box(), 800, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('drżenie bez progu (palec ruszył się, puszczony) – przewinięcie z kodu z obsługi kliku tuż po nim nic nie chowa (przegląd, runda 4)', async () => {
    await mount()
    scrollTo(box(), 0, false)
    touchAt(box(), 'touchstart')
    touchAt(box(), 'touchmove')
    touchAt(box(), 'touchend')
    scrollTo(box(), 400, false)
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('dotknięcie poza treścią w trakcie rozpędu nie zatrzymuje go (przegląd, runda 4)', async () => {
    await mount()
    const outside = document.createElement('nav')
    document.body.append(outside)
    const now = handClock()
    try {
      scrollTo(box(), 0, false)
      touchAt(box(), 'touchstart')
      touchAt(box(), 'touchmove')
      scrollTo(box(), 5, false)
      touchAt(box(), 'touchend')
      frames(box(), now, 3, 2)
      // A tap on a banner (outside the content) while the axis glides on.
      touchAt(outside, 'touchstart')
      touchAt(outside, 'touchend')
      frames(box(), now, 30, 2)
      expect(usePhoneChrome.getState().hidden).toBe(true)
    } finally {
      now.off()
    }
  })

  it('drugi palec nie kasuje ruchu pierwszego – po puszczeniu obu rozpęd pierwszego chowa (przegląd, runda 4)', async () => {
    await mount()
    const outside = document.createElement('nav')
    document.body.append(outside)
    const now = handClock()
    try {
      scrollTo(box(), 0, false)
      fingersAt(box(), 'touchstart', 1, { x: 100, y: 400 })
      fingersAt(box(), 'touchmove', 1, { x: 100, y: 370 })
      scrollTo(box(), 5, false)
      fingersAt(outside, 'touchstart', 2, { x: 100, y: 370 })
      fingersAt(outside, 'touchend', 1, { x: 100, y: 370 })
      fingersAt(box(), 'touchend', 0)
      frames(box(), now, 30, 2)
      expect(usePhoneChrome.getState().hidden).toBe(true)
    } finally {
      now.off()
    }
  })

  it('góra wraca dopiero po puszczeniu ostatniego palca – nie po pierwszym z dwóch (przegląd, runda 4)', async () => {
    await mount()
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    Object.defineProperty(box(), 'scrollHeight', { configurable: true, value: 600 })
    fingersAt(box(), 'touchstart', 1)
    fingersAt(box(), 'touchstart', 2)
    fingersAt(box(), 'touchend', 1)
    await nextFrame()
    expect(usePhoneChrome.getState().hidden).toBe(true)
    fingersAt(box(), 'touchend', 0)
    await nextFrame()
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('oś zastąpiona pustym stanem pod palcem – góra wraca po jego puszczeniu, nie pod nim (przegląd, runda 4)', async () => {
    await mount()
    scrollTo(box(), 0)
    scrollTo(box(), 400)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    fingersAt(box(), 'touchstart', 1)
    await act(async () => root!.render(createElement(Probe, { tab: 'main', scroll: false })))
    expect(usePhoneChrome.getState().hidden).toBe(true)
    fingersAt(document.querySelector('[data-testid="root"]')!, 'touchend', 0)
    await nextFrame()
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })

  it('inna karta (Więcej, Telefon) – wszystko wraca', async () => {
    await mount('main')
    scrollTo(box(), 0)
    scrollTo(box(), 200)
    expect(usePhoneChrome.getState().hidden).toBe(true)
    await act(async () => root!.render(createElement(Probe, { tab: 'more' })))
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })
})
