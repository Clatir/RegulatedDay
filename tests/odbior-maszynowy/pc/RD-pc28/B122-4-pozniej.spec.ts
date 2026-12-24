// 1.22-B.4 (D488–D490): the morning routine started by itself (nobody at the computer – under xvfb no real input reaches X), its start taken back
// („Cofnij” in „Zrobione automatycznie”) and the routine moved later: 15 min – no card; 30 min – „Wstałeś później? <rutyna> stoi o HH:MM, 30 min
// później niż w planie” with the meal before the first fixed block listed 30 min later (D1113 – one question); „Zastosuj” moves it.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { planBlock } from '../../../../src/shared/model/plan'
import { paths } from '../../../../src/shared/data/paths'
import { NO_SESSIONS, logOf, seedRecords, shot, tmp, write } from './helpers'

/** Tue 17.11.2026 07:00 Polish. */
const NOW = Date.parse('2026-11-17T06:00:00Z')
const TODAY = '2026-11-17'

async function openTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('block-editor')).toBeVisible()
}
async function setStart(page: Page, id: string, hhmm: string) {
  await openTile(page, id)
  const f = page.getByTestId('block-start')
  await f.fill(hhmm)
  await f.press('Enter')
  await page.getByTestId('block-editor-close').click()
}

test('1.22-B.4 „Wstałeś później?” po cofnięciu startu rutyny i przesunięciu o 30 min', async () => {
  test.setTimeout(1_500_000)
  const dir = tmp('b224')
  // The card compares with the template's hour (the day's snapshot): the blocks stand in the ordinary template, the day has none of its own.
  seedRecords(dir, NOW)
  const tplFile = join(dir, 'templates', 'zwykly.json')
  const tpl = JSON.parse(readFileSync(tplFile, 'utf8')) as { versions: Record<string, { blocks: unknown[] }> }
  const mk = (id: string, categoryId: string, startMin: number, durationMin: number, fixed: boolean, name: string) => planBlock({ id, categoryId, startMin, durationMin, fixed, origin: 'template', name })
  for (const v of Object.values(tpl.versions)) v.blocks = [...v.blocks, mk('r', 'rutyny', 7 * 60 + 5, 20, false, 'Poranna'), mk('sn', 'posilek', 8 * 60, 20, false, 'Śniadanie'), mk('f', 'inne', 10 * 60, 60, true, 'Stały')]
  writeFileSync(tplFile, JSON.stringify(tpl, null, 2))
  write(dir, paths.day(TODAY), { schema: 1, date: TODAY, dayType: 'zwykly', sessions: NO_SESSIONS })
  const blocks = () => Object.fromEntries(((JSON.parse(readFileSync(join(dir, paths.day(TODAY)), 'utf8')) as { blocks?: Array<{ id: string; startMin: number }> }).blocks ?? []).map((b) => [b.id, b.startMin]))
  const ids: Record<string, string> = {}
  const snapIds = () => {
    const c = logOf(dir, TODAY).find((e) => e.k === 'day.create') as { snapshot?: { blocks?: Array<{ id: string; name: string | null }> } } | undefined
    for (const b of c?.snapshot?.blocks ?? []) if (b.name) ids[b.name] = b.id
    return ids.Poranna != null
  }
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await expect.poll(snapIds, { timeout: 400_000, intervals: [5_000] }).toBe(true)
    const R = ids.Poranna!
    const SN = ids['Śniadanie']!
    console.log('1.22-B.4 id:', JSON.stringify(ids))
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.start' && e.block === R), { timeout: 1_200_000, intervals: [10_000] }).toBe(true)
    console.log('1.22-B.4 start rutyny:', JSON.stringify(logOf(dir, TODAY).find((e) => e.k === 'block.start' && e.block === R)))
    await expect(page.getByTestId('late-wake')).toHaveCount(0)
    const bar = page.getByTestId('bar-main')
    await bar.getByTestId('bar-group-more').click()
    await expect(bar.getByTestId('bar-autos')).toBeVisible({ timeout: 15_000 })
    const toggles = bar.locator('[data-testid^="bar-autos-toggle-"]')
    for (let i = 0; i < (await toggles.count()); i++) await toggles.nth(i).click()
    const rows = await bar.getByTestId('bar-auto').allInnerTexts()
    console.log('1.22-B.4 „Zrobione automatycznie”:', JSON.stringify(rows))
    await shot(page, '1.22-B.4-01-rutyna-zaczeta-sama')
    await bar.getByTestId('bar-auto').filter({ hasText: 'Poranna' }).getByTestId('bar-auto-undo').first().click()
    await page.waitForTimeout(2000)
    await expect(page.getByTestId('late-wake')).toHaveCount(0)
    // 15 min later: no card.
    await setStart(page, R, '07:20')
    await expect.poll(() => blocks()[R]).toBe(7 * 60 + 20)
    await page.waitForTimeout(2500)
    await expect(page.getByTestId('late-wake')).toHaveCount(0)
    await shot(page, '1.22-B.4-02-15-min-bez-karty')
    // 30 min later: the card.
    await setStart(page, R, '07:35')
    await expect.poll(() => blocks()[R]).toBe(7 * 60 + 35)
    const card = page.getByTestId('late-wake')
    await expect(card).toBeVisible({ timeout: 20_000 })
    console.log('1.22-B.4 karta:', JSON.stringify(await card.innerText()))
    await expect(card).toContainText('Wstałeś później? Poranna stoi o 07:35, 30 min później niż w planie')
    await card.scrollIntoViewIfNeeded()
    await shot(page, '1.22-B.4-03-karta')
    // Moved back before the answer the card stays (D337) only once the window reported it as seen – which the main process hears only
    // with presence (input in the last 2 min); under xvfb there is no input, so that step is left to Windows (unit e3-plan D337).
    console.log('1.22-B.4 „zobaczono” w logu:', JSON.stringify(logOf(dir, TODAY).filter((e) => e.k === 'question.seen').map((e) => e.question)))
    // D1113: one step – the card lists at once what „Zastosuj” does.
    const proposal = await card.innerText()
    console.log('1.22-B.4 propozycja:', JSON.stringify(proposal))
    expect(proposal).toMatch(/Śniadanie[^\n]*08:30/)
    await shot(page, '1.22-B.4-05-propozycja')
    await card.getByTestId('late-wake-apply').click()
    await expect.poll(() => blocks()[SN], { timeout: 15_000 }).toBe(8 * 60 + 30)
    await expect(card).toHaveCount(0, { timeout: 15_000 })
    await shot(page, '1.22-B.4-06-po-zastosuj')
  } finally {
    await app.close()
  }
})
