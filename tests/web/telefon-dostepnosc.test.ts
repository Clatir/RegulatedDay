// @vitest-environment jsdom
// Paczka H (D1005, D1007): nagłówek dnia skraca się, gdy nie mieści się w wierszu; arkusz ma nazwę z nagłówka; fokus arkusza (wejście, krążenie Tab, powrót).
import { act, createElement, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Sheet } from '@renderer/components/sheet'
import { CompactContext } from '@renderer/components/compact'
import { ContextMenu } from '@renderer/components/ContextMenu'
import { DayTitle } from '@renderer/features/today/TodayPage'
import { IN_DIALOG } from '@renderer/lib/outside'
import { restoreFocus, tabStops, useDialogFocus } from '@renderer/lib/useDialogFocus'
import { reserveTileProps } from '@renderer/features/plan/ReserveCauseHint'
import { TileFit } from '@renderer/features/plan/TileFit'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.documentElement.removeAttribute('data-text-scaled')
  vi.unstubAllGlobals()
  host?.remove()
  root = host = null
  vi.restoreAllMocks()
})
function mount(node: Parameters<Root['render']>[0]): HTMLElement {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(node))
  return host
}

describe('nagłówek dnia w wierszu telefonu (D1005)', () => {
  // jsdom nie liczy układu: szerokość tekstu = 8 px na znak, miejsce w przycisku = `room`.
  function narrow(room: number) {
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
      return (this.textContent ?? '').length * 8
    })
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => room)
  }
  const forms = ['Dziś, niedz. 6.12', 'Dziś 6.12']
  const visible = (h: HTMLElement) => h.querySelector('[data-testid="day-title-text"]')!.textContent
  const render = () => mount(createElement(DayTitle, { compact: true, isToday: true, onToday: () => undefined, shorter: forms, children: 'Dziś, niedziela 06.12.2026' }))

  it('mieści się cały – pełny tekst', () => {
    narrow(300)
    expect(render().querySelector('[data-testid="day-title"]')!.textContent).toBe('Dziś, niedziela 06.12.2026')
  })
  it('nie mieści się – pierwsza krótsza forma, która się mieści', () => {
    narrow(160)
    expect(visible(render())).toBe('Dziś, niedz. 6.12')
  })
  it('bardzo wąski wiersz – najkrótsza forma', () => {
    narrow(90)
    expect(visible(render())).toBe('Dziś 6.12')
  })
  it('nazwa przycisku po skróceniu zaczyna się od widocznego tekstu (WCAG 2.5.3) i zawiera pełną datę; pełna forma – bez dubla', () => {
    narrow(90)
    const t = render().querySelector('[data-testid="day-title"]')!
    expect(t.getAttribute('aria-label')).toBeNull()
    expect(t.textContent).toBe('Dziś 6.12, niedziela 06.12.2026')
    narrow(300)
    act(() => root!.unmount())
    host!.remove()
    const full = render().querySelector('[data-testid="day-title"]')!
    expect(full.textContent).toBe('Dziś, niedziela 06.12.2026')
  })
  it('inny dzień po skróceniu: „6.12, sobota 05.12.2026” – bez „Dziś, ”', () => {
    narrow(30)
    const h = mount(createElement(DayTitle, { compact: true, isToday: false, onToday: () => undefined, shorter: ['sob. 5.12', '5.12'], children: 'sobota 05.12.2026' }))
    expect(h.querySelector('[data-testid="day-title"]')!.textContent).toBe('5.12, sobota 05.12.2026')
  })
  it('komputer: tekst bez skracania', () => {
    narrow(40)
    const h = mount(createElement(DayTitle, { compact: false, isToday: true, onToday: () => undefined, shorter: forms, children: 'Dziś, niedziela 06.12.2026' }))
    expect(h.querySelector('[data-testid="day-title"]')!.textContent).toBe('Dziś, niedziela 06.12.2026')
  })
})

