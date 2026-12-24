// @vitest-environment jsdom
/**
 * The phone's sheet „Dodaj” (D1125): „Dziś · Jutro · 15 min · 30 min · Ważne” under the field – a button and a word of the title are one
 * setting; „Do Skrzynki” and „Na oś · HH:MM” with a title, „Prośba teraz” and „+ Blok” with an empty field. The computers' window – none of it.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { QuickAddResult, WidgetActResult } from '@shared/api'
import { parseQuickWords, setQuickWord } from '@shared/quickDates'
import { DEFAULT_TASK_CATEGORY } from '@shared/model/requests'
import type { PastTask } from '@shared/similar'
import type { WidgetView } from '@shared/widget'
import { CompactContext } from '@renderer/components/compact'
import { usePhoneChrome } from '@renderer/store/phoneChrome'
import { closeToast, useUi } from '@renderer/store/ui'
import { useWidget } from '@renderer/store/widget'
import { QuickApp } from '@renderer/widget/QuickApp'

const TODAY = '2026-11-12'
const CATS = [{ id: 'anal', name: 'Analiza' }]

describe('słowo w tytule i przycisk to jedno ustawienie (D1125)', () => {
  it('dzień: dopisany, zamieniony, zdjęty; wpisana godzina zostaje przy nowym dniu i znika z dniem', () => {
    const set = (text: string, day: 'dziś' | 'jutro' | null) => setQuickWord(text, text.length, { kind: 'do', day }, TODAY, CATS).text
    expect(set('Kupić baterie', 'jutro')).toBe('Kupić baterie @jutro')
    expect(set('Kupić baterie @pt 30m', 'dziś')).toBe('Kupić baterie 30m @dziś')
    expect(set('Kupić baterie @jutro', null)).toBe('Kupić baterie')
    expect(set('Kupić baterie @jutro 15:00 !pt', 'dziś')).toBe('Kupić baterie !pt @dziś 15:00')
    expect(set('Kupić baterie @15:00', 'jutro')).toBe('Kupić baterie @jutro 15:00')
    expect(set('Kupić baterie @15:00', null)).toBe('Kupić baterie')
  })

  it('godzina nocy (00:00–03:59) zostaje słowem przy zmianie dnia – „+1” nie wchodzi do tytułu', () => {
    const set = (text: string, day: 'dziś' | 'jutro', nowMin: number | null = null) => setQuickWord(text, text.length, { kind: 'do', day }, TODAY, CATS, nowMin).text
    expect(set('Zadzwonić @jutro 01:00', 'dziś')).toBe('Zadzwonić @dziś 01:00')
    expect(parseQuickWords('Zadzwonić @dziś 01:00', TODAY)).toMatchObject({ title: 'Zadzwonić', doDate: TODAY, startMin: 1500 })
    expect(set('Zadzwonić @0:00 15m', 'jutro')).toBe('Zadzwonić 15m @jutro 00:00')
    // Past midnight (01:15 of the night after the date) as well.
    expect(set('Kupić @01:30', 'jutro', 1515)).toBe('Kupić @jutro 01:30')
    expect(set('Kupić @03:59', 'dziś', 1515)).toBe('Kupić @dziś 03:59')
  })

  it('kursor: po spacji następne litery zaczynają nowe słowo tytułu; spacja nie rośnie i zostaje po zdjęciu słów', () => {
    const press = (text: string, at: number, day: 'jutro' | null) => setQuickWord(text, at, { kind: 'do', day }, TODAY, CATS)
    expect(press('Kupić ', 6, 'jutro')).toEqual({ text: 'Kupić  @jutro', at: 6 })
    expect(press('Kupić  @jutro', 6, 'jutro')).toEqual({ text: 'Kupić  @jutro', at: 6 })
    expect(press('Kupić  @jutro', 6, null)).toEqual({ text: 'Kupić ', at: 6 })
    expect(parseQuickWords('Kupić  @jutro', TODAY).title).toBe('Kupić')
    // „@jutro ” typed by hand with the keyboard's space: the title gets its space back.
    expect(press('Kupić 15m ', 10, 'jutro')).toEqual({ text: 'Kupić  15m @jutro', at: 6 })
    // The words alone: the title is written before them.
    expect(press('15m', 3, 'jutro')).toEqual({ text: ' 15m @jutro', at: 0 })
    expect(press('@jutro ', 7, null)).toEqual({ text: '', at: 0 })
    // The cursor inside the title: nothing is added.
    expect(press('Kupić ', 2, 'jutro')).toEqual({ text: 'Kupić @jutro', at: 2 })
  })

  it('czas: ostatni wybór wygrywa, także nad drugim słowem tego rodzaju; termin i podkategoria zostają, „Ola:” i obce słowa też', () => {
    const set = (text: string, minutes: number | null) => setQuickWord(text, text.length, { kind: 'length', minutes }, TODAY, CATS).text
    expect(set('Raport 15m #anal', 30)).toBe('Raport #anal 30m')
    expect(set('Raport 1h 15m !jutro', 30)).toBe('Raport !jutro 30m')
    expect(set('Raport 30m', null)).toBe('Raport')
    expect(set('Ola: umowa @jutro', 15)).toBe('Ola: umowa @jutro 15m')
    expect(set('Raport #xyz', 15)).toBe('Raport #xyz 15m')
  })
})

let root: Root | null = null
let el: HTMLElement | null = null
const quickAdd = vi.fn(async (): Promise<QuickAddResult> => ({ ok: true, error: null, id: 'r1', title: 'Kupić baterie' }))
const widgetAction = vi.fn(async (_action: string, _arg?: string): Promise<WidgetActResult | null> => ({ ok: true, why: null }))
let past: PastTask[] = []
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  el?.remove()
  root = el = null
  quickAdd.mockClear()
  widgetAction.mockReset()
  widgetAction.mockResolvedValue({ ok: true, why: null })
  for (const t of useUi.getState().toasts) closeToast(t.id)
  usePhoneChrome.setState({ now: null })
  document.querySelector('[data-now-line]')?.remove()
  past = []
  vi.useRealTimers()
  useWidget.setState({ view: null })
  delete (window as unknown as { rd?: unknown }).rd
})

/** The field at 15:00 of `TODAY` (the main process's clock and the window's are one). */
async function mount(props: Parameters<typeof QuickApp>[0] = {}, compact = true) {
  vi.setSystemTime(Date.parse(`${TODAY}T14:00:00Z`))
  const calls: Record<string, unknown> = {
    quickAdd,
    widgetAction,
    quickToday: async () => ({ today: TODAY, nowMin: 900 }),
    quickCategories: async () => CATS,
    pastTasks: async () => past,
    quickPeople: async () => ({ on: true, people: [{ id: 'ola', name: 'Ola' }] })
  }
  ;(window as unknown as { rd: unknown }).rd = new Proxy({}, { get: (_t, k) => calls[String(k)] ?? (String(k).startsWith('on') ? () => () => undefined : async () => null) })
  el = document.createElement('div')
  document.body.append(el)
  root = createRoot(el)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(QuickApp, props))))
}
const q = (id: string) => el!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const field = () => q('quick-title') as HTMLInputElement
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), text)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
const tap = (id: string) => act(async () => void q(id)!.click())
const pressed = () => [...el!.querySelectorAll('[data-testid="quick-chips"] [aria-pressed="true"]')].map((b) => b.textContent)

