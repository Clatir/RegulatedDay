/**
 * The bar's memory of „Jak poszło?” (D911, T5061, T5066, T5068): per day of the block (`<dzień>:<blok>`), kept for yesterday and today – the bar goes
 * from the day before to today and back (D715) – and dropped for days older than yesterday; a question the bar showed and a later one took the place
 * of never comes back; „Zmień” is forgotten once the question goes to another block. T6135: the bar's choice with no question on view (`chose`) takes
 * that place only going ahead – to a block ended later than the one noted; back to one ended earlier – nothing.
 */
import { describe, expect, it } from 'vitest'
import { FeltMemory } from '../../src/main/feltMemory'

const Y = '2026-10-27'
const T = '2026-10-28'

describe('pamięć „Jak poszło?” paska', () => {
  it('„×” wczoraj i dziś: przejście paska wczoraj ↔ dziś niczego nie gubi; dni starsze niż wczoraj znikają', () => {
    const m = new FeltMemory()
    m.skip(`${Y}:a`)
    m.prune(Y)
    m.skip(`${T}:b`)
    m.prune(T)
    expect([...m.input().skipped]).toEqual([`${Y}:a`, `${T}:b`])
    // Back to the day before's bar (its block in front through 04:00) and to today again.
    m.prune(T)
    expect(m.input().skipped.has(`${Y}:a`)).toBe(true)
    m.prune('2026-10-29')
    expect([...m.input().skipped]).toEqual([`${T}:b`])
    m.unskip(`${T}:b`, 0)
    expect(m.input().skipped.size).toBe(0)
  })

  it('D930: „Oceń jednak” i „Zmień” pamiętają chwilę kliknięcia (`back` – 10 min pytania od niej); pytanie o inny blok albo dzień starszy niż wczoraj – zapomniana', () => {
    const m = new FeltMemory()
    expect(m.input().back).toBeNull()
    m.saw(`${T}:a`, 10)
    m.skip(`${T}:a`)
    m.unskip(`${T}:a`, 100)
    expect(m.input().back).toEqual({ key: `${T}:a`, at: 100 })
    m.change(`${T}:a`, 200)
    expect(m.input().back).toEqual({ key: `${T}:a`, at: 200 })
    // The same question again, or none on the view (the same block chosen) – kept.
    m.saw(`${T}:a`, 10)
    m.chose(`${T}:a`, 10)
    expect(m.input().back).toEqual({ key: `${T}:a`, at: 200 })
    m.saw(`${T}:b`, 20)
    expect(m.input().back).toBeNull()
    m.change(`${Y}:c`, 300)
    m.prune(T)
    expect(m.input().back).toEqual({ key: `${Y}:c`, at: 300 })
    m.prune('2026-10-29')
    expect(m.input().back).toBeNull()
  })

  it('pytanie zastąpione innym nie wraca (passed); to samo pytanie i brak pytania nic nie zmieniają', () => {
    const m = new FeltMemory()
    m.saw(`${T}:a`, 10)
    m.chose(`${T}:a`, 10)
    m.saw(`${T}:a`, 10)
    expect(m.input().passed.size).toBe(0)
    m.saw(`${T}:b`, 20)
    expect([...m.input().passed]).toEqual([`${T}:a`])
    // b begins again – the choice back to a (a is passed, no line); b ends again – b.
    m.chose(`${T}:a`, 10)
    m.saw(`${T}:b`, 30)
    expect([...m.input().passed]).toEqual([`${T}:a`])
  })

  it('„Zmień” trwa, póki pytanie jest o ten blok; pytanie o inny – zapomniane; odpowiedź albo „×” – zapomniane', () => {
    const m = new FeltMemory()
    m.saw(`${T}:a`, 10)
    m.skip(`${T}:a`)
    m.change(`${T}:a`, 0)
    expect(m.input()).toMatchObject({ again: `${T}:a` })
    expect(m.input().skipped.size).toBe(0)
    m.saw(`${T}:a`, 10)
    expect(m.isAgain(`${T}:a`)).toBe(true)
    m.saw(`${T}:b`, 20)
    expect(m.input().again).toBeNull()
    m.change(`${T}:b`, 0)
    m.settled(`${T}:b`)
    expect(m.input().again).toBeNull()
  })

  it('T6135: wybór bez pytania na widoku (`chose`) zastępuje pokazane tylko do przodu – blok skończony później; cofnięty koniec późniejszego – nic', () => {
    const m = new FeltMemory()
    // Nothing noted yet – the choice is noted (as `saw`).
    m.chose(`${T}:a`, 10)
    m.saw(`${T}:a`, 10)
    m.change(`${T}:a`, 0)
    // b ended later, rated on another computer before this bar showed it: it takes a's place all the same – a passed, „Zmień” of a forgotten.
    m.chose(`${T}:b`, 20)
    expect([...m.input().passed]).toEqual([`${T}:a`])
    expect(m.input().again).toBeNull()
    // b's end taken back: the choice back to a (ended earlier) – nothing; b noted still, never passed.
    m.chose(`${T}:a`, 10)
    expect([...m.input().passed]).toEqual([`${T}:a`])
    m.saw(`${T}:b`, 40)
    expect([...m.input().passed]).toEqual([`${T}:a`])
    // An end at the same instant as the one noted – not ahead: nothing.
    m.chose(`${T}:c`, 40)
    expect(m.input().passed.has(`${T}:b`)).toBe(false)
    // A question shown (`saw`) of an earlier block – passes the noted one, as ever.
    m.saw(`${T}:d`, 5)
    expect(m.input().passed.has(`${T}:b`)).toBe(true)
  })
})
