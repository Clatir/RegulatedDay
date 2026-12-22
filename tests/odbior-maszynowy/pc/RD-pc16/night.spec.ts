/**
 * RD-pc16 – 1.69.2-NB.1 („+ Blok” / Ctrl+N / Ctrl K „Nowy blok” at night with no room until 04:00) and 1.69.2-NB.2 („Tydzień”, „3 dni”,
 * Kalendarz, „Zaplanuj…” at night and in the evening). The app's clock pinned (RD_TEST_NOW).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { newTask } from '../../../../src/shared/model/requests'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, shot, tmp } from './helpers'

// The night taken until 04:00: A 23:00–03:00 and B 03:00–04:00 (fixed – they stay where planned).
const nightPlan = [
  { id: 'na', categoryId: 'inne', startMin: hm(23), durationMin: 240, fixed: true, origin: 'user', name: 'Nocna A' },
  { id: 'nb', categoryId: 'inne', startMin: hm(27), durationMin: 60, fixed: true, origin: 'user', name: 'Nocna B' }
]
const putTask = (dir: string, id: string, title: string, estimateMin: number, today: string) => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${id}.json`), JSON.stringify(newTask(id, Date.now(), today, { title, list: 'today', estimateMin })!))
}
const toMin = (v: string) => {
  const [h, m] = v.replace(/\s*\+1$/, '').split(':').map(Number)
  return h! * 60 + m!
}
/** The logical minute of a clock reading at night (00:00–03:59 → +24 h). */
const nightMin = (v: string) => (toMin(v) < hm(4) ? toMin(v) + 1440 : toMin(v))
/** A clock reading without the „+1” of the night after. */
const bare = (v: string) => v.replace(/\s*\+1$/, '')

async function draftStart(page: Page, how: 'button' | 'ctrlN' | 'palette'): Promise<{ start: string; duration: string }> {
  await page.getByTestId('day-title').click()
  if (how === 'button') await page.getByTestId('day-add').click()
  else if (how === 'ctrlN') await page.keyboard.press('Control+n')
  else {
    await page.keyboard.press('Control+k')
    await page.getByTestId('search-input').fill('Nowy blok')
    await expect(page.getByTestId('search-hit').first()).toContainText('Nowy blok')
    await page.keyboard.press('Enter')
  }
  await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('draft-tile')).toBeVisible()
  return { start: bare(await page.getByTestId('block-start').inputValue()), duration: await page.getByTestId('block-duration').inputValue() }
}

async function dropDraft(page: Page) {
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('draft-tile')).toHaveCount(0, { timeout: 10_000 })
}

