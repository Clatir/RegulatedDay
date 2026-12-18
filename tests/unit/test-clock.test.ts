// ZT1: RD_TEST_NOW – the wall clock of a test run (start.ts, the windows' argument, the preload).
import { createContext, runInContext } from 'node:vm'
import { afterEach, describe, expect, it } from 'vitest'
import { testClockShift } from '../../src/main/identityRules'
import { CLOCK_ARG, clockShiftNow, clockShiftOf, windowArgs } from '../../src/shared/clockArg'
import { shiftDate } from '../../src/shared/shiftDate'

const NOW = Date.UTC(2026, 11, 18, 14, 0)
const AT = Date.UTC(2026, 11, 18, 0, 30) // 01:30 Polish time

describe('testClockShift – only the test identity', () => {
  it('a test run takes the instant in ms or as a time with its zone', () => {
    expect(testClockShift('test', String(AT), NOW)).toBe(AT - NOW)
    expect(testClockShift('test', ` ${AT} `, NOW)).toBe(AT - NOW)
    expect(testClockShift('test', '2026-12-18T01:30:00+01:00', NOW)).toBe(AT - NOW)
    expect(testClockShift('test', '2026-12-18T00:30Z', NOW)).toBe(AT - NOW)
    expect(testClockShift('test', '2026-12-18T01:30:00.5+01:00', NOW)).toBe(AT - NOW + 500)
  })

  it('production and development ignore the variable', () => {
    expect(testClockShift('production', String(AT), NOW)).toBeNull()
    expect(testClockShift('development', String(AT), NOW)).toBeNull()
    expect(testClockShift('production', '2026-12-18T01:30:00+01:00', NOW)).toBeNull()
  })

  it('no value or a value that is not a time – the real clock', () => {
    for (const v of [undefined, '', '   ', 'jutro', 'NaN', '1e3', '-5', String(AT + 0.5), '2026-12-18T01:30', '2026-12-18 01:30+01:00'])
      expect(testClockShift('test', v, NOW)).toBeNull()
  })
})

describe('the windows’ argument', () => {
  it('carries the shift and the preload reads it back', () => {
    expect(windowArgs('bar', null)).toEqual(['--rd-view=bar'])
    const args = windowArgs('main', -48_600_000)
    expect(args).toEqual(['--rd-view=main', `${CLOCK_ARG}-48600000`])
    expect(clockShiftOf(['electron', '.', ...args])).toBe(-48_600_000)
    expect(clockShiftOf(windowArgs('panel', 0))).toBe(0)
  })

  it('no argument, an empty one or not a number – the real clock', () => {
    expect(clockShiftOf(['--rd-view=main'])).toBeNull()
    expect(clockShiftOf([CLOCK_ARG])).toBeNull()
    expect(clockShiftOf([`${CLOCK_ARG} `])).toBeNull()
    expect(clockShiftOf([`${CLOCK_ARG}abc`])).toBeNull()
  })

  it('without a moved clock the windows get only their view', () => {
    expect(clockShiftNow()).toBeNull()
    expect(windowArgs('quick')).toEqual(['--rd-view=quick'])
  })
})

describe('shiftDate', () => {
  const Real = globalThis.Date
  afterEach(() => {
    globalThis.Date = Real
  })

  it('moves now and keeps a given date; a second call keeps the first shift', () => {
    const shift = 9 * 3_600_000
    const before = Real.now()
    shiftDate(shift)
    shiftDate(-shift)
    const now = Date.now()
    const made = new Date()
    const text = Date()
    const after = Real.now()
    globalThis.Date = Real
    expect(now).toBeGreaterThanOrEqual(before + shift)
    expect(now).toBeLessThanOrEqual(after + shift)
    expect(made.getTime()).toBeGreaterThanOrEqual(before + shift)
    expect(made).toBeInstanceOf(Real)
    expect(Real.parse(text)).toBeGreaterThanOrEqual(Math.floor((before + shift) / 1000) * 1000)
  })

  it('a date from an instant or its parts, parse and UTC are not moved', () => {
    shiftDate(-3_600_000)
    const D = Date
    const fromMs = new D(AT)
    const fromParts = new D(2026, 11, 18, 1, 30)
    const parsed = D.parse('2026-12-18T01:30:00+01:00')
    const utc = D.UTC(2026, 11, 18)
    const isDate = fromMs instanceof D
    globalThis.Date = Real
    expect(fromMs.getTime()).toBe(AT)
    expect(fromParts.getTime()).toBe(new Real(2026, 11, 18, 1, 30).getTime())
    expect(parsed).toBe(AT)
    expect(utc).toBe(Real.UTC(2026, 11, 18))
    expect(isDate).toBe(true)
  })

  it('the windows get the shift this process has', () => {
    shiftDate(-48_600_000)
    const shift = clockShiftNow()
    const args = windowArgs('main')
    globalThis.Date = Real
    expect(shift).toBe(-48_600_000)
    expect(clockShiftOf(args)).toBe(-48_600_000)
  })

  it('is self-contained: sent as text it works in another global (a page)', () => {
    const page = createContext({})
    runInContext(`(${shiftDate.toString()})(86400000)`, page)
    const before = Real.now()
    const now = runInContext('Date.now()', page) as number
    const made = runInContext('new Date().getTime()', page) as number
    expect(now - before).toBeGreaterThanOrEqual(86_400_000 - 5)
    expect(now - before).toBeLessThan(86_400_000 + 5_000)
    expect(made - before).toBeGreaterThanOrEqual(86_400_000 - 5)
    expect(runInContext('new Date(0).getTime()', page)).toBe(0)
  })
})
