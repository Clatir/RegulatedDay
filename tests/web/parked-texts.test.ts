// @vitest-environment jsdom
/**
 * D1042: the same word, the same action on every surface – the words about „Zaparkuj” and „Zaparkowane” tell the truth of the list (D1040): the menu's grey
 * line (the single block's and the selection's – the phone's menu too), the block panel's button, the pool exchange, the late wake's proposal, F1 (the
 * shortcuts and „Jak to działa”), the title of the axis tile of a begun block parked.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { termById, GLOSSARY } from '@renderer/features/help/glossary'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { PARK_NOTE } from '@renderer/features/plan/groupMenu'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import { parkedModel, parkedNames } from './parkedModel'

const src = (f: string) => readFileSync(f, 'utf8')

describe('słowa o parkowaniu (D1040, D1042)', () => {
  it('szara linijka pod „Zaparkuj” mówi, co się stanie: lista „Zaparkowanych”, stamtąd dziś albo na jutro', () => {
    expect(PARK_NOTE).toBe('Blok czeka w „Zaparkowanych” – weźmiesz go stamtąd dziś albo przejdzie na jutro')
    expect(PARK_NOTE).not.toContain('przeniesiesz go na inny dzień')
  })

  it('przycisk „Zaparkuj” w panelu bloku ma ten sam opis w podpowiedzi', () => {
    expect(src('src/renderer/features/today/blockNow.tsx')).toContain('title={PARK_NOTE}')
  })

  it('wymiana i późne wstanie: bloki trafiają do „Zaparkowanych”', () => {
    expect(src('src/renderer/features/today/ExchangeDialog.tsx')).toContain('Mogą ustąpić miejsca (trafią do „Zaparkowanych”, licznik przeniesień +1):')
    expect(src('src/renderer/features/today/LateWakeCard.tsx')).toContain('zaparkowany – czeka w „Zaparkowanych”')
  })

  it('F1: pojęcie „Zaparkowane” w „Jak to działa” (szukane też po „zaparkuj”) i gest przeciągnięcia w liście skrótów', () => {
    const t = termById('parked')!
    expect(t.title).toBe('Zaparkowane')
    for (const w of ['„Zacznij”', '„Przenieś na…”', '„Odwołaj”', '04:00', '„Odwołać?”', 'przez Koniec pracy', '„Jutro”', '„Nie będzie”']) expect(t.text, w).toContain(w)
    expect(t.keys).toContain('zaparkuj')
    expect(new Set(GLOSSARY.map((x) => x.id)).size).toBe(GLOSSARY.length)
    expect(SHORTCUTS.map(([k]) => k)).toContain('Mysz – przeciągnięcie bloku z „Zaparkowanych”')
  })

  it('kafel zaczętego zaparkowanego bloku (tam, gdzie biegł) mówi „(zaparkowany)”; niezaczęty zaparkowany schodzi z osi (D1040); blok niezaparkowany – nic', () => {
    const model = parkedModel()
    const items = dayAxis(model, parkedNames, model.state.now).items
    expect(items.find((i) => i.id === 'a')!.title).toBe('Raport (zaparkowany)')
    expect(items.find((i) => i.id === 'b')).toBeUndefined()
    expect(items.find((i) => i.id === 'c')!.title).toBe('Obiad')
  })

  it('1.64.0-ZP.1: niezaczęty zaparkowany odwołany z listy – kafel odwołanego „(odwołany)”, nie „(zaparkowany)”', () => {
    const model = parkedModel({ cancelUnstarted: true })
    const b = dayAxis(model, parkedNames, model.state.now).items.find((i) => i.id === 'b')
    expect(b).toMatchObject({ title: 'Spacer (odwołany)', dim: true })
  })
})
