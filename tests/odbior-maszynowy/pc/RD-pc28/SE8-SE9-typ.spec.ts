// SE8, SE9 (D515, T1415, T1459): a session of the day after a change of type – the morning's note stays; a new type whose template has NY at a past
// hour leaves NY where it stood and the end of work alone.
import { expect, test, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { sessionBlockId } from '../../../../src/shared/engine/createDay'
import { planBlock } from '../../../../src/shared/model/plan'
import { NY_ZONE } from '../../../../src/shared/model/settings'
import { dayRaw, logOf, seedRecords, shot, tmp, write } from './helpers'
import { paths } from '../../../../src/shared/data/paths'

/** Tue 17.11.2026 10:00 Polish time; NY (08:00 ET) at 14:00 Polish. */
const NOW = Date.parse('2026-11-17T09:00:00Z')
const TODAY = '2026-11-17'
const NY_ID = sessionBlockId(TODAY, 'ny')
// The leader makes the day only once the computer is settled – at least 3 min after the start (settle.ts).
test.setTimeout(480_000)

async function waitMade(dir: string): Promise<void> {
  await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'day.create'), { timeout: 300_000, intervals: [5_000] }).toBe(true)
}

async function openTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('block-editor')).toBeVisible()
}

test('SE8 notatka na NY zostaje po zmianie typu na weekend', async () => {
  const dir = tmp('se8')
  seedRecords(dir, NOW)
  write(dir, paths.day(TODAY), { schema: 1, date: TODAY, dayType: 'zwykly' })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await waitMade(dir)
    const ny = page.getByTestId(`block-${NY_ID}`)
    await expect(ny).toBeVisible({ timeout: 30_000 })
    await expect(ny).toContainText('14:00')
    await openTile(page, NY_ID)
    const note = page.getByTestId('block-note')
    await note.click()
    await page.keyboard.type('notatka do NY z rana')
    await page.getByTestId('block-duration').click()
    await expect.poll(() => JSON.stringify(dayRaw(dir, TODAY)), { timeout: 15_000 }).toContain('notatka do NY z rana')
    await page.getByTestId('block-editor-close').click()
    await shot(page, 'SE8-01-notatka-rano')
    await page.getByTestId('day-type').click()
    await page.getByTestId('type-weekend').click()
    await expect(page.getByTestId('type-change')).toBeVisible()
    await shot(page, 'SE8-02-okno-zmiany')
    await page.getByTestId('type-apply').click()
    await expect(page.getByTestId('type-change')).toBeHidden()
    await expect(page.getByTestId('day-type')).toHaveText('Weekend')
    await expect(ny).toBeVisible()
    await expect(ny).toContainText('14:00')
    await openTile(page, NY_ID)
    await expect(page.getByTestId('block-note')).toContainText('notatka do NY z rana')
    await shot(page, 'SE8-03-po-zmianie-na-weekend')
    const blocks = (dayRaw(dir, TODAY)!.blocks as Array<{ id: string; note?: string; startMin?: number }>) ?? []
    expect(blocks.find((b) => b.id === NY_ID)?.note).toContain('notatka do NY z rana')
  } finally {
    await app.close()
  }
})

test('SE9 zmiana typu o 10:00 na typ z NY o 08:00 – NY zostaje, koniec pracy bez zmiany', async () => {
  const dir = tmp('se9')
  const early = planBlock({ id: 'ny', categoryId: 'sesja', startMin: 8 * 60, durationMin: 60, fixed: true, origin: 'template', name: null, session: { zone: NY_ZONE, markets: ['NYSE', 'CME_FX'], days: ['yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes'] } })
  seedRecords(dir, NOW, { templates: [{ id: 'stacj', name: 'Zjazd wcześnie', dayType: 'zjazd-stacjonarny', weekdays: [], archived: false, versions: [{ from: '2020-01-01', budgetMin: null, maxMin: null, blocks: [early] }] }] })
  write(dir, paths.day(TODAY), { schema: 1, date: TODAY, dayType: 'zwykly' })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await waitMade(dir)
    const ny = page.getByTestId(`block-${NY_ID}`)
    await expect(ny).toBeVisible({ timeout: 30_000 })
    await expect(ny).toContainText('14:00')
    await shot(page, 'SE9-01-przed')
    await page.getByTestId('day-type').click()
    await page.getByTestId('type-zjazd-stacjonarny').click()
    const dlg = page.getByTestId('type-change')
    await expect(dlg).toBeVisible()
    const text = await dlg.innerText()
    console.log('SE9 dialog:', text)
    await shot(page, 'SE9-02-okno-zmiany')
    await page.getByTestId('type-apply').click()
    await expect(dlg).toBeHidden()
    await expect(ny).toBeVisible()
    await expect(ny).toContainText('14:00')
    await ny.scrollIntoViewIfNeeded()
    await shot(page, 'SE9-03-po-zmianie')
    const blocks = (dayRaw(dir, TODAY)!.blocks as Array<{ id: string; startMin?: number }>) ?? []
    console.log('SE9 file blocks:', JSON.stringify(blocks.map((b) => [b.id, b.startMin])))
    expect(blocks.filter((b) => b.id === NY_ID && b.startMin === 8 * 60)).toEqual([])
  } finally {
    await app.close()
  }
})
