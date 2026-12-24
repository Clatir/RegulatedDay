// @vitest-environment jsdom
/**
 * D1121: a new task is offered „podkategoria · czas” of a similar earlier one beside the field – taken with Tab or a tap; not taken it gets the
 * defaults; a word in the title wins; without an offer Tab moves on. In „Nowe zadanie” of „Sprawy”, the window „Do Skrzynki” and the bar.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { requestFrom } from '@shared/model/requests'
import type { PastTask } from '@shared/similar'
import { NewTask } from '@renderer/features/cases/CasesPage'
import { createTask } from '@renderer/store/cases'
import { useData } from '@renderer/store/data'
import { QuickApp } from '@renderer/widget/QuickApp'

vi.mock('@renderer/store/cases', async (orig) => ({ ...(await orig<typeof import('@renderer/store/cases')>()), createTask: vi.fn(async () => ({ saved: true, error: null, outcomes: [], id: 'x', undo: [], sent: { afterSend: false } })) }))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
const PAST: PastTask[] = [{ title: 'Kupić mleko', categoryId: 'analiza', estimateMin: 15, at: 1 }]
let root: Root | null = null
let host: HTMLElement | null = null
const data = useData.getState()
beforeEach(() => {
  const api: Partial<RdApi> = {
    quickAdd: vi.fn(async (title: string) => ({ ok: true, error: null, id: 'x', title })),
    quickClose: vi.fn(),
    quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }),
    quickCategories: () => Promise.resolve([{ id: 'analiza', name: 'Analiza' }]),
    pastTasks: () => Promise.resolve(PAST),
    onQuickShown: () => () => undefined
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  useData.setState({ requests: [requestFrom({ id: 'r1', kind: 'task', title: 'Kupić mleko', categoryId: 'analiza', estimateMin: 15 })!] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  useData.setState(data, true)
  vi.mocked(createTask).mockClear()
})

async function render(el: React.ReactElement): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
async function type(input: HTMLInputElement, text: string): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function press(el: Element, key: string): Promise<KeyboardEvent> {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  await act(async () => void el.dispatchEvent(e))
  return e
}
const click = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })))

describe('„Nowe zadanie” strony „Sprawy”', () => {
  const field = async () => {
    await render(createElement(NewTask, { onClose: () => undefined }))
    return q('case-add-title') as HTMLInputElement
  }

  it('podpowiedź „Analiza · 15 min” obok pola; bez przyjęcia zapis bez niej', async () => {
    const input = await field()
    await type(input, 'Kupić baterie')
    expect(q('task-like-offer')!.textContent).toContain('Analiza · 15 min')
    await press(input, 'Enter')
    expect(createTask).toHaveBeenCalledWith({ title: 'Kupić baterie' })
  })

  it('Tab przyjmuje (i zostaje w polu), następny Tab przechodzi dalej; zapis z podkategorią i czasem', async () => {
    const input = await field()
    await type(input, 'Kupić baterie')
    expect((await press(input, 'Tab')).defaultPrevented).toBe(true)
    expect(q('task-like-taken')!.textContent).toBe('✓ Analiza · 15 min')
    expect((await press(input, 'Tab')).defaultPrevented).toBe(false)
    await press(input, 'Enter')
    expect(createTask).toHaveBeenCalledWith({ title: 'Kupić baterie', categoryId: 'analiza', estimateMin: 15 })
  })

  it('bez podpowiedzi Tab przechodzi dalej; dotknięcie przyjmuje, „×” zdejmuje; wpisany czas wygrywa', async () => {
    const input = await field()
    await type(input, 'Zadzwonić do mamy')
    expect(q('task-like')).toBeNull()
    expect((await press(input, 'Tab')).defaultPrevented).toBe(false)
    await type(input, 'Kupić baterie')
    await click(q('task-like-offer')!)
    await click(q('task-like-drop')!)
    expect(q('task-like-offer')).not.toBeNull()
    await click(q('task-like-offer')!)
    await type(input, 'Kupić baterie 45m')
    expect(q('task-like-taken')!.textContent).toBe('✓ Analiza')
    await press(input, 'Enter')
    expect(createTask).toHaveBeenCalledWith({ title: 'Kupić baterie 45m', categoryId: 'analiza' })
  })

  it('tytuł napisany od nowa gubi przyjętą podpowiedź', async () => {
    const input = await field()
    await type(input, 'Kupić baterie')
    await press(input, 'Tab')
    await type(input, '')
    await type(input, 'Kupić chleb')
    expect(q('task-like-taken')).toBeNull()
    await press(input, 'Tab')
    await type(input, 'Zadzwonić do mamy')
    await press(input, 'Enter')
    expect(createTask).toHaveBeenCalledWith({ title: 'Zadzwonić do mamy' })
  })
})

describe('okno „Do Skrzynki”', () => {
  it('Tab przyjmuje, Enter zapisuje z podpowiedzią; następny zapis bez niej', async () => {
    await render(createElement(QuickApp, {}))
    const input = q('quick-title') as HTMLInputElement
    await type(input, 'Kupić baterie')
    await press(input, 'Tab')
    expect(q('task-like-taken')!.textContent).toBe('✓ Analiza · 15 min')
    await press(input, 'Enter')
    expect(window.rd.quickAdd).toHaveBeenLastCalledWith('Kupić baterie', { categoryId: 'analiza', estimateMin: 15 })
    // The next title of the same word is offered it, not given it.
    await act(async () => void window.dispatchEvent(new Event('focus')))
    await type(input, 'Kupić chleb')
    expect(q('task-like-offer')).not.toBeNull()
    await press(input, 'Enter')
    expect(vi.mocked(window.rd.quickAdd).mock.lastCall).toEqual(['Kupić chleb'])
  })

  it('następny tytuł wpisany w miejsce zapisanego, bez pustego pola pomiędzy – też bez przyjętej podpowiedzi', async () => {
    let text = 'Kupić baterie'
    const onText = vi.fn((t: string) => void (text = t))
    const draw = () => createElement(QuickApp, { text, onText })
    await render(draw())
    const input = q('quick-title') as HTMLInputElement
    await press(input, 'Tab')
    await press(input, 'Enter')
    expect(onText).toHaveBeenLastCalledWith('')
    // The sheet of the phone holds the text: opened again, it comes with the next one.
    text = 'Kupić chleb'
    await act(async () => root!.render(draw()))
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(q('task-like-offer')).not.toBeNull()
    expect(q('task-like-taken')).toBeNull()
  })

  it('podpowiedź ustępuje miejsca błędowi i „Cofnij” wklejonej listy: Tab przechodzi wtedy dalej, Enter zapisuje bez niej', async () => {
    window.rd.quickAdd = vi.fn(async () => ({ ok: false, error: 'Nie zapisano: brak folderu', id: null, title: null }))
    window.rd.quickAddMany = vi.fn(async () => ({ ok: true, error: null, count: 2, batch: 'b1', notPlaced: 0 }) as never)
    await render(createElement(QuickApp, {}))
    const input = q('quick-title') as HTMLInputElement
    await type(input, 'Kupić baterie')
    expect(q('task-like-offer')).not.toBeNull()
    await press(input, 'Enter')
    expect(q('quick-error')).not.toBeNull()
    expect(q('task-like')).toBeNull()
    expect((await press(input, 'Tab')).defaultPrevented).toBe(false)
    await press(input, 'Enter')
    expect(vi.mocked(window.rd.quickAdd).mock.calls).toEqual([['Kupić baterie'], ['Kupić baterie']])

    // The pasted list: its question, then „Dodano 2 sprawy · Cofnij” – the title typed before stays in the field.
    const pasted = new Event('paste', { bubbles: true, cancelable: true })
    Object.assign(pasted, { clipboardData: { getData: () => 'Kupić sól\nKupić ryż' } })
    await act(async () => void input.dispatchEvent(pasted))
    expect(q('quick-paste')).not.toBeNull()
    expect((await press(input, 'Tab')).defaultPrevented).toBe(false)
    await press(input, 'Enter')
    expect(q('quick-undo')).not.toBeNull()
    expect(input.value).toBe('Kupić baterie')
    expect((await press(input, 'Tab')).defaultPrevented).toBe(false)
    expect(q('task-like')).toBeNull()
    // Typing brings the offer back, and Tab with it.
    await type(input, 'Kupić baterie AA')
    expect((await press(input, 'Tab')).defaultPrevented).toBe(true)
    expect(q('task-like-taken')).not.toBeNull()
  })
})