describe('arkusz „Dodaj” (D1125)', () => {
  it('rząd pod polem: co wpisane, to podświetlone; przycisk dopisuje słowo, drugi raz je zdejmuje', async () => {
    await mount()
    expect(q('quick-chips')).toBeNull()
    await type('Kupić baterie 15m @jutro')
    expect([...q('quick-chips')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Dziś', 'Jutro', '15 min', '30 min', 'Ważne'])
    expect(pressed()).toEqual(['Jutro', '15 min'])
    await tap('quick-chip-today')
    expect(field().value).toBe('Kupić baterie 15m @dziś')
    expect(pressed()).toEqual(['Dziś', '15 min'])
    await tap('quick-chip-30')
    expect(field().value).toBe('Kupić baterie @dziś 30m')
    await tap('quick-chip-30')
    expect(field().value).toBe('Kupić baterie @dziś')
    // Typed after a tap – the typed word wins (the last choice).
    await type('Kupić baterie @dziś @jutro')
    expect(pressed()).toEqual(['Jutro'])
  })

  it('po przycisku kursor zostaje w tytule przed słowami – dalsze pisanie nie robi z nich zwykłego tekstu', async () => {
    await mount()
    await type('Kupić')
    field().focus()
    field().setSelectionRange(5, 5)
    await tap('quick-chip-tomorrow')
    expect([field().value, field().selectionStart]).toEqual(['Kupić @jutro', 5])
    await tap('quick-chip-15')
    expect([field().value, field().selectionStart]).toEqual(['Kupić @jutro 15m', 5])
    // The cursor put at the end by hand: after a button it is at the end of the title again, never inside a word.
    field().setSelectionRange(16, 16)
    await tap('quick-chip-today')
    expect([field().value, field().selectionStart]).toEqual(['Kupić 15m @dziś', 5])
    // The cursor inside the title stays where it was.
    field().setSelectionRange(2, 2)
    await tap('quick-chip-30')
    expect([field().value, field().selectionStart]).toEqual(['Kupić @dziś 30m', 2])
  })

  it('spacja klawiatury przed przyciskiem: dalej pisze się nowe słowo, zapisuje się ono w tytule', async () => {
    await mount()
    await type('Kupić ')
    field().focus()
    field().setSelectionRange(6, 6)
    await tap('quick-chip-tomorrow')
    const at = field().selectionStart!
    await type(`${field().value.slice(0, at)}baterie${field().value.slice(at)}`)
    expect(field().value).toBe('Kupić baterie @jutro')
    expect(pressed()).toEqual(['Jutro'])
  })

  it('godzina nocy zostaje przy zmianie dnia: słowa dalej są słowami', async () => {
    await mount()
    await type('Zadzwonić @jutro 01:00')
    await tap('quick-chip-today')
    expect(field().value).toBe('Zadzwonić @dziś 01:00')
    expect(pressed()).toEqual(['Dziś'])
    expect(q('quick-preview')!.textContent).toBe('Wykonać: dziś 01:00 +1')
    expect(q('quick-axis')!.textContent).toBe('Na oś · 01:00 +1')
  })

  it('czas z przyjętej podpowiedzi: „15 min” gaśnie od dotknięcia, podkategoria zostaje; drugie dotknięcie pisze słowo', async () => {
    past = [{ title: 'Kupić mleko', categoryId: 'anal', estimateMin: 15, at: 1 }]
    await mount()
    await type('Kupić mleko')
    await tap('task-like-offer')
    expect(pressed()).toEqual(['15 min'])
    await tap('quick-chip-15')
    expect([field().value, pressed()]).toEqual(['Kupić mleko', []])
    expect(q('task-like-taken')!.textContent).toBe('✓ Analiza')
    await tap('quick-save')
    expect(quickAdd).toHaveBeenLastCalledWith('Kupić mleko', { categoryId: 'anal' })
    await type('Kupić mleko')
    await tap('task-like-offer')
    await tap('quick-chip-15')
    await tap('quick-chip-15')
    expect([field().value, pressed()]).toEqual(['Kupić mleko 15m', ['15 min']])
    await tap('quick-chip-15')
    expect([field().value, pressed()]).toEqual(['Kupić mleko', []])
  })

  it('sama długość w podpowiedzi („Inne”): po zdjęciu podpowiedź stoi od nowa, nieprzyjęta', async () => {
    past = [{ title: 'Kupić mleko', categoryId: DEFAULT_TASK_CATEGORY, estimateMin: 15, at: 1 }]
    await mount()
    await type('Kupić mleko')
    await tap('task-like-offer')
    expect(pressed()).toEqual(['15 min'])
    await tap('quick-chip-15')
    expect(pressed()).toEqual([])
    expect(q('task-like-offer')).not.toBeNull()
  })

  it('„Ważne” gaśnie z pustym polem także, gdy opróżnił je przycisk albo zdjęta osoba', async () => {
    await mount()
    await type('@jutro')
    await tap('quick-chip-important')
    await tap('quick-chip-tomorrow')
    expect(field().value).toBe('')
    await type('Chleb')
    expect(pressed()).toEqual([])
    await type('Ola: ')
    await tap('quick-chip-important')
    await tap('quick-person-ola')
    expect(field().value).toBe('')
    await type('Chleb')
    expect(pressed()).toEqual([])
    await tap('quick-save')
    expect(quickAdd).toHaveBeenLastCalledWith('Chleb')
  })

  it('„Ważne”: podświetlone, w linii pod polem, priorytet P2 przy zapisie; „Do Skrzynki” bez niego jak dotąd', async () => {
    await mount()
    await type('Kupić baterie @jutro')
    await tap('quick-chip-important')
    expect(pressed()).toEqual(['Jutro', 'Ważne'])
    expect(q('quick-preview')!.textContent).toBe('Wykonać: jutro · ważne')
    await tap('quick-save')
    expect(quickAdd).toHaveBeenLastCalledWith('Kupić baterie @jutro', undefined, false, { priority: 'p2' })
    // Saved: the next title starts without it.
    await type('Chleb')
    expect(pressed()).toEqual([])
    await tap('quick-save')
    expect(quickAdd).toHaveBeenLastCalledWith('Chleb')
  })

  it('„Na oś”: godzina albo dzień już minęły – przycisk wyłączony, powód pod polem; „Do Skrzynki” działa', async () => {
    await mount()
    const axis = () => q('quick-axis') as HTMLButtonElement
    await type('Kupić baterie @jutro 09:00')
    expect([axis().disabled, q('quick-preview')!.textContent]).toEqual([false, 'Wykonać: jutro 09:00'])
    await tap('quick-chip-today')
    expect(field().value).toBe('Kupić baterie @dziś 09:00')
    expect([axis().disabled, axis().textContent]).toEqual([true, 'Na oś · 09:00'])
    expect(q('quick-preview')!.textContent).toBe('Wykonać: dziś 09:00 · nie stanie na osi: ta godzina już minęła')
    await tap('quick-axis')
    expect(quickAdd).not.toHaveBeenCalled()
    for (const words of ['@1.01.2020 15:00', '@1.01.2020']) {
      await type(`Kupić baterie ${words}`)
      expect(axis().disabled, words).toBe(true)
      expect(q('quick-preview')!.textContent, words).toContain('nie stanie na osi: ten dzień już minął')
    }
    expect((q('quick-save') as HTMLButtonElement).disabled).toBe(false)
    // The minute now still stands.
    await type('Kupić baterie @15:00')
    expect(axis().disabled).toBe(false)
  })

  it('„Na oś” z wpisaną godziną pokazuje ją i oddaje przy zapisie; bez znanego dnia przycisk czeka', async () => {
    await mount()
    await type('Kupić baterie')
    expect((q('quick-axis') as HTMLButtonElement).disabled).toBe(true)
    expect(q('quick-axis')!.textContent).toBe('Na oś')
    await type('Kupić baterie @jutro 15:00')
    expect(q('quick-axis')!.textContent).toBe('Na oś · 15:00')
    await tap('quick-axis')
    expect(quickAdd).toHaveBeenLastCalledWith('Kupić baterie @jutro 15:00', undefined, false, { at: { date: '2026-11-13', startMin: 900 } })
  })

  it('puste pole: „Prośba teraz” z osobami z paska i „+ Blok” zamiast przycisków zapisu', async () => {
    useWidget.setState({ view: { day: TODAY, quiet: false, hidden: false, requests: { people: [{ id: 'ola', name: 'Ola' }], running: null, interrupted: null } } as unknown as WidgetView })
    const done = vi.fn()
    const block = vi.fn()
    await mount({ onDone: done, onNewBlock: block })
    expect(q('quick-save')).toBeNull()
    expect(q('quick-now')!.textContent).toBe('Prośba teraz:Olainna…')
    await tap('quick-now-ola')
    expect(widgetAction).toHaveBeenLastCalledWith('request', 'now|ola|')
    await tap('quick-now-other')
    expect(widgetAction).toHaveBeenLastCalledWith('openMain', 'requests')
    expect(done).toHaveBeenCalledTimes(2)
    await tap('quick-block')
    expect(block).toHaveBeenCalledTimes(1)
    await type('x')
    expect(q('quick-now')).toBeNull()
    expect(q('quick-block')).toBeNull()
  })

  describe('T6807: „Prośba teraz” mówi, co się stało', () => {
    const view = (lines: unknown[] = []) => useWidget.setState({ view: { day: TODAY, quiet: false, hidden: false, lines, requests: { people: [{ id: 'ola', name: 'Ola' }], running: null, interrupted: null } } as unknown as WidgetView })
    const ANSWER = { id: 'clickUndo:request:7', text: 'Zaczęto: prośba (Ola)', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    const toasts = () => useUi.getState().toasts.map((t) => t.text)

    it('odmowa i błąd: arkusz zostaje z powodem, drugie dotknięcie próbuje znowu', async () => {
      view()
      const done = vi.fn()
      await mount({ onDone: done })
      widgetAction.mockResolvedValueOnce({ ok: false, why: 'Nie zapisano: brak folderu' })
      await tap('quick-now-ola')
      expect(q('quick-error')!.textContent).toBe('Nie zapisano: brak folderu')
      widgetAction.mockRejectedValueOnce(new Error('x'))
      await tap('quick-now-ola')
      expect(q('quick-error')!.textContent).toBe('Nie zapisano – sprawdź oś.')
      expect(done).not.toHaveBeenCalled()
      await tap('quick-now-ola')
      expect(done).toHaveBeenCalledTimes(1)
      expect(q('quick-error')).toBeNull()
    })

    it('w trakcie zapisu drugie dotknięcie nic nie robi, a arkusz zamyka się dopiero po nim; cudzy koszt czekający na „Potwierdź” nie otwiera arkusza „Teraz” nad „Sprawami”', async () => {
      view()
      const done = vi.fn()
      await mount({ onDone: done })
      let answer: (r: WidgetActResult) => void = () => undefined
      widgetAction.mockImplementationOnce(() => new Promise((r) => (answer = r)))
      await tap('quick-now-ola')
      await tap('quick-now-ola')
      expect(widgetAction).toHaveBeenCalledTimes(1)
      expect(done).not.toHaveBeenCalled()
      await act(async () => answer({ ok: true, why: null, waits: true }))
      expect(done).toHaveBeenCalledTimes(1)
      widgetAction.mockResolvedValueOnce({ ok: true, why: null, waits: true })
      await tap('quick-now-other')
      expect(done).toHaveBeenCalledTimes(2)
      expect(usePhoneChrome.getState().now).toBeNull()
    })

    it('linii paska nie widać („Więcej”, góra schowana) – dymek z „Cofnij”; linia na widoku – bez dymka', async () => {
      const OLD = { ...ANSWER, id: 'clickUndo:finished:6', text: 'Skończono: Pisanie' }
      view([OLD])
      await mount()
      await tap('quick-now-ola')
      // The bar's view comes after the click: an older answer is not this one's.
      expect(toasts()).toEqual([])
      await act(async () => view([ANSWER, OLD]))
      expect(toasts()).toEqual(['Zaczęto: prośba (Ola)'])
      await act(async () => void useUi.getState().toasts[0]!.action!.run())
      expect(widgetAction).toHaveBeenLastCalledWith('line', 'clickUndo:request:7|undo')
      // The bar's own undo: no step of the window's stack, and gone with its line (it takes nothing back later).
      expect(useUi.getState().toasts[0]!.undoId).toBeUndefined()
      for (const t of useUi.getState().toasts) closeToast(t.id)
      view()
      await tap('quick-now-ola')
      await act(async () => view([ANSWER]))
      expect(toasts()).toEqual(['Zaczęto: prośba (Ola)'])
      // The day not counted for a moment: the line comes back, the message stays.
      await act(async () => useWidget.setState({ view: { day: null, lines: [] } as unknown as WidgetView }))
      expect(toasts()).toEqual(['Zaczęto: prośba (Ola)'])
      await act(async () => view([OLD]))
      expect(toasts()).toEqual([])
      const line = document.createElement('div')
      line.setAttribute('data-now-line', '')
      line.getClientRects = () => [{}] as unknown as DOMRectList
      document.body.append(line)
      view()
      await tap('quick-now-ola')
      await act(async () => view([ANSWER]))
      expect(toasts()).toEqual([])
    })
  })

  it('w ciszy „inna…” to „osoba: ?”, bez okna (jak „Zrobione teraz” paska)', async () => {
    useWidget.setState({ view: { day: TODAY, quiet: true, hidden: false, requests: { people: [], running: null, interrupted: null } } as unknown as WidgetView })
    await mount()
    await tap('quick-now-other')
    expect(widgetAction).toHaveBeenLastCalledWith('request', 'now||')
  })

  it('okienko komputera bez zmian: żadnego z tych przycisków', async () => {
    await mount({ onNewBlock: () => undefined }, false)
    expect(q('quick-block')).toBeNull()
    await type('Kupić baterie @jutro')
    for (const id of ['quick-chips', 'quick-save', 'quick-axis', 'quick-now']) expect(q(id), id).toBeNull()
  })
})
