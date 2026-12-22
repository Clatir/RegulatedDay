// @vitest-environment jsdom
/**
 * D1040, D1046: the ritual asks about every block of the list „Zaparkowane” – „<nazwa> zaparkowany · reszta 40 min” with „Jutro” (the ✓: Enter on the row),
 * „Inny dzień” (the window of „Przenieś na…”, no answer) and „Nie będzie” (cancelled); the third move – „· Odwołać?”. The rules of the card hold:
 * an answered row keeps „Inny dzień” and „Nie będzie” and loses „Jutro”; a second Enter is not sent again; the old „Zostaw” of an older end stays as it was.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CARRIED_GONE } from '@shared/engine/parked'
import type { RitualRow, RitualView } from '@shared/engine/ritual'
import { followCarried, RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { modelOf } from '@renderer/features/week/weekCaseDrop'
import { moveDayBlock } from '@renderer/features/today/dayActions'
import { installEscape } from '@renderer/lib/escape'
import { useUi } from '@renderer/store/ui'
import { DAY_UNREADABLE } from '@renderer/store/cases'
import { PARKED_DATE, parkedModel, parkedNames } from './parkedModel'

// D1051: „Inny dzień” of a carried row opens the window on the day the block was carried to (`modelOf`); its move is mocked (the write is the move's own test).
vi.mock('@renderer/features/week/weekCaseDrop', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekCaseDrop')>()), modelOf: vi.fn(async () => parkedModel()) }))
vi.mock('@renderer/features/today/dayActions', async (orig) => ({ ...(await orig<typeof import('@renderer/features/today/dayActions')>()), moveDayBlock: vi.fn(async () => ({ out: [{ saved: true }], push: null })) }))
vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), isSaved: () => true }))

const ROW = (o: Partial<Extract<RitualRow, { kind: 'parked' }>> = {}): RitualRow => ({ id: `ritual:${PARKED_DATE}:parked:b`, kind: 'parked', block: 'b', how: 'unstarted', restMin: 60, moves: 0, askCancel: false, workEnd: false, answered: false, at: 630, afterClose: false, ...o }) as RitualRow

const CARRIED = (o: Partial<Extract<RitualRow, { kind: 'parked' }>> = {}): RitualRow => ROW({ answered: true, carried: true, carriedTo: '2026-11-19', carriedBlock: 'b', ...o })

let root: Root | null = null
let host: HTMLElement | null = null
let view: RitualView
// The day files `window.rd.dayFiles` answers (1.64.0-ZP.5 – the new day of a carried block).
let files: Record<string, Record<string, unknown> | null> = {}
let off: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  view = { rows: [ROW()], effects: {}, asWritten: { changes: [], forecast: false }, closed: null, feel: { day: null, items: [] } }
  files = {}
  off = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  off?.()
  useUi.setState({ toasts: [] })
})

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(compact = false) {
  const rd = {
    ritual: vi.fn(async () => view),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })),
    ritualAnswer: vi.fn(async (_day: string, _row: string, ..._rest: unknown[]) => ({ ok: true, why: null, confirm: null })),
    dataView: vi.fn(async () => Promise.reject(new Error('no folder'))),
    timer: vi.fn(),
    dayFiles: vi.fn(async (dates: string[]) => Object.fromEntries(dates.filter((d) => d in files).map((d) => [d, files[d]!])))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const { CompactContext } = await import('@renderer/components/compact')
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(RitualPanel, { model: parkedModel(), names: parkedNames }))))
  await flush()
  // D1063: the card starts folded – these tests are of the rows and the blocks' list, so they unfold it first.
  await act(async () => void document.querySelector<HTMLElement>('[data-testid="ritual-unfold"]')?.click())
  return rd
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (el: HTMLElement) => {
  await act(async () => void el.click())
  await flush()
}
const labels = (row: HTMLElement) => [...row.querySelectorAll('button')].map((b) => b.textContent)

describe('wiersz zaparkowanego bloku w rytuale (D1040)', () => {
  it('tekst „<nazwa> zaparkowany · reszta 1 h” i trzy wybory: Jutro, Inny dzień, Nie będzie', async () => {
    await mount()
    const row = q('ritual-row-parked')!
    expect(row.textContent).toContain('Spacer zaparkowany · reszta 1 h')
    expect(labels(row)).toEqual(['Jutro', 'Inny dzień', 'Nie będzie'])
    expect(row.textContent).not.toContain('Odwołać?')
    expect(q('ritual-left')!.textContent).toBe('1 wiersz do wyboru')
  })

  it('„Jutro” zapisuje odpowiedź tomorrow, „Nie będzie” – drop (wiersz tego bloku)', async () => {
    const rd = await mount()
    await click(q('ritual-parked-tomorrow-b')!)
    expect(rd.ritualAnswer).toHaveBeenCalledWith(PARKED_DATE, `ritual:${PARKED_DATE}:parked:b`, 'tomorrow', null, null)
    await click(q('ritual-parked-drop-b')!)
    expect(rd.ritualAnswer).toHaveBeenLastCalledWith(PARKED_DATE, `ritual:${PARKED_DATE}:parked:b`, 'drop', null, null)
  })

  it('Enter na wierszu = „Jutro” (jak ✓ innych wierszy); przytrzymany Enter nie wysyła drugi raz', async () => {
    const rd = await mount()
    expect(q('ritual-parked-tomorrow-b')!.hasAttribute('data-ritual-ok')).toBe(true)
    expect(q('ritual-parked-other-b')!.hasAttribute('data-ritual-ok')).toBe(false)
    expect(q('ritual-parked-drop-b')!.hasAttribute('data-ritual-ok')).toBe(false)
    const row = q('ritual-row-parked')!
    row.focus()
    const ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
    await act(async () => void row.dispatchEvent(ev))
    await flush()
    expect(ev.defaultPrevented).toBe(true)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(1)
    expect(rd.ritualAnswer).toHaveBeenCalledWith(PARKED_DATE, `ritual:${PARKED_DATE}:parked:b`, 'tomorrow', null, null)
  })

  it('„Inny dzień” otwiera okno „Przenieś na…” bloku i niczego nie odpowiada; okno zaczyna od dnia następnego', async () => {
    const rd = await mount()
    await click(q('ritual-parked-other-b')!)
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    const dialog = document.body.querySelector('[role="dialog"]')!
    // D1049: it stands on the axis of the day chosen, at its hour.
    expect(dialog.textContent).toContain('Blok stanie na osi dnia 19.11.2026 · czwartek o 12:00 i dostanie licznik przeniesień +1 (przeniesiony 1×)')
    expect(dialog.textContent).toContain('Przenieś na 19.11.2026')
  })

  it('zaczęty blok: „Inny dzień” mówi o reszcie, która trafi na wybrany dzień', async () => {
    view = { ...view, rows: [ROW({ id: `ritual:${PARKED_DATE}:parked:a`, block: 'a', how: 'begun', restMin: 40 })] }
    await mount()
    expect(q('ritual-row-parked')!.textContent).toContain('Raport zaparkowany · reszta 40 min')
    await click(q('ritual-parked-other-a')!)
    expect(document.body.querySelector('[role="dialog"]')!.textContent).toContain('Reszta bloku (40 min) trafi na wybrany dzień')
  })

  it('trzeci raz (D1046) i „przez Koniec pracy” (D1047) w tekście wiersza', async () => {
    view = { ...view, rows: [ROW({ moves: 3, askCancel: true, workEnd: true })] }
    await mount()
    expect(q('ritual-row-parked')!.textContent).toContain('Spacer zaparkowany · reszta 1 h · przez Koniec pracy · przeniesiony 3× · Odwołać?')
  })

  it('wiersz z odpowiedzią: „Jutro” znika, „Inny dzień” i „Nie będzie” zostają; nie liczy się do „do wyboru”', async () => {
    view = { ...view, rows: [ROW({ answered: true })] }
    await mount()
    expect(labels(q('ritual-row-parked')!)).toEqual(['Inny dzień', 'Nie będzie'])
    expect(q('ritual-left')!.textContent).toBe('wszystko wybrane')
  })

  it('D1051: blok, który 04:00 już przeniosło – wiersz z odpowiedzią „Jutro – przeszedł na dziś”, „Inny dzień” i „Nie będzie” dalej są, „Jutro” już nie', async () => {
    view = { ...view, rows: [CARRIED()] }
    await mount()
    const row = q('ritual-row-parked')!
    expect(row.textContent).toContain('Spacer zaparkowany · reszta 1 h · Jutro – przeszedł na dziś')
    expect(labels(row)).toEqual(['Inny dzień', 'Nie będzie'])
    expect(q('ritual-left')!.textContent).toBe('wszystko wybrane')
  })

  it('1.64.0-ZP.5: blok własny, którego 04:00 nie zostawiło w pliku dnia – nazwa z dnia, na który przeszedł (i dalej, gdy go stamtąd przeniesiono); bez tego dnia – „blok”', async () => {
    view = { ...view, rows: [CARRIED({ id: `ritual:${PARKED_DATE}:parked:czyt`, block: 'czyt', carriedBlock: 'czyt' })] }
    files = { '2026-11-19': { schema: 1, date: '2026-11-19', blocks: [{ id: 'czyt', categoryId: 'inne', startMin: 600, durationMin: 30, name: 'Czytanie', origin: 'user', moves: 1 }] } }
    const rd = await mount()
    expect(rd.dayFiles).toHaveBeenCalledWith(['2026-11-19'])
    expect(q('ritual-row-parked')!.textContent).toContain('Czytanie zaparkowany · reszta 1 h · Jutro – przeszedł na dziś')
    act(() => root?.unmount())
    host?.remove()
    root = null
    // Moved on from its new day (dragged from „Zaparkowane” of „Tydzień” onto another day): followed by that day's `movedTo`.
    files = {
      '2026-11-19': { schema: 1, date: '2026-11-19', blocks: [], movedTo: { czyt: '2026-11-21' } },
      '2026-11-21': { schema: 1, date: '2026-11-21', blocks: [{ id: 'czyt', categoryId: 'inne', startMin: 900, durationMin: 30, name: 'Czytanie', origin: 'user', moves: 2, movedFrom: '2026-11-19' }] }
    }
    await mount()
    expect(q('ritual-row-parked')!.textContent).toContain('Czytanie zaparkowany')
    act(() => root?.unmount())
    host?.remove()
    root = null
    files = {}
    await mount()
    expect(q('ritual-row-parked')!.textContent).toContain('blok zaparkowany')
  })

  it('1.64.0-ZP.5: śledzenie przeniesień kończy się na dniu nieczytelnym i na pętli dni (nigdy dzień dwa razy)', async () => {
    const [a, b] = ['2026-11-19', '2026-11-20']
    const loop: Record<string, Record<string, unknown>> = { [a]: { blocks: [], movedTo: { x: b } }, [b]: { blocks: [], movedTo: { x: a } } }
    const reads: string[] = []
    expect(await followCarried(async (d) => (reads.push(d), loop[d]), a, 'x')).toBeNull()
    expect(reads).toEqual([a, b])
    expect(await followCarried(async () => undefined, a, 'x')).toBeNull()
  })

  it('1.64.0-ZP.5: blok, który dzień nazywa sam (Spacer z planu) – bez czytania innego dnia', async () => {
    view = { ...view, rows: [CARRIED()] }
    const rd = await mount()
    expect(rd.dayFiles).not.toHaveBeenCalled()
    expect(q('ritual-row-parked')!.textContent).toContain('Spacer zaparkowany')
  })

  it('D1051 „Nie będzie” na wierszu przeniesionym: odpowiedź drop (silnik anuluje blok na nowym dniu); odmowa CARRIED_GONE – szary dymek, wiersz zostaje', async () => {
    view = { ...view, rows: [CARRIED()] }
    const rd = await mount()
    await click(q('ritual-parked-drop-b')!)
    expect(rd.ritualAnswer).toHaveBeenCalledWith(PARKED_DATE, `ritual:${PARKED_DATE}:parked:b`, 'drop', null, null)
    rd.ritualAnswer.mockResolvedValueOnce({ ok: false, why: CARRIED_GONE, confirm: null } as never)
    await click(q('ritual-parked-drop-b')!)
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: CARRIED_GONE, kind: 'info' })
    expect(q('ritual-parked-drop-b')).not.toBeNull()
  })

  it('D1051 „Inny dzień” na wierszu przeniesionym: okno „Przenieś na…” bloku na nowym dniu, po zapisie odpowiedź other; zamknięcie okna niczego nie odpowiada', async () => {
    view = { ...view, rows: [CARRIED()] }
    const rd = await mount()
    await click(q('ritual-parked-other-b')!)
    expect(modelOf).toHaveBeenCalledWith('2026-11-19')
    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Blok stanie na osi dnia')
    await click(dialog.querySelector('button:not([data-testid])') as HTMLElement)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
    await click(q('ritual-parked-other-b')!)
    await click(q('move-apply')!)
    expect(moveDayBlock).toHaveBeenCalledTimes(1)
    expect(vi.mocked(moveDayBlock).mock.calls[0]![3]).toMatchObject({ id: 'b' })
    expect(rd.ritualAnswer).toHaveBeenCalledWith(PARKED_DATE, `ritual:${PARKED_DATE}:parked:b`, 'other', null, null)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('D1051 „Inny dzień”: blok już nie czeka na nowym dniu – szary dymek, bez okna i bez odpowiedzi', async () => {
    view = { ...view, rows: [CARRIED({ carriedBlock: 'zniknął' })] }
    const rd = await mount()
    await click(q('ritual-parked-other-b')!)
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: CARRIED_GONE, kind: 'info' })
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
  })

  it('T5959 „Inny dzień”: dzień przeniesienia nieczytelny – jeden czerwony dymek `DAY_UNREADABLE` (z `modelOf`), bez „już nie czeka”, bez okna', async () => {
    // The real `modelOf` (its own toast), on a day whose file cannot be read now (missing from the answer of `dayFiles`).
    const real = await vi.importActual<typeof import('@renderer/features/week/weekCaseDrop')>('@renderer/features/week/weekCaseDrop')
    vi.mocked(modelOf).mockImplementationOnce((d) => real.modelOf(d))
    view = { ...view, rows: [CARRIED()] }
    const rd = await mount()
    ;(rd as unknown as { dayFiles: unknown }).dayFiles = vi.fn(async () => ({}))
    await click(q('ritual-parked-other-b')!)
    const toasts = useUi.getState().toasts
    expect(toasts.at(-1)).toMatchObject({ text: DAY_UNREADABLE, kind: 'error' })
    expect(toasts.some((t) => t.text === CARRIED_GONE)).toBe(false)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(rd.ritualAnswer).not.toHaveBeenCalled()
  })

  it('D1065: wiersze w grupie „Zaparkowane i niezrobione” według godziny zaparkowania (at); koniec pracy – w „Czas i nieobecności”', async () => {
    view = { ...view, rows: [ROW({ at: 660 }), ROW({ id: 'p2', block: 'a', at: 600 }), { id: 'w', kind: 'workEnd', end: 780, confirmed: false, explain: null, afterClose: false } as unknown as RitualRow] }
    await mount()
    const rowsOf = (g: string) => [...q(`ritual-group-${g}`)!.querySelectorAll('[data-ritual-row]')].map((x) => (x as HTMLElement).dataset.row)
    expect(rowsOf('parked')).toEqual(['p2', `ritual:${PARKED_DATE}:parked:b`])
    expect(rowsOf('time')).toEqual(['w'])
    expect(q('ritual-group-parked')!.textContent).toContain('Zaparkowane i niezrobione · 2')
    expect(q('ritual-group-all-parked')!.textContent).toBe('Wszystkie jutro (2)')
    // The time column: the hour it was parked at (not empty as a row with no place).
    expect(q('ritual-row-parked')!.querySelector('.num')!.textContent).toMatch(/^\d{1,2}:\d{2}$/)
  })

  it('telefon: ten sam wiersz z tymi samymi wyborami', async () => {
    await mount(true)
    expect(labels(q('ritual-row-parked')!)).toEqual(['Jutro', 'Inny dzień', 'Nie będzie'])
  })

  it('stary koniec przez „Zaparkuj” (sprzed 1.64): „Zostaw” zostaje jak było', async () => {
    view = { ...view, rows: [{ id: 'old', kind: 'parkedBegun', block: 'a', from: 600, to: 620, answered: false, afterClose: false } as RitualRow] }
    await mount()
    expect(q('ritual-row-parkedBegun')!.textContent).toContain('Raport zaparkowany w trakcie')
    expect(labels(q('ritual-row-parkedBegun')!)).toEqual(['Zostaw'])
  })
})
