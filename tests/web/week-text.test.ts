/**
 * The words of „Tydzień” (D356, D360): the title of the week, a column's boundary and regeneration, the progress „x z y”
 * of the month's goals with its counters, and the goals the morning's step takes over from the month before.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { GoalsProgress } from '@shared/engine/goals'
import { unknownDay, type HorizonDay } from '@shared/engine/week'
import { suggestedGoals, suggestedGoalsOf } from '@renderer/features/today/goalsStepLogic'
import { blockDashed, blockRinged, blockStateText, boundaryLine, columnLabel, dayHeading, dayStateLine, goalRows, monthLabel, monthName, progressNotes, regenLine, weekTitle } from '@renderer/features/week/weekText'

const day = (o: Partial<HorizonDay>): HorizonDay => ({ ...unknownDay('2026-11-04', 'past'), read: 'full', dayType: 'zwykly', ...o })
const regen = (towardMin: number, requiredMin: number, reached = towardMin >= requiredMin) => ({ towardMin, requiredMin, reached })

describe('tytuł tygodnia i nagłówki kolumn', () => {
  it('„02–08.11.2026”; na przełomie miesięcy i lat z obiema datami', () => {
    expect(weekTitle('2026-11-02')).toBe('02–08.11.2026')
    expect(weekTitle('2026-11-09')).toBe('09–15.11.2026')
    expect(weekTitle('2026-10-26')).toBe('26.10–01.11.2026')
    expect(weekTitle('2026-12-28')).toBe('28.12.2026–03.01.2027')
  })

  it('dzień i data kolumny; nazwa miesiąca', () => {
    expect(dayHeading('2026-11-03', 1)).toBe('wt 03.11')
    expect(dayHeading('2026-11-15', 6)).toBe('nd 15.11')
    expect(monthLabel('2026-11')).toBe('listopad 2026')
    expect(monthName('2026-02')).toBe('luty')
  })
})

describe('opis kolumny dla czytnika ekranu', () => {
  it('liczba bloków w odmianie: 0 bloków, 1 blok, 2 bloki, 5 bloków, 12 bloków, 22 bloki', () => {
    expect(columnLabel(0, 0)).toBe('poniedziałek: 0 bloków')
    expect(columnLabel(2, 1)).toBe('środa: 1 blok')
    expect(columnLabel(4, 2)).toBe('piątek: 2 bloki')
    expect(columnLabel(5, 5)).toBe('sobota: 5 bloków')
    expect(columnLabel(6, 12)).toBe('niedziela: 12 bloków')
    expect(columnLabel(1, 22)).toBe('wtorek: 22 bloki')
  })
})

describe('granica dnia w kolumnie', () => {
  it('dotrzymana ✓, nie dotrzymana ✗ z przedłużeniem, wolne, brak danych', () => {
    expect(boundaryLine(day({ boundary: 'kept' }))).toMatchObject({ text: '✓ granica', tone: 'ok' })
    expect(boundaryLine(day({ boundary: 'broken', extensionMin: 25 }))).toMatchObject({ text: '✗ granica +25 min', tone: 'bad' })
    expect(boundaryLine(day({ boundary: 'broken', extensionMin: 0 }))?.text).toBe('✗ granica')
    expect(boundaryLine(day({ boundary: 'free' }))).toMatchObject({ text: 'wolne', tone: 'muted' })
    expect(boundaryLine(day({ boundary: 'noData' }))).toMatchObject({ text: 'granica: —', tone: 'muted' })
  })

  it('UX-PC-7 (D1009): „granica: —” w kolumnie, pełne zdanie w podpowiedzi i dla czytnika ekranu', () => {
    const line = boundaryLine(day({ boundary: 'noData' }))
    expect(line?.text).toBe('granica: —')
    expect(line?.title).toBe('Granica: brak danych (koniec pracy niepotwierdzony)')
    expect(line?.label).toBe('Granica: brak danych (koniec pracy niepotwierdzony)')
    // Reszta linii czyta się tak, jak jest napisana.
    expect(boundaryLine(day({ boundary: 'kept' }))?.label).toBeUndefined()
  })

  it('dziś – „w toku”, z dopiskiem przedłużenia, gdy jest; dzień przyszły – nic', () => {
    expect(boundaryLine(day({ when: 'today', boundary: 'open' }))?.text).toBe('granica w toku')
    expect(boundaryLine(day({ when: 'today', boundary: 'open', extensionMin: 15 }))?.text).toBe('granica w toku (+15 min)')
    expect(boundaryLine(day({ when: 'future', boundary: null }))).toBeNull()
  })

  it('dzień, którego nie da się odczytać, mówi to wprost (bez granicy i regeneracji w liczbach)', () => {
    const d = unknownDay('2026-11-04', 'past')
    expect(boundaryLine(d)?.text).toBe('nie da się teraz odczytać')
    expect(regenLine(d)).toBeNull()
  })
})

describe('regeneracja wobec minimum w kolumnie', () => {
  it('UX-PC-7 (D1009): minione dni i dziś – „regeneracja 300 min ✓ (minimum 90)”, nieosiągnięte „regeneracja 30 min (minimum 90)”', () => {
    expect(regenLine(day({ regen: regen(300, 90) }))).toMatchObject({ text: 'regeneracja 300 min ✓ (minimum 90)', tone: 'ok' })
    expect(regenLine(day({ regen: regen(95, 90) }))).toMatchObject({ text: 'regeneracja 95 min ✓ (minimum 90)', tone: 'ok' })
    expect(regenLine(day({ regen: regen(30, 90) }))).toMatchObject({ text: 'regeneracja 30 min (minimum 90)', tone: 'plain' })
    expect(regenLine(day({ when: 'today', regen: regen(12.4, 90) }))?.text).toBe('regeneracja 12 min (minimum 90)')
  })

  it('telefon (siedem wąskich kolumn): krótszy zapis jak dotąd – „regeneracja ✓ 95 z 90 min”', () => {
    expect(regenLine(day({ regen: regen(95, 90) }), true)?.text).toBe('regeneracja ✓ 95 z 90 min')
    expect(regenLine(day({ regen: regen(40, 90) }), true)?.text).toBe('regeneracja 40 z 90 min')
    expect(regenLine(day({ regen: regen(40, 90) }), true)?.title).toBe(regenLine(day({ regen: regen(40, 90) }))?.title)
  })

  it('dzień przyszły – samo minimum, bez prognozy', () => {
    expect(regenLine(day({ when: 'future', regen: regen(0, 90) }))).toMatchObject({ text: 'minimum 1 h 30 min', tone: 'muted' })
  })

  it('dzień miniony bez obecności – „brak danych”', () => {
    expect(regenLine(day({ regen: null }))).toMatchObject({ text: 'regeneracja: brak danych', tone: 'muted' })
  })

  it('stan bloku w podpowiedzi, z oznaczeniem „poza planem”', () => {
    expect(blockStateText('missed', false)).toBe('nie zaczęty')
    expect(blockStateText('paused', false)).toBe('zapauzowany')
    // Paused: the dashed edge of the day's axis, never the ring of a running block.
    expect(blockDashed('paused')).toBe(true)
    expect(blockRinged('paused')).toBe(false)
    expect(blockRinged('running')).toBe(true)
    expect(blockDashed('running')).toBe(false)
    expect(blockStateText('ran', true)).toBe('zrobiony · poza planem')
  })
})

describe('postęp celów miesiąca „x z y” (D356, D360)', () => {
  const P = (o: Partial<GoalsProgress> = {}): GoalsProgress => ({
    month: '2026-11',
    preliminary: 1,
    unknown: [],
    partial: [],
    study: { min: 0, goalMin: null },
    regen: { days: 0, goal: null },
    trading: { clean: 0, goal: null, extended: 0, outsidePlan: 0 },
    ...o
  })

  it('studia w godzinach z dziesiątą tam, gdzie jest; „0 z 40 h” zaraz po ustawieniu celu', () => {
    expect(goalRows(P({ study: { min: 0, goalMin: 2400 } }))[0]!.text).toBe('0 z 40 h')
    expect(goalRows(P({ study: { min: 750, goalMin: 2400 } }))[0]!.text).toBe('12,5 z 40 h')
    expect(goalRows(P({ study: { min: 120, goalMin: 2400 } }))[0]!.text).toBe('2 z 40 h')
  })

  it('regeneracja w dniach, dyscyplina w sesjach; liczniki obok, bez odejmowania', () => {
    const rows = goalRows(P({ regen: { days: 5, goal: 20 }, trading: { clean: 3, goal: 10, extended: 2, outsidePlan: 1 } }))
    expect(rows[1]!.text).toBe('5 z 20 dni')
    expect(rows[2]!.text).toBe('3 z 10 sesji')
    expect(rows[2]!.counters).toEqual(['przedłużone: 2', 'poza planem: 1'])
    expect(goalRows(P({ regen: { days: 0, goal: 1 } }))[1]!.text).toBe('0 z 1 dnia')
  })

  it('obszar bez celu nie ma liczby', () => {
    expect(goalRows(P()).map((r) => r.text)).toEqual([null, null, null])
  })

  it('dopiski: „wstępne” dopóki jest niezamrożony dzień, dane niepełne – ile dni', () => {
    expect(progressNotes(P()).map((n) => n.text)).toEqual(['wstępne'])
    expect(progressNotes(P({ preliminary: 0 }))).toEqual([])
    expect(progressNotes(P({ preliminary: 0, unknown: ['2026-11-03'], partial: ['2026-11-04', '2026-11-05'] })).map((n) => n.text)).toEqual(['niepełne dane: 3'])
  })
})

describe('krok „Cele na <miesiąc>”: liczby z poprzedniego miesiąca', () => {
  it('przejęte, a ponad zakres nowego miesiąca – obcięte do niego', () => {
    expect(suggestedGoals('2026-11', { study: 40, regen: 22, trading: 12 })).toEqual({ study: 40, regen: 22, trading: 12 })
    // The month before had 31 days: 31 days of regeneration cannot be asked for in a month of 30 (nor 28).
    expect(suggestedGoals('2026-11', { study: 40, regen: 31, trading: null })).toEqual({ study: 40, regen: 30, trading: null })
    expect(suggestedGoals('2027-02', { study: null, regen: 30, trading: null }).regen).toBe(28)
  })

  it('bez poprzedniego miesiąca – puste pola', () => {
    expect(suggestedGoals('2026-11', null)).toEqual({ study: null, regen: null, trading: null })
  })

  it('z danych okna (`rd.goals`) – bez liczenia postępu miesiąca: poprzedni miesiąc kalendarzowy, także przez przełom roku', () => {
    const G = (o: object) => ({ study: null, regen: null, trading: null, skipped: false, ...o })
    expect(suggestedGoalsOf('2026-11', { '2026-10': G({ study: 40, trading: 8 }), '2026-09': G({ study: 99 }) })).toEqual({ study: 40, regen: null, trading: 8 })
    expect(suggestedGoalsOf('2027-01', { '2026-12': G({ regen: 20 }) })).toEqual({ study: null, regen: 20, trading: null })
    expect(suggestedGoalsOf('2026-11', { '2026-09': G({ study: 99 }) })).toEqual({ study: null, regen: null, trading: null })
  })

  it('krok nie czyta postępu miesiąca (co 30 s liczyłby cały miesiąc) – tylko dane okna', () => {
    const src = readFileSync('src/renderer/features/today/GoalsStep.tsx', 'utf8')
    expect(src).not.toContain('useGoalsView')
    expect(src).not.toContain('window.rd.goals')
  })
})

describe('jedna linia stanu w nagłówku dnia „3 dni” na telefonie (D980)', () => {
  it('granica ma pierwszeństwo: w toku, dotrzymana, nie dotrzymana, brak danych, dzień nieczytelny', () => {
    expect(dayStateLine(day({ when: 'today', boundary: 'open', regen: regen(30, 90) }))?.text).toBe('granica w toku')
    expect(dayStateLine(day({ boundary: 'kept', regen: regen(95, 90) }))?.text).toBe('✓ granica')
    expect(dayStateLine(day({ boundary: 'broken', extensionMin: 25 }))?.text).toBe('✗ granica +25 min')
    expect(dayStateLine(day({ boundary: 'noData' }))?.text).toBe('granica: —')
    expect(dayStateLine(unknownDay('2026-11-04', 'past'))?.text).toBe('nie da się teraz odczytać')
  })

  it('regeneracja i „minimum 1 h 30 min” nie stoją w nagłówku – dzień przyszły (bez granicy) nie ma linii', () => {
    expect(dayStateLine(day({ when: 'future', boundary: null, regen: regen(0, 90) }))).toBeNull()
    expect(dayStateLine(day({ when: 'today', boundary: null, regen: regen(30, 90) }))).toBeNull()
  })

  it('„wolne”: plakietka typu „Wolne” już to mówi – bez linii; dzień zamknięty jako wolny albo uznany za wolny (typ inny niż „wolne”) – linia „wolne”', () => {
    expect(dayStateLine(day({ dayType: 'wolne', boundary: 'free' }))).toBeNull()
    expect(dayStateLine(day({ dayType: 'zwykly', boundary: 'free' }))).toMatchObject({ text: 'wolne', tone: 'muted' })
    expect(dayStateLine(day({ dayType: 'weekend', boundary: 'free', regen: regen(30, 90) }))?.text).toBe('wolne')
  })
})
