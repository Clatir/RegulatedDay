// @vitest-environment jsdom
/**
 * 1.43.0 – the view of „Dziś” after a change written from the window (the error of 1.39: „Usuń” from the menu of a tile or Delete, two computers with
 * OneDrive – the view stayed, the second try said „Bez zmian · Tych bloków nie ma już w planie dnia”). The window's real hook `useDay` over the real
 * `DataHub`: a read of the day failing for a moment right after the write (the file locked by OneDrive) is tried again in a second (`DAY_RETRY_MS`) – the
 * model changes then, never only after the next change or the read every 30 s. The pauses run on the test's clock (`setTimeout` faked).
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { planBlock } from '@shared/model/plan'
import { logicalDayOf, placeLogical } from '@shared/time/day'
import { BAR_ACT_FAILED_TEXT, endBlockAt, finishBlock, parkBlock, pauseBlock, startBlockNow } from '@renderer/features/today/blockNow'
import { clickResize, patchDayBlock, removeDayBlock } from '@renderer/features/today/dayActions'
import { reloadData, useData } from '@renderer/store/data'
import { clearDayReads, DAY_RETRY_MS, useDay, useDayRead, type DayModel } from '@renderer/store/day'
import { undoGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'

/**
 * The real hub of the main process – loaded by its path (its types belong to the node project, not this one's), used through what the test needs.
 */
interface Hub {
  open(dir: string): Promise<boolean>
  close(why: string): Promise<void>
  view: RdApi['dataView']
  day: (date: string) => ReturnType<RdApi['dayData']>
  dayFiles: RdApi['dayFiles']
  edit: RdApi['edit']
  events: RdApi['logEvents']
  timer: RdApi['timer']
  service: { folder: { clock: { now(): number } } } | null
}
const HUB = '../../src/main/data/hub'
const { DataHub } = (await import(/* @vite-ignore */ HUB)) as { DataHub: new (o: Record<string, unknown>) => Hub }

let dir: string
let hub: Hub
let onData: () => void = () => undefined
let failDay = false
/** The reads of the day refused (EBUSY) while `failDay`. */
let refused = 0
let host: HTMLElement | null = null
let ui: Root | null = null
const seen: { model: DayModel | null } = { model: null }
const state = useData.getState()

function mount(date: string) {
  const Probe = () => {
    seen.model = useDay(date)
    return null
  }
  host = document.createElement('div')
  document.body.append(host)
  ui = createRoot(host)
  ui.render(createElement(Probe))
}
/** A turn of the event loop that the faked `setTimeout` does not hold (the hub's files and React go on meanwhile). */
const turn = () => new Promise<void>((r) => (globalThis as unknown as { setImmediate: (f: () => void) => void }).setImmediate(r))
/** Waits for `ok` by turns of the loop (at most `ms` of the real clock – `performance.now`, never faked here, unlike `Date`): true – it came. */
const until = async (ok: () => boolean, ms = 3000): Promise<boolean> => {
  const t0 = performance.now()
  while (!ok()) {
    if (performance.now() - t0 > ms) return false
    await turn()
  }
  return true
}

