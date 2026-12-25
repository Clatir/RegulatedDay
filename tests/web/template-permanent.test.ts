// @vitest-environment jsdom
/**
 * „Na stałe w szablonie” (D1119) on the screens: the entries of the menu of a block alone („Dziś” and the columns of the calendars – the words with the
 * template and the date, the day and the block of the save, off with the reason), the place of the button in the panel („Początek”), its one save at a time and
 * the note of a block with a source of its own; „Szablony” – what the page says of an hour, a block and a cancellation kept from a date, and a change there
 * for the whole version; the names of the fields in the questions of two devices. The saves themselves – `tests/fs/template-permanent.test.ts`.
 */
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RawRecord } from '@shared/api'
import { templateBlockId } from '@shared/engine/createDay'
import { judgePermanent, PERMANENT_ONE_WHY, PERMANENT_OUTSIDE_WHY, type PermanentJudged } from '@shared/engine/templatePermanent'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { installEscape } from '@renderer/lib/escape'
import { fieldText, valueText } from '@renderer/lib/recordText'
import { BlockEditor } from '@renderer/features/plan/BlockEditor'
import { BlockGroupMenu } from '@renderer/features/plan/BlockGroupMenu'
import { menuCtxOf, type MenuBlock, type MenuCtx } from '@renderer/features/plan/groupMenu'
import { PermanentButton, PermanentNote } from '@renderer/features/plan/PermanentButtons'
import { placeBeforeNote } from '@renderer/features/plan/templateCost'
import { useAxisGroup, type AxisTile } from '@renderer/features/plan/useAxisGroup'
import { useWeekGroup, type GroupTile } from '@renderer/features/week/weekSelect'
import { TemplatesPage } from '@renderer/features/templates/TemplatesPage'
import { tryUpdateRecord, useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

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
/** What each entry would save: its kind, its target and the block asked for. */
const ran: unknown[] = []
vi.mock('@renderer/features/plan/permanent', async (orig) => {
  const real = await orig<typeof import('@renderer/features/plan/permanent')>()
  return { ...real, permanentOffers: (j: PermanentJudged, ask: Parameters<typeof real.permanentOffers>[1]) => real.permanentOffers(j, ask).map((o) => ({ ...o, run: async () => ran.push([o.kind, ask]) > 0 })) }
})

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe(): void {}
    disconnect(): void {}
  }
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
beforeEach(() => {
  useUi.setState({ toasts: [] })
  useData.setState({ templates: [TPL], routines: [], rd: rdFrom({}), view: { today: TODAY, computers: [] } as unknown as DataView })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  records.clear()
  ran.length = 0
  vi.mocked(tryUpdateRecord).mockClear()
})
const render = async (el: ReactElement) => {
  if (!root) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(el))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element | null) => act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const permanentEntries = () => [...document.body.querySelectorAll<HTMLElement>('[data-testid^="block-menu-permanent"]')].filter((e) => !e.dataset.testid!.endsWith('-note'))

const TODAY = '2026-11-18'
const TPL: Template = { id: 't1', name: 'Roboczy', dayType: 'zjazd-zdalny', weekdays: [], archived: false, versions: [{ from: '2026-01-01', blocks: [planBlock({ id: 'b1', categoryId: 'analiza', startMin: 600, durationMin: 60, origin: 'template' })], budgetMin: null, maxMin: null }] }
const ofTemplate = (date: string): PlanBlock => planBlock({ id: templateBlockId(date, 't1', 'b1'), categoryId: 'analiza', startMin: 900, durationMin: 60, origin: 'template', sourceId: 'b1' })
const mine = planBlock({ id: 'm1', categoryId: 'inne', startMin: 1200, durationMin: 45, origin: 'user' })
const judge = (block: PlanBlock, o: Partial<Parameters<typeof judgePermanent>[0]> = {}) => judgePermanent({ templates: [TPL], block, date: TODAY, today: TODAY, templateId: 't1', state: 'open', moved: false, ...o })

const CTX: MenuCtx = { groups: [], variantsOf: () => [], kindOf: () => 'other', routines: [] }
const entry = (id: string, o: Partial<MenuBlock> = {}): MenuBlock => ({ id, categoryId: 'analiza', variantId: null, routine: null, costs: null, state: 'open', movable: true, ...o })
const menu = (blocks: MenuBlock[], view: 'today' | 'week' | 'template' = 'today'): ReactElement =>
  createElement(BlockGroupMenu, {
    view,
    menu: { ids: blocks.map((b) => b.id), at: { x: 0, y: 0 } },
    onClose: () => undefined,
    blocksOf: () => blocks,
    ctx: view === 'template' ? { ...CTX, template: true } : CTX,
    today: TODAY,
    ...(view === 'today' ? { where: { date: TODAY } } : {})
  })

