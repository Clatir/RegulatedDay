/**
 * The wall clock of a test run in its windows (ZT1): the main process gives each window the shift of its own clock (`shiftDate`, set in `start.ts`
 * from RD_TEST_NOW) as an argument, and the preload moves the page's clock by it. The shift, not the instant: a window opened later shows the
 * same minute as the main process. Not imported by `start.ts` (see `shiftDate.ts`).
 */
export const CLOCK_ARG = '--rd-clock-shift='

/** The shift of this process's clock in ms (`shiftDate`), null = the real clock. */
export function clockShiftNow(): number | null {
  const shift = (Date as { rdShift?: unknown }).rdShift
  return typeof shift === 'number' && Number.isFinite(shift) ? shift : null
}

/** The arguments of a window that shows view `view`: its view and, in a test run with a moved clock, the shift. */
export function windowArgs(view: string, shift: number | null = clockShiftNow()): string[] {
  return [`--rd-view=${view}`, ...(shift === null ? [] : [CLOCK_ARG + String(shift)])]
}

/** The shift a window was given (`windowArgs`), null = none or not a number. */
export function clockShiftOf(argv: readonly string[]): number | null {
  const arg = argv.find((a) => a.startsWith(CLOCK_ARG))
  const text = arg?.slice(CLOCK_ARG.length).trim()
  if (!text) return null
  const shift = Number(text)
  return Number.isFinite(shift) ? shift : null
}
