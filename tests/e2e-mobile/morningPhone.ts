// The phone signed in on a folder with a morning laid by `seedMorning` (the events the app writes) – D1108, D1109, D1111.
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { addDays } from '../../src/shared/time/zone'
import { seedMorning, type MorningSeed } from '../e2e/morningSeed'
import { pinClock } from './clock'
import { closePhones } from './przegladPhone'
import { seedDrive, startPhoneServer, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS ?? ''
const servers: PhoneServer[] = []

export async function closeMorningPhones(): Promise<void> {
  for (const s of servers.splice(0)) await s.close()
  await closePhones()
}

/**
 * The phone signed in on a folder with the heavier morning (`seedMorning`), its clock at the morning's hour; `prepare` – more files before it opens; `fill` –
 * another folder than that morning's (a week lived, D1129).
 */
export async function openMorning(page: Page, viewport: { width: number; height: number }, o: Parameters<typeof seedMorning>[1] & { prepare?: (dir: string, seed: MorningSeed) => void; fill?: (dir: string) => Promise<Pick<MorningSeed, 'today' | 'at'>> } = {}): Promise<{ srv: PhoneServer; seed: MorningSeed }> {
  const { prepare, fill, ...seedOf } = o
  const dir = mkdtempSync(join(tmpdir(), 'rd-e2e-tel-poranek-'))
  const filled = await fill?.(dir)
  const seed: MorningSeed = filled ? { yesterday: addDays(filled.today, -1), before: addDays(filled.today, -2), ...filled } : seedMorning(dir, seedOf)
  prepare?.(dir, seed)
  const srv = await startPhoneServer()
  servers.push(srv)
  // A folder a computer keeps (its presence beside it), then the files of the morning over it.
  seedDrive(srv.drive, FOLDER, { today: [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.71.0' }, seed.at)
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) if (f.isFile()) srv.drive.put(`${FOLDER}/${join(f.parentPath, f.name).slice(dir.length + 1)}`, readFileSync(join(f.parentPath, f.name), 'utf8'))
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.71.0', clientId: CLIENT })
  await page.addInitScript(() => localStorage.setItem('rd.phone.density', 'dense'))
  await page.setViewportSize(viewport)
  if (page.context().browser()?.browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 47, bottom: 34, left: 0, right: 0 } } as never)
  }
  await pinClock(page, seed.at)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-today')).toBeVisible()
  if (o.days !== false) await expect(page.getByTestId(`unclosed-${seed.yesterday}`)).toBeVisible({ timeout: 30_000 })
  return { srv, seed }
}

type Line = Record<string, unknown> & { k: string; id: string; target?: string }
/** The events of a day in the logs on OneDrive, the undone left out. */
export function logged(srv: PhoneServer, date: string): Line[] {
  const all = srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`log/${date.slice(0, 4)}/${date}/`) && f.endsWith('.jsonl'))
    .flatMap((f) => srv.drive.read(`${FOLDER}/${f}`)!.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as Line))
  const undone = new Set(all.filter((e) => e.k === 'undo').map((e) => e.target))
  return all.filter((e) => e.k !== 'undo' && !undone.has(e.id))
}
export const kinds = (srv: PhoneServer, date: string, ...of: string[]) => logged(srv, date).map((e) => e.k).filter((k) => of.includes(k))

/** A picture for the review of the look (`RD_SHOTS` – its folder); without it – none. */
export const shot = async (page: Page, name: string) => {
  if (!SHOTS) return
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}

/** The reach of a finger on a button: its box and the `::after` that widens it (D898). */
export const reach = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const own = el.getBoundingClientRect().height
    const after = getComputedStyle(el, '::after')
    return after.content === 'none' ? own : Math.max(own, own - (parseFloat(after.top) || 0) - (parseFloat(after.bottom) || 0))
  })