describe('menu bloku: „Na stałe w szablonie” (D1119)', () => {
  it('blok szablonu z inną godziną: godzina pod „Koszt…”, odwołanie pod „Odwołaj”; jeden klik – zapis tego bloku', async () => {
    const id = ofTemplate(TODAY).id
    await render(menu([entry(id, { permanent: judge(ofTemplate(TODAY), { moved: true }) })]))
    expect(permanentEntries().map((e) => e.textContent)).toEqual(['Zapisz godzinę na stałe w szablonie „Roboczy” od dziś', 'Odwołaj na stałe w szablonie „Roboczy” od dziś'])
    const order = [...document.body.querySelectorAll<HTMLElement>('[data-testid^="block-menu-"]')].map((e) => e.dataset.testid)
    expect(order.indexOf('block-menu-permanent-hour')).toBeGreaterThan(order.indexOf('block-menu-cost'))
    expect(order.indexOf('block-menu-permanent-hour')).toBeLessThan(order.indexOf('block-menu-cancel'))
    expect(order.indexOf('block-menu-permanent-cancel')).toBeGreaterThan(order.indexOf('block-menu-park'))
    expect(order.indexOf('block-menu-permanent-cancel')).toBeLessThan(order.indexOf('block-menu-remove'))
    await click(q('block-menu-permanent-hour'))
    expect(ran).toEqual([['hour', { date: TODAY, id, state: 'open', today: TODAY }]])
  })

  it('Twój blok – „Zapisz blok…” od następnego dnia; w kolumnach dzień i blok z klucza', async () => {
    const date = '2026-11-20'
    await render(menu([entry(`${date}|m1`, { permanent: judge(mine, { date }) })], 'week'))
    expect(permanentEntries().map((e) => e.textContent)).toEqual(['Zapisz blok na stałe w szablonie „Roboczy” od 21.11'])
    await click(q('block-menu-permanent-add'))
    expect(ran).toEqual([['add', { date, id: 'm1', state: 'open', today: TODAY }]])
  })

  it('wyłączone z powodem: seria, blok poza planem, kilka zaznaczonych; „Szablony” – bez pozycji', async () => {
    const off = async (blocks: MenuBlock[], why: string) => {
      await render(menu(blocks))
      const [only, ...rest] = permanentEntries()
      expect(rest).toEqual([])
      expect(only!.dataset.testid).toBe('block-menu-permanent')
      expect(only!.getAttribute('aria-disabled')).toBe('true')
      expect(only!.textContent).toContain('Na stałe w szablonie')
      expect(only!.textContent).toContain(why)
    }
    const series = judge(planBlock({ id: 's', categoryId: 'inne', startMin: 600, durationMin: 30, origin: 'series', sourceId: 'root' }))
    await off([entry('s', { permanent: series })], 'Blok serii zmieniasz na stałe w jego serii')
    await off([entry('o')], PERMANENT_OUTSIDE_WHY)
    await off([entry('a', { permanent: judge(mine) }), entry('b', { permanent: judge(mine) })], PERMANENT_ONE_WHY)
    await render(menu([entry('b1')], 'template'))
    expect(permanentEntries()).toEqual([])
  })
})

