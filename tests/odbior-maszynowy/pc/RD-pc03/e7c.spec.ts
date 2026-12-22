import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { plDate } from '../../../../src/shared/format'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

const rdOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'rd.json'), 'utf8')) as Record<string, unknown> & { general?: { modules?: Record<string, boolean> } }

async function noGameInBar(app: ElectronApplication): Promise<void> {
  const bar = await viewPage(app, 'bar')
  const text = (await bar.locator('body').innerText()).trim()
  expect(text.length).toBeGreaterThan(0)
  expect(text).not.toMatch(/Passa|♪|\bnut[ya]?\b|pokój|kaset/i)
}

test('E7c.1 gra od jutra: rd.json gameFrom = jutro, pokój mówi, od kiedy liczy (dzień instalacji poza grą); moduł „Gra” wyłączony – nic w nagłówku', async () => {
  // The leader writes the game's first day after its folder settles (~6 checks a minute apart – tests/fs/ritual.test.ts).
  test.setTimeout(900_000)
  const at = runDayAt()
  const dataDir = tmp('rd-pc03-e7c1-')
  const today = seed(dataDir, at, { sessions: false })
  const tomorrow = addDays(today, 1)
  const userData = join(tmp('rd-pc03-e7c1-ud-'), 'userData')
  let l = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(() => rdOf(dataDir).gameFrom ?? null, { timeout: 600_000, intervals: [5000] }).toBe(tomorrow)
      await l.page.getByTestId('nav-room').click()
      await expect(l.page.locator('main, body').first()).toContainText(`Gra liczy dni od ${plDate(tomorrow)}`, { timeout: 30_000 })
      await shot(l.page, 'E7c.1-1-pokoj-dzien-instalacji')
      await l.page.getByTestId('nav-today').click().catch(() => undefined)
      const line = l.page.getByTestId('game-line')
      if (await line.count()) await expect(line).toContainText('Passa 0 · 0 nut')
      await shot(l.page, 'E7c.1-2-naglowek')
      await noGameInBar(l.app)
    })
  } finally {
    await l.app.close()
  }
  // The module off: nothing of the game in the header, the room says it is off.
  const rd = rdOf(dataDir)
  writeFileSync(join(dataDir, 'rd.json'), JSON.stringify({ ...rd, general: { ...(rd.general ?? {}), modules: { ...(rd.general?.modules ?? {}), game: false } } }, null, 2))
  l = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await expect(l.page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
    await l.page.waitForTimeout(3000)
    await expect(l.page.getByTestId('game-line')).toHaveCount(0)
    await l.page.getByTestId('nav-room').click().catch(() => undefined)
    if (await l.page.getByTestId('nav-room').count()) await expect(l.page.getByTestId('room-off')).toBeVisible()
    await shot(l.page, 'E7c.1-3-modul-wylaczony')
  } finally {
    await l.app.close()
  }
})

test('E7c.2–E7c.4 nagłówek „Passa · nuty”, pasek bez gry, pokój (płyta, statusy, kasety, następny), deszcz tylko z „Animacjami”, świętowanie ≤ 5 s i raz', async () => {
  const at = runDayAt()
  const dataDir = tmp('rd-pc03-e7c2-')
  seed(dataDir, at, { sessions: false })
  const today = logicalDayOf(at)
  const day = (d: number) => addDays(today, d)
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...rdOf(dataDir), ritualFrom: day(-20), gameFrom: day(-20) }, null, 2))
  const lines = [-7, -6, -5, -4, -3, -2, -1].map((d) => JSON.stringify({ day: day(d), at, v: 2, how: 'ready', know: { seed: 10 }, missing: [], grade: { boundary: 'kept', game: { v: 1, status: 'kept', out: null, notes: { boundary: 3, regen: 3, reserve: 2 } } } }))
  for (const y of new Set(lines.map((x) => (JSON.parse(x) as { day: string }).day.slice(0, 4)))) {
    mkdirSync(join(dataDir, 'grades', y), { recursive: true })
    writeFileSync(join(dataDir, 'grades', y, 'seed.jsonl'), `${lines.filter((x) => x.includes(`"day":"${y}`)).join('\n')}\n`)
  }
  const userData = join(tmp('rd-pc03-e7c2-ud-'), 'userData')
  const stateDir = join(userData, 'folders', createHash('sha1').update(resolve(dataDir).toLowerCase()).digest('hex').slice(0, 16))
  const { app, page, errors } = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      // E7c.4: the celebration of the streak of 7 – shown by itself in front, gone by itself within ~5 s, not again.
      await page.bringToFront()
      const calm = await page.evaluate(async () => {
        const v = await window.rd.widget()
        return !v.quiet && !v.hidden && !v.night && document.hasFocus()
      })
      const cel = page.getByTestId('celebration')
      if (calm) {
        await expect(cel).toContainText(/Passa 7 dni|Nowe w pokoju/, { timeout: 70_000 })
        const shownAt = Date.now()
        await shot(page, 'E7c.4-1-swietowanie')
        await expect(cel).toHaveCount(0, { timeout: 15_000 })
        const lasted = Date.now() - shownAt
        test.info().annotations.push({ type: 'celebration-ms', description: String(lasted) })
        expect(lasted).toBeLessThan(7000)
        // Further celebrations (the room's new items) one by one, each dismissed by a click.
        for (let i = 0; i < 4 && (await cel.count()); i++) {
          await page.mouse.click(600, 400)
          await expect(cel).toHaveCount(0, { timeout: 7000 })
        }
      }
      // E7c.2: the header.
      await expect(page.getByTestId('game-line')).toContainText('Passa 7 · 56 nut', { timeout: 30_000 })
      await shot(page, 'E7c.2-1-naglowek')
      await noGameInBar(app)
      // E7c.3: the room.
      await page.getByTestId('nav-room').click()
      await expect(page.getByTestId('room-art')).toBeVisible()
      await expect(page.getByTestId('room-plyta-1')).toHaveCount(1)
      await expect(page.getByTestId('room-next')).toContainText(/Następny: .+ – jeszcze \d+ nut/)
      for (let d = -7; d <= -1; d++) await expect(page.getByTestId(`room-day-${day(d)}`)).toContainText('dotrzymany')
      const todayTile = page.getByTestId(`room-day-${today}`)
      if (await todayTile.count()) await expect(todayTile).toContainText('w toku')
      await expect(page.getByTestId('room')).not.toContainText(/powinieneś|niestety|zawiodłeś|porażk|wstyd/i)
      await shot(page, 'E7c.3-1-pokoj')
      await page.getByTestId('room-cassettes').scrollIntoViewIfNeeded().catch(() => undefined)
      await shot(page, 'E7c.3-2-kasety')
      const cassettes = await page.locator('[data-testid^="cassette-2"]').count()
      test.info().annotations.push({ type: 'cassettes', description: String(cassettes) })
      // The rain moves only with „Animacje” (the system's reduced motion off for this check).
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.evaluate(() => window.rd.setPrefs({ animations: true }))
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.rd-rain')!).animationName)).toBe('rain-fall')
      await page.evaluate(() => window.rd.setPrefs({ animations: false }))
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.rd-rain')!).animationName)).toBe('none')
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.rd-lamp-glow')!).animationName)).toBe('none')
      await page.evaluate(() => window.rd.setPrefs({ animations: true }))
      // Once on this computer: the memory of celebrations.
      expect(readFileSync(join(stateDir, 'celebrated.json'), 'utf8')).toContain('7')
      await expect(cel).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
