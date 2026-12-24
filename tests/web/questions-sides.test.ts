// @vitest-environment jsdom
/**
 * The two versions of a field question named by their devices (P-6, D836, T4483): a question with `sides` (the phone's own
 * copy `-IPHONE-`) says „ten telefon: …” and the computer's name instead of „tutaj: …” / „tam: …”; a question without them
 * (every question on a PC – D836: unchanged) keeps „tutaj” / „tam”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataView, EditQuestion } from '@shared/api'
import { newerChoices, QuestionsBanner } from '@renderer/app/Questions'
import { CompactContext } from '@renderer/components/compact'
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

/** The dialog of the questions opened (`phone` – inside the phone's window), its text with spaces as one. */
async function dialogText(questions: EditQuestion[], phone = false): Promise<string> {
  useData.setState({ view: { status: 'open', questions } as unknown as DataView })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: phone }, createElement(QuestionsBanner))))
  const open = document.querySelector('[data-testid="questions-open"]')
  expect(open).not.toBeNull()
  await act(async () => void open!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  return (document.querySelector('[data-testid="questions"]')?.textContent ?? '').replace(/\s+/g, ' ')
}

const textOf = (sel: string) => (document.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ')
const buttons = () => [...document.querySelectorAll('[data-testid="questions"] button')].map((b) => b.textContent)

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

describe('telefon: przyciski i okno nazwami urządzeń, bez „innego komputera” (przegląd TELN3)', () => {
  it('własna kopia A wobec pliku B, który ten telefon zapisał później: „Zostaw: ten telefon” zostawia A, „Przyjmij: ten telefon (teraz)” – B', async () => {
    const resolve = vi.fn(async () => undefined)
    ;(window as unknown as { rd: unknown }).rd = { resolve, dataView: async () => Promise.reject(new Error('brak')) }
    const all = await dialogText([question({ sides: { mine: 'ten telefon', theirs: 'ten telefon (teraz)' }, fields: [{ path: ['title'], mine: 'A', theirs: 'B' }] })], true)
    expect(all).toContain('ten telefon: A')
    expect(all).toContain('ten telefon (teraz): B')
    expect(buttons()).toContain('Zostaw: ten telefon')
    expect(buttons()).toContain('Przyjmij: ten telefon (teraz)')
    expect(all).not.toContain('Zostaw moje')
    expect(all).not.toContain('innego komputera')
    const take = [...document.querySelectorAll('[data-testid="questions"] button')].find((b) => b.textContent === 'Przyjmij: ten telefon (teraz)')!
    await act(async () => void take.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(resolve).toHaveBeenCalledExactlyOnceWith(question().id, 'theirs')
  })

  it('pasek i tytuł okna na telefonie bez „innego komputera”; pytanie bez `sides` (usunięty gdzie indziej) – też', async () => {
    const all = await dialogText([question({ id: 'e2', kind: 'removed' }), question({ sides: { mine: 'ten telefon', theirs: 'PC-DOM' } })], true)
    expect(textOf('[data-testid="banner-questions"]')).not.toContain('innego komputera')
    expect(textOf('[data-testid="banner-questions"]')).toContain('2 Twoje zmiany spotkały się')
    expect(all).not.toContain('innego komputera')
    expect(buttons()).toContain('Przyjmij: PC-DOM')
  })

  it('usunięcie wobec zmiany tego telefonu (`changed`, plik „(teraz)”): „ten telefon (teraz): …”, bez „(teraz) teraz”', async () => {
    const all = await dialogText([question({ id: 'e3', kind: 'changed', sides: { mine: 'ten telefon', theirs: 'ten telefon (teraz)' } })], true)
    expect(all).toContain('ten telefon (teraz): Wymienić filtr wody')
    expect(all).not.toContain('(teraz) teraz')
    expect(all).not.toContain('innym komputerze')
  })

  it('komputer bez zmian: „Zostaw moje”, „Przyjmij z innego komputera”, tytuł „Zmiany z innego komputera”', async () => {
    const all = await dialogText([question()])
    expect(buttons()).toEqual(expect.arrayContaining(['Zostaw moje', 'Przyjmij z innego komputera']))
    expect(all).toContain('Zmiany z innego komputera')
    expect(textOf('[data-testid="banner-questions"]')).toContain('Jedna Twoja zmiana spotkała się ze zmianą z innego komputera.')
  })
})

describe('rzędy przycisków pytania zawijają się (przegląd TELN3, T4774)', () => {
  it('odpowiedzi z długimi nazwami urządzeń ("Zostaw: …", "Przyjmij: …") i „Historia” uszkodzonego pliku – rząd `flex-wrap`, nie wypychają okna na wąskim telefonie', async () => {
    await dialogText(
      [
        question({ sides: { mine: 'iPhone Szymona z bardzo długą nazwą', theirs: 'KOMPUTER-W-PRACOWNI-NA-PIĘTRZE' } }),
        question({ id: 'e4', rel: 'requests/r2.json', kind: 'broken', fields: [] })
      ],
      true
    )
    for (const label of ['Zostaw: iPhone Szymona z bardzo długą nazwą', 'Przyjmij: KOMPUTER-W-PRACOWNI-NA-PIĘTRZE', 'Historia']) {
      const row = [...document.querySelectorAll('[data-testid="questions"] button')].find((b) => b.textContent === label)?.parentElement
      expect(row, label).toBeTruthy()
      expect(row!.classList.contains('flex-wrap'), `${label}: rząd przycisków zawija się`).toBe(true)
    }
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

describe('„Przyjmij nowsze” obok „Pokaż” przy konflikcie bloku (D1107)', () => {
  const block = (extra: Partial<EditQuestion> = {}): EditQuestion =>
    question({ id: 'b1', rel: 'days/2030-03-04.json', fields: [{ path: ['blocks', 'x1', 'startMin'], mine: 600, theirs: 660 }], at: 1, theirsAt: 2, ...extra })

  async function banner(questions: EditQuestion[]): Promise<void> {
    useData.setState({ view: { status: 'open', questions } as unknown as DataView })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(QuestionsBanner)))
  }
  const newerInBanner = () => document.querySelector('[data-testid="banner-questions"] [data-testid="banner-newer"]')

  it('stoi w linii z „Pokaż” i jednym kliknięciem odpowiada na wszystkie konflikty, bez otwierania okna', async () => {
    const resolve = vi.fn(async () => undefined)
    ;(window as unknown as { rd: unknown }).rd = { resolve, dataView: async () => Promise.reject(new Error('brak')) }
    await banner([block(), block({ id: 'b2', at: 9, theirsAt: 3 })])
    const button = newerInBanner()
    expect(button?.textContent).toBe('Przyjmij nowsze')
    expect(button!.parentElement).toBe(document.querySelector('[data-testid="questions-open"]')!.parentElement)
    await act(async () => void button!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(resolve.mock.calls).toEqual([
      ['b1', 'theirs'],
      ['b2', 'mine']
    ])
    expect(document.querySelector('[data-testid="questions"]')).toBeNull()
  })

  it('tylko przy konflikcie bloku – przy innym konflikcie i przy usuniętym bloku zostaje samo „Pokaż”', async () => {
    await banner([question()])
    expect(newerInBanner()).toBeNull()
    act(() => useData.setState({ view: { status: 'open', questions: [block({ kind: 'removed', fields: [] })] } as unknown as DataView }))
    expect(newerInBanner()).toBeNull()
    act(() => useData.setState({ view: { status: 'open', questions: [question({ rel: 'days/2030-03-04.json', fields: [{ path: ['dayType'], mine: 'wolne', theirs: 'weekend' }] })] } as unknown as DataView }))
    expect(newerInBanner()).toBeNull()
  })

  it('blok szablonu to też blok', async () => {
    await banner([block({ rel: 'templates/t1.json', fields: [{ path: ['versions', '2030-03-04', 'blocks', 'x1', 'startMin'], mine: 600, theirs: 660 }] })])
    expect(newerInBanner()).not.toBeNull()
  })
})
