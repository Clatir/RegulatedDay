// @vitest-environment jsdom
/**
 * D655 „Potwierdź minione wg planu” in the line over the axis of „Dziś” (`ConfirmPast`, D664 – the whole words with how many): there only with today's blocks assumed before now whose end
 * passed, the module of energy on; „▸” lists them with boxes – one unchecked is not confirmed; one click writes the rest (one call of the main
 * process), the toast „Potwierdzono wg planu: N bloków · Cofnij” takes them back in one.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { rdFrom } from '@shared/model/rd'
import type { PlanBlock } from '@shared/model/plan'
import { CompactContext } from '@renderer/components/compact'
import { useDensity } from '@renderer/store/density'
import { ERROR_TOAST_MARK } from '@shared/errorToast'
import { CONFIRM_PAST_FAILED_TEXT, CONFIRM_PAST_GONE_TEXT, CONFIRM_PAST_KEPT_TEXT, CONFIRM_PAST_TEXT, ConfirmPast, confirmPast, confirmPastShort, pastOffered, UNDO_CONFIRM_PAST_FAILED_TEXT, undoConfirmPast } from '@renderer/features/today/ConfirmPast'
import { useEscapeLayer } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { useUi } from '@renderer/store/ui'
import { installEscape } from '@renderer/lib/escape'
import { block, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-25'
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const plan: PlanBlock[] = [{ ...block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), origin: 'user' }, { ...block({ id: 'b', cat: 'inne', at: '09:00', min: 60 }), origin: 'user' }, LATER]

function model(now: string, o: { plan?: PlanBlock[]; energy?: boolean } = {}): DayModel {
  const s = new Scenario({ date: DATE, plan: o.plan ?? plan, wake: '06:30', settings: { transitionBufferMin: 0 } })
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn: o.energy !== false })
  return { date: DATE, ctx, state, energy } as unknown as DayModel
}
const names = { rd: rdFrom({}), settings: computeDay(new Scenario({ date: DATE, plan }).contextAt(0)).settings, routines: [], requests: [] }

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
const rd = {
  confirmPast: vi.fn(async (_day: string, ids: string[]): Promise<Awaited<ReturnType<RdApi['confirmPast']>>> => ({ ok: true, why: null, confirm: null, written: ids.flatMap((id) => [`${id}-s`, `${id}-e`]), taken: ids, skipped: [] as string[] })),
  undoConfirmPast: vi.fn(async () => ({ ok: true, why: null, confirm: null, restored: ['a'], kept: [] as string[] })),
  // `reloadData` (1.43.0): the window reads the data again after a write – here a read that fails (nothing to lay), counted.
  dataView: vi.fn(async () => {
    throw new Error('bez widoku w teście')
  })
}
beforeEach(() => {
  rd.confirmPast.mockClear()
  rd.undoConfirmPast.mockClear()
  rd.dataView.mockClear()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd as unknown as Partial<RdApi>
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})
async function mount(m: DayModel, today = DATE) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(ConfirmPast, { model: m, names, offered: pastOffered(m, today) })))
}
/** The same mounted button given what the day offers now (a re-render, as `TodayPage` after a count of the day). */
const rerender = (m: DayModel, offered: ReturnType<typeof pastOffered>) => act(async () => root!.render(createElement(ConfirmPast, { model: m, names, offered })))
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: HTMLElement) => act(async () => void el.click())

