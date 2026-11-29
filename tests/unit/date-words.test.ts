/** D660: the fields of a date take also 3, 4 and 6 digits, „dziś / jutro / pojutrze”, the weekdays and „+3” / „-3”. */
import { describe, expect, it } from 'vitest'
import { DATE_EXAMPLES, parseDate } from '@shared/format'
import { parseDmy, typedDmy } from '@shared/dateInput'
import { parseQuickDates } from '@shared/quickDates'
import { WEEKDAY_WORDS } from '@shared/weekdayWords'
import { weekday } from '@shared/time/zone'

const TODAY = '2026-11-21' // Saturday
const value = (text: string, today = TODAY, past = false, back = false): string | null => {
  const r = parseDate(text, today, { past, back })
  return r.ok ? r.value : null
}
const message = (text: string, today = TODAY): string | null => {
  const r = parseDate(text, today)
  return r.ok ? null : r.message
}

describe('cyfry bez separatorów (D660)', () => {
  it('cztery cyfry DDMM = dzień i miesiąc, najbliższy od dziś', () => {
    expect(value('2111')).toBe('2026-11-21')
    expect(value('2110')).toBe('2027-10-21')
    expect(value('0301')).toBe('2027-01-03')
    expect(value('1011')).toBe('2027-11-10')
    expect(value('2511')).toBe('2026-11-25')
  })

  it('cztery cyfry z `past` – wstecz od dziś', () => {
    expect(value('2111', TODAY, true)).toBe('2026-11-21')
    expect(value('2511', TODAY, true)).toBe('2025-11-25')
    expect(value('0111', TODAY, true)).toBe('2026-11-01')
  })

  it('29.02 przez cztery cyfry – najbliższy rok przestępny', () => {
    expect(value('2902', '2026-10-25')).toBe('2028-02-29')
    expect(value('2902', '2026-10-28', true)).toBe('2024-02-29')
  })

  it('„3102” i „0000” – „Nie ma takiego dnia.”', () => {
    expect(message('3102')).toBe('Nie ma takiego dnia.')
    expect(message('0000')).toBe('Nie ma takiego dnia.')
    expect(message('2113')).toBe('Nie ma takiego dnia.')
  })

  it('trzy cyfry: tylko D + MM („311” = 3.11, „131” – nie 13.1)', () => {
    expect(value('311')).toBe('2027-11-03')
    expect(value('311', TODAY, true)).toBe('2026-11-03')
    expect(value('101')).toBe('2027-01-01')
    expect(message('131')).toBe('Nie ma takiego dnia.')
    expect(message('000')).toBe('Nie ma takiego dnia.')
  })

  it('sześć cyfr DDMMRR = rok 20RR', () => {
    expect(value('211126')).toBe('2026-11-21')
    expect(value('030127')).toBe('2027-01-03')
    expect(value('211126', TODAY, true)).toBe('2026-11-21')
    expect(value('010199')).toBe('2099-01-01')
    expect(value('290228')).toBe('2028-02-29')
    expect(message('290227')).toBe('Nie ma takiego dnia.')
    expect(message('311126')).toBe('Nie ma takiego dnia.')
  })

  it('osiem cyfr i inne pełne formy bez zmian; pięć i siedem cyfr – nie data', () => {
    expect(value('21102026')).toBe('2026-10-21')
    expect(value('21.10.2026')).toBe('2026-10-21')
    expect(value('2026-10-21')).toBe('2026-10-21')
    expect(value('3.01')).toBe('2027-01-03')
    expect(value('12345')).toBeNull()
    expect(value('1234567')).toBeNull()
    expect(value('1')).toBeNull()
    expect(value('12')).toBeNull()
  })
})

