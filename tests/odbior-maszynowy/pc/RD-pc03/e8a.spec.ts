import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { launch, openBlock, viewPage, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { seed, shot, tmp } from './helpers'

const clock = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)
type W = Awaited<ReturnType<typeof window.rd.widget>>
const widget = (page: Page): Promise<W> => page.evaluate(() => window.rd.widget())
const hasResumePark = (w: W) => w.lines.some((l) => l.actions.some((a) => /Wznów/.test(a.label)) && l.actions.some((a) => /Zaparkuj/.test(a.label)))

function prepare(at: number): { dataDir: string; today: string } {
  const dataDir = tmp('rd-pc03-e8a-')
  // The only (so the last) work block of the day: „Inne obowiązki” at 16:00, 60 min; no sessions; the ritual from today.
  const today = seed(dataDir, at, { sessions: false, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 16 * 60, durationMin: 60, fixed: false }] })
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: logicalDayOf(at) }, null, 2))
  return { dataDir, today }
}

async function startAndPause(page: Page): Promise<number> {
  await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
  await openBlock(page.getByTestId('block-w1'))
  await page.getByTestId('block-timer-start').click()
  await expect.poll(async () => (await widget(page)).block?.id ?? null, { timeout: 15_000 }).toBe('w1')
  await page.waitForTimeout(61_000)
  await page.evaluate(() => window.rd.widgetAction('pause'))
  await expect.poll(async () => (await widget(page)).block?.id ?? null, { timeout: 15_000 }).not.toBe('w1')
  return page.evaluate(() => Date.now())
}

test('E8a.1 pauza ostatniego bloku pracy: od razu „Koniec pracy” i „Wznów · Zaparkuj”, bez „Koniec pracy?”; po 15 min pauzy jedna linia „Jak minął dzień?” w jego miejscu (D1106), ocena – koniec w chwili pauzy', async () => {
  const at = runDayAt(15 * 60 + 58)
  const { dataDir } = prepare(at)
  const userData = join(tmp('rd-pc03-e8a1-ud-'), 'userData')
  let l = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  let pausedAt = 0
  try {
    await withMainLog(userData, async () => {
      await l.page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      pausedAt = await startAndPause(l.page)
      const w = await widget(l.page)
      expect(w.buttons.workEnd).toBe(true)
      expect(hasResumePark(w)).toBe(true)
      expect(w.question?.text ?? '').not.toContain('Koniec pracy?')
      const bar = await viewPage(l.app, 'bar')
      // D960: „Koniec pracy” moved from the bar's row into „⋯” as „Kończę pracę na dziś”.
      await expect(bar.locator('body')).toContainText('Wznów')
      await expect(bar.locator('body')).toContainText('Zaparkuj')
      await shot(bar, 'E8a.1-1-pasek-po-pauzie')
      await bar.getByTestId('bar-group-more').click()
      await expect(bar.getByTestId('bar-end-work')).toContainText('Kończę pracę na dziś')
      await shot(bar, 'E8a.1-1b-pasek-wielokropek')
      await bar.getByTestId('bar-group-more').click()
      await shot(l.page, 'E8a.1-2-okno-po-pauzie')
    })
  } finally {
    await l.app.close()
  }
  // 16 min after the pause (the app's clock moved on): the paused block can be rated, so the day's one line stands in place of „Koniec pracy?” (D1106) – never
  // both; its answer confirms the end at the pause.
  l = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: pausedAt + 16 * 60_000 })
  try {
    await withMainLog(userData, async () => {
      const asked = async () => (await widget(l.page)).lines.find((x) => x.asks?.startsWith('workEnd:')) ?? null
      await expect.poll(async () => (await asked())?.text ?? '', { timeout: 60_000 }).toBe('Jak minął dzień?')
      const w = await widget(l.page)
      expect([...(w.question ? [w.question] : []), ...w.lines].filter((x) => x.id.startsWith('workEnd:') || x.text.includes('Koniec pracy?'))).toEqual([])
      const bar = await viewPage(l.app, 'bar')
      await shot(bar, 'E8a.1-3-pasek-koniec-pracy-pytanie')
      const q = (await asked())!
      expect(q.id).toMatch(/^dayFelt:/)
      expect(q.actions.at(-1)!.label).toBe('jeszcze pracuję ▸')
      await l.page.evaluate((arg) => window.rd.widgetAction('line', arg), `${q.id}|usual`)
      await expect.poll(async () => (await asked())?.text ?? '', { timeout: 15_000 }).toBe('')
      await expect(l.page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
      if (await l.page.getByTestId('ritual-unfold').isVisible().catch(() => false)) await l.page.getByTestId('ritual-unfold').click()
      await expect(l.page.getByTestId('ritual-row-workEnd')).toContainText(`Koniec pracy o ${clock(pausedAt)}`)
      await shot(l.page, 'E8a.1-4-rytual-koniec-w-chwili-pauzy')
    })
  } finally {
    await l.app.close()
  }
})

