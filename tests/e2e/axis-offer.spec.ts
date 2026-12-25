/**
 * „+ Blok 9:15” na osi „Dziś” – komputer (D953 b, D963, D496). Jutro: pobudka 6:00, „X” 9:00–10:00, reszta wolna. Goły klik osi nadal nic
 * nie robi (ani przycisku, ani szkicu); klik kolumny godzin pokazuje „+ Blok HH:MM” – na wolnej godzinie szkic o tej godzinie, na zajętej
 * (9:15 w „X”) nowy blok od 9:15 obok „X” (w jego grupie, z odstępem 15 min – plik dnia: `alongside`, `besideOf`, `besideMin`).
 * Menu bloku: „Dodaj blok równolegle” pod „Start”, „Usuń” na końcu (D953 a, D967).
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { addDays } from '../../src/shared/time/zone'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

type Raw = { id: string; startMin: number; durationMin: number; alongside?: string | null; besideOf?: string; besideMin?: number }
const rawBlocks = (dir: string, date: string): Raw[] => {
  try {
    return (JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as { blocks?: Raw[] }).blocks ?? []
  } catch {
    return []
  }
}

/** The y of logical minute `min` on the axis (its scale: the minute at the top, pixels a minute). */
async function yOf(page: Page, min: number): Promise<number> {
  const axis = page.getByTestId('timeline-axis')
  const box = (await axis.boundingBox())!
  const lo = Number(await axis.getAttribute('data-lo'))
  const ppm = Number(await axis.getAttribute('data-ppm'))
  return box.y + (min - lo) * ppm
}

/**
 * Minute `min` of the axis scrolled to the middle of the window: in the morning the bar's „Plan poranny czeka” makes the top taller
 * and 13:00 falls below a 900 px window (a click there hits nothing).
 */
async function showMin(page: Page, min: number): Promise<void> {
  const y = await yOf(page, min)
  await page.getByTestId('timeline-axis').evaluate((el, dy) => {
    let p: HTMLElement | null = el.parentElement
    while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement
    p?.scrollBy(0, dy)
  }, y - (page.viewportSize()?.height ?? 900) / 2)
}

/** Two frames drawn – the event of a scroll made before has been sent (it comes with a frame, on a slow machine after the click that follows). */
const frames = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))

/** A click of the column of hours at minute `min` – the offer „+ Blok” shows and stays (a scroll the click causes hides it: tried again). */
async function offerAt(page: Page, min: number, label: string): Promise<void> {
  const hours = page.getByTestId('timeline-hours')
  const offer = page.getByTestId('axis-offer')
  await expect(async () => {
    await showMin(page, min)
    await frames(page)
    const box = (await hours.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, (await yOf(page, min)) + 2)
    await expect(offer).toHaveText(label, { timeout: 1000 })
    await frames(page)
    expect(await offer.count()).toBe(1)
  }).toPass({ timeout: 20_000 })
}

test('oś „Dziś” na komputerze: goły klik osi – nic (D496); kolumna godzin – „+ Blok HH:MM”: wolna godzina – szkic, zajęta – blok obok od klikniętej godziny (D963)', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-axis-offer-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  writeFileSync(
    join(dataDir, paths.day(tomorrow)),
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [{ id: 'x', categoryId: 'inne', startMin: 540, durationMin: 60, fixed: false, origin: 'user', name: 'X' }] })
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-x')).toBeVisible({ timeout: 15_000 })
      const offer = page.getByTestId('axis-offer')
      const draft = page.getByTestId('draft-tile')

      // D496: a bare click of an empty place of the axis – no button, no draft.
      await showMin(page, 13 * 60)
      const axis = (await page.getByTestId('timeline-axis').boundingBox())!
      await page.mouse.click(axis.x + axis.width / 2, await yOf(page, 13 * 60))
      await expect(offer).toHaveCount(0)
      await expect(draft).toHaveCount(0)

      // The column of hours at a free hour (13:00): „+ Blok 13:00” → the draft at 13:00 (nothing written yet).
      await offerAt(page, 13 * 60, '+ Blok 13:00')
      await expect(draft).toHaveCount(0)
      await offer.click()
      await expect(draft).toHaveAttribute('data-start', String(13 * 60))
      expect(rawBlocks(dataDir, tomorrow).map((b) => b.id)).toEqual(['x'])
      await page.keyboard.press('Escape')
      await expect(draft).toHaveCount(0)

      // The column of hours at 9:15, inside „X” 9:00–10:00: the new block from 9:15 beside „X” – saved by „Zamknij” (D461).
      await offerAt(page, 9 * 60 + 15, '+ Blok 09:15')
      await offer.click()
      await expect(draft).toHaveAttribute('data-start', String(9 * 60 + 15))
      await page.getByTestId('block-editor-close').click()
      await expect.poll(() => rawBlocks(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(2)
      const made = rawBlocks(dataDir, tomorrow).find((b) => b.id !== 'x')!
      expect([made.startMin, made.durationMin, made.alongside, made.besideOf, made.besideMin]).toEqual([555, 60, 'x', 'x', 15])
      // On the axis beside „X” (a lane of two), from 9:15.
      const tile = page.getByTestId(`block-${made.id}`)
      await expect(tile).toHaveAttribute('data-lane', /\/2$/)
      await expect(page.getByTestId('block-x')).toHaveAttribute('data-lane', /\/2$/)
      const xBox = (await page.getByTestId('block-x').boundingBox())!
      const madeBox = (await tile.boundingBox())!
      expect(madeBox.y - xBox.y).toBeGreaterThan(10)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('menu bloku (D953 a, D967): „Dodaj blok równolegle” daje szkic w grupie bloku od jego startu; „Usuń” – ostatnia pozycja, po kresce', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-axis-parallel-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  writeFileSync(
    join(dataDir, paths.day(tomorrow)),
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [{ id: 'x', categoryId: 'inne', startMin: 540, durationMin: 60, fixed: false, origin: 'user', name: 'X' }] })
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const x = page.getByTestId('block-x')
      await expect(x).toBeVisible({ timeout: 15_000 })
      await x.click({ button: 'right', position: { x: 10, y: 20 } })
      const menu = page.getByTestId('block-menu')
      await expect(menu).toBeVisible()
      const items = menu.locator(':scope > [role="menuitem"], :scope > [role="separator"], :scope > div > [role="menuitem"], :scope > div > [role="separator"]')
      const last = await items.evaluateAll((els) => els.slice(-2).map((e) => (e.getAttribute('role') === 'separator' ? '—' : e.querySelector('span.flex-1')?.textContent)))
      expect(last).toEqual(['—', 'Usuń'])
      await expect(page.getByTestId('block-menu-cancel-note')).toBeVisible()
      await page.getByTestId('block-menu-parallel').click()
      await expect(page.getByTestId('draft-tile')).toHaveAttribute('data-start', '540')
      await page.getByTestId('block-editor-close').click()
      await expect.poll(() => rawBlocks(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(2)
      const made = rawBlocks(dataDir, tomorrow).find((b) => b.id !== 'x')!
      expect([made.startMin, made.alongside, made.besideOf ?? null]).toEqual([540, 'x', null])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
