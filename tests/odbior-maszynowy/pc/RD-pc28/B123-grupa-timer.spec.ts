// 1.23-B.1 (D493, D494): „Zacznij” on a block of a group of three starts the whole group – the bar shows the clicked one with „+2 w tle”, the list with
// „Na pierwszy plan”, „Dalej” on the front one ends it and shows another of the group, the next block of the plan does not start.
// 1.23-B.2 (D499): „Zacznij” outside the group pauses the whole group at the clicked one's place; back – the whole group runs, the clicked one in front;
// the shorter block of the group ends by itself at its planned end („… (według planu, w tle grupy)” with „Cofnij”).
import { expect, test, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logOf, shot, tmp } from './helpers'

/** Tue 17.11.2026 10:00 Polish. */
const NOW = Date.parse('2026-11-17T09:00:00Z')
const TODAY = '2026-11-17'
const own = (id: string, h: number, m: number, durationMin: number, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin, fixed: false, origin: 'user', name: id.toUpperCase(), ...extra })

async function startTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('block-editor')).toBeVisible()
  await page.getByTestId('block-timer-start').click()
  await page.getByTestId('block-editor-close').click().catch(() => undefined)
}

const starts = (dir: string) => logOf(dir, TODAY).filter((e) => e.k === 'block.start').map((e) => [e.block, e.bg ?? null])

test('1.23-B.1 start grupy, „+2 w tle”, „Na pierwszy plan”, „Dalej” z przodu', async () => {
  const dir = tmp('b1')
  seedAwake(dir, [own('a', 10, 0, 60), own('b', 10, 0, 90, { alongside: 'a' }), own('c', 10, 0, 30, { alongside: 'a' }), own('e', 12, 0, 30)], { at: NOW })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    const bar = page.getByTestId('bar-main')
    await startTile(page, 'b')
    await expect(bar.getByTestId('bar-block')).toContainText('B', { timeout: 15_000 })
    await expect(bar.getByTestId('bar-parallel')).toHaveText('+2 w tle')
    await expect(bar.getByTestId('bar-countdown')).toBeVisible()
    await expect.poll(() => starts(dir).sort()).toEqual([['a', true], ['b', false], ['c', true]].sort())
    await shot(page, '1.23-B.1-01-start-grupy')
    await bar.getByTestId('bar-parallel').click()
    await expect(bar.getByTestId('bar-parallel-list')).toBeVisible()
    await expect(bar.getByTestId('bar-parallel-a')).toContainText('A')
    await expect(bar.getByTestId('bar-parallel-c')).toContainText('C')
    await expect(bar.getByTestId('bar-front-a')).toHaveText('Na pierwszy plan')
    await shot(page, '1.23-B.1-02-lista-w-tle')
    await bar.getByTestId('bar-front-a').click()
    await expect(bar.getByTestId('bar-block')).toContainText('A', { timeout: 15_000 })
    await expect(bar.getByTestId('bar-parallel')).toHaveText('+2 w tle')
    await shot(page, '1.23-B.1-03-a-z-przodu')
    // „Dalej” on A in front.
    const next = bar.getByTestId('bar-next')
    console.log('1.23-B.1 przycisk:', JSON.stringify(await next.innerText()))
    await next.click()
    await expect(bar.getByTestId('bar-block')).not.toContainText('A', { timeout: 15_000 })
    const front = await bar.getByTestId('bar-block').innerText()
    console.log('1.23-B.1 po „Dalej”:', JSON.stringify(front))
    expect(front).toMatch(/^(B|C)/)
    expect(front).not.toMatch(/Bez bloku/)
    await expect(bar.getByTestId('bar-parallel')).toHaveText('+1 w tle')
    await page.waitForTimeout(1500)
    expect(starts(dir).some(([b]) => b === 'e')).toBe(false)
    expect(logOf(dir, TODAY).filter((e) => e.k === 'block.end').map((e) => e.block)).toEqual(['a'])
    await shot(page, '1.23-B.1-04-po-dalej')
  } finally {
    await app.close()
  }
})

