// Machine acceptance RD-pc17 – shared helpers (screens, the day's log, rd.json).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'

export const SHOTS = 'test-results/odbior-maszynowy/RD-pc17'

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Every event of a day's log (every computer), without the undone ones. */
export function logOf(dataDir: string, day: string): Array<Record<string, unknown> & { k: string; id?: string; block?: string; target?: string }> {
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
      .map((l) => JSON.parse(l) as Record<string, unknown> & { k: string; id?: string; target?: string })
  )
  const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
  return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
}

export function setRitualFrom(dataDir: string, day: string): void {
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: day }, null, 2))
}

export function readJson(path: string): any {
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** The computer settled as the leader (as tests/e2e/self-run.spec.ts): only then it writes the leader's tasks (the 04:00 carry, starts by itself). */
export async function leaderSettled(dataDir: string): Promise<void> {
  const { expect } = await import('@playwright/test')
  const settled = () => {
    try {
      const dir = join(dataDir, '.presence')
      return readdirSync(dir).some((name) => {
        const p = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { computer?: unknown; seenLeader?: unknown; settled?: unknown }
        return p.settled === true && typeof p.computer === 'string' && p.seenLeader === p.computer
      })
    } catch {
      return false
    }
  }
  await expect.poll(settled, { message: 'komputer nie ustalił się jako prowadzący', timeout: 11 * 60_000, intervals: [5_000] }).toBe(true)
}
