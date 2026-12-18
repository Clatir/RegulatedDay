/**
 * The wall clock of a test run moved by `shift` ms (ZT1, RD_TEST_NOW): `Date.now()`, `new Date()` and `Date()` give the moved instant and
 * keep flowing as the real clock; a date built from its parts or an instant (`new Date(ms)`, `Date.parse`, `Date.UTC`) is not moved. The timers,
 * `performance.now()` and the times the system gives (a file's mtime) stay real.
 *
 * Self-contained – it refers to nothing outside itself, so it is also sent as text: into a window's page (`contextBridge.executeInMainWorld`
 * in the preload) and into a phone's page in the tests (`page.addInitScript`). Imported only by `start.ts` (the main process, before
 * `index.js`), the preload and the tests – never by `index.ts` or the worker (a module shared with `start` would become a chunk `start.js`
 * requires; scripts/check-code.mjs checks it). Applied once: a second call keeps the first shift.
 */
export function shiftDate(shift: number): void {
  // The property's name is also in `clockShiftNow` (`clockArg.ts`) – this function cannot import it.
  const Real = Date as DateConstructor & { rdShift?: number }
  if (typeof Real.rdShift === 'number') return
  const now = (): number => Real.now() + shift
  function Shifted(this: unknown, ...args: unknown[]): Date | string {
    if (!new.target) return new Real(now()).toString()
    return Reflect.construct(Real, args.length ? args : [now()], new.target) as Date
  }
  Shifted.prototype = Real.prototype
  Object.assign(Shifted, { now, parse: Real.parse, UTC: Real.UTC, rdShift: shift })
  globalThis.Date = Shifted as unknown as DateConstructor
}
