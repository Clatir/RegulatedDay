// Machine acceptance RD-pc23: shared helpers (screens at deviceScaleFactor 1 – xvfb default).
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'

export const SHOTS = resolve('test-results/odbior-maszynowy/RD-pc23')

export async function shot(page: Page, name: string): Promise<string> {
  mkdirSync(SHOTS, { recursive: true })
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

type Json = Record<string, unknown>
export const readJson = (file: string): Json | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Json
  } catch {
    return null
  }
}
export const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
export const tmp = (name: string) => mkdtempSync(join(tmpdir(), `rd-pc23-${name}-`))
export const blocksOf = (dir: string, date: string) => dayFileFrom(readJson(join(dir, paths.day(date))) ?? {}, date).blocks
export const hm = (h: number, m = 0) => h * 60 + m

export type Logged = { id: string; k: string; block?: string; target?: string; reason?: string; rule?: string; at?: number; [k: string]: unknown }
export function logged(dataDir: string, day: string): Logged[] {
  const dir = join(dataDir, 'log', day.slice(0, 4), day)
  let names: string[] = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
  } catch {
    return []
  }
  return names.flatMap((n) =>
    readFileSync(join(dir, n), 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Logged)
  )
}
export const settle = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

/** Writes a day's log of computer „seed” with the events given (as the timer writes them). */
export function seedLog(dir: string, day: string, events: ReadonlyArray<Record<string, unknown>>): void {
  mkdirSync(join(dir, paths.logDir(day)), { recursive: true })
  const lines = events.map((e, n) => {
    const t = (e.at as number) ?? Date.now()
    return JSON.stringify({ id: `seed-${n}`, c: 'seed', n, t, l: t, v: 1, day, dom: 'timer', ...e })
  })
  writeFileSync(join(dir, paths.log(day, 'seed')), lines.join('\n') + '\n')
}
export const startEv = (block: string, at: number, o: { categoryId?: string; durationMin?: number; fixed?: boolean; bg?: boolean; variantId?: string | null } = {}) => ({
  k: 'block.start',
  block,
  at,
  bg: o.bg === true,
  planned: { categoryId: o.categoryId ?? 'inne', variantId: o.variantId ?? null, durationMin: o.durationMin ?? 30, tag: null, fixed: o.fixed === true },
  confirmUntil: null,
  how: 'click'
})
export const endEv = (block: string, at: number) => ({ k: 'block.end', block, at, done: true, rule: null })
export const pauseEv = (block: string, at: number) => ({ k: 'block.pause', block, at })
/** The viewport's middle-x and top-y (+8) of a tile, scrolled to the start of the view. */
export async function grip(page: Page, testId: string): Promise<{ x: number; y: number }> {
  const tile = page.getByTestId(testId)
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await tile.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + Math.min(8, box.height / 2) }
}
export async function drag(page: Page, from: { x: number; y: number }, dy: number, dx = 0): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx / 4, from.y + Math.sign(dy) * 30, { steps: 3 })
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 })
  await page.mouse.up()
}

/** The hover texts of the energy lanes at the minutes given (the axis' scale read off two tiles). */
export async function lanesAt(page: Page, minutes: number[], ref: { id: string; startMin: number }, ref2: { id: string; startMin: number }): Promise<string[]> {
  const a = (await page.getByTestId(`block-${ref.id}`).boundingBox())!
  const b = (await page.getByTestId(`block-${ref2.id}`).boundingBox())!
  const ppm = (b.y - a.y) / (ref2.startMin - ref.startMin)
  const track = (await page.getByTestId('energy-track').boundingBox())!
  const out: string[] = []
  for (const m of minutes) {
    await page.mouse.move(track.x + track.width / 2, a.y + (m - ref.startMin) * ppm)
    const hover = page.getByTestId('energy-hover')
    await hover.waitFor({ state: 'visible', timeout: 5000 })
    out.push((await hover.textContent()) ?? '')
  }
  await page.mouse.move(5, 5)
  return out
}
export const nowValues = async (page: Page) => Promise.all(['head', 'emotions', 'senses', 'body'].map(async (p) => (await page.getByTestId(`energy-now-${p}`).first().textContent()) ?? ''))
/** The head's number of a hover text („10:30 · głowa 71 · …”). */
export const headOf = (s: string) => Number(/głowa (\d+)/.exec(s)?.[1] ?? NaN)
export const poolOf = (s: string, word: string) => Number(new RegExp(`${word} (\\d+)`).exec(s)?.[1] ?? NaN)
