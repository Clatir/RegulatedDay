// @vitest-environment jsdom
/**
 * Wspólne elementy w stylu 6a (T5750–T5753): Segmented (wybrana pozycja na miękkim akcencie, wyłączona czytelna), Toggle (36 × 20 na komputerze,
 * 32 × 18 na telefonie), Section z wierszami i Field z kontrolką po prawej (`stack` – pod etykietą; telefon – układ jak dotąd), ReadOnlyMark bez kapitalików.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { Field, ReadOnlyMark, Section, Segmented, Toggle } from '@renderer/components/ui'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})
function draw(node: ReactNode, compact = false): HTMLElement {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
  return host
}
const classes = (el: Element | null | undefined) => (el?.getAttribute('class') ?? '').split(/\s+/)

describe('Segmented (6a)', () => {
  it('wybrana pozycja: miękki akcent i tekst, nie sam akcent; wyłączona: tło najechania, kursor, tekst przygaszony, bez przezroczystości', () => {
    const h = draw(
      createElement(Segmented<string>, {
        value: 'b',
        options: [
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
          { value: 'c', label: 'C', disabled: true }
        ],
        onChange: () => undefined
      })
    )
    const [a, b, c] = Array.from(h.querySelectorAll('button'))
    expect(classes(b)).toEqual(expect.arrayContaining(['bg-accent-soft', 'text-fg', 'font-medium']))
    expect(classes(b)).not.toContain('text-lamp')
    expect(classes(a)).toContain('text-muted')
    expect(classes(c)).toEqual(expect.arrayContaining(['cursor-not-allowed', 'bg-hover', 'text-muted']))
    expect(classes(c)).not.toContain('opacity-50')
    expect(classes(c).some((x) => x.startsWith('opacity'))).toBe(false)
    expect(classes(h.firstElementChild)).toEqual(expect.arrayContaining(['rounded-lg', 'border']))
  })
})

describe('Toggle (6a)', () => {
  it('włączony: akcent i kciuk on-accent; wyłączony: tło linii; komputer 36 × 20, telefon 32 × 18', () => {
    const on = draw(createElement(Toggle, { checked: true, onChange: () => undefined, label: 'włączone' }))
    const sw = on.querySelector('[role=switch]')!
    expect(classes(sw)).toEqual(expect.arrayContaining(['bg-accent', 'border-accent', 'h-[20px]', 'w-[36px]']))
    expect(classes(sw.firstElementChild)).toContain('bg-on-accent')
    act(() => root!.unmount())
    host!.remove()
    const off = draw(createElement(Toggle, { checked: false, onChange: () => undefined, label: 'wyłączone' }), true)
    const sw2 = off.querySelector('[role=switch]')!
    expect(classes(sw2)).toEqual(expect.arrayContaining(['bg-line', 'h-[18px]', 'w-[32px]']))
    expect(classes(sw2)).not.toContain('bg-accent')
  })

  it('poza kontekstem telefonu (ustawienia telefonu) rozmiar 32 × 18 daje klasa `phone:` – html[data-phone] (T5874)', () => {
    const h = draw(createElement(Toggle, { checked: true, onChange: () => undefined, label: 'x' }))
    const sw = h.querySelector('[role=switch]')!
    expect(classes(sw)).toEqual(expect.arrayContaining(['h-[20px]', 'w-[36px]', 'phone:h-[18px]', 'phone:w-[32px]']))
    expect(classes(sw.firstElementChild)).toEqual(expect.arrayContaining(['phone:top-[3px]', 'phone:h-[10px]', 'phone:w-[10px]', 'phone:left-[17px]']))
  })

  it('wyłączony przełącznik: napis przygaszony tekstem, nie przezroczystością całości', () => {
    const h = draw(createElement(Toggle, { checked: false, disabled: true, onChange: () => undefined, label: 'x' }))
    expect(classes(h.querySelector('label'))).toContain('text-muted')
    expect(classes(h.querySelector('label'))).not.toContain('opacity-50')
  })
})

describe('Section rows i Field (ustawienia)', () => {
  const body = (stack = false) =>
    createElement(Section, {
      title: 'Wygląd',
      rows: true,
      'data-testid': 's',
      children: createElement(Field, { label: 'Tryb', hint: 'opis', stack, 'data-testid': 'field-x', children: createElement('button', { type: 'button' }, 'ok') })
    })

  it('komputer: wiersz – nazwa i opis z lewej, kontrolka w data-row-control, opis z data-hint', () => {
    const h = draw(body())
    expect(h.querySelector('[data-rowcard]')).not.toBeNull()
    const field = h.querySelector('[data-testid="field-x"]')!
    expect(field.querySelector('[data-row-control] button')).not.toBeNull()
    expect(field.querySelector('[data-hint]')?.textContent).toBe('opis')
    expect(classes(field)).toContain('justify-between')
  })

  it('`stack` zostawia etykietę nad kontrolką (siatka jak dotąd)', () => {
    const h = draw(body(true))
    const field = h.querySelector('[data-testid="field-x"]')!
    expect(field.querySelector('[data-row-control]')).toBeNull()
    expect(classes(field)).toContain('grid')
    expect(field.querySelector('[data-hint]')?.textContent).toBe('opis')
  })

  it('telefon: bez wierszy – karta i pole jak dotąd', () => {
    const h = draw(body(), true)
    expect(h.querySelector('[data-rowcard]')).toBeNull()
    expect(h.querySelector('[data-row-control]')).toBeNull()
    expect(classes(h.querySelector('[data-testid="field-x"]'))).toContain('grid-cols-1')
  })

  it('nagłówek karty: 14 px na komputerze, 13 px na telefonie (gęsty nagłówek ≤ 32 px, D901, T5874)', () => {
    const h = draw(createElement(Section, { title: 'T', children: createElement('p', null, 'x') }))
    expect(classes(h.querySelector('h2'))).toEqual(expect.arrayContaining(['text-[14px]', 'phone:text-[13px]']))
  })

  it('Section bez `rows` nie zmienia układu treści', () => {
    const h = draw(createElement(Section, { title: 'T', children: createElement('p', null, 'x') }))
    expect(h.querySelector('[data-rowcard]')).toBeNull()
    expect(classes(h.querySelector('section'))).toEqual(expect.arrayContaining(['rounded-lg', 'border-line', 'bg-panel']))
  })
})

describe('ReadOnlyMark', () => {
  it('bez kapitalików i rozstrzelenia (6a), kolor niebezpieczeństwa', () => {
    const h = draw(createElement(ReadOnlyMark, { why: 'folder' }))
    const c = classes(h.querySelector('[data-testid="read-only"]'))
    expect(c).not.toContain('uppercase')
    expect(c).not.toContain('tracking-wide')
    expect(c).toContain('text-danger')
  })
})
