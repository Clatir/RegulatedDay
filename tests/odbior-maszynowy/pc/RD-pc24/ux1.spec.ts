// RD-pc24: UX1.1–UX1.4 in the built app („Dziś”).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { readJson, settle, shot, tmp } from './helpers'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

test('UX1.1 + UX1.4 „po bloku” → „o godzinie” zostaje na godzinie z osi; szerokość osi; okno usuwania', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux11')
  const { dayFile } = seedAwake(
    dataDir,
    [
      { id: 'k1', categoryId: 'analiza', startMin: 16 * 60, durationMin: 140, fixed: false, origin: 'user', note: '' },
      { id: 'k2', categoryId: 'analiza', anchor: 'k1', startMin: null, durationMin: 45, fixed: false, origin: 'user', note: '' },
      { id: 'k3', categoryId: 'inne', startMin: 21 * 60, durationMin: 30, fixed: false, origin: 'user', note: '' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const k2 = page.getByTestId('block-k2')
      await expect(k2).toBeVisible({ timeout: 30_000 })
      await k2.scrollIntoViewIfNeeded()
      await settle(page)
      const tileText = await k2.innerText()
      const shown = /(\d{1,2}:\d{2})/.exec(tileText)![1]!
      const axisW0 = (await page.getByTestId('day-scroll').boundingBox())!.width
      await shot(page, 'UX1.1-01-po-bloku')
      console.log('UX1.4 measure closed', JSON.stringify(await page.evaluate(() => Object.fromEntries(['day-scroll', 'day-column', 'day-side', 'block-editor', 'today'].map((id) => { const e = document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null; const r = e?.getBoundingClientRect(); const aside = e?.closest('aside') as HTMLElement | null; return [id, r ? { x: Math.round(r.x), w: Math.round(r.width), cw: e!.clientWidth, sw: e!.scrollWidth, asideW: aside ? Math.round(aside.getBoundingClientRect().width) : null } : null] })))))
      await openBlock(k2)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await settle(page)
      const axisW1 = (await page.getByTestId('day-scroll').boundingBox())!.width
      await shot(page, 'UX1.4-02-panel-bloku')
      const measure = () => page.evaluate(() => Object.fromEntries(['day-scroll', 'day-column', 'day-side', 'block-editor', 'today'].map((id) => { const e = document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null; const r = e?.getBoundingClientRect(); const aside = e?.closest('aside') as HTMLElement | null; return [id, r ? { x: Math.round(r.x), w: Math.round(r.width), cw: e!.clientWidth, sw: e!.scrollWidth, asideW: aside ? Math.round(aside.getBoundingClientRect().width) : null } : null] })))
      console.log('UX1.4 measure open', JSON.stringify(await measure()))
      // UX1.4: the axis does not change its width when a block's panel opens.
      expect.soft(Math.abs(axisW1 - axisW0)).toBeLessThanOrEqual(1)
      await page.getByTestId('block-editor').getByRole('radio', { name: 'o godzinie' }).or(page.getByTestId('block-editor').getByRole('button', { name: 'o godzinie', exact: true })).first().click()
      await expect(page.getByTestId('block-start')).toBeVisible()
      await expect(page.getByTestId('block-start')).toHaveValue(new RegExp(`^0?${shown}$`))
      await expect.poll(() => (readJson(dayFile) as { blocks: Array<{ id: string; startMin: number | null; anchor?: string | null }> }).blocks.find((b) => b.id === 'k2'), { timeout: 15_000 }).toMatchObject({ anchor: null })
      const k2Saved = (readJson(dayFile) as { blocks: Array<{ id: string; startMin: number }> }).blocks.find((b) => b.id === 'k2')!
      expect(hm(k2Saved.startMin)).toBe(shown.padStart(5, '0'))
      await shot(page, 'UX1.1-02-o-godzinie')
      console.log('UX1.1', { shown, saved: hm(k2Saved.startMin), axisW0, axisW1 })
      await page.keyboard.press('Escape')
      await settle(page)
      const axisW2 = (await page.getByTestId('day-scroll').boundingBox())!.width
      expect.soft(Math.abs(axisW2 - axisW0)).toBeLessThanOrEqual(1)
      // UX1.4: the delete window says Enter with the button's word (two blocks selected – one goes at once, D1079).
      await page.getByTestId('block-k1').click()
      await page.getByTestId('block-k3').click({ modifiers: ['Control'] })
      await page.keyboard.press('Delete')
      const ask = page.getByTestId('delete-ask')
      await expect(ask).toBeVisible()
      const yes = (await page.getByTestId('delete-ask-yes').innerText()).trim()
      await expect(ask.locator('p')).toHaveText(`Enter – ${yes.toLowerCase()}, Esc – anuluj.`)
      await shot(page, 'UX1.4-01-okno-usuwania')
      console.log('UX1.4 yes', yes)
      await page.keyboard.press('Escape')
      await expect(ask).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX1.2 + UX1.3 menu „⋯” (Esc, klik obok, strzałki, drugi klik) i „Przenieś na…” od dziś', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux12')
  const { today } = seedAwake(dataDir, [{ id: 'p1', categoryId: 'inne', startMin: 20 * 60, durationMin: 30, fixed: false, origin: 'user', note: '' }], { at })
  const week = addDays(today, 7)
  seedPlainDay(dataDir, week)
  const wf = join(dataDir, paths.day(week))
  const wd = JSON.parse(readFileSync(wf, 'utf8')) as Record<string, unknown>
  mkdirSync(dirname(wf), { recursive: true })
  writeFileSync(wf, JSON.stringify({ ...wd, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user', note: '' }] }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-p1')).toBeVisible({ timeout: 30_000 })
      // UX1.2 – with a block's panel open (another window) Esc closes only the menu.
      await openBlock(page.getByTestId('block-p1'))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const menu = page.getByTestId('day-menu')
      await menu.click()
      await expect(page.getByTestId('day-copy')).toBeVisible()
      await expect(page.getByTestId('day-copy')).toBeFocused()
      await shot(page, 'UX1.2-01-menu')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('day-copy')).toHaveCount(0)
      await expect(menu).toBeFocused()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      // Click beside.
      await menu.click()
      await expect(page.getByTestId('day-copy')).toBeVisible()
      await page.mouse.click(640, 600)
      await expect(page.getByTestId('day-copy')).toHaveCount(0)
      // Second click on „⋯” closes.
      await menu.click()
      await expect(page.getByTestId('day-copy')).toBeVisible()
      await menu.click()
      await expect(page.getByTestId('day-copy')).toHaveCount(0)
      // Arrows and Enter.
      await menu.click()
      await expect(page.getByTestId('day-copy')).toBeFocused()
      await page.keyboard.press('ArrowDown')
      const second = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
      expect(second).not.toBe('day-copy')
      await page.keyboard.press('ArrowUp')
      await expect(page.getByTestId('day-copy')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('day-copy')).toHaveCount(0)
      await settle(page)
      await shot(page, 'UX1.2-02-enter')
      const afterEnter = await page.locator('[role="dialog"]').allInnerTexts()
      console.log('UX1.2 second item', second, 'dialog after Enter:', JSON.stringify(afterEnter.map((t) => t.slice(0, 80))))
      expect(afterEnter.some((t) => /Skopiuj/i.test(t))).toBe(true)
      await page.keyboard.press('Escape')
      await settle(page)

      // UX1.3 – the day a week ahead, „Przenieś na…”.
      for (let i = 0; i < 7; i++) await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 15_000 })
      await openBlock(page.getByTestId('block-w1'))
      await page.getByTestId('block-move').click()
      const chips = page.locator('[data-testid^="move-shortcut-"]')
      await expect(chips).toHaveCount(3)
      const labels = await chips.allInnerTexts()
      const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
      console.log('UX1.3 labels', labels)
      expect(labels[0]).toMatch(new RegExp(`^Jutro \\([a-ząćęłńóśźż]{2} ${dm(addDays(today, 1)).replace('.', '\\.')}\\)$`))
      expect(labels[1]).toContain(dm(addDays(today, 2)))
      expect(labels[1]).toMatch(/^Pojutrze/)
      expect(labels[2]).toContain(dm(week))
      expect(labels[2]).toMatch(/^Za tydzień/)
      await expect(chips.nth(2)).toBeDisabled()
      const why = await chips.nth(2).getAttribute('title')
      expect(why && why.length > 3).toBe(true)
      console.log('UX1.3 disabled title', why)
      await chips.nth(0).click()
      await shot(page, 'UX1.3-01-przenies')
      await page.getByTestId('move-apply').click()
      const tomorrowFile = join(dataDir, paths.day(addDays(today, 1)))
      await expect.poll(() => ((readJson(tomorrowFile)?.blocks as Array<{ id: string }> | undefined) ?? []).map((b) => b.id), { timeout: 15_000 }).toContain('w1')
      expect(((readJson(wf)?.blocks as Array<{ id: string }>) ?? []).map((b) => b.id)).not.toContain('w1')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
