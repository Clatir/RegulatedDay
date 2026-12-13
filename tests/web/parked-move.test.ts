// @vitest-environment jsdom
/**
 * D1040 (T5943): „Przenieś na…” of the list „Zaparkowane” – a block not begun moves as ever (its hour, one move more); a block begun and parked sends its REST
 * to the chosen day as a block of that day (what ran stays here), and the window says so.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { MoveDialog } from '@renderer/features/today/MoveDialogs'
import { moveParkedRest } from '@renderer/features/today/parkedActions'
import { parkedMoveBlock } from '@renderer/features/today/ParkedList'
import { parkedItems } from '@shared/engine/parked'
import { PARKED_DATE, parkedModel, parkedNames } from './parkedModel'

vi.mock('@renderer/features/today/parkedActions', async (orig) => ({ ...(await orig<typeof import('@renderer/features/today/parkedActions')>()), moveParkedRest: vi.fn(async () => true) }))

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  vi.mocked(moveParkedRest).mockClear()
})

async function open(id: string) {
  const model = parkedModel()
  const it = parkedItems(model.ctx, model.state).find((x) => x.id === id)!
  const onClose = vi.fn()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(MoveDialog, { model, block: parkedMoveBlock(it, model.ctx.plan, model.date), names: parkedNames, today: PARKED_DATE, onClose })))
  return { model, it, onClose }
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('„Przenieś na…” zaparkowanego (D1040)', () => {
  it('zaczęty: tekst o reszcie (40 min, przeniesiony 1×) i zapis reszty na wybrany dzień – okno się zamyka', async () => {
    const { model, it, onClose } = await open('a')
    expect(document.body.querySelector('[role="dialog"]')!.textContent).toContain('Reszta bloku (40 min) trafi na wybrany dzień jako blok z licznikiem przeniesień +1 (przeniesiony 1×); to, co już przebiegło, zostaje w tym dniu.')
    await act(async () => void q('move-apply')!.click())
    expect(moveParkedRest).toHaveBeenCalledTimes(1)
    const [m, item, to, name] = vi.mocked(moveParkedRest).mock.calls[0]!
    expect(m).toBe(model)
    expect(item).toMatchObject({ id: it.id, how: 'begun', restMin: 40 })
    expect(to).toBe('2026-11-19')
    expect(name).toBe('Raport')
    expect(onClose).toHaveBeenCalled()
  })

  it('zaczęty: zapis, który się nie udał, zostawia okno otwarte (dymek mówi, czemu)', async () => {
    vi.mocked(moveParkedRest).mockResolvedValueOnce(false)
    const { onClose } = await open('a')
    await act(async () => void q('move-apply')!.click())
    expect(onClose).not.toHaveBeenCalled()
  })

  it('niezaczęty (D1049): stanie na osi dnia docelowego o swojej godzinie, z licznikiem +1 – nie na liście; reszty nie dotyka', async () => {
    await open('b')
    expect(document.body.querySelector('[role="dialog"]')!.textContent).toContain('Blok stanie na osi dnia 19.11.2026 · czwartek o 12:00 i dostanie licznik przeniesień +1 (przeniesiony 1×).')
    expect(document.body.querySelector('[role="dialog"]')!.textContent).not.toContain('Reszta bloku')
  })
})