describe('„Potwierdź minione wg planu” (D655)', () => {
  it('tylko z minionymi zakładanymi blokami dziś, z modułem energii; inny dzień, przed nimi, bez modułu – nic', async () => {
    await mount(model('12:00'))
    // D664: the whole words on the button (no „✓” with its words only in a title).
    expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (2)`)
    expect(q('confirm-past')!.getAttribute('title')).toBeNull()
    act(() => root!.unmount())
    for (const [m, today] of [[model('07:30'), DATE], [model('12:00'), '2026-11-26'], [model('12:00', { energy: false }), DATE]] as const) {
      host!.remove()
      await mount(m, today)
      expect(q('confirm-past-box')).toBeNull()
      act(() => root!.unmount())
    }
    root = null
  })

  it('telefon „Gęsta” (D898): na przycisku krótko „Potwierdź (N)”, pełne słowa w nazwie przycisku (aria-label); „Zwykła” i komputer – pełny napis', async () => {
    expect(confirmPastShort(2, 2)).toBe('Potwierdź (2)')
    expect(confirmPastShort(1, 2)).toBe('Potwierdź (1 z 2)')
    const m = model('12:00')
    const phone = (density: 'dense' | 'normal', compact = true) =>
      act(async () => {
        useDensity.setState({ density })
        root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(ConfirmPast, { model: m, names, offered: pastOffered(m, DATE) })))
      })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await phone('dense')
    expect(q('confirm-past')!.textContent).toBe('Potwierdź (2)')
    expect(q('confirm-past')!.getAttribute('aria-label')).toBe(`${CONFIRM_PAST_TEXT} (2)`)
    await click(q('confirm-past-more')!)
    await click(q('confirm-past-item-a')!)
    expect(q('confirm-past')!.textContent).toBe('Potwierdź (1 z 2)')
    expect(q('confirm-past')!.getAttribute('aria-label')).toBe(`${CONFIRM_PAST_TEXT} (1 z 2)`)
    await phone('normal')
    expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (1 z 2)`)
    expect(q('confirm-past')!.getAttribute('aria-label')).toBeNull()
    await phone('dense', false)
    expect(q('confirm-past')!.getAttribute('aria-label')).toBeNull()
    act(() => useDensity.setState({ density: 'normal' }))
  })

  it('jedno kliknięcie – wszystkie; „▸” – lista z polami, odznaczony nie idzie; dymek z jednym „Cofnij” dla całej partii', async () => {
    await mount(model('12:00'))
    await click(q('confirm-past-more')!)
    expect([...q('confirm-past-list')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual([CONFIRM_PAST_TEXT, 'Inne obowiązki08:00–09:00', 'Inne obowiązki09:00–10:00'])
    await click(q('confirm-past-item-a')!)
    expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (1 z 2)`)
    await click(q('confirm-past')!)
    expect(rd.confirmPast).toHaveBeenCalledWith(DATE, ['b'])
    // Written: once the day is counted again (T5209) the list closes, its boxes checked again – a (left unchecked) is offered whole, „(1)”,
    // not „(0 z 1)”.
    const m = model('12:00')
    await rerender(m, pastOffered(m, DATE).filter((x) => x.id === 'a'))
    expect(q('confirm-past-list')).toBeNull()
    expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (1)`)
    expect(q('confirm-past')!.hasAttribute('disabled')).toBe(false)
    const t = useUi.getState().toasts.at(-1)!
    expect(t.text).toBe('Potwierdzono wg planu: 1 blok')
    expect(t.action?.label).toBe('Cofnij')
    await act(async () => void (await t.action!.run()))
    expect(rd.undoConfirmPast).toHaveBeenCalledWith(DATE, ['b-s', 'b-e'])
  })

  it('blok, którego nie było już do potwierdzenia (inny komputer zdążył) – dymek to dopisuje', async () => {
    rd.confirmPast.mockResolvedValueOnce({ ok: true, why: null, confirm: null, written: ['a-s', 'a-e'], taken: ['a'], skipped: ['b'] })
    await mount(model('12:00'))
    await click(q('confirm-past')!)
    expect(useUi.getState().toasts.at(-1)!.text).toBe('Potwierdzono wg planu: 1 blok · 1 bloku nie było już do potwierdzenia')
  })

  it('jedna reguła obecności: `pastOffered` – dziś, z modułem energii, z kandydatami (bez nich `TodayPage` nie podaje przycisku)', () => {
    expect(pastOffered(model('12:00'), DATE).map((x) => x.id)).toEqual(['a', 'b'])
    expect(pastOffered(model('07:30'), DATE)).toEqual([])
    expect(pastOffered(model('12:00', { energy: false }), DATE)).toEqual([])
    expect(pastOffered(model('12:00'), '2026-11-26')).toEqual([])
  })

  it('kandydaci zniknęli przy otwartej liście: warstwa znika – Esc trafia do warstwy pod nią za pierwszym razem; nowy kandydat nie otwiera listy sam', async () => {
    const under = vi.fn()
    function Under() {
      useEscapeLayer(true, under)
      return null
    }
    const holder = document.createElement('div')
    document.body.append(holder)
    const below = createRoot(holder)
    await act(async () => below.render(createElement(Under)))
    const m = model('12:00')
    await mount(m)
    await click(q('confirm-past-more')!)
    expect(q('confirm-past-list')).not.toBeNull()
    await rerender(m, [])
    expect(q('confirm-past-box')).toBeNull()
    await act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(under).toHaveBeenCalledTimes(1)
    await rerender(m, pastOffered(m, DATE))
    expect(q('confirm-past-box')).not.toBeNull()
    expect(q('confirm-past-list')).toBeNull()
    act(() => below.unmount())
    holder.remove()
  })

  it('lista to warstwa: Esc i klik obok ją zamykają', async () => {
    await mount(model('12:00'))
    await click(q('confirm-past-more')!)
    expect(q('confirm-past-list')).not.toBeNull()
    await act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(q('confirm-past-list')).toBeNull()
    await click(q('confirm-past-more')!)
    const outside = document.createElement('div')
    document.body.append(outside)
    await act(async () => void outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })))
    expect(q('confirm-past-list')).toBeNull()
    outside.remove()
  })

  it('„Cofnij”, które zastało blok zmieniony od potwierdzenia – mówi, że zostaje', async () => {
    rd.undoConfirmPast.mockResolvedValueOnce({ ok: true, why: null, confirm: null, restored: ['a'], kept: ['b'] })
    await mount(model('12:00'))
    await click(q('confirm-past')!)
    expect(rd.confirmPast).toHaveBeenCalledWith(DATE, ['a', 'b'])
    await act(async () => void (await useUi.getState().toasts.at(-1)!.action!.run()))
    expect(useUi.getState().toasts.at(-1)!.text).toBe(CONFIRM_PAST_KEPT_TEXT)
  })

  it('błąd wywołania (IPC) – dymek naszymi słowami „Nie potwierdzono …” / „Nie cofnięto …”, nic nie zostaje odrzucone bez obsługi (T3197, T3240, T3242, T3244)', async () => {
    // Electron's own words before the error (T3240): never in the toast – our words only, the error to the console; no promise of a retry –
    // the call fails as well with no data folder open, where waiting does not help (T3242); nor that nothing was written – a write may have
    // failed after its first event (T3244). The spy goes whatever the assertions say (T3243).
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      rd.confirmPast.mockRejectedValueOnce(new Error("Error invoking remote method 'rd:confirmPast': Error: folder danych nie jest otwarty"))
      await expect(confirmPast(DATE, ['a'])).resolves.toBe(false)
      expect(useUi.getState().toasts.at(-1)!.text).toBe(CONFIRM_PAST_FAILED_TEXT)
      expect(CONFIRM_PAST_FAILED_TEXT).toBe('Nie potwierdzono – sprawdź oś.')
      rd.undoConfirmPast.mockRejectedValueOnce(new Error("Error invoking remote method 'rd:undoConfirmPast': Error: folder danych nie jest otwarty"))
      await expect(undoConfirmPast(DATE, ['a-s', 'a-e'])).resolves.toBe(false)
      expect(useUi.getState().toasts.at(-1)!.text).toBe(UNDO_CONFIRM_PAST_FAILED_TEXT)
      expect(UNDO_CONFIRM_PAST_FAILED_TEXT).toBe('Nie cofnięto – sprawdź oś.')
      expect(useUi.getState().toasts.some((t) => t.text.includes('Error invoking') || t.text.includes('spróbuj za chwilę') || t.text.includes('nic nie zapisano'))).toBe(false)
      // The place's own warnings (the red toasts' traces – T5203 – aside).
      expect(warn.mock.calls.filter((c) => !String(c[0]).startsWith(ERROR_TOAST_MARK))).toHaveLength(2)
    } finally {
      warn.mockRestore()
    }
  })

  it('D943: po zapisie okno czyta dane od razu (`reloadData`) – przycisk czeka na nowy widok; „już potwierdzone” (puste `taken`) – bez dymka', async () => {
    await expect(confirmPast(DATE, ['a'])).resolves.toBe(true)
    expect(rd.dataView).toHaveBeenCalledTimes(1)
    useUi.setState({ toasts: [] })
    rd.confirmPast.mockResolvedValueOnce({ ok: true, why: null, confirm: null, written: [], taken: [], skipped: ['a'] })
    await expect(confirmPast(DATE, ['a'])).resolves.toBe(true)
    expect(useUi.getState().toasts).toEqual([])
    expect(rd.dataView).toHaveBeenCalledTimes(2)
  })

  it('D943: odmowa z kodem gone (blok zaczęty gdzie indziej, potwierdzony innym kliknięciem) – szary dymek, oś czytana od nowa', async () => {
    rd.confirmPast.mockResolvedValueOnce({ ok: false, why: 'tych bloków nie ma już do potwierdzenia', confirm: null, code: 'gone', written: [], taken: [], skipped: [] })
    // „The axis is current” said once it is read again, not before.
    let toastsWhileRead = -1
    rd.dataView.mockImplementationOnce(async () => {
      toastsWhileRead = useUi.getState().toasts.length
      throw new Error('bez widoku w teście')
    })
    await expect(confirmPast(DATE, ['a'])).resolves.toBe(false)
    expect(toastsWhileRead).toBe(0)
    expect(useUi.getState().toasts.map((t) => ({ kind: t.kind, text: t.text }))).toEqual([{ kind: 'info', text: 'Tych bloków nie ma już do potwierdzenia – oś jest aktualna.' }])
    expect(CONFIRM_PAST_GONE_TEXT).toBe('Tych bloków nie ma już do potwierdzenia – oś jest aktualna.')
    expect(rd.dataView).toHaveBeenCalledTimes(1)
    // Another refusal – as before, red, with the main process's words.
    useUi.setState({ toasts: [] })
    rd.confirmPast.mockResolvedValueOnce({ ok: false, why: 'potwierdzić wg planu można tylko dzisiejsze bloki', confirm: null, written: [], taken: [], skipped: [] })
    await expect(confirmPast(DATE, ['a'])).resolves.toBe(false)
    expect(useUi.getState().toasts.map((t) => t.kind)).toEqual(['error'])
  })

  it('D943, T5209: przycisk wyłączony aż do nowego modelu dnia (nie tylko do odpowiedzi procesu głównego ani do nowego widoku)', async () => {
    let read!: () => void
    rd.dataView.mockImplementationOnce(() => new Promise((_, no) => (read = () => no(new Error('bez widoku')))))
    const m = model('12:00')
    await mount(m)
    await click(q('confirm-past')!)
    expect(rd.confirmPast).toHaveBeenCalledTimes(1)
    expect(q('confirm-past')!.hasAttribute('disabled')).toBe(true)
    // The view is read; the day is counted later (`useRead` on the stamp) – the old model still offers what was sent.
    await act(async () => read())
    expect(q('confirm-past')!.hasAttribute('disabled')).toBe(true)
    await rerender(m, [{ ...pastOffered(m, DATE)[0]!, id: 'other' }])
    expect(q('confirm-past')!.hasAttribute('disabled')).toBe(false)
  })

  it('T5209: drugi klik przed nowym modelem dnia nie wysyła bloku odznaczonego; po nowym modelu – pola znowu zaznaczone', async () => {
    const plan3: PlanBlock[] = [...plan.slice(0, 2), { ...block({ id: 'c', cat: 'inne', at: '10:00', min: 60 }), origin: 'user' }, LATER]
    const m = model('12:00', { plan: plan3 })
    await mount(m)
    expect(pastOffered(m, DATE).map((x) => x.id)).toEqual(['a', 'b', 'c'])
    await click(q('confirm-past-more')!)
    await click(q('confirm-past-item-a')!)
    expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (2 z 3)`)
    await click(q('confirm-past')!)
    // The view is new, the model of the day not yet: a second click – nothing; „a” stays unchecked meanwhile.
    await click(q('confirm-past')!)
    expect(rd.confirmPast.mock.calls).toEqual([[DATE, ['b', 'c']]])
    expect(q('confirm-past')!.hasAttribute('disabled')).toBe(true)
    expect((q('confirm-past-item-a') as HTMLInputElement).checked).toBe(false)
    // The day counted again offers „a” only: the list closes, its box checked again (D664) – „(1)”, the button free.
    await rerender(m, pastOffered(m, DATE).filter((x) => x.id === 'a'))
    expect(q('confirm-past-list')).toBeNull()
    expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (1)`)
    expect(q('confirm-past')!.hasAttribute('disabled')).toBe(false)
  })

  it('T5209: model dnia nie przychodzi – po 5 s przycisk znowu czynny, a odznaczone pole i otwarta lista zostają; nowy model bez wysłanych – lista zamknięta, pola zaznaczone (D664)', async () => {
    const m = model('12:00')
    await mount(m)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await click(q('confirm-past-more')!)
      await click(q('confirm-past-item-a')!)
      await click(q('confirm-past')!)
      expect(rd.confirmPast.mock.calls).toEqual([[DATE, ['b']]])
      expect(q('confirm-past')!.hasAttribute('disabled')).toBe(true)
      await act(async () => void (await vi.advanceTimersByTimeAsync(4999)))
      expect(q('confirm-past')!.hasAttribute('disabled')).toBe(true)
      await act(async () => void (await vi.advanceTimersByTimeAsync(1)))
      // The hold is over, nothing else: the model of the day still offers „b” – the list stays open with „a” unchecked, the button takes a click.
      expect(q('confirm-past')!.hasAttribute('disabled')).toBe(false)
      expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (1 z 2)`)
      expect(q('confirm-past-list')).not.toBeNull()
      expect((q('confirm-past-item-a') as HTMLInputElement).checked).toBe(false)
      await click(q('confirm-past')!)
      expect(rd.confirmPast.mock.calls).toEqual([
        [DATE, ['b']],
        [DATE, ['b']]
      ])
      // The day counted again offers „a” only: as before – the list closes, its box checked again, „(1)”, the button free.
      await rerender(m, pastOffered(m, DATE).filter((x) => x.id === 'a'))
      expect(q('confirm-past-list')).toBeNull()
      expect(q('confirm-past')!.textContent).toBe(`${CONFIRM_PAST_TEXT} (1)`)
      expect(q('confirm-past')!.hasAttribute('disabled')).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