describe('odczyt dnia chwilowo niedostępny tuż po zapisie (OneDrive)', () => {
  beforeEach(async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    clearDayReads()
    dir = mkdtempSync(join(tmpdir(), 'rd-day-refresh-'))
    mkdirSync(join(dir, 'data'), { recursive: true })
    hub = new DataHub({
      userData: join(dir, 'appdata'),
      computer: () => 'pca',
      computerName: 'PC A',
      appVersion: '1.43.0',
      runId: `run-${Math.random()}`,
      holidays: marketDay,
      idleSeconds: () => 0,
      log: () => undefined,
      writeGuardPlan: false,
      extraBackupDir: () => null,
      previousVersion: () => null,
      onChange: () => onData()
    })
    expect(await hub.open(join(dir, 'data'))).toBe(true)
    const rd: Partial<RdApi> = {
      dataView: () => hub.view(),
      dayFiles: (d) => hub.dayFiles(d),
      // A read failing as a file locked for a moment does (EBUSY – OneDrive syncing it).
      dayData: (d) => (failDay ? (refused++, Promise.reject(new Error('EBUSY'))) : hub.day(d)),
      edit: (e) => hub.edit(e),
      logEvents: (e) => hub.events(e),
      timer: (c) => hub.timer(c)
    }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
    onData = () => void reloadData(true)
    await reloadData()
  })
  afterEach(async () => {
    onData = () => undefined
    ui?.unmount()
    host?.remove()
    ui = null
    host = null
    failDay = false
    refused = 0
    vi.useRealTimers()
    await hub.close('quit')
    rmSync(dir, { recursive: true, force: true })
    useData.setState(state, true)
  })

  it('„Usuń”, gdy odczyt dnia tuż po zapisie rzuca – po 1 s okno czyta jeszcze raz i model się zmienia', async () => {
    const date = logicalDayOf(hub.service!.folder.clock.now())
    const b = planBlock({ id: 'y1', categoryId: 'inne', startMin: 23 * 60, durationMin: 30, origin: 'user' })
    await patchDayBlock(date, null, b, {})
    mount(date)
    const has = () => !!seen.model?.ctx.plan.some((x) => x.id === 'y1')
    expect(await until(has)).toBe(true)
    // Only the read after the save's own (`reloadData` in `send`) – the main process's signal would read again by itself.
    onData = () => undefined
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    failDay = true
    expect(await removeDayBlock(date, seen.model!.data.dayFile, b, false, 'Y', 'no')).toBe(true)
    expect(await until(() => refused > 0)).toBe(true)
    for (let i = 0; i < 20; i++) await turn()
    // The read failed: the view as it was, its try again waits for its second.
    expect(has()).toBe(true)
    failDay = false
    await vi.advanceTimersByTimeAsync(DAY_RETRY_MS[0]!)
    expect(await until(() => !has())).toBe(true)
  })
})

describe('`useDayRead` – „nie udało się” dopiero po ostatnim ponowieniu (przegląd xhigh r4)', () => {
  afterEach(() => {
    ui?.unmount()
    host?.remove()
    ui = null
    host = null
    vi.useRealTimers()
    useData.setState(state, true)
  })

  it('każdy odczyt rzuca – po pierwszym i po ponowieniu po 1 s jeszcze nie; po ostatnim (3 s później) – tak', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    clearDayReads()
    const reads = { n: 0 }
    ;(window as unknown as { rd: Partial<RdApi> }).rd = { dayData: () => (reads.n++, Promise.reject(new Error('EBUSY'))) }
    useData.setState({ view: { status: 'open' } as never })
    // The clock too: `useNow` sets its first value at the mount – another millisecond would read the day again by itself.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const got: { failed: boolean | null } = { failed: null }
    const Probe = () => {
      got.failed = useDayRead('2098-12-31').failed
      return null
    }
    host = document.createElement('div')
    document.body.append(host)
    ui = createRoot(host)
    ui.render(createElement(Probe))
    expect(await until(() => reads.n === 1)).toBe(true)
    for (let i = 0; i < 10; i++) await turn()
    expect(got.failed).toBe(false)
    await vi.advanceTimersByTimeAsync(DAY_RETRY_MS[0]!)
    expect(await until(() => reads.n === 2)).toBe(true)
    for (let i = 0; i < 10; i++) await turn()
    expect(got.failed).toBe(false)
    await vi.advanceTimersByTimeAsync(DAY_RETRY_MS[1]!)
    expect(await until(() => got.failed === true)).toBe(true)
    expect(reads.n).toBe(3)
  })
})

