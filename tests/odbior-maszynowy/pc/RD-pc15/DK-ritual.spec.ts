/**
 * RD-pc15 – 1.52.1-DK.1/2/3, 1.52.2-DK.3, 1.52.1-DK.4: second clicks in the ritual and „Potwierdź minione wg planu”; the red toast's line in main.log.
 * The app's clock: Wednesday 10.02.2027 15:00 (ZT1).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { logEvents, plAt, shot, tmp } from './helpers'

const NOW = plAt('2027-02-10', 15)
const TODAY = '2027-02-10'

test('1.52.1-DK.1 + DK.2 + 1.52.2-DK.3: dwukliki w rytuale – „Nie było”, „Zaznacz odcinek”, „Pracowałem do …”, „Zamknij dzień”', async () => {
  const dir = tmp('dk-ritual')
  seedAwake(
    dir,
    [
      { id: 'w1', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Analiza rano' },
      { id: 'a1', categoryId: 'analiza', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Analiza druga' },
      { id: 'b2', categoryId: 'inne', startMin: 12 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Sąsiedni' }
    ],
    { at: plAt(TODAY, 9, 5) }
  )
  const rdFile = join(dir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: TODAY }, null, 2))
  const userData = join(tmp('dk-ritual-ud'), 'userData')
  // The morning: w1 begun at 09:05 and finished a moment later – work that happened.
  {
    const m = await launch({ env: { RD_DATA_DIR: dir }, now: plAt(TODAY, 9, 5), userData })
    try {
      await withMainLog(userData, async () => {
        await openBlock(m.page.getByTestId('block-w1'))
        await m.page.getByTestId('block-timer-start').click()
        await expect.poll(() => logEvents(dir, TODAY).filter((e) => e.k === 'block.start').length, { timeout: 15_000 }).toBe(1)
        await m.page.waitForTimeout(1500)
        await openBlock(m.page.getByTestId('block-w1'))
        await m.page.getByTestId('block-finish').click()
        await expect.poll(() => logEvents(dir, TODAY).filter((e) => e.k === 'block.end').length, { timeout: 15_000 }).toBe(1)
        await m.page.waitForTimeout(800)
      })
    } finally {
      await m.app.close()
    }
  }
  const { app, page, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW, userData })
  const alerts = page.locator('[data-testid="toast"][role="alert"]')
  const ev = (k: string) => logEvents(dir, TODAY).filter((e) => e.k === k)
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
      await page.getByTestId('ritual-unfold').click({ timeout: 60_000 })
      await expect(page.getByTestId('ritual')).toBeVisible()
      await shot(page, '1.52.1-DK.1-0-rytual')
      const kinds = await page.locator('[data-testid^="ritual-row-"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}: ${(e as HTMLElement).innerText.replace(/\n/g, ' ')}`))
      console.log('rows:', JSON.stringify(kinds))

      // 1.52.1-DK.1: double click „Nie było” of a1 – one answer, b2 untouched.
      const cancelA = page.getByTestId('ritual-skipped-cancel-a1')
      await expect(cancelA).toBeVisible()
      await expect(page.getByTestId('ritual-skipped-cancel-b2')).toBeVisible()
      await cancelA.dblclick()
      await expect(cancelA).toHaveCount(0, { timeout: 15_000 })
      await page.waitForTimeout(1500)
      expect(ev('block.cancel').filter((e) => e.block === 'a1')).toHaveLength(1)
      expect(logEvents(dir, TODAY).filter((e) => e.block === 'b2')).toHaveLength(0)
      await expect(page.getByTestId('ritual-skipped-cancel-b2')).toBeVisible()
      await expect(page.getByTestId('toast')).toHaveCount(0)
      await shot(page, '1.52.1-DK.1-1-po-dwukliku')

      // 1.52.2-DK.3: double click „Zaznacz odcinek” – fields open, nothing written; a click on „Zapisz” later writes.
      const restRow = page.getByTestId('ritual-row-rest')
      const before = logEvents(dir, TODAY).length
      const restBefore = await restRow.innerText()
      await page.getByTestId('ritual-rest-mark').dblclick()
      await page.waitForTimeout(1200)
      await expect(restRow.getByRole('button', { name: 'Zapisz' })).toBeVisible()
      const restAfterDbl = await restRow.innerText()
      console.log('rest before:', restBefore.replace(/\n/g, ' '), '| after dblclick:', restAfterDbl.replace(/\n/g, ' '))
      expect(logEvents(dir, TODAY).length).toBe(before)
      expect(restAfterDbl).not.toContain('nie był odpoczynkiem')
      await shot(page, '1.52.2-DK.3-1-pola-od-do')
      await restRow.getByRole('button', { name: 'Zapisz' }).click()
      await expect.poll(() => logEvents(dir, TODAY).length, { timeout: 15_000 }).toBeGreaterThan(before)
      await page.waitForTimeout(800)
      console.log('rest after save:', (await page.getByTestId('ritual').innerText()).split('\n').filter((l) => l.includes('odpoczyn')).join(' | '))
      await shot(page, '1.52.2-DK.3-2-zapisane')
      await expect(alerts).toHaveCount(0)

      // 1.52.1-DK.2 (c): double click „Pracowałem do …” – the editor stays open, nothing written; „Zapisz” later writes.
      const opener = page.getByTestId('ritual-workEnd-workedUntil')
      await expect(opener).toBeVisible()
      const before2 = logEvents(dir, TODAY).length
      await opener.dblclick()
      await page.waitForTimeout(1200)
      await expect(page.getByTestId('ritual-time-save-workedUntil')).toBeVisible()
      await expect(page.getByTestId('ritual-time-workedUntil')).toBeVisible()
      expect(logEvents(dir, TODAY).length).toBe(before2)
      await shot(page, '1.52.1-DK.2-1-edytor-godziny')
      await page.getByTestId('ritual-time-save-workedUntil').click()
      await expect.poll(() => logEvents(dir, TODAY).length, { timeout: 15_000 }).toBeGreaterThan(before2)
      await page.waitForTimeout(800)
      await expect(alerts).toHaveCount(0)

      // 1.52.1-DK.2 (a)+(b): b2 still without a choice – a double click on „Zamknij dzień” closes once (D1066: no question).
      await expect(page.getByTestId('ritual-skipped-cancel-b2')).toBeVisible()
      await page.getByTestId('ritual-close').dblclick()
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o', { timeout: 15_000 })
      await page.waitForTimeout(1500)
      expect(ev('ritual.close')).toHaveLength(1)
      const closed = page.getByTestId('toast').filter({ hasText: 'Zamknięto' })
      await expect(closed).toHaveCount(1)
      console.log('close toast:', await closed.innerText())
      await expect(alerts).toHaveCount(0)
      await shot(page, '1.52.1-DK.2-2-zamkniety')
      const log = readFileSync(join(userData, 'logs', 'main.log'), 'utf8')
      expect(log).not.toContain('działanie dnia odrzucone')
      expect(log).not.toContain('okno: czerwony dymek')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.52.1-DK.3: „Potwierdź minione wg planu (2)” i zaraz „Odbył się wg planu”; odznaczony + dwuklik', async () => {
  const dir = tmp('dk-confirm')
  seedAwake(
    dir,
    [
      { id: 'p1', categoryId: 'inne', startMin: 12 * 60, durationMin: 50, fixed: false, origin: 'user', name: 'Pierwszy' },
      { id: 'p2', categoryId: 'inne', startMin: 13 * 60, durationMin: 50, fixed: false, origin: 'user', name: 'Drugi' },
      { id: 'p3', categoryId: 'inne', startMin: 10 * 60, durationMin: 50, fixed: false, origin: 'user', name: 'Trzeci' },
      { id: 'cur', categoryId: 'inne', startMin: 14 * 60 + 45, durationMin: 60, fixed: true, origin: 'user', name: 'Teraz' }
    ],
    { at: NOW }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  const alerts = page.locator('[data-testid="toast"][role="alert"]')
  const starts = (b: string) => logEvents(dir, TODAY).filter((e) => e.k === 'block.start' && e.block === b)
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const btn = page.getByTestId('confirm-past')
      await expect(btn).toHaveText('Potwierdź minione wg planu (3)', { timeout: 60_000 })
      // Part 2 first: p3 unchecked, the button double-clicked – p3 never confirmed.
      await page.getByTestId('confirm-past-more').click()
      await page.getByTestId('confirm-past-item-p3').uncheck()
      await expect(btn).toHaveText('Potwierdź minione wg planu (2 z 3)')
      await btn.dblclick()
      await expect.poll(() => starts('p1').length, { timeout: 15_000 }).toBe(1)
      await page.waitForTimeout(2000)
      expect(starts('p1')).toHaveLength(1)
      expect(starts('p2')).toHaveLength(1)
      expect(starts('p3')).toHaveLength(0)
      const toasts = page.getByTestId('toast').filter({ hasText: 'Potwierdzono wg planu' })
      await expect(toasts).toHaveCount(1)
      console.log('DK.3 toast:', await toasts.innerText())
      await expect(toasts).toContainText('Potwierdzono wg planu: 2 bloki')
      await expect(alerts).toHaveCount(0)
      await expect(btn).toHaveText('Potwierdź minione wg planu (1)', { timeout: 15_000 })
      await shot(page, '1.52.1-DK.3-1-odznaczony-dwuklik')
      // Undo, then part 1: the button and at once „Odbył się wg planu” in a block's panel.
      await toasts.getByTestId('toast-action').click()
      await expect(btn).toHaveText('Potwierdź minione wg planu (3)', { timeout: 15_000 })
      for (const t of await page.getByTestId('toast').all()) await t.getByTestId('toast-close').click().catch(() => undefined)
      await page.waitForTimeout(500)
      await btn.click()
      await openBlock(page.getByTestId('block-p1'))
      const happened = page.getByTestId('block-happened')
      if (await happened.isVisible().catch(() => false)) await happened.click()
      else console.log('DK.3: block-happened not shown in the panel (already done)')
      await page.waitForTimeout(2500)
      const texts = await page.getByTestId('toast').allInnerTexts()
      console.log('DK.3 part1 toasts:', JSON.stringify(texts))
      await shot(page, '1.52.1-DK.3-2-potwierdz-i-odbyl')
      await expect(alerts).toHaveCount(0)
      expect(texts.filter((t) => t.includes('Potwierdzono wg planu')).length).toBe(1)
      await expect(btn).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.52.1-DK.4: czerwony dymek – wiersz „okno: czerwony dymek” w main.log', async () => {
  const dir = tmp('dk-log')
  seedAwake(dir, [], { at: NOW })
  // Next Tuesday's file broken: a new block put there in „Tydzień” cannot be saved – a red toast.
  const tue = addDays('2027-02-08', 8)
  const f = join(dir, paths.day(tue))
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, '{"schema":1, "date": "broken')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const label = page.getByTestId('week-hour-1080')
      await label.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const lb = (await label.boundingBox())!
      const col = (await page.getByTestId(`week-col-${tue}`).boundingBox())!
      await page.mouse.click(col.x + col.width / 2, lb.y + lb.height / 2)
      const small = page.getByTestId('week-new')
      const opened = await small.isVisible({ timeout: 5000 }).catch(() => false)
      console.log('DK.4 popover opened on the broken day:', opened)
      let red = ''
      if (opened) {
        await page.getByTestId('week-new-name').fill('Blok „Tajny” próbny')
        await page.getByTestId('week-new-name').press('Enter')
        const alert = page.locator('[data-testid="toast"][role="alert"]')
        await expect(alert.first()).toBeVisible({ timeout: 15_000 })
        red = await alert.first().innerText()
      }
      console.log('DK.4 red toast:', red)
      await shot(page, '1.52.1-DK.4-1-czerwony-dymek')
      // The renderer's own console line (as a toast of kind error writes it) – checked even if no red toast came up.
      await page.waitForTimeout(1500)
      const log = readFileSync(join(userData, 'logs', 'main.log'), 'utf8')
      const lines = log.split('\n').filter((l) => l.includes('okno: czerwony dymek'))
      console.log('DK.4 main.log lines:', JSON.stringify(lines))
      expect(red).not.toBe('')
      expect(lines.length).toBeGreaterThan(0)
      expect(lines.join('\n')).not.toContain(dir)
      expect(lines.join('\n')).not.toContain('Tajny')
    })
    expect(errors.filter((e) => !e.includes('czerwony') && !e.includes('[rd-dymek]'))).toEqual([])
  } finally {
    await app.close()
  }
})
