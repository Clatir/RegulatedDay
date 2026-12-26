/**
 * D1117: blok przeciągnięty z Shiftem bierze ze sobą resztę dnia – w trakcie kafle reszty na nowych miejscach i „Z resztą dnia +30 min · 5 bloków”; zwykłe
 * przeciągnięcie ma w dymku „Resztę też o +30 min”. Te same bloki co „Przesuń resztę dnia o…” (N17, D736), jedno „Cofnij” (i jedno Ctrl+Z) cofa całość.
 * Oś „Dziś” (tu jutro, żeby nic nie zależało od godziny testu) i „Tydzień”; trzeci test – dzień bieżący o 11:05 (zegar aplikacji, ZT1): blok przesunięty
 * przed „teraz” zatrzymuje resztę na „teraz”, a podpowiedź i przycisk mówią, o ile bloki naprawdę idą.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { launch, withMainLog } from './app'
import { seedAwake } from './seedAwake'

const SHOTS = process.env.RD_SHOTS
/** The window in both themes (only with RD_SHOTS) – also while a block is held. */
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => window.rd.setPrefs({ theme: t }), theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await page.screenshot({ path: join(SHOTS, `${name}-${theme}.png`), animations: 'disabled' })
  }
}

const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
const blocksOf = (dir: string, date: string) => dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')) as Record<string, unknown>, date).blocks
const mondayOf = (date: string): string => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))

const block = (id: string, startMin: number, durationMin: number, fixed = false) => ({ id, categoryId: 'inne', startMin, durationMin, fixed, name: id.toUpperCase() })
/** The evening of N17's examples (after the sessions of a weekday), F fixed. */
const evening = (date: string) => ({ schema: 1, date, wakeMin: 12 * 60, blocks: [block('a', 1080, 60), block('b', 1140, 75), block('f', 1230, 60, true), block('c', 1290, 30), block('d', 1380, 30)] })
const BEFORE = { a: 1080, b: 1140, f: 1230, c: 1290, d: 1380 }
const AFTER = { a: 1110, b: 1170, f: 1260, c: 1320, d: 1410 }

/** `l` held by its body and moved down by `minutes` (`ppm` pixels a minute); `hold` runs before it is let go. */
async function drag(page: Page, l: Locator, px: number, hold?: () => Promise<void>): Promise<void> {
  const r = (await l.boundingBox())!
  const [x, y] = [r.x + Math.min(30, r.width / 4), r.y + 10]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + px / 2, { steps: 4 })
  await page.mouse.move(x, y + px, { steps: 4 })
  await hold?.()
  await page.mouse.up()
}