describe('arkusz jako okno (D1007)', () => {
  it('Sheet z tytułem: role dialog, aria-modal i nazwa z nagłówka (aria-labelledby)', () => {
    const h = mount(createElement(Sheet, { title: 'Skopiuj dzień', children: 'x' }))
    const d = h.querySelector('[role="dialog"]')!
    expect(d.getAttribute('aria-modal')).toBe('true')
    const id = d.getAttribute('aria-labelledby')!
    expect(id).toBeTruthy()
    expect(h.querySelector(`#${CSS.escape(id)}`)!.textContent).toBe('Skopiuj dzień')
  })
  it('Sheet z własnym aria-label: bez aria-labelledby', () => {
    const h = mount(createElement(Sheet, { title: 'Tytuł', 'aria-label': 'Menu dnia', children: 'x' }))
    const d = h.querySelector('[role="dialog"]')!
    expect(d.getAttribute('aria-label')).toBe('Menu dnia')
    expect(d.getAttribute('aria-labelledby')).toBeNull()
  })
  it('okno bez znaczników „bare” jest oknem dla reguły „poza” (IN_DIALOG), arkusz z data-bare-dialog – nie', () => {
    const a = document.createElement('div')
    a.setAttribute('role', 'dialog')
    const b = document.createElement('div')
    b.setAttribute('role', 'dialog')
    b.setAttribute('data-bare-dialog', '')
    expect(a.matches(IN_DIALOG)).toBe(true)
    expect(b.matches(IN_DIALOG)).toBe(false)
  })
})

