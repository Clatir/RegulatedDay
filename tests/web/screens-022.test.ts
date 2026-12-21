/**
 * The window's pieces of 0.22.0 without a DOM: the calendar marks the holidays of Great Britain (A7-18), a copy of a
 * day to a day that already ran warns first (D330).
 */
import { describe, expect, it } from 'vitest'
import { holidayMarks } from '@renderer/features/calendar/dayTypes'
import { copyTargets } from '@renderer/features/today/MoveDialogs'
import { beatsNow, pulseClass } from '@renderer/widget/Bar'
import { barLines } from '@shared/widget'
import { undoRoutine } from '@renderer/features/today/RoutineCard'
import { versionOf } from '@renderer/lib/stepPicks'
import { useUi } from '@renderer/store/ui'
import type { RdApi } from '@shared/api'
import { DEFAULT_MACHINE_PREFS, machinePrefsFrom } from '@shared/machine'

describe('pulsowanie paska przy 5 i 0 min (D225)', () => {
  it('domyślnie wyłączone, ustawienie tego komputera', () => {
    expect(DEFAULT_MACHINE_PREFS.barPulse).toBe(false)
    expect(machinePrefsFrom({ barPulse: true }).barPulse).toBe(true)
    expect(machinePrefsFrom({ barPulse: 'tak' }).barPulse).toBe(false)
  })

  it('tylko pasek pulpitu, przy 5 i 0 min, każdy krok swoją klasą; nie w trybie ciszy', () => {
    expect(pulseClass('five', true, 'desktop', false)).toBe('rd-bar-pulse-five')
    expect(pulseClass('zero', true, 'desktop', false)).toBe('rd-bar-pulse-zero')
    expect(pulseClass('warm', true, 'desktop', false)).toBeNull()
    expect(pulseClass('five', false, 'desktop', false)).toBeNull()
    expect(pulseClass('five', true, 'panel', false)).toBeNull()
    expect(pulseClass('five', true, 'main', false)).toBeNull()
    expect(pulseClass('zero', true, 'desktop', true)).toBeNull()
  })
})

describe('kopia dnia na dzień, który już trwał (D330)', () => {
  it('dziś i dni minione to dni, które trwały; dzień kopiowany nigdy nie jest celem', () => {
    const sel = new Set(['2026-10-30', '2026-10-27', '2026-10-28', '2026-10-29'])
    expect(copyTargets(sel, '2026-10-29', '2026-10-28')).toEqual({ targets: ['2026-10-27', '2026-10-28', '2026-10-30'], began: ['2026-10-27', '2026-10-28'], ahead: ['2026-10-30'] })
  })

  it('same dni po dziś – bez ostrzeżenia', () => {
    expect(copyTargets(new Set(['2026-11-02', '2026-11-01']), '2026-10-28', '2026-10-28').began).toEqual([])
  })
})

describe('święta w kalendarzu (D295, A7-18)', () => {
  it('święto Wielkiej Brytanii ma swoje oznaczenie i nazwę w podpowiedzi', () => {
    const summer = holidayMarks('2027-08-30')
    expect(summer.marks).toEqual(['święto UK'])
    expect(summer.names.join(' ')).toMatch(/bank holiday/i)
  })

  it('skrócona sesja w Londynie, gdy żaden rynek kraju nie jest zamknięty; zwykły dzień bez oznaczeń', () => {
    expect(holidayMarks('2026-12-24').marks).toContain('skrócona sesja UK')
    expect(holidayMarks('2027-09-15')).toEqual({ marks: [], names: [] })
  })

  it('dzień świąt kilku krajów naraz – każde oznaczenie, nazwy bez powtórzeń', () => {
    const christmas = holidayMarks('2026-12-25')
    expect(christmas.marks).toEqual(['święto', 'święto USA', 'święto UK'])
    expect(new Set(christmas.names).size).toBe(christmas.names.length)
  })
})

describe('poprawki po przeglądzie 0.22.0', () => {
  it('w trybie ciszy linia rutyny zawsze czeka w „⋯”, także sama; poza ciszą – jak inne linie', () => {
    const routine = { id: 'routine:2026-10-28:rut', text: 'Poranna', actions: [], dot: false }
    const q = { id: 'next:2026-10-28:a:1', text: 'Dalej?', actions: [], dot: true }
    expect(barLines([routine], true)).toEqual({ shown: [], extra: [routine] })
    expect(barLines([q, routine], true)).toEqual({ shown: [q], extra: [routine] })
    expect(barLines([q, routine], false)).toEqual({ shown: [q, routine], extra: [] })
  })

  it('linie z „Cofnij” (D367, przegląd J3): pytania i ostrzeżenia dnia zawsze w widoku; z dwóch linii zmian najwyżej jedna (nowsza), druga w „⋯”', () => {
    const q = { id: 'next:2026-10-28:a:1', text: 'Dalej?', actions: [], dot: true }
    const warn = { id: 'hardEnd:2026-10-28:900', text: 'Twardy koniec projektów', actions: [], dot: false }
    const push = { id: 'moved:push', text: 'Przesunięto 2 bloki', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    const variant = { id: 'moved:variant', text: 'Przestawiono: …', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    // The engine puts the day's lines first, the newest change next.
    expect(barLines([q, push, variant], false)).toEqual({ shown: [q, push], extra: [variant] })
    expect(barLines([push, variant], false)).toEqual({ shown: [push], extra: [variant] })
    expect(barLines([q, warn, push, variant], false)).toEqual({ shown: [q, warn], extra: [push, variant] })
    // A quiet mode: the question alone in its row (only it counts as seen), the changes wait.
    expect(barLines([q, push, variant], true)).toEqual({ shown: [q], extra: [push, variant] })
  })

  it('pulsowanie raz na krok bloku: pasek narysowany od nowa w tym samym kroku nie pulsuje drugi raz', () => {
    expect(beatsNow(null, 'Nauka|1|rd-bar-pulse-zero')).toBe(true)
    expect(beatsNow('Nauka|1|rd-bar-pulse-zero', 'Nauka|1|rd-bar-pulse-zero')).toBe(false)
    expect(beatsNow('Nauka|1|rd-bar-pulse-five', 'Nauka|1|rd-bar-pulse-zero')).toBe(true)
    expect(beatsNow('Nauka|1|rd-bar-pulse-five', null)).toBe(false)
  })

  it('wersja „na gorsze dni”, która straciła kroki, wraca do zwykłej', () => {
    expect(versionOf('worse', [])).toBe('normal')
    expect(versionOf('worse', [{ id: 'w' }])).toBe('worse')
  })

  it('„Cofnij” zapisu rutyny mówi, gdy się nie udało – także przy błędzie IPC', async () => {
    const calls: unknown[] = []
    let fail: 'refuse' | 'throw' = 'refuse'
    ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = {
      rd: {
        timer: async (c) => {
          calls.push(c)
          if (fail === 'throw') throw new Error('folder zamknięty')
          return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne', confirm: null }
        }
      }
    }
    await undoRoutine('rut', '2026-10-28')
    expect(calls).toEqual([{ a: 'routineUndo', block: 'rut', day: '2026-10-28' }])
    expect(useUi.getState().toasts.at(-1)?.text).toContain('Nie cofnięto: nie wszystkie logi')
    fail = 'throw'
    await undoRoutine('rut', '2026-10-28')
    expect(useUi.getState().toasts.at(-1)?.text).toContain('folder zamknięty')
  })
})