describe('słowa dni (D660)', () => {
  it('„dziś”, „dzis”, „jutro”, „pojutrze” – bez względu na wielkość liter', () => {
    for (const t of ['dziś', 'dzis', 'Dziś', 'DZIŚ', ' dzis ']) expect(value(t)).toBe('2026-11-21')
    for (const t of ['jutro', 'Jutro', 'JUTRO']) expect(value(t)).toBe('2026-11-22')
    for (const t of ['pojutrze', 'Pojutrze']) expect(value(t)).toBe('2026-11-23')
    expect(value('jutro', '2026-12-31')).toBe('2027-01-01')
    expect(value('dziś', TODAY, true)).toBe(TODAY)
  })

  it('dzień tygodnia: najbliższy taki dzień od jutra – w każdy dzień tygodnia dziś', () => {
    // 23.11.2026 = Monday … 29.11.2026 = Sunday
    const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
    const first = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
    days.forEach((today, i) => {
      expect(weekday(today)).toBe(i + 1)
      // Every weekday, from today: the day itself is not the answer – the same weekday is a week later.
      first.forEach((_, wd) => {
        const word = [...WEEKDAY_WORDS].find(([, n]) => n === wd + 1)![0]
        const got = value(word, today)!
        const diff = (Date.parse(got) - Date.parse(today)) / 86_400_000
        expect(weekday(got)).toBe(wd + 1)
        expect(diff).toBeGreaterThanOrEqual(1)
        expect(diff).toBeLessThanOrEqual(7)
      })
    })
  })

  it('w piątek „pt” to następny piątek; w sobotę „pn” – za dwa dni', () => {
    expect(value('pt', '2026-11-27')).toBe('2026-12-04')
    expect(value('piątek', '2026-11-27')).toBe('2026-12-04')
    expect(value('pt', '2026-11-26')).toBe('2026-11-27')
    expect(value('pn', TODAY)).toBe('2026-11-23')
    expect(value('nd', TODAY)).toBe('2026-11-22')
    expect(value('sb', TODAY)).toBe('2026-11-28')
  })

  it('te same słowa co szybki zapis; wielkość liter bez znaczenia', () => {
    for (const [w, n] of WEEKDAY_WORDS) {
      expect(weekday(value(w)!)).toBe(n)
      expect(value(w.toUpperCase())).toBe(value(w))
    }
    expect(value('Środa')).toBe('2026-11-25')
    expect(value('sroda')).toBe('2026-11-25')
    expect(value('niedz')).toBe('2026-11-22')
  })

  it('z `back` (eksport) – ostatni taki dzień przed dziś (dziś nie)', () => {
    expect(value('pt', '2026-11-27', true, true)).toBe('2026-11-20')
    expect(value('pt', '2026-11-26', true, true)).toBe('2026-11-20')
    expect(value('sb', TODAY, true, true)).toBe('2026-11-14')
    expect(value('pn', TODAY, true, true)).toBe('2026-11-16')
    expect(value('nd', TODAY, true, true)).toBe('2026-11-15')
    expect(value('pt', TODAY, true, true)).toBe('2026-11-20')
  })

  it('samo `past` (karta wydarzenia: rok wstecz) nie cofa dnia tygodnia – „pt” to następny piątek', () => {
    expect(value('pt', TODAY, true)).toBe('2026-11-27')
    expect(value('pt', '2026-11-27', true)).toBe('2026-12-04')
    expect(value('2111', TODAY, true)).toBe('2026-11-21')
    expect(value('2511', TODAY, true)).toBe('2025-11-25')
  })

  it('nieznane słowa nie są datą', () => {
    for (const t of ['wczoraj', 'pt1', 'piatku', 'jutr', 'zawsze']) expect(value(t)).toBeNull()
  })
})

describe('„+N” i „-N” dni (D660)', () => {
  it('„+3” = za 3 dni, „+0” = dziś, „-3” = 3 dni temu – w obu trybach', () => {
    for (const past of [false, true]) {
      expect(value('+3', TODAY, past)).toBe('2026-11-24')
      expect(value('+0', TODAY, past)).toBe(TODAY)
      expect(value('-0', TODAY, past)).toBe(TODAY)
      expect(value('-3', TODAY, past)).toBe('2026-11-18')
      expect(value('+10', TODAY, past)).toBe('2026-12-01')
      expect(value('-21', TODAY, past)).toBe('2026-10-31')
    }
  })

  it('granica 999: „+999” przechodzi, „+1000” i „-1000” – odmowa z komunikatem', () => {
    expect(value('+999')).toBe('2029-08-16')
    expect(value('-999')).toBe('2024-02-26')
    expect(message('+1000')).toBe('Najwyżej 999 dni od dziś.')
    expect(message('-1000')).toBe('Najwyżej 999 dni od dziś.')
    expect(message('+99999')).toBe('Najwyżej 999 dni od dziś.')
  })

  it('spacje i minus z klawiatury („−3”) nie przeszkadzają; sam znak – nie data', () => {
    expect(value(' +3 ')).toBe('2026-11-24')
    expect(value('−3')).toBe('2026-11-18')
    expect(value('+')).toBeNull()
    expect(value('-')).toBeNull()
    expect(value('+3.5')).toBeNull()
    expect(value('+ 3')).toBeNull()
  })
})