describe('fokus arkusza (D1007, useDialogFocus)', () => {
  function Box() {
    const ref = useRef<HTMLDivElement>(null)
    useDialogFocus(ref)
    return createElement('div', { ref, tabIndex: -1, role: 'dialog', 'aria-modal': 'true', 'data-testid': 'box' }, createElement('button', { 'data-testid': 'a' }, 'a'), createElement('button', { 'data-testid': 'b' }, 'b'), createElement('button', { 'data-testid': 'c' }, 'c'))
  }
  const tab = (shift = false) => {
    const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true })
    document.dispatchEvent(e)
    return e
  }
  // jsdom nie ma układu: wszystko jest „widoczne”.
  const visible = () => vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body)

  it('po otwarciu fokus jest w arkuszu; Tab z ostatniego przechodzi na pierwszy, Shift+Tab z pierwszego na ostatni; po zamknięciu wraca', () => {
    visible()
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const h = mount(createElement(Box))
    const box = h.querySelector<HTMLElement>('[data-testid="box"]')!
    expect(document.activeElement).toBe(box)
    const [a, b, c] = ['a', 'b', 'c'].map((id) => h.querySelector<HTMLElement>(`[data-testid="${id}"]`)!)
    c!.focus()
    expect(tab().defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(a)
    expect(tab(true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(c)
    b!.focus()
    // W środku też krok aplikacji (T5534: WebKit przy Tab pomija przyciski – jego krok wychodził z arkusza).
    expect(tab().defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(c)
    expect(tab(true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(b)
    act(() => root!.unmount())
    root = null
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('T5534: dotknięcie przycisku nie dało mu fokusu (WebKit) – po zamknięciu fokus wraca do naciśniętego przycisku', () => {
    visible()
    const opener = document.createElement('button')
    opener.append(document.createElement('span'))
    document.body.append(opener)
    ;(document.activeElement as HTMLElement | null)?.blur()
    opener.firstElementChild!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(document.activeElement).toBe(document.body)
    mount(createElement(Box))
    act(() => root!.unmount())
    root = null
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('T5534: naciśnięcie sprzed chwili (stare) nie jest źródłem – fokus zostaje na body', () => {
    visible()
    vi.useFakeTimers()
    try {
      const opener = document.createElement('button')
      document.body.append(opener)
      ;(document.activeElement as HTMLElement | null)?.blur()
      opener.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      vi.advanceTimersByTime(5000)
      mount(createElement(Box))
      act(() => root!.unmount())
      root = null
      expect(document.activeElement).not.toBe(opener)
      opener.remove()
    } finally {
      vi.useRealTimers()
    }
  })

  it('T5534: Tab obsłużony przez pole (lista notatki – preventDefault) zostaje polu; z tekstu notatki (contenteditable) krok do następnego elementu, nie na początek', () => {
    visible()
    function WithText() {
      const ref = useRef<HTMLDivElement>(null)
      useDialogFocus(ref)
      return createElement(
        'div',
        { ref, tabIndex: -1, role: 'dialog', 'aria-modal': 'true', 'data-testid': 'box' },
        createElement('button', { 'data-testid': 'a' }, 'a'),
        createElement('div', { contentEditable: true, suppressContentEditableWarning: true, 'data-testid': 'text' }, 'notatka'),
        createElement('button', { 'data-testid': 'c' }, 'c')
      )
    }
    const h = mount(createElement(WithText))
    const [a, text, c] = ['a', 'text', 'c'].map((id) => h.querySelector<HTMLElement>(`[data-testid="${id}"]`)!)
    text!.focus()
    // Pole samo obsłużyło Tab (wcięcie listy): arkusz go nie rusza.
    const own = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    text!.addEventListener('keydown', (e) => e.preventDefault(), { once: true })
    text!.dispatchEvent(own)
    expect(document.activeElement).toBe(text)
    // Pole nie obsłużyło: krok do „c” (za tekstem), Shift+Tab – do „a”.
    text!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(c)
    text!.focus()
    text!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(a)
  })

  it('T5534: menu telefonu (arkusz, który sam zatrzymuje klawisze) – Tab z ostatniej pozycji wraca w arkusz, ze środka idzie do następnej', () => {
    visible()
    mount(
      createElement(
        CompactContext.Provider,
        { value: true },
        createElement(ContextMenu, { title: 'Menu', label: 'Menu dnia', at: { x: 10, y: 10 }, items: [{ label: 'A', testId: 'm-a' }, { label: 'B', testId: 'm-b' }, { label: 'C', testId: 'm-c' }], onClose: () => undefined, testId: 'm' })
      )
    )
    const [a, b, c] = ['m-a', 'm-b', 'm-c'].map((id) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!)
    const sheet = a!.closest<HTMLElement>('[role="dialog"]')!
    const press = (el: HTMLElement) => {
      const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      act(() => void el.dispatchEvent(e))
      return e
    }
    b!.focus()
    expect(press(b!).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(c)
    expect(press(c!).defaultPrevented).toBe(true)
    expect(sheet.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(c)
  })

  it('T5534: przystanki Tab jak w przeglądarce – bez tabindex=-1, z grupy opcji tylko zaznaczona, tekst notatki jednym przystankiem', () => {
    visible()
    const box = document.createElement('div')
    box.innerHTML =
      '<button data-k="a">a</button><button tabindex="-1" data-k="mark">m</button>' +
      '<input type="radio" name="r" data-k="r1"><input type="radio" name="r" data-k="r2" checked><input type="radio" name="s" data-k="s1"><input type="radio" name="s" data-k="s2">' +
      '<div contenteditable="true" data-k="text"><p>x</p><label contenteditable="false"><input type="checkbox" data-k="task"></label></div><button data-k="z">z</button>'
    document.body.append(box)
    expect(tabStops(box).map((x) => x.getAttribute('data-k'))).toEqual(['a', 'r2', 's1', 'text', 'z'])
    box.remove()
  })

  it('T5534: okno w arkuszu (powiększona notatka – role dialog) ma swój Tab: arkusz go nie rusza', () => {
    visible()
    function Nested() {
      const ref = useRef<HTMLDivElement>(null)
      useDialogFocus(ref)
      return createElement(
        'div',
        { ref, tabIndex: -1, role: 'dialog', 'aria-modal': 'true', 'data-testid': 'box' },
        createElement('button', { 'data-testid': 'a' }, 'a'),
        createElement('div', { role: 'dialog', 'aria-modal': true }, createElement('button', { 'data-testid': 'n1' }, 'n1'), createElement('button', { 'data-testid': 'n2' }, 'n2'))
      )
    }
    const h = mount(createElement(Nested))
    const n1 = h.querySelector<HTMLElement>('[data-testid="n1"]')!
    n1.focus()
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    n1.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(n1)
  })

  it('T5534: fokus oddany po arkuszu (restoreFocus) nie otwiera podpowiedzi kafelka; fokus z klawiatury – otwiera', () => {
    const shown: string[] = []
    const hint = { show: (key: string) => shown.push(key), hide: () => undefined, rest: () => undefined, open: null } as unknown as Parameters<typeof reserveTileProps>[0]
    const props = reserveTileProps(hint, 'r1', { kind: 'x' } as unknown as Parameters<typeof reserveTileProps>[2], () => false) as { onFocus: (e: unknown) => void }
    const tile = document.createElement('button')
    document.body.append(tile)
    tile.addEventListener('focus', (ev) => props.onFocus({ type: 'focus', currentTarget: tile, nativeEvent: ev }))
    restoreFocus(tile)
    expect(shown).toEqual([])
    tile.blur()
    tile.focus()
    expect(shown).toEqual(['r1'])
    tile.remove()
  })

  it('T5534: grupa opcji bez zaznaczonej, pierwsza ukryta – przystankiem pierwsza widoczna', () => {
    visible()
    const box = document.createElement('div')
    box.innerHTML = '<input type="radio" name="g" tabindex="-1" data-k="g1"><input type="radio" name="g" data-k="g2"><input type="radio" name="g" data-k="g3">'
    document.body.append(box)
    expect(tabStops(box).map((x) => x.getAttribute('data-k'))).toEqual(['g2'])
    box.remove()
  })

  it('T5534: Ctrl / Alt / Cmd+Tab zostaje systemowi', () => {
    visible()
    const h = mount(createElement(Box))
    const b = h.querySelector<HTMLElement>('[data-testid="b"]')!
    b.focus()
    for (const mod of ['ctrlKey', 'altKey', 'metaKey'] as const) {
      const e = new KeyboardEvent('keydown', { key: 'Tab', [mod]: true, bubbles: true, cancelable: true })
      b.dispatchEvent(e)
      expect(e.defaultPrevented, mod).toBe(false)
      expect(document.activeElement).toBe(b)
    }
  })

  it('fokus na body (przycisk zniknął): Tab wraca do arkusza', () => {
    visible()
    const h = mount(createElement(Box))
    ;(document.activeElement as HTMLElement).blur()
    expect(tab().defaultPrevented).toBe(true)
    expect(h.querySelector('[data-testid="box"]')!.contains(document.activeElement)).toBe(true)
  })

  it('okno nad arkuszem ma własny fokus: arkusz pod spodem go nie rusza', () => {
    visible()
    const h = mount(createElement(Box))
    const over = document.createElement('div')
    over.setAttribute('role', 'dialog')
    over.setAttribute('aria-modal', 'true')
    const inner = document.createElement('button')
    over.append(inner)
    document.body.append(over)
    inner.focus()
    expect(tab().defaultPrevented).toBe(false)
    expect(h.querySelector('[data-testid="box"]')!.contains(document.activeElement)).toBe(false)
    over.remove()
  })
})

describe('TileFit (D1005): jeden obserwator na kafelek, pomiar tylko gdy zmienił się tekst kafelka', () => {
  it('kilka renderów bez zmiany danych: jeden ResizeObserver i jeden pomiar; zmiana nazwy – kolejny pomiar', () => {
    document.documentElement.setAttribute('data-text-scaled', '')
    let created = 0
    class RO {
      constructor(public cb: () => void) {
        created++
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', RO)
    const measured = vi.spyOn(window, 'getComputedStyle')
    const tile = (name: string) =>
      createElement('button', { 'data-tile-id': 'x' }, createElement('div', null, createElement('span', { 'data-tile-name': '' }, name)), createElement(TileFit, { lines: 2 }))
    const h = mount(tile('Obiad'))
    const calls = measured.mock.calls.length
    expect(created).toBe(1)
    expect(calls).toBeGreaterThan(0)
    for (let k = 0; k < 4; k++) act(() => root!.render(tile('Obiad')))
    expect(created, 'the observers').toBe(1)
    expect(measured.mock.calls.length, 'the measures').toBe(calls)
    act(() => root!.render(tile('Obiad w domu')))
    expect(measured.mock.calls.length, 'a new name is measured').toBeGreaterThan(calls)
    expect(h.querySelector('[data-tile-id]')).not.toBeNull()
  })

  it('przełączenie rozmiaru tekstu (atrybut) bez zmiany tekstu kafelka mierzy od nowa – zdejmuje znaczniki przy 100 %', () => {
    document.documentElement.setAttribute('data-text-scaled', '')
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    const tile = () => createElement('button', { 'data-tile-id': 'x' }, createElement('div', null, createElement('span', { 'data-tile-name': '' }, 'Obiad')), createElement(TileFit, { lines: 2 }))
    const h = mount(tile())
    const el = h.querySelector<HTMLElement>('[data-tile-id]')!
    el.setAttribute('data-fit-bars', 'off')
    const removed = vi.spyOn(Element.prototype, 'removeAttribute')
    act(() => root!.render(tile()))
    expect(removed, 'the same state is not measured again').not.toHaveBeenCalledWith('data-fit-bars')
    document.documentElement.removeAttribute('data-text-scaled')
    act(() => root!.render(tile()))
    expect(removed).toHaveBeenCalledWith('data-fit-bars')
    expect(el.hasAttribute('data-fit-bars')).toBe(false)
  })
})