test('1.23-B.2 grupa a blok spoza niej; powrót; krótszy blok kończy się sam według planu', async () => {
  test.setTimeout(600_000)
  const dir = tmp('b2')
  seedAwake(dir, [own('a', 10, 0, 60), own('b', 10, 0, 90, { alongside: 'a' }), own('c', 10, 0, 5, { alongside: 'a' }), own('d', 12, 0, 30)], { at: NOW })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    const bar = page.getByTestId('bar-main')
    await startTile(page, 'a')
    await expect(bar.getByTestId('bar-parallel')).toHaveText('+2 w tle', { timeout: 15_000 })
    // „Zacznij” on D (outside the group).
    await startTile(page, 'd')
    await expect(bar.getByTestId('bar-block')).toContainText('D', { timeout: 15_000 })
    await expect(bar.getByTestId('bar-parallel')).toHaveCount(0)
    await expect.poll(() => logOf(dir, TODAY).filter((e) => e.k === 'block.pause').map((e) => e.block).sort()).toEqual(['a', 'b', 'c'])
    const places = logOf(dir, TODAY).filter((e) => e.k === 'block.pause').map((e) => [e.block, e.place])
    console.log('1.23-B.2 pauzy (miejsce):', JSON.stringify(places), 'D plan 12:00 =', Date.parse('2026-11-17T11:00:00Z'))
    for (const id of ['a', 'b', 'c']) console.log(`1.23-B.2 kafelek ${id}:`, JSON.stringify(await page.getByTestId(`block-${id}`).innerText()))
    await page.getByTestId('block-a').scrollIntoViewIfNeeded()
    await shot(page, '1.23-B.2-01-grupa-pauzuje')
    // Back: „Zacznij” on B.
    await startTile(page, 'b')
    await expect(bar.getByTestId('bar-block')).toContainText('B', { timeout: 15_000 })
    await expect(bar.getByTestId('bar-parallel')).toHaveText('+2 w tle')
    await shot(page, '1.23-B.2-02-powrot-grupy')
    // The shorter block (C, 5 min) ends by itself at its planned end; B in front runs on. The leader acts once settled (≥ 3 min after the start).
    const autoLine = bar.getByTestId('bar-autos')
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 'c'), { timeout: 480_000, intervals: [5_000] }).toBe(true)
    const end = logOf(dir, TODAY).find((e) => e.k === 'block.end' && e.block === 'c')!
    console.log('1.23-B.2 koniec C:', JSON.stringify(end))
    await expect(bar.getByTestId('bar-block')).toContainText('B')
    await expect(bar.getByTestId('bar-parallel')).toHaveText('+1 w tle', { timeout: 15_000 })
    // „Zrobione automatycznie” stands in „⋯” of the bar (D564 P17).
    await bar.getByTestId('bar-group-more').click()
    await expect(autoLine).toBeVisible({ timeout: 15_000 })
    const autosText = await autoLine.innerText().catch(() => '')
    console.log('1.23-B.2 „Zrobione automatycznie”:', JSON.stringify(autosText))
    await shot(page, '1.23-B.2-03-krotszy-skonczony')
    const toggle = bar.locator('[data-testid^="bar-autos-toggle-"]')
    if (await toggle.count()) await toggle.first().click()
    const lines = await bar.getByTestId('bar-auto').allInnerTexts()
    console.log('1.23-B.2 wiersze:', JSON.stringify(lines))
    expect(lines.join('\n')).toMatch(/C skończony o \d\d:\d\d \(według planu, w tle grupy\)/)
    expect(await bar.getByTestId('bar-auto').filter({ hasText: 'w tle grupy' }).getByTestId('bar-auto-undo').count()).toBe(1)
    await shot(page, '1.23-B.2-04-wiersz-z-cofnij')
  } finally {
    await app.close()
  }
})