describe('skąd menu bierze blok (D1119)', () => {
  it('oś „Dziś” (`useAxisGroup`): pyta o blok planu ze stanem kafelka', async () => {
    const block = ofTemplate(TODAY)
    const tiles: AxisTile[] = [{ id: block.id, startMin: 900, endMin: 960, title: 'Analiza', categoryId: 'analiza' }]
    const asked = vi.fn((b: PlanBlock, state: 'open' | 'begun' | 'past' | 'off') => judge(b, { moved: true, state }))
    function Harness() {
      const group = useAxisGroup({ view: 'today', tiles, plan: [block], present: [block.id], scope: TODAY, today: TODAY, moveFrom: TODAY, energy: true, ctx: menuCtxOf({ rd: rdFrom({}), settings: { categories: {} } as never, routines: [] }), where: { date: TODAY }, stateOf: () => 'begun', permanent: asked })
      return createElement('div', null, createElement('button', { 'data-testid': 'open', onClick: () => group.onContext(block.id, { x: 10, y: 10 }) }), group.overlay)
    }
    await render(createElement(Harness))
    await click(q('open'))
    expect(asked).toHaveBeenCalledWith(block, 'begun')
    // A block that has begun: its day stays, the template is without it from tomorrow.
    expect(permanentEntries().map((e) => e.textContent)).toEqual(['Zapisz godzinę na stałe w szablonie „Roboczy” od dziś', 'Odwołaj na stałe w szablonie „Roboczy” od 19.11'])
  })

  it('kalendarze (`useWeekGroup`): godzina tylko przy `hourChanged`, Twój blok – do szablonu swojego dnia, dzień miniony i blok poza planem – powód', async () => {
    const named = (o: object) => ({ categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', sourceId: null, ...o }) as unknown as GroupTile['named']
    const tile = (id: string, o: Partial<GroupTile> & { named: GroupTile['named'] }): GroupTile => ({ id, categoryId: 'inne', startMin: 600, endMin: 660, state: 'planned', movable: true, ...o }) as GroupTile
    const [d1, d2, past] = ['2026-11-19', '2026-11-20', '2026-11-17']
    const [moved, still] = [templateBlockId(d1, 't1', 'b1'), templateBlockId(d2, 't1', 'b1')]
    const ofTpl = named({ origin: 'template', sourceId: 'b1' })
    const own = named({ origin: 'user' })
    const days = [
      { date: past, templateId: 't1', blocks: [tile('p', { named: own })] },
      { date: d1, templateId: 't1', blocks: [tile(moved, { named: ofTpl, hourChanged: true }), tile('m1', { named: own }), tile('x', { named: own, outsidePlan: true })] },
      { date: d2, templateId: null, blocks: [tile(still, { named: ofTpl }), tile('m2', { named: own })] }
    ]
    const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
    function Harness() {
      const group = useWeekGroup({ days, scope: 'week', today: TODAY, energy: true, namesOf: () => names })
      return createElement('div', null, ...days.flatMap((d) => d.blocks.map((b) => createElement('button', { key: b.id, 'data-testid': `open-${b.id}`, onClick: () => group.context(d.date, b.id, { x: 10, y: 10 }) }))), group.overlay)
    }
    await render(createElement(Harness))
    const told = async (id: string) => {
      await click(q(`open-${id}`))
      return permanentEntries().map((e) => [e.dataset.testid!.replace('block-menu-', ''), e.textContent])
    }
    expect(await told(moved)).toEqual([
      ['permanent-hour', 'Zapisz godzinę na stałe w szablonie „Roboczy” od 19.11'],
      ['permanent-cancel', 'Odwołaj na stałe w szablonie „Roboczy” od 19.11']
    ])
    expect(await told(still)).toEqual([['permanent-cancel', 'Odwołaj na stałe w szablonie „Roboczy” od 20.11']])
    expect(await told('m1')).toEqual([['permanent-add', 'Zapisz blok na stałe w szablonie „Roboczy” od 20.11']])
    for (const [id, why] of [['m2', 'Ten dzień nie powstał z szablonu.'], ['p', 'Dni minionych nie zmieniasz.'], ['x', PERMANENT_OUTSIDE_WHY]] as const) expect(await told(id)).toEqual([['permanent', `Na stałe w szablonie${why}`]])
  })
})

describe('panel bloku (D1119)', () => {
  const offer = (run: () => Promise<boolean>) => ({ kind: 'hour' as const, label: 'Zapisz godzinę na stałe w szablonie „Roboczy” od dziś', run })

  it('przycisk godziny stoi pod polem „Początek”, przed „Koniec”', async () => {
    const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
    await render(createElement(BlockEditor, { block: mine, plan: [mine], names, computers: [], onChange: () => undefined, onClose: () => undefined, hourSource: createElement(PermanentButton, { offer: offer(async () => true), save: (run) => run(), under: true }) }))
    const button = q('block-permanent-hour')!
    const after = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    expect(after(q('block-start')!, button)).toBe(true)
    expect(after(button, q('block-end')!)).toBe(true)
  })

  it('w trakcie zapisu wyłączony – drugi klik nie zapisuje; po nim znów czynny', async () => {
    let done: (v: boolean) => void = () => undefined
    const run = vi.fn(() => new Promise<boolean>((r) => (done = r)))
    await render(createElement(PermanentButton, { offer: offer(run), save: (r) => r() }))
    await click(q('block-permanent-hour'))
    await click(q('block-permanent-hour'))
    expect(run).toHaveBeenCalledTimes(1)
    expect((q('block-permanent-hour') as HTMLButtonElement).disabled).toBe(true)
    await act(async () => done(true))
    expect((q('block-permanent-hour') as HTMLButtonElement).disabled).toBe(false)
  })

  it('blok z własnym źródłem mówi, gdzie go zmienisz na stałe; inny powód (np. dzień miniony) – panel milczy', async () => {
    await render(createElement(PermanentNote, { judged: judge(planBlock({ id: 'l', categoryId: 'inne', startMin: 600, durationMin: 90, origin: 'lecture', sourceId: 'w1' })) }))
    expect(q('block-permanent-why')!.textContent).toBe('Godzinę wykładu zmieniasz na stałe w Ustawieniach, w planie wykładów.')
    await render(createElement(PermanentNote, { judged: judge(mine, { date: '2026-11-17' }) }))
    expect(q('block-permanent-why')).toBeNull()
  })
})

describe('„Szablony”: wersja ze zmianą od daty (D1119)', () => {
  const REL = 'templates/t1.json'
  const open = async (blocks: PlanBlock[], o: Partial<Template> = {}) => {
    const t = { ...TPL, versions: [{ ...TPL.versions[0]!, blocks }], ...o }
    records.set(REL, templateJson(t))
    useData.setState({ templates: [t] })
    await render(createElement(TemplatesPage))
    await click(q('template-item'))
  }
  const place = (startMin: number) => ({ startMin, anchor: null, alongside: null, besideMin: 0 })
  const base = TPL.versions[0]!.blocks[0]!
  const split: PlanBlock = { ...base, startMin: 900, placeFrom: { steps: [{ until: '2026-11-25', place: place(600) }], after: place(900) } }
  const saved = () => templateFrom(records.get(REL))!.versions.find((v) => v.from === '2026-11-19')!.blocks

  it('godzina od daty: oś i panel pokazują godzinę dnia próbki i notkę o obu; wpisana godzina – jedna na całą wersję', async () => {
    await open([split])
    await click(q('block-b1'))
    expect(q('template-place-before')!.textContent).toBe('Godzina bloku – do 24.11: 10:00; od 25.11: 15:00.')
    const field = q('block-start') as HTMLInputElement
    expect(field.value).toBe('10:00')
    act(() => {
      field.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, '12:00')
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.blur()
    })
    await act(async () => undefined)
    expect(saved()[0]).toMatchObject({ id: 'b1', startMin: 720 })
    expect(saved()[0]).not.toHaveProperty('placeFrom')
  })

  it('notka o miejscu: „obok” tego samego bloku o dwóch godzinach to jeden okres; blok, którego szablon już nie ma, bez „nieznany blok” (T6675, T6676)', async () => {
    const other = { ...planBlock({ id: 'o', categoryId: 'inne', startMin: 720, durationMin: 30, origin: 'template' }), name: 'Obiad' }
    const by = (startMin: number) => ({ ...place(startMin), alongside: 'o' })
    const two: PlanBlock = { ...base, startMin: 720, alongside: 'o', placeFrom: { steps: [{ until: '2026-11-25', place: by(600) }], after: by(720) } }
    expect(placeBeforeNote(two, '2026-11-19', null, () => 'Obiad')).toBeNull()
    await open([{ ...base, startMin: 900, placeFrom: { steps: [{ until: '2026-11-25', place: by(600) }, { until: '2026-11-26', place: { ...place(0), startMin: null, anchor: 'x' } }, { until: '2026-11-27', place: by(720) }], after: place(900) } }, other])
    await click(q('block-b1'))
    expect(q('template-place-before')!.textContent).toBe('Godzina bloku – do 24.11: obok bloku „Obiad”; do 25.11: po bloku, którego szablon już nie ma; do 26.11: obok bloku „Obiad”; od 27.11: 15:00.')
  })

  it('blok od daty i blok odwołany od daty: strona mówi oba, zmiana innego bloku ich nie gubi', async () => {
    const added = { ...planBlock({ id: 'n', categoryId: 'inne', startMin: 1200, durationMin: 30, origin: 'template' }), name: 'Czytanie', since: '2026-11-25' }
    const gone = { ...planBlock({ id: 'g', categoryId: 'inne', startMin: 1000, durationMin: 30, origin: 'template' }), name: 'Spacer', until: '2026-11-27' }
    await open([base, added, gone])
    expect(q('template-dated-blocks')!.textContent).toBe('Od 25.11 dochodzi blok „Czytanie”. Od 27.11 bez bloku „Spacer”.')
    expect(q('block-g')).not.toBeNull()
    await click(q('block-b1'))
    const field = q('block-start') as HTMLInputElement
    act(() => {
      field.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, '11:00')
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.blur()
    })
    await act(async () => undefined)
    expect(saved().map((b) => [b.id, b.startMin, b.since ?? null, b.until ?? null])).toEqual([
      ['b1', 660, null, null],
      ['n', 1200, '2026-11-25', null],
      ['g', 1000, null, '2026-11-27']
    ])
  })

  it('blok szablonu, którego dzień próbki nie ma przez miejsce z datą („po” bloku, którego szablon już nie ma), i dalszy w łańcuchu: strona mówi, od kiedy są (T6676)', async () => {
    const other = (id: string, name: string, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...planBlock({ id, categoryId: 'inne', startMin: 840, durationMin: 30, origin: 'template' }), name, ...o })
    const kawa = other('k', 'Kawa', { placeFrom: { steps: [{ until: '2026-11-20', place: { ...place(0), startMin: null, anchor: 'spacer' } }], after: place(840) } })
    await open([base, kawa, other('r', 'Radio', { startMin: null, anchor: 'k' }), other('n', 'Czytanie', { since: '2026-11-25' })])
    expect([q('block-b1') != null, q('block-k'), q('block-r')]).toEqual([true, null, null])
    expect(q('template-dated-blocks')!.textContent).toBe('Od 20.11 dochodzi blok „Kawa”. Od 20.11 dochodzi blok „Radio”. Od 25.11 dochodzi blok „Czytanie”.')
  })

  it('szablon na jeden dzień tygodnia: o bloku, którego oś nie rysuje, mówi dzień próbki, a nie dzień „Zmiany od”; blok wraca dopiero w następnej wersji – data tej wersji (T6676)', async () => {
    const after = { ...place(0), startMin: null, anchor: 'spacer' }
    // „Zmiany od” Thursday 19.11 has the block at its hour; the axis – Saturday 21.11, where it goes after a block the template has no more.
    const steps = [{ until: '2026-11-20', place: place(840) }, { until: '2026-11-26', place: after }]
    const kawa: PlanBlock = { ...planBlock({ id: 'k', categoryId: 'inne', startMin: 840, durationMin: 30, origin: 'template' }), name: 'Kawa', placeFrom: { steps, after: place(840) } }
    await open([base, kawa], { weekdays: [6] })
    expect([q('block-b1') != null, q('block-k')]).toEqual([true, null])
    expect(q('template-dated-blocks')!.textContent).toBe('Od 26.11 dochodzi blok „Kawa”.')
    act(() => root?.unmount())
    root = null
    const next = { from: '2026-11-24', budgetMin: null, maxMin: null, blocks: [base, { ...kawa, placeFrom: undefined }] }
    await open([], { weekdays: [6], versions: [{ ...TPL.versions[0]!, blocks: [base, kawa] }, next] })
    expect(q('template-dated-blocks')!.textContent).toBe('Od 24.11 dochodzi blok „Kawa”.')
  })

  it('„po bloku” nie proponuje bloku, którego część dni wersji nie ma – ustawiony po nim zniknąłby z tych dni', async () => {
    const other = (id: string, name: string, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...planBlock({ id, categoryId: 'inne', startMin: 1000, durationMin: 30, origin: 'template' }), name, ...o })
    await open([{ ...base, startMin: null, anchor: 'o' }, other('o', 'Obiad'), other('n', 'Czytanie', { since: '2026-11-25' }), other('g', 'Spacer', { until: '2026-11-27' })])
    await click(q('block-b1'))
    const options = [...q('block-anchor')!.querySelectorAll('option')].map((x) => x.textContent!).filter((x) => x.startsWith('po: '))
    expect(options).toEqual([expect.stringContaining('Obiad')])
  })
})

it('pytanie o ten sam blok szablonu z dwóch urządzeń nazywa pola (D1119), nie „inne pole”', () => {
  const n = { rd: rdFrom({}), blockName: () => 'Spacer' }
  const text = (field: string) => fieldText('templates/t1.json', ['versions', '2026-01-01', 'blocks', '#b1', field], n)
  expect(['placeFrom', 'since', 'until'].map(text)).toEqual(['wersja od 01.01.2026: Spacer: godzina od daty', 'wersja od 01.01.2026: Spacer: w szablonie od', 'wersja od 01.01.2026: Spacer: odwołany w szablonie od'])
  expect(valueText('until', '2026-11-27', n)).toBe('27.11.2026')
})
