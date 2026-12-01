// @vitest-environment jsdom
/**
 * 1.43.0 – the view of „Dziś” after a change written from the window (the error of 1.39: „Usuń” from the menu of a tile or Delete, two computers with
 * OneDrive – the view stayed, the second try said „Bez zmian · Tych bloków nie ma już w planie dnia”). The window's real hook `useDay` over the real
 * `DataHub`: a read of the day failing for a moment right after the write (the file locked by OneDrive) is tried again in a second or so – the model
 * changes in < 2 s, never only after the next change or the read every 30 s.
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
import { clearDayReads, useDay, type DayModel } from '@renderer/store/day'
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
/** Waits for `ok` (at most `ms`): the milliseconds it took, -1 – never. */
const until = async (ok: () => boolean, ms = 3000): Promise<number> => {
  const t0 = Date.now()
  while (!ok()) {
    if (Date.now() - t0 > ms) return -1
    await new Promise((r) => setTimeout(r, 20))
  }
  return Date.now() - t0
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
      dayData: (d) => (failDay ? Promise.reject(new Error('EBUSY')) : hub.day(d)),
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
    await hub.close('quit')
    rmSync(dir, { recursive: true, force: true })
    useData.setState(state, true)
  })

  it('„Usuń”, gdy odczyt dnia przez 400 ms rzuca – model zmienia się w < 2 s', async () => {
    const date = logicalDayOf(hub.service!.folder.clock.now())
    const b = planBlock({ id: 'y1', categoryId: 'inne', startMin: 23 * 60, durationMin: 30, origin: 'user' })
    await patchDayBlock(date, null, b, {})
    mount(date)
    expect(await until(() => !!seen.model?.ctx.plan.some((x) => x.id === 'y1'))).toBeGreaterThanOrEqual(0)
    failDay = true
    setTimeout(() => (failDay = false), 400)
    expect(await removeDayBlock(date, seen.model!.data.dayFile, b, false, 'Y', 'no')).toBe(true)
    const ms = await until(() => !seen.model!.ctx.plan.some((x) => x.id === 'y1'), 2000)
    expect(ms).toBeGreaterThanOrEqual(0)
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
})
