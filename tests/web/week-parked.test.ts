// @vitest-environment jsdom
/**
 * D1047: „Tydzień” – each day's column heading has „Zaparkowane: N” (unfolded with a click: the names with what waits of them, „Odwołać?” after the third
 * move); a name dragged onto a column goes to that day's axis at the hour of the drop: its own day – back on the axis (`dropParked`), another day – moved
 * there at that hour (a begun one – its rest, T5943), a day gone by takes nothing (said). No parked block in the week – no row.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HorizonDay, HorizonParked } from '@shared/engine/week'
import { parkedItems } from '@shared/engine/parked'
import { dropParkedOnDay, WeekParkedRow } from '@renderer/features/week/WeekParked'
import { PAST_CASE_DROP_TEXT } from '@renderer/features/week/weekCaseDrop'
import { dropParked, moveParkedRest } from '@renderer/features/today/parkedActions'
import { moveDayBlock, patchDayBlock } from '@renderer/features/today/dayActions'
import { useUi } from '@renderer/store/ui'
import { PARKED_DATE, parkedModel, parkedNames } from './parkedModel'

const model = parkedModel({ moves: 3 })
vi.mock('@renderer/features/week/weekCaseDrop', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekCaseDrop')>()), modelOf: vi.fn(async () => model) }))
vi.mock('@renderer/features/today/parkedActions', async (orig) => ({ ...(await orig<typeof import('@renderer/features/today/parkedActions')>()), dropParked: vi.fn(async () => true), moveParkedRest: vi.fn(async () => true) }))
vi.mock('@renderer/features/today/dayActions', async (orig) => ({
  ...(await orig<typeof import('@renderer/features/today/dayActions')>()),
  patchDayBlock: vi.fn(async () => [{ saved: true }]),
  moveDayBlock: vi.fn(async () => ({ out: [{ saved: true }], push: null }))
}))
vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), isSaved: () => true }))

const items = parkedItems(model.ctx, model.state)
const horizon = (it: (typeof items)[number]): HorizonParked => ({ id: it.id, named: it.block ?? ({ name: 'Raport' } as never), categoryId: it.info.categoryId, how: it.how, restMin: it.restMin, moves: it.moves, workEnd: it.workEnd, askCancel: it.askCancel })
const day = (date: string, when: HorizonDay['when'], parked: HorizonParked[]): HorizonDay => ({ date, when, parked }) as unknown as HorizonDay
const DAYS = [day('2026-11-17', 'past', []), day(PARKED_DATE, 'today', items.map(horizon)), day('2026-11-19', 'future', [])]
const namesOf = () => parkedNames

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  for (const f of [dropParked, moveParkedRest, patchDayBlock, moveDayBlock]) vi.mocked(f as () => unknown).mockClear()
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
async function mount(days: HorizonDay[]) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(WeekParkedRow, { days, cols: {}, today: PARKED_DATE, namesOf })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('„Tydzień”: Zaparkowane: N (D1047)', () => {
  it('wiersz tylko, gdy jest co pokazać; dzień z listą ma „Zaparkowane: 2”, dni bez listy – nic', async () => {
    await mount([day('2026-11-17', 'past', []), day('2026-11-19', 'future', [])])
    expect(q('week-parked')).toBeNull()
    await act(async () => root!.unmount())
    host!.remove()
    await mount(DAYS)
    expect(q('week-parked')).not.toBeNull()
    expect(q(`week-parked-${PARKED_DATE}`)!.textContent).toBe('Zaparkowane: 2')
    expect(q('week-parked-2026-11-19')).toBeNull()
    expect(q('week-parked-item-a')).toBeNull()
  })

  it('rozwinięcie pokazuje nazwy z resztą, a przy trzecim przeniesieniu „Odwołać?”; drugi klik zwija', async () => {
    await mount(DAYS)
    const fold = q(`week-parked-${PARKED_DATE}`)!
    await act(async () => void fold.click())
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(q('week-parked-item-a')!.textContent).toBe('Raportreszta 40 min')
    expect(q('week-parked-item-b')!.textContent).toBe('Spacerreszta 1 h · przeniesiony 3×Odwołać?')
    await act(async () => void fold.click())
    expect(q('week-parked-item-a')).toBeNull()
  })
})

describe('upuszczenie zaparkowanego na kolumnę (D1047)', () => {
  const drop = (id: string, date: string, minute = 14 * 60) => dropParkedOnDay({ today: PARKED_DATE, from: PARKED_DATE, id, target: { date, minute }, namesOf })

  it('własny dzień: z powrotem na oś w tej godzinie (dropParked)', async () => {
    await drop('a', PARKED_DATE)
    expect(dropParked).toHaveBeenCalledWith(model, expect.objectContaining({ id: 'a', how: 'begun' }), 840, 'Raport')
    expect(moveParkedRest).not.toHaveBeenCalled()
  })

  it('inny dzień, zaczęty: reszta na tamten dzień w tej godzinie (moveParkedRest z godziną)', async () => {
    await drop('a', '2026-11-19')
    expect(moveParkedRest).toHaveBeenCalledWith(model, expect.objectContaining({ id: 'a' }), '2026-11-19', 'Raport', 840)
  })

  it('inny dzień, niezaczęty: najpierw jego godzina w pliku (kotwica zdjęta), potem przeniesienie jak „Przenieś na…”', async () => {
    await drop('b', '2026-11-19')
    expect(patchDayBlock).toHaveBeenCalledWith(PARKED_DATE, null, expect.objectContaining({ id: 'b' }), { startMin: 840, anchor: null })
    expect(moveDayBlock).toHaveBeenCalledTimes(1)
    expect(vi.mocked(moveDayBlock).mock.calls[0]![3]).toMatchObject({ id: 'b', startMin: 840 })
    expect(vi.mocked(moveDayBlock).mock.calls[0]![4]).toBe('2026-11-19')
  })

  it('dzień minięty nie przyjmuje: słowa, nic nie zapisane', async () => {
    await drop('a', '2026-11-17')
    expect(useUi.getState().toasts.at(-1)!.text).toBe(PAST_CASE_DROP_TEXT)
    expect(dropParked).not.toHaveBeenCalled()
    expect(moveParkedRest).not.toHaveBeenCalled()
    expect(moveDayBlock).not.toHaveBeenCalled()
  })

  it('blok, którego już nie ma na liście – powiedziane, nic zapisane', async () => {
    await drop('c', '2026-11-19')
    expect(useUi.getState().toasts.at(-1)!.text).toBe('Tego bloku nie ma już w „Zaparkowanych”.')
    expect(moveDayBlock).not.toHaveBeenCalled()
  })
})
