// Machine acceptance RD-pc19 – shared helpers (screens, the day's file and log, the axis).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'

export const SHOTS = 'test-results/odbior-maszynowy/RD-pc19'

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type Raw = { id: string; name?: string; startMin: number; durationMin: number; alongside?: string | null; besideOf?: string; besideMin?: number }
export function rawBlocks(dir: string, date: string): Raw[] {
  try {
    return (JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as { blocks?: Raw[] }).blocks ?? []
  } catch {
    return []
  }
}

/** Every event of a day's log (every computer), without the undone ones. */
export function logOf(dataDir: string, day: string): Array<Record<string, any> & { k: string }> {
  const dir = join(dataDir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  const all = names.flatMap((n) =>
    readFileSync(join(dir, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Record<string, any> & { k: string })
  )
  const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
  return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
}

/** Raw log lines (with undo events). */
export function rawLog(dataDir: string, day: string): Array<Record<string, any> & { k: string }> {
  const dir = join(dataDir, 'log', day.slice(0, 4), day)
  try {
    return readdirSync(dir)
      .filter((n) => n.endsWith('.jsonl'))
      .flatMap((n) => readFileSync(join(dir, n), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)))
  } catch {
    return []
  }
}

export function setRitualFrom(dataDir: string, day: string): void {
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: day }, null, 2))
}

/** The y of logical minute `min` on the axis. */
export async function yOf(page: Page, min: number): Promise<number> {
  const axis = page.getByTestId('timeline-axis')
  const box = (await axis.boundingBox())!
  const lo = Number(await axis.getAttribute('data-lo'))
  const ppm = Number(await axis.getAttribute('data-ppm'))
  return box.y + (min - lo) * ppm
}

export async function ppmOf(page: Page): Promise<number> {
  return Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
}

/** Minute `min` of the axis scrolled to the middle of the window. */
export async function showMin(page: Page, min: number): Promise<void> {
  const y = await yOf(page, min)
  await page.getByTestId('timeline-axis').evaluate((el, dy) => {
    let p: HTMLElement | null = el.parentElement
    while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement
    p?.scrollBy(0, dy)
  }, y - (page.viewportSize()?.height ?? 900) / 2)
}
