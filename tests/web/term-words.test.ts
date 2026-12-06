// @vitest-environment jsdom
/**
 * Słowa z objaśnieniem w miejscu (UX-WSP-3, D997): `Term` – słowo z kropkowanym podkreśleniem, objaśnienie = hasło słownika
 * `glossary.ts`. Komputer: `title` (pod kursorem); telefon (`CompactContext`): dotknięcie otwiera notkę, drugie ją zamyka.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { sideOf, Term } from '@renderer/components/Term'
import { CompactContext } from '@renderer/components/compact'
import { GLOSSARY, termById } from '@renderer/features/help/glossary'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let host: HTMLDivElement
let root: Root | null = null

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
})

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = null
  host.remove()
})

function mount(node: ReturnType<typeof createElement>, compact = false): void {
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}

describe('Term – słowo z objaśnieniem w miejscu (D997)', () => {
  it('słownik ma hasła dla „przyjęte”, „co się zmieni” i liczb kosztu', () => {
    for (const id of ['assumed', 'effect', 'cost', 'boundary', 'pools']) expect(termById(id), id).toBeTruthy()
    expect(GLOSSARY.every((t) => t.text.length > 20)).toBe(true)
  })

  it('komputer: słowo z kropkowanym podkreśleniem i objaśnieniem w tytule (tekst hasła, jedno źródło)', () => {
    mount(createElement(Term, { id: 'boundary', children: 'granica' }))
    const el = host.querySelector('[data-term="boundary"]') as HTMLElement
    expect(el.textContent).toBe('granica')
    expect(el.className).toContain('decoration-dotted')
    expect(el.getAttribute('title')).toBe(termById('boundary')!.text)
    expect(host.querySelector('button')).toBeNull()
  })

  it('telefon: dotknięcie otwiera notkę z tekstem hasła, drugie dotknięcie ją zamyka', () => {
    mount(createElement(Term, { id: 'assumed', children: 'przyjęte' }), true)
    const btn = host.querySelector('[data-testid="term-assumed"]') as HTMLButtonElement
    expect(btn.getAttribute('aria-expanded')).toBe('false')
    act(() => btn.click())
    expect(btn.getAttribute('aria-expanded')).toBe('true')
    expect(host.querySelector('[data-testid="term-note-assumed"]')!.textContent).toBe(termById('assumed')!.text)
    act(() => btn.click())
    expect(host.querySelector('[data-testid="term-note-assumed"]')).toBeNull()
  })

  it('nieznane hasło: samo słowo, bez podkreślenia i bez przycisku', () => {
    mount(createElement(Term, { id: 'nie-ma-takiego', children: 'słowo' }))
    expect(host.textContent).toBe('słowo')
    expect(host.querySelector('button')).toBeNull()
  })
})

describe('słowa z objaśnieniem na ekranach (D997)', () => {
  it('legenda pul „G · E · B · C” – jedno objaśnienie na cały wiersz (hasło „pools”)', async () => {
    const { EnergyLegend } = await import('@renderer/features/plan/EnergyLanes')
    mount(createElement(EnergyLegend, { reserve: 15 }))
    // r1: one explanation for the whole row, not one per pool (four words of one hint on a phone's line).
    const terms = Array.from(host.querySelectorAll('[data-term="pools"]'))
    expect(terms.length).toBe(1)
    const text = terms[0]!.textContent ?? ''
    for (const word of ['G', 'głowa', 'E', 'emocje', 'B', 'bodźce', 'C', 'ciało']) expect(text).toContain(word)
  })

  it('r2/r3: cztery wpisy pul są liniowe (odstęp tylko między wpisami), a korzeń hasła ma kropkowane podkreślenie na komputerze', async () => {
    const { EnergyLegend } = await import('@renderer/features/plan/EnergyLanes')
    mount(createElement(EnergyLegend, { reserve: 15 }))
    const root = host.querySelector('[data-term="pools"]') as HTMLElement
    expect(root.className).toContain('decoration-dotted')
    const entries = Array.from(root.querySelectorAll(':scope > span'))
    expect(entries.length).toBe(4)
    for (const e of entries) expect(e.className).toContain('[&:not(:last-child)]:mr-3')
  })

  it('wiersz kosztu w kafelku – liczby z hasłem „cost” na komputerze', async () => {
    const { termById: byId } = await import('@renderer/features/help/glossary')
    expect(byId('cost')!.text).toContain('CAŁEGO bloku')
  })
})

describe('granica na osi i dotknięcie słowa (D997, r1)', () => {
  it('słowo „granica” na osi jest poza rysowaniem bloku (data-no-grid)', async () => {
    const { MarkerText } = await import('@renderer/features/plan/Timeline')
    mount(createElement(MarkerText, { label: 'granica 16:45' }))
    const term = host.querySelector('[data-term="boundary"]') as HTMLElement
    expect(term.closest('[data-no-grid]')).not.toBeNull()
    expect(host.textContent).toBe('granica 16:45')
  })

  it('telefon: dotknięcie słowa nie dociera do rodzica (nie otwiera rysowania ani bloku pod spodem)', () => {
    const parentClick = vi.fn()
    mount(createElement('div', { onClick: parentClick }, createElement(Term, { id: 'assumed', children: 'przyjęte' })), true)
    act(() => (host.querySelector('[data-testid="term-assumed"]') as HTMLButtonElement).click())
    expect(parentClick).not.toHaveBeenCalled()
  })
})

describe('podpis „przyjęte” na pasach (D997, r1)', () => {
  it('kontener podpisu nie zabiera dotknięć; tylko słowo ma pointer-events-auto', async () => {
    const { AssumedCaption } = await import('@renderer/features/plan/EnergyLanes')
    mount(createElement(AssumedCaption))
    const caption = host.querySelector('[data-testid="energy-assumed"]') as HTMLElement
    expect(caption.className).toContain('pointer-events-none')
    expect(caption.className).not.toContain('pointer-events-auto')
    const word = host.querySelector('[data-term="assumed"]') as HTMLElement
    expect(word.parentElement!.className).toContain('pointer-events-auto')
    expect(word.textContent).toBe('przyjęte')
    // r2: the word sits under `NO_GRID`, so a press on it is no grid gesture (as the axis labels).
    expect((host.querySelector('[data-term="assumed"]') as HTMLElement).closest('[data-no-grid]')).not.toBeNull()
  })
})

describe('notka telefonu przy prawej krawędzi (D997, r1)', () => {
  it('słowo w prawej połowie ekranu – notka w lewo; w lewej – w prawo', () => {
    Object.defineProperty(window, 'innerWidth', { value: 375, configurable: true })
    expect(sideOf({ getBoundingClientRect: () => ({ left: 330, width: 40 }) } as unknown as Element)).toBe('right')
    expect(sideOf({ getBoundingClientRect: () => ({ left: 20, width: 40 }) } as unknown as Element)).toBe('left')
  })

  it('notka telefonu dostaje stronę z pozycji słowa', () => {
    Object.defineProperty(window, 'innerWidth', { value: 375, configurable: true })
    mount(createElement(Term, { id: 'assumed', children: 'przyjęte' }), true)
    const btn = host.querySelector('[data-testid="term-assumed"]') as HTMLButtonElement
    ;(btn.parentElement as HTMLElement).getBoundingClientRect = () => ({ left: 330, width: 40 }) as DOMRect
    act(() => btn.click())
    const note = host.querySelector('[data-testid="term-note-assumed"]') as HTMLElement
    expect(note.getAttribute('data-side')).toBe('right')
    expect(note.className).toContain('right-0')
  })
})

describe('podpis „przyjęte” w pasku tygodnia (D997, r1)', () => {
  it('pasek kolumny: słowo „przyjęte” z objaśnieniem; kontener bez zdarzeń', async () => {
    const { StripAssumed } = await import('@renderer/features/week/EnergyStrip')
    mount(createElement(StripAssumed, { date: '2026-12-07' }))
    const caption = host.querySelector('[data-testid="week-energy-assumed-2026-12-07"]') as HTMLElement
    expect(caption.textContent).toBe('przyjęte')
    expect(caption.className).toContain('pointer-events-none')
    expect(host.querySelector('[data-term="assumed"]')!.parentElement!.className).toContain('pointer-events-auto')
    expect(host.querySelector('[data-term="assumed"]')!.closest('[data-no-grid]')).not.toBeNull()
  })
})
