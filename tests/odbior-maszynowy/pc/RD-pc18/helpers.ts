// Machine acceptance RD-pc18 – shared helpers (screens, the day's log, the app's clock).
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { DateTime } from 'luxon'

export const SHOTS = 'test-results/odbior-maszynowy/RD-pc18'

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`)
  await page.screenshot({ path })
  return path
}

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const tmpData = (tag: string) => mkdtempSync(join(tmpdir(), `rd-pc18-${tag}-`))

/** An instant of Polish wall time (e.g. '2026-12-17T15:00'). */
export const plAt = (iso: string) => DateTime.fromISO(iso, { zone: 'Europe/Warsaw' }).toMillis()

/** Every event of a day's log (every computer), without the undone ones. */
export function logOf(dataDir: string, day: string, withUndone = false): Array<Record<string, any> & { k: string; id?: string }> {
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
      .map((l) => JSON.parse(l) as Record<string, any> & { k: string; id?: string; target?: string })
  )
  if (withUndone) return all
  const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
  return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
}

/** The computer settled as the leader (as tests/e2e/self-run.spec.ts): only then it writes the automatic actions. */
export function leaderSettled(dataDir: string): boolean {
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