describe('`today` bez daty (widok jeszcze nie wczytany) – słowa i „+N” odmawiają (D660)', () => {
  it('pusty i nie-ISO `today` nie daje ani pustej daty, ani NaN', () => {
    for (const today of ['', 'jutro', '2026-13-40', '2026-11-1']) {
      for (const t of ['dziś', 'jutro', 'pojutrze', 'pt', '+3', '-3']) {
        const r = parseDate(t, today)
        expect(r.ok, `${t} / „${today}”`).toBe(false)
        expect(r.ok ? '' : r.message).toBe('Dzisiejsza data nie jest jeszcze znana.')
      }
    }
  })

  it('daty bez roku z `today` bez daty też – ten sam komunikat, nie „Nie ma takiego dnia.”', () => {
    for (const today of ['', 'jutro', '2026-13-40']) {
      for (const t of ['2111', '311', '3.01', '29.02', '2111', '1/2']) {
        for (const past of [false, true]) {
          const r = parseDate(t, today, { past })
          expect(r.ok ? '' : r.message, `${t} / „${today}”`).toBe('Dzisiejsza data nie jest jeszcze znana.')
        }
      }
    }
  })

  it('pełne daty z `today` pustym nadal przechodzą', () => {
    expect(value('21.10.2026', '')).toBe('2026-10-21')
    expect(value('211126', '')).toBe('2026-11-21')
  })
})

describe('komunikaty z przykładami (D660)', () => {
  it('jedna lista form: `DATE_EXAMPLES` (też placeholder pola)', () => {
    expect(DATE_EXAMPLES).toBe('np. 21.10.2026, 2110, jutro, pt albo +3')
  })

  it('pusty i bzdura – ta sama lista form', () => {
    expect(message('')).toBe('Wpisz datę, np. 21.10.2026, 2110, jutro, pt albo +3.')
    expect(message('  ')).toBe('Wpisz datę, np. 21.10.2026, 2110, jutro, pt albo +3.')
    expect(message('abc')).toBe('Nie rozumiem tej daty – wpisz np. 21.10.2026, 2110, jutro, pt albo +3.')
    expect(message('12345')).toBe('Nie rozumiem tej daty – wpisz np. 21.10.2026, 2110, jutro, pt albo +3.')
  })
})

describe('okno dni (`dateInput`) z nowymi formami (D660)', () => {
  it('`parseDmy` – rok 1900–2999, nowe formy działają', () => {
    expect(parseDmy('2111', TODAY)).toBe('2026-11-21')
    expect(parseDmy('311', TODAY)).toBe('2027-11-03')
    expect(parseDmy('211126', TODAY)).toBe('2026-11-21')
    expect(parseDmy('jutro', TODAY)).toBe('2026-11-22')
    expect(parseDmy('pt', TODAY)).toBe('2026-11-27')
    expect(parseDmy('+3', TODAY)).toBe('2026-11-24')
    expect(parseDmy('131', TODAY)).toBeNull()
  })

  it('`typedDmy` nie zamienia 3, 4 i 6 cyfr przy pisaniu – zostają tak, jak wpisane', () => {
    for (const t of ['2', '21', '211', '2111', '21112', '211126', '2111202', 'jutro', '+3']) expect(typedDmy(t)).toBe(t)
    expect(typedDmy('21112026')).toBe('21.11.2026')
  })
})

describe('szybki zapis nie bierze cyfr (D660)', () => {
  it('„kup 2111 śrub” i „kup 311 śrub” – tytuł, bez daty', () => {
    for (const title of ['kup 2111 śrub !2111', 'kup 311 śrub !311', 'kup 211126 śrub !211126', 'kup śruby !+3', 'kup śruby !-3']) {
      const p = parseQuickDates(title, TODAY)
      expect(p.dueDate).toBeNull()
      expect(p.doDate).toBeNull()
    }
    const p = parseQuickDates('kup 2111 śrub', TODAY)
    expect(p.title).toBe('kup 2111 śrub')
    expect(p.dueDate).toBeNull()
  })

  it('słowa dni nadal działają w szybkim zapisie (wspólna mapa)', () => {
    expect(parseQuickDates('kup śruby !pt', TODAY).dueDate).toBe('2026-11-27')
    expect(parseQuickDates('kup śruby !jutro', TODAY).dueDate).toBe('2026-11-22')
  })
})
