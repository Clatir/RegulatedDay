// @vitest-environment jsdom
/**
 * D512: the tiles of „Szablony” carry the cost per hour in their bottom right corner and open the same window as in „Dziś” (D501,
 * `TileCost`); a change is the template block's own cost (`costs` of the block in the version from the date shown – no question of a
 * series' scope). A block of a routine with a cost of its own says the routine's (the order of D512).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord } from '@shared/api'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { installEscape } from '@renderer/lib/escape'
import { TemplatesPage } from '@renderer/features/templates/TemplatesPage'
import { sampleDay, templateDayOf, versionFrom } from '@renderer/features/templates/templateDay'
import { templateCopy, withTemplateChange } from '@renderer/features/templates/templatePush'
import { tryUpdateRecord, useData } from '@renderer/store/data'

const records = new Map<string, RawRecord>()
vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  tryUpdateRecord: vi.fn(async (rel: string, fn: (raw: RawRecord) => RawRecord | null) => {
    const before = records.get(rel)
    if (!before) return []
    const after = fn({ ...before })
    if (after) records.set(rel, after)
    return [{ status: 'applied' }]
  })
}))

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  records.clear()
  vi.mocked(tryUpdateRecord).mockClear()
})

const TODAY = '2026-11-18'
const REL = 'templates/t1.json'
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (el: Element | null) => act(async () => void (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))

const template = (routine: string | null): Template => ({
  id: 't1',
  name: 'Zwykły',
  // A day of „zjazd” has no sessions: the axis carries the template's blocks only.
  dayType: 'zjazd-zdalny',
  weekdays: [],
  versions: [{ from: '2026-01-01', blocks: [{ ...planBlock({ id: 'b1', categoryId: routine ? 'rutyny' : 'analiza', startMin: 10 * 60, durationMin: 60, origin: 'template' }), routine }], budgetMin: null, maxMin: null }],
  archived: false
})

async function open(t: Template, routines: Routine[] = []) {
  records.set(REL, templateJson(t))
  useData.setState({ templates: [t], routines, rd: rdFrom({}), view: { today: TODAY, computers: [] } as unknown as DataView })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(TemplatesPage)))
  await click(q('template-item'))
}

describe('koszt na kafelku „Szablonów” (D512)', () => {
  it('kafelek bloku szablonu ma koszt kategorii; okienko zapisuje własny koszt bloku w wersji od daty zmian, bez pytania o serię', async () => {
    await open(template(null))
    const label = q('block-b1-cost')!
    // The starting cost of „Analiza” of the whole block (D697 p. 3).
    expect(label.textContent).toBe('9 · 3 · 3 · 0')
    expect(label.getAttribute('data-editable')).toBe('true')
    await click(label)
    expect(q('cost-pop')).not.toBeNull()
    await click(q('cost-pop-head-plus'))
    expect(tryUpdateRecord).toHaveBeenCalledTimes(1)
    expect(vi.mocked(tryUpdateRecord).mock.calls[0]![0]).toBe(REL)
    const saved = templateFrom(records.get(REL))!
    // Changes from tomorrow (the date of „Zmiany od”): a new version, the old one as it was.
    expect(saved.versions.find((v) => v.from === '2026-11-19')!.blocks[0]!.costs).toEqual({ head: 10, emotions: 3, senses: 3, body: 0 })
    expect(saved.versions.find((v) => v.from === '2026-01-01')!.blocks[0]!.costs).toBeNull()
    expect(q('series-scope')).toBeNull()
  })

  it('blok szablonu z rutyną z kosztem mówi koszt rutyny; przycisk okienka wraca do niego (własny koszt bloku – null)', async () => {
    const r: Routine = { id: 'r1', name: 'Poranna', normal: [], worse: [], archived: false, costs: { head: -1, emotions: 2, senses: 0, body: 0 } }
    const t = template('r1')
    t.versions[0]!.blocks[0]!.costs = { head: 5, emotions: 5, senses: 5, body: 0 }
    await open(t, [r])
    expect(q('block-b1-cost')!.textContent).toBe('5 · 5 · 5 · 0')
    await click(q('block-b1-cost'))
    expect(q('cost-pop-reset')!.textContent).toContain('−1·2·0·0')
    await click(q('cost-pop-reset'))
    expect(templateFrom(records.get(REL))!.versions.find((v) => v.from === '2026-11-19')!.blocks[0]!.costs).toBeNull()
  })

  it('D640: blok z kosztem od daty („Też w szablonie”) – panel mówi koszt dni przed nią; zmiana kosztu w okienku zdejmuje podział (jeden koszt wersji)', async () => {
    const t = template(null)
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, costs: { head: 5, emotions: 1, senses: 1, body: 0 }, costsFrom: { steps: [{ until: '2026-11-25', costs: { head: 3, emotions: 1, senses: 1, body: 0 } }], after: { head: 5, emotions: 1, senses: 1, body: 0 } } }
    await open(t)
    // „Zmiany od” – tomorrow (19.11): the version's days to 24.11 cost as before.
    await click(q('block-b1'))
    expect(q('template-cost-before')!.textContent).toBe('Koszt bloku – do 24.11: 3 · 1 · 1 · 0; od 25.11: 5 · 1 · 1 · 0.')
    expect(q('block-b1-cost')!.textContent).toBe('3 · 1 · 1 · 0')
    await click(q('block-b1-cost'))
    await click(q('cost-pop-head-plus'))
    const saved = templateFrom(records.get(REL))!
    const b = saved.versions.find((v) => v.from === '2026-11-19')!.blocks[0]!
    expect(b.costs).toEqual({ head: 4, emotions: 1, senses: 1, body: 0 })
    expect(b).not.toHaveProperty('costsFrom')
    expect(records.get(REL)!.versions).not.toHaveProperty(['2026-11-19', 'blocks', 0, 'costsFrom'])
    // The version the days before come from keeps its split.
    expect(saved.versions.find((v) => v.from === '2026-01-01')!.blocks[0]!.costsFrom).toEqual({ steps: [{ until: '2026-11-25', costs: { head: 3, emotions: 1, senses: 1, body: 0 } }], after: { head: 5, emotions: 1, senses: 1, body: 0 } })
  })

  it('D640: podział, który nie sięga dni wersji od „Zmiany od” – bez notki', async () => {
    const t = template(null)
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, costs: { head: 5, emotions: 1, senses: 1, body: 0 }, costsFrom: { steps: [{ until: TODAY, costs: null }], after: { head: 5, emotions: 1, senses: 1, body: 0 } } }
    await open(t)
    await click(q('block-b1'))
    expect(q('block-editor')).not.toBeNull()
    expect(q('template-cost-before')).toBeNull()
    expect(q('block-b1-cost')!.textContent).toBe('5 · 1 · 1 · 0')
  })

  it('D640 (uwaga 12): notka ucięta na początku następnej wersji – bez „od …”, gdy ta zaczyna się przed progiem', async () => {
    const t = template(null)
    const five = { head: 5, emotions: 1, senses: 1, body: 0 }
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, costs: five, costsFrom: { steps: [{ until: '2026-11-25', costs: { head: 3, emotions: 1, senses: 1, body: 0 } }], after: five } }
    t.versions.push({ from: '2026-11-22', blocks: [{ ...planBlock({ id: 'b1', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, origin: 'template' }), costs: five }], budgetMin: null, maxMin: null })
    await open(t)
    await click(q('block-b1'))
    expect(q('template-cost-before')!.textContent).toBe('Koszt bloku – do 21.11: 3 · 1 · 1 · 0.')
  })
})

describe('D640 runda 2 – okienko i kopia w „Szablonach”', () => {
  const five = { head: 5, emotions: 1, senses: 1, body: 0 }

  it('uwaga 3: „Jak podkategoria”, gdy dzień próbki pokazuje już koszt podkategorii, a blok wersji ma żywe progi – zapis (zdjęte progi)', async () => {
    const t = template(null)
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, costs: five, costsFrom: { steps: [{ until: '2026-11-25', costs: null }], after: five } }
    await open(t)
    expect(q('block-b1-cost')!.textContent).toBe('9 · 3 · 3 · 0')
    await click(q('block-b1-cost'))
    await click(q('cost-pop-reset'))
    const b = templateFrom(records.get(REL))!.versions.find((v) => v.from === '2026-11-19')!.blocks[0]!
    expect(b.costs).toBeNull()
    expect(b).not.toHaveProperty('costsFrom')
  })

  it('uwaga 4: kopia Ctrl bloku z progami bierze koszt, który kafelek pokazuje (dzień próbki), bez progów', () => {
    const t = template(null)
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, costs: five, costsFrom: { steps: [{ until: '2026-11-25', costs: { head: 3, emotions: 0, senses: 0, body: 0 } }], after: five }, durationFrom: { steps: [{ until: '2026-11-25', durationMin: 45 }], after: 60 } }
    const sample = sampleDay(t, '2026-11-19')
    const day = templateDayOf(t, versionFrom(t, '2026-11-19'), sample, { changes: rdFrom({}).settings, lectures: [], routines: [] })
    const c = templateCopy(day, t.versions[0]!.blocks[0]!, 12 * 60, 'kopia')
    expect(c.put!.costs).toEqual({ head: 3, emotions: 0, senses: 0, body: 0 })
    expect(c.put).not.toHaveProperty('costsFrom')
    // D649 (przegląd 1, uwaga 4): the length the tile shows too.
    expect(c.put!.durationMin).toBe(45)
    expect(c.put).not.toHaveProperty('durationFrom')
  })
})

describe('D649 przegląd 2, uwaga 7: „Długość” w panelu „Szablonów”', () => {
  it('pole pokazuje długość dnia próbki; wpisana – jedna długość na wszystkie dni wersji (także liczba równa końcowej)', async () => {
    const t = template(null)
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, durationMin: 60, durationFrom: { steps: [{ until: '2026-11-25', durationMin: 45 }], after: 60 } }
    await open(t)
    await click(q('block-b1'))
    const field = q('block-duration') as HTMLInputElement
    expect(field.value).toBe('45 min')
    act(() => {
      field.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, '60')
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.blur()
    })
    await act(async () => undefined)
    const b = templateFrom(records.get(REL))!.versions.find((v) => v.from === '2026-11-19')!.blocks[0]!
    expect(b.durationMin).toBe(60)
    expect(b).not.toHaveProperty('durationFrom')
  })
})

describe('D649 przegląd 3 – „Szablony”', () => {
  it('uwaga 1: krawędź z powrotem na długość końcową (60) zdejmuje progi długości – każda łatka osi z długością to jedna długość wersji', () => {
    const v = { from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [{ ...planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template' }), durationFrom: { steps: [{ until: '2026-11-25', durationMin: 45 }], after: 60 } }] }
    const blocks = withTemplateChange(v, { put: null, patches: [{ id: 'b1', patch: { durationMin: 60 } }], span: { startMin: 600, endMin: 660 }, durationMin: 60, preview: new Map(), pushed: 0 })
    expect(blocks[0]!.durationMin).toBe(60)
    expect(blocks[0]).not.toHaveProperty('durationFrom')
  })

  it('uwaga 8: linia kroków panelu liczy z długością dnia próbki', async () => {
    const t = template(null)
    t.versions[0]!.blocks[0] = { ...t.versions[0]!.blocks[0]!, durationMin: 60, steps: [{ id: 's1', title: 'Krok', order: 0, done: false, min: 10 }], durationFrom: { steps: [{ until: '2026-11-25', durationMin: 45 }], after: 60 } }
    await open(t)
    await click(q('block-b1'))
    expect(q('steps-time')!.textContent).toBe('kroki: 10 min z 45 min')
  })
})
