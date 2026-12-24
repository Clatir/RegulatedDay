// @vitest-environment jsdom
/**
 * D1099: „Co nowego” on a computer is one folded line „Co nowego w wersji X ▸” that waits for „×” (as on the phone); the full notes of every
 * release are in Ustawienia → „Co nowego”.
 */
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { releases } from '@shared/changelogNotes'
import { UPDATES_OFF } from '@shared/updateView'
import { Banners } from '@renderer/app/Banners'
import { ReleasesSection } from '@renderer/features/settings/ReleasesSection'
import { useData } from '@renderer/store/data'
import { useUpdate } from '@renderer/store/update'

const LOG = readFileSync('CHANGELOG.md', 'utf8')

let root: Root | null = null
let host: HTMLElement | null = null
let actions: string[] = []
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  actions = []
  ;(window as unknown as { rd: unknown }).rd = new Proxy({ updateAction: async (a: string) => (actions.push(a), UPDATES_OFF('1.0.0', '')) } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (async () => null) })
  useData.setState({ view: null })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

async function show(el: Parameters<Root['render']>[0]): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))

describe('„Co nowego” na komputerze (D1099)', () => {
  it('jedna zwinięta linia; klik rozwija opis z pogrubieniami bez gwiazdek; „×” zamyka na tę wersję', async () => {
    useUpdate.setState({ view: { ...UPDATES_OFF('1.71.0', ''), whatsNew: { version: '1.71.0', notes: '**Plan**\n- punkt' } } })
    await show(createElement(Banners))
    const line = q('whats-new-toggle')!
    expect(line.textContent).toBe('Co nowego w wersji 1.71.0 ▸')
    expect(q('whats-new-notes')).toBeNull()
    await click(line)
    expect(q('whats-new-notes')!.textContent).toBe('Plan\n- punkt')
    expect(q('whats-new-notes')!.querySelector('strong')!.textContent).toBe('Plan')
    await click(q('whats-new-close')!)
    expect(q('whats-new')).toBeNull()
    expect(actions).toEqual(['dismissNotes'])
  })

  it('Ustawienia → „Co nowego”: wydania z CHANGELOG, najnowsze rozwinięte, starsze za przyciskiem', async () => {
    const all = releases(LOG)
    await show(createElement(ReleasesSection))
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))))
    const rows = () => [...document.querySelectorAll('[data-testid="release"]')]
    expect(rows().map((r) => r.getAttribute('data-version'))).toEqual(all.slice(0, 5).map((r) => r.version))
    expect(rows()[0]!.querySelector('button')!.getAttribute('aria-expanded')).toBe('true')
    expect(rows()[1]!.querySelector('button')!.getAttribute('aria-expanded')).toBe('false')
    expect(rows()[0]!.textContent).not.toContain('**')
    await click(q('releases-older')!)
    expect(rows()).toHaveLength(all.length)
  })
})
