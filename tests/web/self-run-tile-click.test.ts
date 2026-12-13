// @vitest-environment jsdom
/**
 * D1055 (T6016): „Nie zaczynaj” on the tile – a click (Enter) on the note of a start by itself gives it (taken off – its „Cofnij”), the press is the
 * note's (the block neither opens nor drags); the screen's path writes the same mark of the day as the bar's line, with „Cofnij” in the toast
 * (`unmark`). Without the screen's callback the note is words only.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi, TimerIn, TimerResult } from '@shared/api'
import { selfStartLineId } from '@shared/engine/selfRun'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { skipSelfStart } from '@renderer/features/today/dayActions'
import { useUi } from '@renderer/store/ui'

vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), reloadData: vi.fn(async () => undefined) }))

const item = (id: string, startMin: number, extra: Partial<TimelineItem> = {}): TimelineItem => ({ id, startMin, endMin: startMin + 60, title: `Blok ${id}`, marks: [], color: '#888888', categoryId: 'inne', background: false, ...extra })

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

async function mount(items: TimelineItem[], o: { onSelfStart?: (id: string, skipped: boolean) => void; onSelect?: (id: string) => void } = {}) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Timeline, { items, markers: [], selected: null, onSelect: o.onSelect ?? (() => undefined), from: 8 * 60, to: 14 * 60, onSelfStart: o.onSelfStart })))
  return (id: string) => host!.querySelector<HTMLElement>(`[data-testid="block-${id}-self-start"]`)
}

describe('dopisek kafelka: klik = „Nie zaczynaj” (D1055)', () => {
  it('klik i Enter na dopisku – „Nie zaczynaj” tego bloku; blok się nie otwiera', async () => {
    const act1 = vi.fn()
    const select = vi.fn()
    const note = await mount([item('a', 9 * 60, { selfStart: { text: 'zacznie się sam o 10:00', skipped: false } })], { onSelfStart: act1, onSelect: select })
    const n = note('a')!
    expect(n.textContent).toBe('zacznie się sam o 10:00')
    expect(n.getAttribute('role')).toBe('button')
    expect(n.getAttribute('title')).toBe('Nie zaczynaj')
    act(() => {
      n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      n.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      n.click()
    })
    expect(act1).toHaveBeenCalledWith('a', false)
    expect(select).not.toHaveBeenCalled()
    act(() => void n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(act1).toHaveBeenCalledTimes(2)
  })

  it('zdjęty („nie zacznie się sam”): klik to jego „Cofnij”', async () => {
    const act1 = vi.fn()
    const note = await mount([item('a', 9 * 60, { selfStart: { text: 'nie zacznie się sam o 10:00', skipped: true } })], { onSelfStart: act1 })
    expect(note('a')!.dataset.skipped).toBe('true')
    expect(note('a')!.getAttribute('title')).toBe('Cofnij „Nie zaczynaj”')
    act(() => note('a')!.click())
    expect(act1).toHaveBeenCalledWith('a', true)
  })

  it('bez działania ekranu (inny dzień, szablony): same słowa; bez dopisku – nic', async () => {
    const note = await mount([item('a', 9 * 60, { selfStart: { text: 'zacznie się sam o 10:00', skipped: false } }), item('b', 11 * 60)])
    expect(note('a')!.getAttribute('role')).toBeNull()
    expect(note('b')).toBeNull()
  })
})

describe('skipSelfStart – ten sam znak dnia co linia paska, z „Cofnij”', () => {
  let clicks: TimerIn[] = []
  let answer: TimerResult = { ok: true, why: null, confirm: null }
  beforeEach(() => {
    clicks = []
    answer = { ok: true, why: null, confirm: null }
    useUi.setState({ toasts: [] })
    vi.stubGlobal('rd', {
      timer: async (click: TimerIn) => {
        clicks.push(click)
        return answer
      }
    } satisfies Partial<RdApi>)
  })
  afterEach(() => vi.unstubAllGlobals())

  const q = selfStartLineId('2026-12-13', 'b')

  it('„Nie zaczynaj”: `mark skip` z identyfikatorem linii paska, dymek „<nazwa> – nie zacznie się sam” z „Cofnij” (`unmark`)', async () => {
    expect(await skipSelfStart('2026-12-13', 'b', 'Analiza', false)).toBe(true)
    expect(clicks).toEqual([{ a: 'mark', question: q, answer: 'skip', day: '2026-12-13' }])
    const t = useUi.getState().toasts
    expect(t.map((x) => [x.kind, x.text, x.action?.label])).toEqual([['info', 'Analiza – nie zacznie się sam', 'Cofnij']])
    await act(async () => void (await t[0]!.action!.run()))
    expect(clicks.at(-1)).toEqual({ a: 'unmark', question: q, day: '2026-12-13' })
  })

  it('zdjęty już: klik cofa (`unmark`) bez dymku; odpowiedziany gdzie indziej – bez dymku; odmowa – dymek błędu', async () => {
    expect(await skipSelfStart('2026-12-13', 'b', 'Analiza', true)).toBe(true)
    expect(clicks).toEqual([{ a: 'unmark', question: q, day: '2026-12-13' }])
    expect(useUi.getState().toasts).toEqual([])
    answer = { ok: false, why: 'już odpowiedziane', confirm: null, code: 'answered' }
    expect(await skipSelfStart('2026-12-13', 'b', 'Analiza', false)).toBe(true)
    expect(useUi.getState().toasts).toEqual([])
    answer = { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę', confirm: null }
    expect(await skipSelfStart('2026-12-13', 'b', 'Analiza', false)).toBe(false)
    expect(useUi.getState().toasts.map((x) => x.kind)).toEqual(['error'])
  })
})
