// @vitest-environment jsdom
/**
 * D1040: the actions of the list „Zaparkowane” as the window sends them (the main process judges and writes): „Zacznij” (`start`), „Odwołaj” (`cancel`),
 * the drag back onto the axis of a begun block (`unpark` with the place), each with its toast and „Cofnij” (`undoParked` with the ids its write answered) –
 * the cost asked at „Zacznij” (the toast's „Potwierdź”), a refusal said, a failed call said (T5945).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi, TimerIn, TimerResult } from '@shared/api'
import { placeLogical } from '@shared/time/day'
import { cancelParked, dropParked, PARKED_FAILED_TEXT, parkedLine, startParked, undoParked } from '@renderer/features/today/parkedActions'
import { UNDO_DONE, UNDO_KEPT } from '@renderer/lib/undoStack'
import { useUi } from '@renderer/store/ui'
import { PARKED_DATE, parkedModel } from './parkedModel'

const reloadData = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), reloadData }))

const ok = (ids: string[] = ['e1']): TimerResult => ({ ok: true, why: null, confirm: null, wrote: { day: PARKED_DATE, ids } })
let answers: Array<TimerResult | Error> = []
const timer = vi.fn(async (_a: TimerIn): Promise<TimerResult> => {
  const r = answers.shift() ?? ok()
  if (r instanceof Error) throw r
  return r
})
beforeEach(() => {
  answers = []
  timer.mockClear()
  reloadData.mockClear()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = { timer } as unknown as Partial<RdApi>
  useUi.setState({ toasts: [] })
})
afterEach(() => vi.restoreAllMocks())

const lastToast = () => useUi.getState().toasts.at(-1)!

describe('akcje listy „Zaparkowane” (D1040)', () => {
  it('„Zacznij”: akcja start z dniem, odczyt danych, dymek „Zaczęto: … – z „Zaparkowanych”” z „Cofnij”, które cofa zapisane zdarzenia (undoParked)', async () => {
    answers = [ok(['e7', 'e8'])]
    expect(await startParked(PARKED_DATE, 'a', 'Raport')).toBe(true)
    expect(timer).toHaveBeenCalledWith({ a: 'start', block: 'a', day: PARKED_DATE })
    expect(reloadData).toHaveBeenCalled()
    expect(lastToast()).toMatchObject({ text: parkedLine.start('Raport'), action: { label: 'Cofnij' } })
    expect(lastToast().text).toBe('Zaczęto: Raport – z „Zaparkowanych”')
    answers = [ok()]
    expect(await lastToast().action!.run()).toBe(UNDO_DONE)
    expect(timer).toHaveBeenLastCalledWith({ a: 'undoParked', ids: ['e7', 'e8'], day: PARKED_DATE })
  })

  it('„Odwołaj”: akcja cancel, dymek „Odwołano: …” z „Cofnij”', async () => {
    expect(await cancelParked(PARKED_DATE, 'b', 'Spacer')).toBe(true)
    expect(timer).toHaveBeenCalledWith({ a: 'cancel', block: 'b', day: PARKED_DATE })
    expect(lastToast()).toMatchObject({ text: 'Odwołano: Spacer', action: { label: 'Cofnij' } })
  })

  it('koszt do potwierdzenia: bez zapisu, dymek z „Potwierdź” wysyła ten sam start z confirm', async () => {
    answers = [{ ok: false, why: null, confirm: { block: 'a', minutes: 20, overrun: false, bedtime: false } }]
    expect(await startParked(PARKED_DATE, 'a', 'Raport')).toBe(false)
    expect(lastToast().action!.label).toBe('Potwierdź')
    answers = [ok()]
    lastToast().action!.run()
    await vi.waitFor(() => expect(timer).toHaveBeenLastCalledWith({ a: 'start', block: 'a', day: PARKED_DATE, confirm: true }))
  })

  it('odmowa: powód w dymku, bez „Cofnij”; wywołanie, które nie doszło – nasz tekst i błąd', async () => {
    answers = [{ ok: false, why: 'Blok już biegnie.', confirm: null, code: 'parked' }]
    expect(await startParked(PARKED_DATE, 'a', 'Raport')).toBe(false)
    expect(lastToast()).toMatchObject({ text: 'Blok już biegnie.', kind: 'info', action: undefined })
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    answers = [new Error('ipc')]
    expect(await cancelParked(PARKED_DATE, 'a', 'Raport')).toBe(false)
    expect(lastToast()).toMatchObject({ text: PARKED_FAILED_TEXT, kind: 'error' })
  })

  it('„Cofnij”: odmowa silnika – powiedziana, nic nie wraca na stos (bez odpowiedzi); wywołanie, które padło – UNDO_KEPT (zostaje do ponowienia)', async () => {
    answers = [ok()]
    await startParked(PARKED_DATE, 'a', 'Raport')
    const run = lastToast().action!.run
    answers = [{ ok: false, why: 'Blok zaczął się od tego czasu.', confirm: null, code: 'clickGone' }]
    expect(await run()).toBeUndefined()
    expect(lastToast().text).toBe('Blok zaczął się od tego czasu.')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    answers = [new Error('ipc')]
    expect(await run()).toBe(UNDO_KEPT)
    expect(await undoParked(PARKED_DATE, ['e1'])).toBe(true)
  })

  it('przeciągnięcie zaczętego na oś: unpark z miejscem upuszczenia (chwila na osi), dymek „… wraca na oś o 14:00” z „Cofnij”', async () => {
    const m = parkedModel()
    const item = { id: 'a', how: 'begun' as const, block: m.ctx.plan.find((b) => b.id === 'a')! }
    expect(await dropParked(m, item, 14 * 60, 'Raport')).toBe(true)
    expect(timer).toHaveBeenCalledWith({ a: 'unpark', block: 'a', day: PARKED_DATE, place: placeLogical(PARKED_DATE, 14 * 60) })
    expect(lastToast()).toMatchObject({ text: 'Raport wraca na oś o 14:00', action: { label: 'Cofnij' } })
  })
})