/** A and D drawn again at the hours the file has, A in view – „Cofnij” over the axis scrolls it. */
async function drawnBack(tile: (id: string) => Locator): Promise<void> {
  for (const [id, at] of [['a', '18:00'], ['d', '23:00']] as const) await expect.poll(async () => `${await tile(id).getAttribute('title')} ${await tile(id).innerText()}`).toContain(at)
  await tile('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
}

test('oś dnia (D1117): Shift w trakcie przeciągania pokazuje resztę dnia na nowych miejscach i ją przesuwa; bez Shift – „Resztę też o +30 min” w dymku; jedno „Cofnij”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-drag-rest-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), evening(tomorrow))
  const before = blocksOf(dataDir, tomorrow)
  const starts = () => Object.fromEntries(blocksOf(dataDir, tomorrow).map((b) => [b.id, b.startMin]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      await expect(tile('a')).toBeVisible({ timeout: 30_000 })
      await tile('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      const line = page.getByTestId('group-line-today')

      // Shift held on the way: the rest shown where it will stand; Shift let go – the block alone; held again and dropped – all of them.
      await drag(page, tile('a'), 30 * ppm, async () => {
        await expect(page.getByTestId('rest-hint')).toHaveCount(0)
        await expect(tile('b')).not.toHaveAttribute('data-rest-moved', 'true')
        await page.keyboard.down('Shift')
        await expect(page.getByTestId('rest-hint')).toHaveText('Z resztą dnia +30 min · 5 bloków')
        for (const id of ['b', 'f', 'c', 'd']) await expect(tile(id)).toHaveAttribute('data-rest-moved', 'true')
        await shot(page, 'reszta-dnia-os-shift')
        await page.keyboard.up('Shift')
        await expect(page.getByTestId('rest-hint')).toHaveCount(0)
        await page.keyboard.down('Shift')
        await expect(page.getByTestId('rest-hint')).toBeVisible()
      })
      await page.keyboard.up('Shift')
      await expect.poll(starts, { timeout: 15_000 }).toEqual(AFTER)
      await expect(line).toContainText('Przesunięto 5 bloków')
      // The drag selected nothing (Shift+click selects, D527) and opened nothing.
      await expect(page.locator('[data-testid^="block-"][data-marked="true"]')).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)
      expect(blocksOf(dataDir, tomorrow)).toEqual(before)

      // A plain drag: B lies under A – „Rozsuń”, „Resztę też…” and „Cofnij”; the rest goes on a click.
      await drawnBack(tile)
      await drag(page, tile('a'), 30 * ppm)
      await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...BEFORE, a: 1110 })
      const also = page.getByRole('button', { name: 'Resztę też o +30 min', exact: true })
      await expect(also).toHaveCount(1)
      // The line is over the axis scrolled to the evening – in view all the same, under the head of the view.
      await expect(also).toBeInViewport({ ratio: 1 })
      await shot(page, 'reszta-dnia-os-dymek')
      await also.click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(AFTER)
      await expect(also).toHaveCount(0)
      await expect(line).toContainText('Przesunięto 5 bloków')
      // One step of Ctrl+Z takes back the drag and the rest.
      await page.keyboard.press('Control+z')
      await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)
      expect(blocksOf(dataDir, tomorrow)).toEqual(before)

      // The last block of the day has nothing beside it – the message as it always was.
      await drawnBack(tile)
      await drag(page, tile('d'), -30 * ppm)
      await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...BEFORE, d: 1350 })
      await expect(page.getByTestId('toast-action').or(page.getByTestId('group-line-today-undo'))).toBeVisible()
      await expect(page.getByRole('button', { name: /^Resztę też/ })).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Tydzień” (D1117): Shift – reszta dnia na nowych miejscach, puszczenie przesuwa ją; bez Shift – „Resztę też o +30 min”; „Cofnij” przywraca plik dnia', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-drag-rest-week-'))
  const { today } = seedAwake(dataDir, [])
  const tue = addDays(mondayOf(today), 8)
  write(dataDir, paths.day(tue), evening(tue))
  const before = blocksOf(dataDir, tue)
  const starts = () => Object.fromEntries(blocksOf(dataDir, tue).map((b) => [b.id, b.startMin]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const box = (id: string) => page.getByTestId(`week-block-${tue}-${id}`)
      await expect(box('a')).toBeVisible({ timeout: 30_000 })
      await box('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      // The scale of the columns read from the hours of the tiles: A at 18:00, D at 23:00.
      const ppm = ((await box('d').boundingBox())!.y - (await box('a').boundingBox())!.y) / 300
      await drag(page, box('a'), 30 * ppm, async () => {
        await page.keyboard.down('Shift')
        await expect(page.getByTestId('week-group-drop')).toHaveCount(4)
        await shot(page, 'reszta-dnia-tydzien-shift')
      })
      await page.keyboard.up('Shift')
      await expect.poll(starts, { timeout: 15_000 }).toEqual(AFTER)
      await expect(page.getByTestId('group-line-week')).toContainText('Przesunięto 5 bloków')
      await page.getByTestId('group-line-week-undo').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)
      expect(blocksOf(dataDir, tue)).toEqual(before)

      await drawnBack(box)
      await drag(page, box('a'), 30 * ppm)
      await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...BEFORE, a: 1110 })
      const also = page.getByRole('button', { name: 'Resztę też o +30 min', exact: true })
      await expect(also).toHaveCount(1)
      await expect(also).toBeInViewport({ ratio: 1 })
      await shot(page, 'reszta-dnia-tydzien-linia')
      await also.click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(AFTER)
      await expect(also).toHaveCount(0)
      await page.getByTestId('group-line-week-undo').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(BEFORE)
      expect(blocksOf(dataDir, tue)).toEqual(before)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('dziś o 11:05 (D1117): blok przeciągnięty przed „teraz” – podpowiedź i „Resztę też” mówią minuty, o które bloki idą, nie te wskaźnika; w „Tygodniu” podpowiedź cała nad blokiem 30 min', async () => {
  const now = runDayAt(11 * 60 + 5)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-drag-rest-now-'))
  const { today } = seedAwake(dataDir, [block('a', 780, 30), block('b', 810, 60), block('c', 870, 30)], { at: now })
  const starts = () => Object.fromEntries(blocksOf(dataDir, today).map((b) => [b.id, b.startMin]))
  const day = { a: 780, b: 810, c: 870 }
  // The app's clock flows on from 11:05: two hours and fifteen minutes up to 13:00 less the minutes of the test.
  const REAL = '−(10[5-9]|11[0-5]) min'
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      const hint = page.getByTestId('rest-hint')
      await expect(tile('a')).toBeVisible({ timeout: 30_000 })
      await tile('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      await drag(page, tile('a'), -150 * ppm, async () => {
        await page.keyboard.down('Shift')
        await expect(hint).toHaveText(new RegExp(`^Z resztą dnia ${REAL} · 3 bloki$`))
        await shot(page, 'reszta-dnia-teraz-os')
        // Let go without a drop: the plain drag says the same of the rest.
        await page.keyboard.up('Shift')
      })
      await expect.poll(starts, { timeout: 15_000 }).toEqual({ ...day, a: 630 })
      const also = page.getByRole('button', { name: /^Resztę też o/ })
      await expect(also).toHaveText(new RegExp(`^Resztę też o ${REAL}$`))
      const said = Number(/−(\d+)/.exec((await also.textContent())!)![1])
      await also.click()
      await expect.poll(starts, { timeout: 15_000 }).not.toMatchObject({ b: 810 })
      const after = starts()
      expect([after.a, after.c! - after.b!]).toEqual([630, 60])
      expect(Math.abs(810 - after.b! - said)).toBeLessThanOrEqual(1)
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(starts, { timeout: 15_000 }).toEqual(day)

      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const box = (id: string) => page.getByTestId(`week-block-${today}-${id}`)
      await expect(box('c')).toBeVisible({ timeout: 30_000 })
      await box('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const scale = ((await box('c').boundingBox())!.y - (await box('a').boundingBox())!.y) / 90
      await drag(page, box('a'), -150 * scale, async () => {
        await page.keyboard.down('Shift')
        await expect(hint).toHaveText(new RegExp(`^Z resztą dnia ${REAL} · 3 bloki$`))
        const band = page.getByTestId('week-drop')
        // The words stand over the band whole – the band of half an hour holds only its hours.
        // Right over it, once the band is at its new place: with less motion (`launch`) every move of a box is a transition of 1 ms, so in the frame that brings
        // the words the band still stands where it was before Shift (T6904).
        await expect
          .poll(async () => {
            const [h, b] = [(await hint.boundingBox())!, (await band.boundingBox())!]
            return Math.abs(h.y + h.height - b.y)
          })
          .toBeLessThanOrEqual(1)
        expect(await hint.evaluate((e) => [e.scrollHeight <= e.clientHeight, e.scrollWidth <= e.clientWidth])).toEqual([true, true])
        await expect(band).toHaveText(/^11:\d\d–11:\d\d$/)
        await expect(hint).toBeInViewport({ ratio: 1 })
        await shot(page, 'reszta-dnia-teraz-tydzien')
        await page.keyboard.press('Escape')
      })
      await page.keyboard.up('Shift')
      expect(starts()).toEqual(day)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
