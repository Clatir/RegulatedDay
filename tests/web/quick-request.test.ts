// @vitest-environment jsdom
/**
 * A request from „Do Skrzynki” (D1122) in the window and the bar: the line before Enter and the people's buttons, „Cofnij” under the field
 * after the save, the field opened as a request by „+ Prośba do kolejki” (the bar's own field; on the desktop bar the window).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { installEscape } from '@renderer/lib/escape'
import { Bar } from '@renderer/widget/Bar'
import { QuickApp } from '@renderer/widget/QuickApp'
import { noFolderView, type WidgetView } from '@shared/widget'

let uninstallEscape: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  uninstallEscape = installEscape()
})
afterAll(() => uninstallEscape())

let root: Root | null = null
let host: HTMLElement | null = null
let shown: ((asRequest?: boolean) => void) | null = null
beforeEach(() => {
  const api: Partial<RdApi> = {
    quickToday: () => Promise.resolve({ today: '2026-11-12', nowMin: null }),
    quickCategories: () => Promise.resolve([]),
    pastTasks: () => Promise.resolve([{ title: 'sprawdzić umowę', categoryId: 'analiza', estimateMin: 15, at: 1 }]),
    quickPeople: () => Promise.resolve({ on: true, people: [{ id: 'ola', name: 'Ola' }, { id: 'marek', name: 'Marek' }] }),
    quickAdd: vi.fn(async () => ({ ok: true as const, error: null, id: 'x', title: 'Ola – sprawdzić umowę', request: true as const, batch: 'b1' })),
    quickAddMany: vi.fn(async () => ({ ok: true, error: null, count: 2, notPlaced: 0, batch: 'b2' })),
    quickUndo: vi.fn(async () => ({ ok: true, error: null, undone: 1, kept: 0 })),
    quickClose: vi.fn(),
    quickGrow: vi.fn(),
    widgetAction: vi.fn(async () => null),
    panelTouch: () => undefined,
    onBarDragOver: () => () => undefined,
    onQuickShown: (fn: (asRequest?: boolean) => void) => {
      shown = fn
      return () => void (shown = null)
    }
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  shown = null
  delete (window as unknown as { rd?: unknown }).rd
})

async function render(node: ReturnType<typeof createElement>): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (id: string) => act(async () => void q(id)!.click())
async function type(id: string, text: string): Promise<void> {
  const input = q(id) as HTMLInputElement
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const enter = (id: string) => act(async () => void q(id)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
async function paste(id: string, text: string): Promise<void> {
  const e = new Event('paste', { bubbles: true, cancelable: true })
  Object.assign(e, { clipboardData: { getData: () => text } })
  await act(async () => void q(id)!.dispatchEvent(e))
}
const value = (id: string) => (q(id) as HTMLInputElement).value
const selected = () => [...host!.querySelectorAll('[data-testid^="quick-person-"][aria-pressed="true"]')].map((e) => e.textContent)

describe('okno „Do Skrzynki”: prośba', () => {
  it('„Ola: …” – pod polem „Prośba: Ola · …” i przyciski osób; po Enter „Dodano prośbę: … · Cofnij” i okno zostaje', async () => {
    await render(createElement(QuickApp))
    await type('quick-title', 'sprawdzić umowę')
    expect(q('task-like-offer')).not.toBeNull()
    expect(q('quick-people')).toBeNull()
    await type('quick-title', 'Ola: sprawdzić umowę 10m @jutro')
    expect(q('quick-preview')!.textContent).toBe('Prośba: Ola · Wykonać: jutro · 10 min')
    // A request takes no subcategory and length of a similar task.
    expect(q('task-like-offer')).toBeNull()
    expect([...q('quick-people')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Ola', 'Marek', 'bez osoby'])
    expect(selected()).toEqual(['Ola'])
    await click('quick-person-marek')
    expect(value('quick-title')).toBe('Marek: sprawdzić umowę 10m @jutro')
    await click('quick-person-none')
    expect(value('quick-title')).toBe('sprawdzić umowę 10m @jutro')
    expect(q('quick-preview')!.textContent).toBe('Prośba: bez osoby · Wykonać: jutro · 10 min')
    await click('quick-person-ola')
    await enter('quick-title')
    expect(window.rd.quickAdd).toHaveBeenLastCalledWith('Ola: sprawdzić umowę 10m @jutro', undefined, true)
    expect(q('quick-list-text')!.textContent).toBe('Dodano prośbę: Ola – sprawdzić umowę')
    expect(q('quick-saved')).toBeNull()
    expect(q('quick-people')).toBeNull()
    await click('quick-undo')
    expect(window.rd.quickUndo).toHaveBeenCalledWith('b1')
    expect(q('quick-list-text')!.textContent).toBe('Cofnięto 1 sprawę')
  })

  it('T6770: drugi Enter w pustym już polu nie zabiera „Cofnij” ani po prośbie, ani po wklejonej liście', async () => {
    await render(createElement(QuickApp))
    await type('quick-title', 'Ola: sprawdzić umowę')
    await enter('quick-title')
    expect(value('quick-title')).toBe('')
    await enter('quick-title')
    expect(q('quick-error')).toBeNull()
    expect(q('quick-undo')).not.toBeNull()
    expect(window.rd.quickAdd).toHaveBeenCalledTimes(1)
    await click('quick-undo')
    expect(window.rd.quickUndo).toHaveBeenCalledWith('b1')
    await paste('quick-title', 'mleko\nchleb')
    await enter('quick-title')
    await enter('quick-title')
    expect(window.rd.quickAdd).toHaveBeenCalledTimes(1)
    await click('quick-undo')
    expect(window.rd.quickUndo).toHaveBeenLastCalledWith('b2')
  })
  it('nieznane imię – pod polem, że powstanie zadanie, bez przycisków; Enter bez flagi prośby', async () => {
    await render(createElement(QuickApp))
    await type('quick-title', 'Kasia: kot')
    expect(q('quick-preview')!.textContent).toBe('Zadanie · „Kasia” nie ma na liście osób')
    expect(q('quick-people')).toBeNull()
    await enter('quick-title')
    expect(window.rd.quickAdd).toHaveBeenLastCalledWith('Kasia: kot')
  })

  it('otwarte przez „+ Prośba do kolejki”: przyciski od razu, „bez osoby” wybrane; otwarte skrótem z pustym polem – znowu zadanie', async () => {
    await render(createElement(QuickApp))
    await act(async () => shown!(true))
    expect(selected()).toEqual(['bez osoby'])
    expect(q('quick-preview')!.textContent).toBe('Prośba: bez osoby')
    await act(async () => shown!(false))
    expect(q('quick-people')).toBeNull()
  })

  it('wklejona lista z imionami: pytanie mówi, ile będzie próśb', async () => {
    await render(createElement(QuickApp))
    await paste('quick-title', 'Ola: klucze\nchleb\nMarek: rower')
    expect(q('quick-paste')!.textContent).toContain('Dodać 3 sprawy, w tym 2 prośby?')
  })

  it('po zapisie prośby okno zostaje polem prośby: druga wpisana od razu też nią jest; skrót z pustym polem – zadanie', async () => {
    await render(createElement(QuickApp))
    await act(async () => shown!(true))
    await type('quick-title', 'paczka')
    await enter('quick-title')
    expect(q('quick-list-text')).not.toBeNull()
    await type('quick-title', 'druga')
    expect(q('quick-preview')!.textContent).toBe('Prośba: bez osoby')
    expect(selected()).toEqual(['bez osoby'])
    await enter('quick-title')
    expect(vi.mocked(window.rd.quickAdd).mock.calls).toEqual([['paczka', undefined, true], ['druga', undefined, true]])
    await act(async () => shown!(false))
    await type('quick-title', 'Chleb')
    await enter('quick-title')
    expect(window.rd.quickAdd).toHaveBeenLastCalledWith('Chleb')
  })

  it('tekst obok wklejonej listy zostaje prośbą, jak był', async () => {
    await render(createElement(QuickApp))
    await act(async () => shown!(true))
    await type('quick-title', 'paczka')
    await paste('quick-title', 'klucze\nrower')
    await enter('quick-title')
    expect(window.rd.quickAddMany).toHaveBeenLastCalledWith(['klucze', 'rower'], true)
    expect(value('quick-title')).toBe('paczka')
    await enter('quick-title')
    expect(window.rd.quickAdd).toHaveBeenLastCalledWith('paczka', undefined, true)
  })

  it('wybrany przycisk naciśnięty ponownie – znowu zadanie, bez przycisków; drugie kliknięcie dwukliku niczego nie zdejmuje', async () => {
    await render(createElement(QuickApp))
    await type('quick-title', 'Ola: paczka')
    await act(async () => void q('quick-person-marek')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })))
    await act(async () => void q('quick-person-marek')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })))
    expect(value('quick-title')).toBe('Marek: paczka')
    await click('quick-person-marek')
    expect(value('quick-title')).toBe('paczka')
    expect(q('quick-people')).toBeNull()
    await act(async () => shown!(true))
    await click('quick-person-none')
    expect(q('quick-people')).toBeNull()
    await enter('quick-title')
    expect(vi.mocked(window.rd.quickAdd).mock.calls.at(-1)!.length).toBeLessThan(3)
  })

  it('szkic zadania otwarty omyłkowo przez „+ Prośba do kolejki”: skrót oddaje go jako zadanie, a zmieniony już tam zostaje prośbą', async () => {
    await render(createElement(QuickApp))
    await type('quick-title', 'Kupić mleko')
    await act(async () => shown!(true))
    expect(selected()).toEqual(['bez osoby'])
    await act(async () => shown!(false))
    expect(q('quick-people')).toBeNull()
    expect(value('quick-title')).toBe('Kupić mleko')
    await act(async () => shown!(true))
    await type('quick-title', 'Kupić mleko i chleb')
    await act(async () => shown!(false))
    expect(selected()).toEqual(['bez osoby'])
  })

  it('dwie osoby o tym samym imieniu bez polskich znaków: zaznacza się i zapisuje kliknięta; nazwa z dwukropkiem nie dokleja się drugi raz', async () => {
    window.rd.quickPeople = () => Promise.resolve({ on: true, people: [{ id: 'l1', name: 'Łukasz' }, { id: 'l2', name: 'Lukasz' }, { id: 'f', name: 'Firma: Marek' }] })
    await render(createElement(QuickApp))
    await act(async () => shown!(true))
    await type('quick-title', 'paczka')
    await click('quick-person-l2')
    expect(selected()).toEqual(['Lukasz'])
    await click('quick-person-f')
    expect(selected()).toEqual(['Firma: Marek'])
    await click('quick-person-l1')
    expect(value('quick-title')).toBe('Łukasz: paczka')
  })
})

const dayView = (): WidgetView => ({ ...noFolderView(), day: '2026-11-12', lines: [], block: null })
const acts = () => vi.mocked(window.rd.widgetAction).mock.calls.map((c) => [c[0], c[1]])

describe('pasek: „+ Prośba do kolejki” otwiera pole „Do Skrzynki”', () => {
  async function queue(mode: 'main' | 'panel'): Promise<void> {
    await render(createElement(Bar, { view: dayView(), mode }))
    await click('bar-group-more')
    await click('bar-group-request')
    await click('bar-request-queue')
  }

  it('w oknie i w panelu – pole z przyciskami osób, nie strona „Sprawy”; wybrana osoba w tytule, zapis z flagą prośby', async () => {
    for (const mode of ['main', 'panel'] as const) {
      await queue(mode)
      expect(q('bar-quick-field'), mode).not.toBeNull()
      expect(document.activeElement).toBe(q('bar-quick-title'))
      expect(selected()).toEqual(['bez osoby'])
      expect(acts()).toEqual([])
      await type('bar-quick-title', 'klucze')
      await click('quick-person-ola')
      expect(value('bar-quick-title')).toBe('Ola: klucze')
      expect(q('bar-quick-preview')!.textContent).toBe('Prośba: Ola')
      await enter('bar-quick-title')
      expect(acts()).toEqual([['quickAsRequest', undefined], ['quickAdd', 'Ola: klucze']])
      act(() => root!.unmount())
      host!.remove()
      vi.mocked(window.rd.widgetAction).mockClear()
    }
  })

  it('samo imię zostaje w polu z „Wpisz, co zapisać.” – nic nie idzie; „+ Do Skrzynki” po zamknięciu to znowu zadanie', async () => {
    await queue('main')
    await click('quick-person-ola')
    await enter('bar-quick-title')
    expect(acts()).toEqual([])
    expect(q('bar-quick-error')!.textContent).toBe('Wpisz, co zapisać.')
    expect(value('bar-quick-title')).toBe('Ola: ')
    await click('bar-quick')
    await click('bar-quick')
    expect(value('bar-quick-title')).toBe('')
    expect(q('quick-people')).toBeNull()
  })

  it('na pasku pulpitu – prośba o okienko „Do Skrzynki” jako prośbę', async () => {
    await render(createElement(Bar, { view: dayView(), mode: 'desktop' }))
    // Releases far apart on the screen – never two halves of a double click (C8).
    let x = 0
    const release = (id: string) => act(async () => void q(id)!.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, screenX: (x += 200), screenY: 40 })))
    await release('bar-group-more')
    await release('bar-group-request')
    await release('bar-request-queue')
    expect(acts().filter((a) => a[0] === 'quickOpen')).toEqual([['quickOpen', 'request']])
    expect(q('bar-quick-field')).toBeNull()
  })

  it('„Odcinam się”: pasek mówi, co zrobiło pole, i ma „Cofnij” prośby', async () => {
    const line = { id: 'clickUndo:request:b1', text: 'Dodano prośbę: Ola – klucze', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    const view: WidgetView = { ...dayView(), hidden: true, stateLine: 'Odcinam się od 15:00', lines: [line], note: { text: 'Cofnięto 1 sprawę', left: 5_000, ok: true } }
    for (const mode of ['main', 'panel'] as const) {
      await render(createElement(Bar, { view, mode }))
      expect(q('bar-note-click')!.textContent).toBe('Cofnięto 1 sprawę')
      expect(q('bar-line-clickUndo:request:b1')!.textContent).toBe('Dodano prośbę: Ola – kluczeCofnij')
      await click('bar-act-clickUndo-undo')
      expect(acts()).toEqual([['line', 'clickUndo:request:b1|undo']])
      act(() => root!.unmount())
      host!.remove()
      vi.mocked(window.rd.widgetAction).mockClear()
    }
  })

  it('zaznaczona osoba naciśnięta ponownie w polu paska – zadanie, tekst zostaje', async () => {
    await queue('main')
    await type('bar-quick-title', 'klucze')
    await click('quick-person-ola')
    await click('quick-person-ola')
    expect(value('bar-quick-title')).toBe('klucze')
    expect(q('quick-people')).toBeNull()
    await enter('bar-quick-title')
    expect(acts()).toEqual([['quickAdd', 'klucze']])
  })
})
