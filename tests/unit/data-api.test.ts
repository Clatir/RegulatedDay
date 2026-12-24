// The window's data calls in one module without Electron (TEL3, T4160): the computer's IPC and the phone's `window.rd`
// answer them the same – with the checks of what a window sends, delegating to the data hub.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { CH } from '@shared/api'
import { DATA_CHANNELS, dataApi, ritualValue, timerIn } from '../../src/main/data/dataApi'
import type { DataHub } from '../../src/main/data/hub'

/** A hub whose every method answers with its name and arguments. */
function fakeHub(): { hub: DataHub; calls: Array<[string, unknown[]]> } {
  const calls: Array<[string, unknown[]]> = []
  const hub = new Proxy(
    {},
    {
      get: (_t, name: string) =>
        (...args: unknown[]) => {
          calls.push([name, args])
          return name === 'quickClock' ? { today: '2026-10-21', nowMin: 600 } : Promise.resolve({ name, args })
        }
    }
  ) as unknown as DataHub
  return { hub, calls }
}

describe('dataApi – wspólne wywołania danych okna (PC i telefon)', () => {
  it('każdy kanał danych jest w CH, a index.ts nie obsługuje go osobno', () => {
    const source = readFileSync(join(__dirname, '../../src/main/index.ts'), 'utf8')
    for (const name of DATA_CHANNELS) {
      expect(CH[name]).toMatch(/^rd:/)
      expect(source).not.toMatch(new RegExp(`handle\\(CH\\.${name},`))
    }
    expect(source).toContain('for (const name of DATA_CHANNELS) handle(CH[name]')
    // The calls of Electron stay with the computer: dialogs, the bar, the shell.
    for (const pcOnly of ['zjazdyRead', 'exportCsv', 'restoreWhole', 'attachPick', 'quickAdd', 'quickAddMany', 'planPushed', 'planArranged', 'folderPick', 'wizardFinish', 'openLink', 'widgetAction'])
      expect(DATA_CHANNELS as readonly string[]).not.toContain(pcOnly)
  })

  it('kliknięcie timera: tylko znane działania i pola, które biorą', async () => {
    const { hub, calls } = fakeHub()
    const api = dataApi({ hub: () => hub, log: () => undefined })
    expect(() => api.timer({ a: 'undoClick' } as never)).toThrow('nieznane działanie timera')
    await api.timer({ a: 'start', block: 'b1', minutes: Number.NaN, extra: 'x' } as never)
    const [name, [click]] = calls.at(-1)!
    expect(name).toBe('timer')
    expect(click).toMatchObject({ a: 'start', block: 'b1', minutes: undefined, confirm: false, variantId: null })
    expect(click).not.toHaveProperty('extra')
    expect(timerIn({ a: 'routineDone', steps: ['s1', 7, 's2'] } as never).steps).toEqual(['s1', 's2'])
    // D1055 (T6016): the „Cofnij” of a mark of the day from a window – „Nie zaczynaj” of a tile, „Pomiń” of the check-in.
    expect(timerIn({ a: 'unmark', question: 'autoStart:2026-12-13:b', day: '2026-12-13' } as never)).toMatchObject({ a: 'unmark', question: 'autoStart:2026-12-13:b', day: '2026-12-13' })
  })

  it('D1040: lista „Zaparkowane” – upuszczenie z miejscem i „Cofnij” z id zdarzeń; id tylko dla `undoParked`', () => {
    expect(timerIn({ a: 'unpark', block: 'b1', place: 1_000, ids: ['x'] } as never)).toMatchObject({ a: 'unpark', block: 'b1', place: 1_000, ids: undefined })
    expect(timerIn({ a: 'unpark', block: 'b1', place: Number.NaN } as never).place).toBeUndefined()
    expect(timerIn({ a: 'undoParked', ids: ['e1', 4, 'e2', 'x'.repeat(129)] } as never).ids).toEqual(['e1', 'e2'])
    expect(timerIn({ a: 'start', ids: ['e1'] } as never).ids).toBeUndefined()
  })

  it('odpowiedzi i grupy: wartości spoza zakresu odrzucone przed folderem', async () => {
    const { hub, calls } = fakeHub()
    const api = dataApi({ hub: () => hub, log: () => undefined })
    expect(ritualValue({ from: 1, to: 2 })).toEqual({ from: 1, to: 2 })
    expect(ritualValue('x'.repeat(65))).toBeNull()
    await api.ritualAnswer('2026-10-21', 'row', 'yes', { from: 'a' } as never, 5 as never)
    expect(calls.at(-1)).toEqual(['ritualAnswer', ['2026-10-21', 'row', 'yes', null, null]])
    // D1097: the blocks „według planu” of a close – only ids; anything else is the plain close.
    await api.closeDay('2026-10-21', 'ritual', { byPlan: ['b1', 4, 'b2'], endWork: 'x', extra: 1 } as never)
    expect(calls.at(-1)).toEqual(['closeDay', ['2026-10-21', 'ritual', { byPlan: ['b1', 'b2'] }]])
    for (const o of [undefined, null, 'b1', { byPlan: 'b1' }]) {
      await api.closeDay('2026-10-21', 'ritual', o as never)
      expect(calls.at(-1)).toEqual(['closeDay', ['2026-10-21', 'ritual', {}]])
    }
    const refused = await api.groupLog('2026-10-21', 'delete' as never, ['b1'])
    expect(refused).toMatchObject({ ok: false, why: 'nieznana zmiana' })
    expect(calls.some(([n]) => n === 'groupLog')).toBe(false)
    await api.groupLog('2026-10-21', 'park', ['b1', 3 as never])
    expect(calls.at(-1)).toEqual(['groupLog', ['2026-10-21', 'park', ['b1']]])
    await api.applyTemplateDays([], [{ day: '2026-10-21', ids: ['a'], entry: -1 }, { day: '2026-10-22', ids: ['b'], entry: 0, choice: { hours: 'now', past: 'skip' } }] as never)
    expect(calls.at(-1)).toEqual(['applyTemplateDays', [[], [{ day: '2026-10-22', ids: ['b'], entry: 0, choice: { hours: 'now', past: 'skip' } }]]])
    await api.stats('1y' as never)
    expect(calls.at(-1)).toEqual(['stats', ['4w']])
    await api.calibration({ felt: 'yes' } as never)
    expect(calls.at(-1)).toEqual(['calibration', [{ felt: false }]])
    await api.answer('q', 'yes', Number.POSITIVE_INFINITY)
    expect(calls.at(-1)).toEqual(['answer', ['q', 'yes', null]])
  })

  it('ponowiony odczyt dnia trafia do logu, import zjazdów – same liczby', async () => {
    const log = vi.fn()
    const hub = { day: vi.fn(async () => ({})), zjazdySave: vi.fn(async () => ({ saved: ['a'], questions: [], skipped: ['b', 'c'] })) } as unknown as DataHub
    const api = dataApi({ hub: () => hub, log })
    await api.dayData('2026-10-21', 2)
    expect(log).toHaveBeenCalledWith('info', 'okno: odczyt dnia ponowiony po błędzie (próba 3)')
    await api.zjazdySave([])
    expect(log).toHaveBeenLastCalledWith('info', 'import zjazdów: zapisane 1 dni, z pytaniem 0, pominięte 2')
  })

  it('bez folderu: błąd huba idzie do okna', async () => {
    const api = dataApi({
      hub: () => {
        throw new Error('Aplikacja jeszcze się uruchamia.')
      },
      log: () => undefined
    })
    expect(() => api.dataView()).toThrow('Aplikacja jeszcze się uruchamia.')
    await expect(api.quickToday()).rejects.toThrow('Aplikacja jeszcze się uruchamia.')
  })
})