test('E8a.1 wznowienie przed 15 min: brak „Koniec pracy?”, rytuał nie pokazuje końca w chwili pauzy', async () => {
  const at = runDayAt(15 * 60 + 58)
  const { dataDir } = prepare(at)
  const userData = join(tmp('rd-pc03-e8a1b-ud-'), 'userData')
  let l = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  let pausedAt = 0
  try {
    pausedAt = await startAndPause(l.page)
  } finally {
    await l.app.close()
  }
  // 10 min later: resumed („Wznów”) – nothing asked.
  l = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: pausedAt + 10 * 60_000 })
  try {
    await withMainLog(userData, async () => {
      await expect.poll(async () => hasResumePark(await widget(l.page)), { timeout: 60_000 }).toBe(true)
      const line = (await widget(l.page)).lines.find((x) => x.actions.some((a) => /Wznów/.test(a.label)))!
      const act = line.actions.find((a) => /Wznów/.test(a.label))!
      await l.page.evaluate((arg) => window.rd.widgetAction('line', arg), `${line.id}|${act.id}`)
      await expect.poll(async () => (await widget(l.page)).block?.id ?? null, { timeout: 15_000 }).toBe('w1')
      await l.page.waitForTimeout(3000)
      const w = await widget(l.page)
      expect(w.question?.text ?? '').not.toContain('Koniec pracy?')
      expect(w.ritual).toBe(false)
      await shot(l.page, 'E8a.1-5-wznowione')
    })
  } finally {
    await l.app.close()
  }
})

test('E8a.2 „Koniec pracy” od razu po pauzie: znika „Wznów · Zaparkuj”, brak „Koniec pracy?”, koniec w chwili pauzy, zakończenie bloku z „Cofnij” na liście automatycznych', async () => {
  const at = runDayAt(15 * 60 + 58)
  const { dataDir } = prepare(at)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const pausedAt = await startAndPause(page)
      expect((await widget(page)).buttons.workEnd).toBe(true)
      await page.evaluate(() => window.rd.widgetAction('endWork'))
      await expect.poll(async () => hasResumePark(await widget(page)), { timeout: 15_000 }).toBe(false)
      const w = await widget(page)
      expect(w.question?.text ?? '').not.toContain('Koniec pracy?')
      expect(w.buttons.workEnd).toBe(false)
      const autos = [...w.autos.items, ...w.autos.groups.flatMap((g) => g.items)]
      test.info().annotations.push({ type: 'autos', description: JSON.stringify(autos) })
      expect(autos.some((a) => a.undo && /Inne obowiązki/.test(a.text))).toBe(true)
      const bar = await viewPage(app, 'bar')
      await shot(bar, 'E8a.2-1-pasek-po-koniec-pracy')
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('ritual-unfold').isVisible().catch(() => false)) await page.getByTestId('ritual-unfold').click()
      await expect(page.getByTestId('ritual-row-workEnd')).toContainText(`Koniec pracy o ${clock(pausedAt)}`)
      await shot(page, 'E8a.2-2-rytual')
      // The day closed: „Koniec pracy” / „Koniec pracy?” do not come back, the paused block is not hanging.
      await page.getByTestId('ritual-close').click()
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o', { timeout: 15_000 })
      await page.waitForTimeout(3000)
      const after = await widget(page)
      expect(after.buttons.workEnd).toBe(false)
      expect(after.question?.text ?? '').not.toContain('Koniec pracy?')
      expect(hasResumePark(after)).toBe(false)
      await shot(page, 'E8a.2-3-po-zamknieciu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
