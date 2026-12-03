// @vitest-environment jsdom
/**
 * The two versions of a field question named by their devices (P-6, D836, T4483): a question with `sides` (the phone's own
 * copy `-IPHONE-`) says „ten telefon: …” and the computer's name instead of „tutaj: …” / „tam: …”; a question without them
 * (every question on a PC – D836: unchanged) keeps „tutaj” / „tam”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { DataView, EditQuestion } from '@shared/api'
import { newerChoices, QuestionsBanner } from '@renderer/app/Questions'
import { useData } from '@renderer/store/data'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useData.setState({ view: null })
})

/** The dialog of the questions opened, its text with spaces as one. */
async function dialogText(questions: EditQuestion[]): Promise<string> {
  useData.setState({ view: { status: 'open', questions } as unknown as DataView })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(QuestionsBanner)))
  const open = document.querySelector('[data-testid="questions-open"]')
  expect(open).not.toBeNull()
  await act(async () => void open!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  return (document.querySelector('[data-testid="questions"]')?.textContent ?? '').replace(/\s+/g, ' ')
}

const question = (extra: Partial<EditQuestion> = {}): EditQuestion => ({
  id: 'copy:requests/r1-IPHONE-20261021T100000.json',
  rel: 'requests/r1.json',
  kind: 'conflict',
  at: 1,
  theirsAt: 2,
  fields: [{ path: ['title'], mine: 'Wymienić filtr w kuchni', theirs: 'Wymienić filtr wody' }],
  ...extra
})

describe('podpisy wersji w pytaniu o konflikt (D836)', () => {
  it('z `sides` (telefon, własna kopia): „ten telefon: …” i nazwa komputera zamiast „tutaj” / „tam”', async () => {
    const text = await dialogText([question({ sides: { mine: 'ten telefon', theirs: 'PC-DOM' } })])
    expect(text).toContain('ten telefon: Wymienić filtr w kuchni')
    expect(text).toContain('PC-DOM: Wymienić filtr wody')
    expect(text).not.toContain('tutaj:')
    expect(text).not.toContain('tam:')
  })

  it('bez `sides` (każde pytanie na komputerze): „tutaj” / „tam” jak dotąd', async () => {
    const text = await dialogText([question()])
    expect(text).toContain('tutaj: Wymienić filtr w kuchni')
    expect(text).toContain('tam: Wymienić filtr wody')
  })

  it('pytanie o usunięcie rekordu zmienionego gdzie indziej (telefon, D884): „gdy usuwałeś” i „<komputer> teraz”, bez „tam”', async () => {
    const text = await dialogText([question({ id: 'e1', kind: 'changed', sides: { mine: 'ten telefon', theirs: 'PC-DOM' } })])
    expect(text).toContain('gdy usuwałeś: Wymienić filtr w kuchni')
    expect(text).toContain('PC-DOM teraz: Wymienić filtr wody')
    expect(text).not.toContain('tam teraz:')
  })
})

describe('„Przyjmij nowsze” (T4487)', () => {
  it('wybór folderu (`newer`) ma pierwszeństwo przed czasami; bez niego – „tam” tylko, gdy ściśle później', () => {
    expect(newerChoices([question({ at: 5, theirsAt: 5, newer: 'theirs' })])).toEqual([{ id: question().id, choice: 'theirs' }])
    expect(newerChoices([question({ at: 1, theirsAt: 9, newer: 'mine' })])).toEqual([{ id: question().id, choice: 'mine' }])
    expect(newerChoices([question({ at: 5, theirsAt: 5 })])).toEqual([{ id: question().id, choice: 'mine' }])
    expect(newerChoices([question({ at: 5, theirsAt: 6 })])).toEqual([{ id: question().id, choice: 'theirs' }])
  })
})
