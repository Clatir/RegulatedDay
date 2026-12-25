/**
 * The window over the real data folder for the tests of the morning plan (D1108): the hub of the main process with the checks of its API (`dataApi`) as
 * `window.rd`, a folder with the heavier morning (`seedMorning` – the events the app writes), the clock at the morning's hour (`Date` alone is faked: the
 * pauses and the disk stay real).
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { addDays } from '@shared/time/zone'
import { CompactContext } from '@renderer/components/compact'
import { MorningPlan } from '@renderer/features/today/MorningPlan'
import type { Names } from '@renderer/features/plan/blockView'
import { daysHeld } from '@renderer/features/ritual/useUnclosedDays'
import { reloadData, useData } from '@renderer/store/data'
import { clearDayReads, useDay, type DayModel } from '@renderer/store/day'
import { NO_MEMORY, useUi } from '@renderer/store/ui'
import { caseJson, dayJson, logged, seedMorning, type MorningSeed } from '../e2e/morningSeed'

/** The real hub – loaded by its path (its types belong to the node project, not this one's). */
interface Hub {
  open(dir: string): Promise<boolean>
  close(why: string): Promise<void>
  service: { tick(): Promise<void>; folder: { log: { journalPath: string }; check(): Promise<unknown>; userEvents(d: ReadonlyArray<Record<string, unknown>>): Promise<string[]> } } | null
}
const HUB = '../../src/main/data/hub'
const API = '../../src/main/data/dataApi'
const { DataHub } = (await import(/* @vite-ignore */ HUB)) as { DataHub: new (o: Record<string, unknown>) => Hub }
const { dataApi } = (await import(/* @vite-ignore */ API)) as { dataApi: (d: Record<string, unknown>) => Partial<RdApi> }

export interface Morning extends MorningSeed {
  dir: string
  hub: Hub
  rd: Partial<RdApi>
  /** The day's model as the window has it now. */
  model: DayModel | null
  events: (date: string, ...of: string[]) => Array<Record<string, unknown> & { k: string; id: string }>
  day: (date: string) => Record<string, unknown>
  sprawa: (id: string) => Record<string, unknown>
  close: () => Promise<void>
}

let root: Root | null = null
let host: HTMLElement | null = null

/**
 * The folder opened and the card of today drawn over it; `compact` – the phone's; `prepare` – more files before it opens, `wrap` – the API changed before the first
 * read; `fill` – another folder than the heavier morning's (a week lived, D1129).
 */
export async function openMorning(o: Parameters<typeof seedMorning>[1] & { compact?: boolean; extra?: () => ReactNode; prepare?: (dir: string, seed: MorningSeed) => void; wrap?: (rd: Partial<RdApi>) => void; fill?: (dir: string) => Promise<Pick<MorningSeed, 'today' | 'at'>> } = {}): Promise<Morning> {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
  Element.prototype.scrollIntoView ??= () => undefined
  const { compact = false, extra, prepare, wrap, fill, ...seedOf } = o
  const top = mkdtempSync(join(tmpdir(), 'rd-poranek-'))
  const dir = join(top, 'data')
  mkdirSync(dir, { recursive: true })
  const filled = await fill?.(dir)
  const seed: MorningSeed = filled ? { yesterday: addDays(filled.today, -1), before: addDays(filled.today, -2), ...filled } : seedMorning(dir, seedOf)
  prepare?.(dir, seed)
  vi.useFakeTimers({ toFake: ['Date'], now: seed.at })
  clearDayReads()
  const before = useData.getState()
  let onChange: () => void = () => undefined
  const hub = new DataHub({
    userData: join(top, 'appdata'),
    computer: () => 'pca',
    computerName: 'PC A',
    appVersion: '1.72.0',
    runId: `run-${top}`,
    holidays: marketDay,
    idleSeconds: () => 0,
    log: () => undefined,
    writeGuardPlan: false,
    ritualScreens: true,
    extraBackupDir: () => null,
    previousVersion: () => null,
    onChange: () => onChange()
  })
  if (!(await hub.open(dir))) throw new Error('folder testu nie otworzył się')
  const rd = dataApi({ hub: () => hub, log: () => undefined })
  wrap?.(rd)
  ;(window as unknown as { rd: unknown }).rd = new Proxy(rd as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (async () => null), set: (t, k: string, v) => ((t[k] = v), true) })
  onChange = () => void reloadData(true)
  useUi.setState({ page: 'today', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY, focus: null, morning: null, checkinAnswers: null, checkinSkipped: null, unclosedSkipped: null })
  await reloadData()
  const morning: Morning = {
    ...seed,
    dir,
    hub,
    rd,
    model: null,
    events: (date, ...of) => logged(dir, date, hub.service?.folder.log.journalPath).filter((e) => !of.length || of.includes(e.k)),
    day: (date) => dayJson(dir, date),
    sprawa: (id) => caseJson(dir, id),
    close: async () => {
      // The last click of the test ends in its own folder: one cut in the middle goes on writing in the next test's (a slow machine, T6902).
      const late = await until(() => !daysHeld(), 'koniec ostatniego kliknięcia').catch((e: unknown) => e as Error)
      root?.unmount()
      host?.remove()
      root = host = null
      onChange = () => undefined
      await hub.close('quit')
      vi.useRealTimers()
      useData.setState(before, true)
      clearDayReads()
      rmSync(top, { recursive: true, force: true })
      if (late) throw late
    }
  }
  const Card = () => {
    const model = useDay(seed.today)
    morning.model = model
    const data = useData()
    const names: Names = { rd: data.rd, settings: model?.state.settings ?? DEFAULT_SETTINGS, routines: data.routines, requests: data.requests }
    return createElement(CompactContext.Provider, { value: compact }, model ? createElement(MorningPlan, { model, names }) : null, extra?.())
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  root.render(createElement(Card))
  return morning
}

export const q = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** Waits for a condition – the folder reads and writes real files (at most 25 s of the real clock – a busy machine). */
export async function until(ok: () => boolean, what = 'warunek'): Promise<void> {
  const t0 = performance.now()
  while (!ok()) {
    if (performance.now() - t0 > 25_000) throw new Error(`nie doczekano: ${what} (dymki: ${toasts().join(' | ') || '–'}; wiersze: ${rows().join(', ') || '–'}; stan: ${q('morning-state')?.textContent ?? '–'})`)
    await new Promise((r) => setTimeout(r, 5))
  }
}
/** Clicks as a person does: a button off while the card saves or reads the day again is waited for, never clicked in vain. */
export const click = async (id: string): Promise<void> => {
  await until(() => q(id) != null && !(q(id) as HTMLButtonElement).disabled, id)
  q(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
  await new Promise((r) => setTimeout(r, 0))
}
export const toasts = (): string[] => useUi.getState().toasts.map((t) => t.text)
/**
 * „Cofnij” of the last toast that has one, run as a click runs it. Ends when the card is let go: until the day is read again it shows the list as it was clicked
 * (`shownList`), with „Zatwierdź” off – rows read then would be the old ones.
 */
export const undoLast = async (): Promise<unknown> => {
  const t = useUi.getState().toasts.filter((x) => x.action?.label === 'Cofnij').at(-1)!
  const out = await t.action!.run()
  await until(() => !(q('morning-approve') as HTMLButtonElement | null)?.disabled, 'karta wolna po „Cofnij”')
  return out
}
/** The rows of the list with their chosen answers („session:ny=yes”). */
export const rows = (): string[] => [...document.querySelectorAll<HTMLElement>('[data-morning-row]')].map((r) => `${r.dataset.morningRow}=${r.dataset.answer}`)