describe('akcje timera z okna – wynik w oknie, widok czytany od razu', () => {
  const DATE = '2098-12-31'
  /** The window's API with no folder behind it: `dataView` counted (the stamp grows by a read), the bar's action and the timer as given. */
  function stubRd(o: { act?: () => Promise<unknown>; timer?: () => Promise<unknown> }) {
    const reads = { view: 0 }
    const view = { status: 'open', rd: null, series: [], seriesDays: {}, templates: [], lectures: [], requests: [], routines: [], allDay: [], attachments: [], attachmentsMissing: [] }
    const rd = {
      dataView: async () => {
        reads.view++
        return { ...view, n: reads.view }
      },
      widgetAction: vi.fn(o.act ?? (async () => ({ ok: true, why: null }))),
      timer: vi.fn(o.timer ?? (async () => ({ ok: true, why: null, confirm: null })))
    }
    ;(window as unknown as { rd: unknown }).rd = rd
    return { rd, reads }
  }
  const stamp = () => useData.getState().stamp
  const lastToast = () => useUi.getState().toasts.at(-1)

  beforeEach(() => useUi.setState({ toasts: [] }))
  afterEach(() => useData.setState(state, true))

  it('„Skończyłem”, „Zaparkuj”, „Pauza” z okna – po zapisie widok czytany od razu (bez sygnału `onData`)', async () => {
    stubRd({})
    for (const run of [() => finishBlock('b'), () => parkBlock('b'), () => pauseBlock('b')]) {
      const was = stamp()
      expect(await run()).toBe(true)
      expect(stamp()).toBeGreaterThan(was)
    }
    expect(lastToast()).toBeUndefined()
  })

  it('odmowa paska (np. blok stały się nie parkuje) – dymek w oknie z jej słowami; widok bez odczytu', async () => {
    const why = 'blok stały się nie parkuje – „Skończyłem” go kończy'
    const { reads } = stubRd({ act: async () => ({ ok: false, why }) })
    expect(await parkBlock('b')).toBe(false)
    expect(lastToast()?.text).toBe(why)
    expect(reads.view).toBe(0)
  })

  it('wywołanie nie doszło (IPC) – dymek w naszych słowach', async () => {
    stubRd({ act: async () => Promise.reject(new Error('Error invoking remote method')) })
    vi.spyOn(console, 'warn').mockImplementationOnce(() => undefined)
    expect(await finishBlock('b')).toBe(false)
    expect(lastToast()?.text).toBe(BAR_ACT_FAILED_TEXT)
  })

  it('„Zakończ o…”, „Wznów”/„Start”, zmiana końca biegnącego – po zapisie timera widok czytany od razu', async () => {
    const { rd } = stubRd({})
    let was = stamp()
    expect(await endBlockAt(DATE, 'b', 10 * 60)).toBe(true)
    expect(stamp()).toBeGreaterThan(was)
    was = stamp()
    await startBlockNow(DATE, 'b')
    expect(stamp()).toBeGreaterThan(was)
    was = stamp()
    expect((await clickResize('b', DATE, placeLogical(DATE, 11 * 60), false)).ok).toBe(true)
    expect(stamp()).toBeGreaterThan(was)
    expect(rd.timer).toHaveBeenCalledTimes(3)
  })

  it('„Cofnij” „Zakończ o…” i „Potwierdź” kosztu startu – po zapisie widok czytany od razu', async () => {
    const { rd } = stubRd({})
    expect(await endBlockAt(DATE, 'b', 10 * 60)).toBe(true)
    let was = stamp()
    await undoGroupLine('today')
    expect(rd.timer).toHaveBeenLastCalledWith({ a: 'undoFinishAt', block: 'b', day: DATE })
    expect(stamp()).toBeGreaterThan(was)
    // A start past the boundary: its cost first (the toast's „Potwierdź”), the start written by the second click.
    rd.timer.mockResolvedValueOnce({ ok: false, why: null, confirm: { minutes: 30, overrun: false, bedtime: false } } as never)
    was = stamp()
    await startBlockNow(DATE, 'b')
    expect(stamp()).toBe(was)
    const confirm = lastToast()!.action!
    expect(confirm.label).toBe('Potwierdź')
    await confirm.run()
    await vi.waitFor(() => expect(stamp()).toBeGreaterThan(was))
    expect(rd.timer).toHaveBeenLastCalledWith({ a: 'start', block: 'b', day: DATE, confirm: true })
  })
})
