// @vitest-environment jsdom
/**
 * The fields of a template's session in its panel (D511, D515, T1456): shown for a session by the one rule (`isSessionEntry`)
 * – also when its category's kind is not „sesja” any more – and for a block of a category of sessions; not for another block.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { planBlock } from '@shared/model/plan'
import { NY_ZONE } from '@shared/model/settings'
import { SessionFields } from '@renderer/features/templates/SessionFields'

let root: Root | null = null
let host: HTMLElement
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  host?.remove()
})

function show(block: ReturnType<typeof planBlock>, kind: 'session' | 'other' | undefined, weekdays: readonly number[] = []): HTMLElement {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root!.render(createElement(SessionFields, { block, blocks: [block], kind, weekdays, onChange: () => undefined })))
  return host
}

const days = ['yes', 'ask', 'yes', 'yes', 'yes', 'no', 'no'] as const

describe('pola sesji w panelu bloku szablonu (T1456)', () => {
  it('sesja o kategorii innego rodzaju (rodzaj zmieniony po przeniesieniu): „Według czasu” i dni są', () => {
    const b = planBlock({ id: 'ny', categoryId: 'sesja', startMin: 14 * 60, durationMin: 180, fixed: true, origin: 'template', session: { zone: NY_ZONE, markets: [], days: [...days] } })
    const el = show(b, 'other')
    expect(el.querySelector('[data-testid="block-session-zone"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="block-session-day-1"]')?.getAttribute('aria-label')).toBe('wt: pytaj rano')
  })

  it('blok kategorii sesji bez pola – „Według czasu” („zwykły blok”); zwykły blok innej kategorii – nic', () => {
    const plain = planBlock({ id: 'b', categoryId: 'sesja', startMin: 14 * 60, durationMin: 60, origin: 'template' })
    expect(show(plain, 'session').querySelector('[data-testid="block-session-zone"]')).not.toBeNull()
    act(() => root?.unmount())
    root = null
    host.remove()
    const other = planBlock({ id: 'c', categoryId: 'analiza', startMin: 14 * 60, durationMin: 60, origin: 'template' })
    expect(show(other, 'other').innerHTML).toBe('')
  })

  // D1039: a weekday the template does not make was drawn at half opacity (contrast ~2–2.7 : 1) while it stayed clickable.
  it('dzień, którego szablon nie robi: „nie dotyczy” w pełnym kontraście (bez przezroczystości), przekreślony, odpowiedź zostaje', () => {
    const b = planBlock({ id: 'ny', categoryId: 'sesja', startMin: 14 * 60, durationMin: 180, fixed: true, origin: 'template', session: { zone: NY_ZONE, markets: [], days: [...days] } })
    const el = show(b, 'session', [1, 2, 3])
    const chip = (i: number): HTMLElement => el.querySelector<HTMLElement>(`[data-testid="block-session-day-${i}"]`)!
    // Does not apply (Cz yes, Sb no): no opacity, muted text on the window's background, dashed, struck through.
    for (const i of [3, 5]) {
      const cls = chip(i).className.split(/\s+/)
      expect(cls.some((c) => c.startsWith('opacity-'))).toBe(false)
      expect(cls).toEqual(expect.arrayContaining(['line-through', 'text-muted', 'bg-bg', 'border-dashed']))
      expect(cls).not.toContain('text-lamp')
      expect(chip(i).title).toBe('Ten szablon nie robi tego dnia')
      expect(chip(i).getAttribute('aria-label')).toMatch(/^(cz|sb): /)
    }
    expect(chip(3).getAttribute('data-answer')).toBe('yes')
    expect(chip(5).getAttribute('data-answer')).toBe('no')
    // Applies: each answer keeps its own look, none struck through, none dashed.
    const yes = chip(0).className.split(/\s+/)
    expect(yes).toEqual(expect.arrayContaining(['text-lamp', 'bg-lamp-soft']))
    expect(chip(1).className.split(/\s+/)).toEqual(expect.arrayContaining(['text-sea', 'bg-sea-soft']))
    for (const i of [0, 1, 2]) expect(chip(i).className).not.toMatch(/line-through|border-dashed|opacity-/)
    expect(chip(0).title).toBe('')
  })
})
