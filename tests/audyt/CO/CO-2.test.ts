// CO-2: „Przenieś na…” of a begun parked block's rest has no „Cofnij” (spec, Bloki – „Lista „Zaparkowane””: „Każde z nich ma „Cofnij””;
// docs/kontrakt-s1.md: each of the window's functions „pokazuje toast z „Cofnij””).
import { describe, expect, it, vi } from 'vitest'

const toasts: Array<{ text: string; action?: unknown }> = []
vi.mock('@renderer/store/ui', async (orig) => {
  const real = await orig<typeof import('@renderer/store/ui')>()
  return {
    ...real,
    toast: (text: string, _kind?: unknown, _ms?: unknown, action?: unknown) => (toasts.push({ text, action }), 1),
    undoToast: (text: string, run: unknown) => (toasts.push({ text, action: { label: 'Cofnij', run } }), 1)
  }
})
vi.mock('@renderer/store/data', async (orig) => {
  const real = await orig<typeof import('@renderer/store/data')>()
  return {
    ...real,
    dayFilesNow: async (dates: readonly string[]) => Object.fromEntries(dates.map((d) => [d, null])),
    trySaveWith: async (make: () => unknown) => {
      const entries = (await make()) as unknown[]
      return entries.filter(Boolean).map(() => ({ status: 'applied' }))
    },
    reloadData: async () => undefined
  }
})

import { planBlock } from '@shared/model/plan'
import { moveParkedRest } from '@renderer/features/today/parkedActions'

describe('CO-2', () => {
  it('CO-2: „Przenieś na…” of a begun parked rest shows a toast with „Cofnij”', async () => {
    const block = planBlock({ id: 'b1', categoryId: 'praca', durationMin: 60, startMin: 600, origin: 'user' })
    const model = { date: '2026-12-21', data: { dayFile: null }, ctx: { plan: [block] } } as never
    const item = { id: 'b1', info: { categoryId: 'praca', variantId: null, durationMin: 60, start: 600 }, block, how: 'begun', restMin: 25, ranMin: 35, moves: 0 } as never
    const ok = await moveParkedRest(model, item, '2026-12-22', 'Praca')
    expect(ok).toBe(true)
    expect(toasts.length).toBe(1)
    expect(toasts[0]!.text).toContain('Przeniesiono: Praca (reszta)')
    expect((toasts[0]!.action as { label?: string } | undefined)?.label).toBe('Cofnij')
  })
})