test('1.69.2-NB.1 / NB.2 o 01:30, plan zajęty do 04:00: szkic 03:00–04:00 na osi, zapis zostaje na osi; Ctrl+N, Ctrl K, „Tydzień”, „3 dni”, Kalendarz i „Zaplanuj…” – ta sama godzina', async () => {
  test.setTimeout(600_000)
  const at = runDayAt(hm(25, 30))
  const dataDir = tmp('nb1')
  const { today } = seedAwake(dataDir, nightPlan, { at })
  putTask(dataDir, 't1', 'Raport', 60, today)
  putTask(dataDir, 't2', 'Telefon', 30, today)
  putTask(dataDir, 't3', 'Mail', 30, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      // „+ Blok”.
      const d = await draftStart(page, 'button')
      expect(d).toEqual({ start: '03:00', duration: '1 h' })
      const tile = page.getByTestId('draft-tile')
      await tile.scrollIntoViewIfNeeded()
      await expect(tile).toContainText('03:00')
      await expect(tile).not.toContainText('03:58')
      const hours = (await page.getByTestId('timeline-hours').boundingBox())!
      const tb = (await tile.boundingBox())!
      expect(tb.y).toBeGreaterThanOrEqual(hours.y - 1)
      expect(tb.y + tb.height).toBeLessThanOrEqual(hours.y + hours.height + 1)
      await shot(page, '1.69.2-NB.1-1-szkic-0130')
      // Saved (Enter in the name – the computer's „Dodaj”): in that place, on the axis.
      await page.getByTestId('block-name').fill('Nocny szkic')
      await page.getByTestId('block-name').press('Enter')
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.name === 'Nocny szkic').map((b) => [b.startMin, b.durationMin]), { timeout: 15_000 }).toEqual([[hm(27), 60]])
      const saved = blocksOf(dataDir, today).find((b) => b.name === 'Nocny szkic')!
      await page.keyboard.press('Escape')
      const savedTile = page.getByTestId(`block-${saved.id}`)
      await expect(savedTile).toBeVisible({ timeout: 15_000 })
      await savedTile.scrollIntoViewIfNeeded()
      await shot(page, '1.69.2-NB.1-2-zapisany-na-osi')
      // Ctrl+N and Ctrl K „Nowy blok”: the same place.
      expect(await draftStart(page, 'ctrlN')).toEqual({ start: '03:00', duration: '1 h' })
      await dropDraft(page)
      expect(await draftStart(page, 'palette')).toEqual({ start: '03:00', duration: '1 h' })
      await dropDraft(page)
      // NB.2 „Tydzień”, „3 dni”, Kalendarz: Ctrl+N – the window of a new block at the same hour.
      const weekHours: Record<string, string> = {}
      await page.getByTestId('nav-week').click()
      for (const mode of ['week', '3days'] as const) {
        await page.getByTestId(`week-mode-${mode}`).click()
        await page.waitForTimeout(800)
        await page.keyboard.press('Control+n')
        await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
        await expect(page.getByTestId('week-new')).toHaveAttribute('data-date', today)
        weekHours[mode] = `${bare(await page.getByTestId('week-new-start').inputValue())} ${await page.getByTestId('week-new-duration').inputValue()}`
        await shot(page, `1.69.2-NB.2-1-${mode}-ctrl-n`)
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('week-new')).toHaveCount(0)
      }
      await page.getByTestId('nav-calendar').click()
      await page.waitForTimeout(800)
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      weekHours.calendar = `${bare(await page.getByTestId('week-new-start').inputValue())} ${await page.getByTestId('week-new-duration').inputValue()} ${await page.getByTestId('week-new').getAttribute('data-date')}`
      await shot(page, '1.69.2-NB.2-2-kalendarz-ctrl-n')
      await page.keyboard.press('Escape')
      console.log('NB.2 godziny okienek:', JSON.stringify(weekHours))
      expect(weekHours.week).toBe('03:00 1 h')
      expect(weekHours['3days']).toBe('03:00 1 h')
      expect(weekHours.calendar).toBe(`03:00 1 h ${today}`)
      // „Sprawy” → „Zaplanuj…” of one sprawa (1 h – as „+ Blok”: 03:00; 30 min – 03:30) and of two selected (1 h – 03:00).
      await page.getByTestId('nav-requests').click()
      const rows = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(rows).toHaveCount(3, { timeout: 15_000 })
      // The titles are fields (their text is the value): the row by its field's value.
      const titles = await rows.evaluateAll((els) => els.map((el) => (el.querySelector('input:not([type=checkbox])') as HTMLInputElement | null)?.value ?? ''))
      const byTitle = (t: string) => rows.nth(titles.indexOf(t))
      const raport = byTitle('Raport')
      await raport.getByTestId('case-plan-open').click()
      await expect(raport.getByTestId('case-plan-start')).toBeVisible({ timeout: 15_000 })
      const one = bare(await raport.getByTestId('case-plan-start').inputValue())
      await shot(page, '1.69.2-NB.2-3-zaplanuj-jedna')
      console.log('NB.2 tytuly:', JSON.stringify(titles))
      await page.keyboard.press('Escape')
      const tel = byTitle('Telefon')
      await tel.getByTestId('case-plan-open').click()
      await expect(tel.getByTestId('case-plan-start')).toBeVisible({ timeout: 15_000 })
      const half = bare(await tel.getByTestId('case-plan-start').inputValue())
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-today').click().catch(() => undefined)
      await page.getByTestId('nav-requests').click()
      await expect(rows).toHaveCount(3, { timeout: 15_000 })
      const titles2 = await rows.evaluateAll((els) => els.map((el) => (el.querySelector('input:not([type=checkbox])') as HTMLInputElement | null)?.value ?? ''))
      await rows.nth(titles2.indexOf('Telefon')).click({ modifiers: ['Control'], position: { x: 30, y: 10 } })
      await rows.nth(titles2.indexOf('Mail')).click({ modifiers: ['Control'], position: { x: 30, y: 10 } })
      await rows.nth(titles2.indexOf('Mail')).click({ button: 'right', position: { x: 30, y: 10 } })
      await page.getByTestId('cases-menu-plan').click()
      await expect(page.getByTestId('plan-group')).toBeVisible({ timeout: 15_000 })
      const group = bare(await page.getByTestId('plan-group-start').inputValue())
      await shot(page, '1.69.2-NB.2-4-zaplanuj-grupa')
      console.log('NB.2 Zaplanuj:', JSON.stringify({ one, half, group }))
      expect(one).toBe('03:00')
      expect(half).toBe('03:30')
      expect(group).toBe('03:00')
      for (const v of [one, half, group]) expect(nightMin(v)).toBeGreaterThanOrEqual(hm(25, 30))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.2-NB.1 / NB.2 o 03:30: szkic od 03:30 i za 04:00 (nie wstecz); „Tydzień” – ta sama godzina', async () => {
  const at = runDayAt(hm(27, 30))
  const dataDir = tmp('nb1b')
  const { today } = seedAwake(dataDir, nightPlan, { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      const appNow = await app.evaluate(() => Date.now())
      const d = await draftStart(page, 'button')
      // The next quarter from now (never before now) – the app's clock started at 03:30 and flowed on during the launch.
      const nowMin = hm(27, 30) + (appNow - at) / 60_000
      const want = Math.ceil(nowMin / 15) * 15
      console.log('NB.1 03:30 szkic:', d.start, 'teraz (min):', nowMin.toFixed(2), 'oczekiwany start:', want)
      expect(d.duration).toBe('1 h')
      expect(nightMin(d.start)).toBe(want)
      expect(nightMin(d.start) + 60).toBeGreaterThan(hm(28))
      await page.getByTestId('draft-tile').scrollIntoViewIfNeeded()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await shot(page, '1.69.2-NB.1-3-szkic-0330')
      await page.getByTestId('block-name').fill('Po 03:30')
      await page.getByTestId('block-name').press('Enter')
      await expect.poll(() => blocksOf(dataDir, today).filter((b) => b.name === 'Po 03:30').map((b) => [b.startMin, b.durationMin]), { timeout: 15_000 }).toEqual([[nightMin(d.start), 60]])
      const weekNow = hm(27, 30) + ((await app.evaluate(() => Date.now())) - at) / 60_000
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.waitForTimeout(800)
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('week-new')).toBeVisible({ timeout: 15_000 })
      const wk = bare(await page.getByTestId('week-new-start').inputValue())
      console.log('NB.2 Tydzień 03:30+:', wk)
      expect(nightMin(wk)).toBeGreaterThanOrEqual(Math.floor(weekNow))
      expect(nightMin(wk)).toBeLessThanOrEqual(Math.ceil(weekNow / 15) * 15 + 15)
      await shot(page, '1.69.2-NB.2-5-tydzien-0330')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.2-NB.1 po 03:45 (03:50): szkic od następnej pełnej minuty', async () => {
  const at = runDayAt(hm(27, 50))
  const dataDir = tmp('nb1c')
  seedAwake(dataDir, nightPlan, { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      const appNow = await app.evaluate(() => Date.now())
      const d = await draftStart(page, 'button')
      const s = nightMin(d.start)
      const nowMin = hm(27, 50) + Math.floor((appNow - at) / 60_000)
      console.log('NB.1 03:50 szkic:', d.start, 'teraz (min):', nowMin)
      expect(s).toBeGreaterThan(nowMin)
      expect(s).toBeLessThanOrEqual(nowMin + 2)
      await shot(page, '1.69.2-NB.1-4-szkic-0350')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.69.2-NB.2 wieczorem (21:00) „Zaplanuj…” grupy dłuższej niż czas do 04:00: od teraz (21:15), nie wcześniej', async () => {
  const at = runDayAt(hm(21))
  const dataDir = tmp('nb2')
  const { today } = seedAwake(dataDir, [], { at })
  putTask(dataDir, 'g1', 'Duża 1', 240, today)
  putTask(dataDir, 'g2', 'Duża 2', 240, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 60_000 })
      // „+ Blok” at this hour (in the day – the next quarter).
      const d = await draftStart(page, 'button')
      await dropDraft(page)
      await page.getByTestId('nav-requests').click()
      const rows = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(rows).toHaveCount(2, { timeout: 15_000 })
      await rows.nth(0).click({ modifiers: ['Control'], position: { x: 30, y: 10 } })
      await rows.nth(1).click({ modifiers: ['Control'], position: { x: 30, y: 10 } })
      await rows.nth(1).click({ button: 'right', position: { x: 30, y: 10 } })
      await page.getByTestId('cases-menu-plan').click()
      await expect(page.getByTestId('plan-group')).toBeVisible({ timeout: 15_000 })
      const group = await page.getByTestId('plan-group-start').inputValue()
      await shot(page, '1.69.2-NB.2-6-grupa-wieczorem')
      console.log('NB.2 21:00:', JSON.stringify({ plusBlok: d.start, group }))
      expect(d.start).toBe('21:15')
      expect(group).toBe('21:15')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
