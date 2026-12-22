// RD-pc25: UX7.2 (the axis of another day / a range without today from an hour before the wake), UX7.3 (boundary = maximum – one label),
// UX7.4 („+N” of the month says what it hides).
import { join } from 'node:path'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { addDays } from '../../../../src/shared/time/zone'
import { paths } from '../../../../src/shared/data/paths'
import { approveMorning, inBox, settle, shot, tmp, wait } from './helpers'

const HOUR = 66

const writeDay = (dir: string, date: string, value: Record<string, unknown>) => {
  const f = join(dir, paths.day(date))
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify({ schema: 1, date, ...value }, null, 2))
}

/** The week grid's scroll box: where the line `sel` (its centre) stands under the grid's sticky head. */
async function weekAt(page: Page, sel: string) {
  return page.evaluate((s) => {
    const el = document.querySelector<HTMLElement>(s)
    const grid = document.querySelector<HTMLElement>('[data-testid="week-grid"]')
    if (!el || !grid) return null
    let box: HTMLElement | null = null
    for (let p = grid.parentElement; p; p = p.parentElement) {
      const y = getComputedStyle(p).overflowY
      if (y === 'auto' || y === 'scroll') {
        box = p
        break
      }
    }
    if (!box) return null
    const head = document.querySelector<HTMLElement>('[data-testid="week-head"]')
    const r = el.getBoundingClientRect()
    const bt = box.getBoundingClientRect().top
    const headBottom = head ? head.getBoundingClientRect().bottom - bt : 0
    return { cy: Math.round(r.top + r.height / 2 - bt), top: Math.round(r.top - bt), scrollTop: Math.round(box.scrollTop), viewH: box.clientHeight, headBottom: Math.round(headBottom) }
  }, sel)
}

test('UX7.2 oś innego dnia i „3 dni” bez dziś od godziny przed pobudką; wczesna pobudka – karty zostają; po „Agendzie” oś na „teraz”; strzałki nie przewijają', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux72')
  const { today } = seedAwake(dir, [], { at })
  const y1 = addDays(today, -1)
  const y2 = addDays(today, -2)
  seedPlainDay(dir, y1, 8 * 60) // yesterday wake 08:00 → axis from 07:00
  seedPlainDay(dir, y2, 5 * 60) // early wake 05:00 → the axis begins at the hour before (T2000) – nothing to scroll
  for (const [d, w] of [[addDays(today, 1), 9 * 60], [addDays(today, 2), 10 * 60], [addDays(today, 3), 10 * 60], [addDays(today, 4), 10 * 60]] as const) seedPlainDay(dir, d, w)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('marker-teraz')).toBeAttached({ timeout: 30_000 })
      await wait(800)
      const now = await inBox(page, '[data-testid="marker-teraz"]')
      console.log('UX7.2 today teraz', JSON.stringify(now))
      // „Dziś” of today: the morning plan (a card that asks) stops the page at its top – logged only, not part of UX7.2.
      // „‹” – yesterday (wake 08:00): the axis from 07:00 – the wake line one hour under the top (under the sticky head).
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('marker-teraz')).toHaveCount(0, { timeout: 30_000 })
      await expect(page.getByTestId('marker-pobudka')).toBeAttached({ timeout: 30_000 })
      await wait(800)
      const yw = await inBox(page, '[data-testid="marker-pobudka"]')
      console.log('UX7.2 yesterday wake', JSON.stringify(yw))
      expect(yw!.scrollTop).toBeGreaterThan(0)
      expect(Math.abs(yw!.y - yw!.reserved - HOUR)).toBeLessThanOrEqual(8)
      await shot(page, 'UX7.2-01-wczoraj-od-7')
      // The day before (wake 04:15): the axis begins at or after the hour before – the page's top, the cards over the axis stay.
      await page.getByTestId('day-prev').click()
      await expect(page.getByTestId('day-title')).toContainText(`${y2.slice(8)}.${y2.slice(5, 7)}.`, { timeout: 30_000 })
      await wait(800)
      const early = await inBox(page, '[data-testid="marker-pobudka"]')
      console.log('UX7.2 early wake', JSON.stringify(early), 'axis', JSON.stringify(await inBox(page, '[data-testid="timeline-axis"]')))
      await shot(page, 'UX7.2-02-wczesna-pobudka')
      await page.evaluate(() => {
        const b = document.querySelector('[data-testid="day-scroll"]')!
        b.scrollTop = 0
      })
      await shot(page, 'UX7.2-02b-wczesna-pobudka-gora')
      expect(early!.scrollTop).toBe(0)

      // „3 dni”: today in the middle – „teraz”; the arrows do not scroll the axis.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-3days').click()
      await expect(page.getByTestId(`week-now-${today}`)).toBeAttached({ timeout: 30_000 })
      await wait(800)
      const three = await weekAt(page, `[data-testid="week-now-${today}"]`)
      console.log('UX7.2 3days teraz', JSON.stringify(three))
      expect(three!.cy - three!.headBottom).toBeGreaterThan(30)
      expect(three!.cy).toBeLessThan(three!.viewH * 0.65)
      // PgDn instead of a click on „›” (T6325): Playwright scrolls the page to an element before clicking it, which reads as
      // „the arrow scrolled the axis”; the key changes the period without that.
      await page.keyboard.press('PageDown')
      await page.keyboard.press('PageDown')
      await expect(page.getByTestId('three-title')).toHaveAttribute('data-middle', addDays(today, 2))
      await expect(page.getByTestId('three-loading')).toHaveCount(0, { timeout: 30_000 })
      await wait(1200)
      const afterArrows = await weekAt(page, '[data-testid="week-hour-720"]')
      console.log('UX7.2 3days after arrows', JSON.stringify(afterArrows))
      await shot(page, 'UX7.2-03a-3dni-po-strzalkach')
      expect.soft(afterArrows!.scrollTop, '3 dni: 2 × PgDn („›”) nie przewija osi').toBe(three!.scrollTop)
      // A range without today opened anew (another page and back – the period is remembered): from an hour before the earliest wake (09:00 → 08:00).
      await page.getByTestId('nav-stats').click()
      await expect(page.getByTestId('week')).toHaveCount(0)
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('three-title')).toHaveAttribute('data-middle', addDays(today, 2), { timeout: 30_000 })
      await expect(page.getByTestId('week-hour-480')).toBeAttached({ timeout: 30_000 })
      await wait(800)
      const h8 = await weekAt(page, '[data-testid="week-hour-480"]')
      console.log('UX7.2 3days no today h8', JSON.stringify(h8))
      expect(h8!.scrollTop).toBeGreaterThan(0)
      expect(Math.abs(h8!.cy - h8!.headBottom)).toBeLessThanOrEqual(10)
      await shot(page, 'UX7.2-03-3dni-bez-dzis-od-8')
      // „Tydzień” (the week with today) – „teraz”.
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId(`week-now-${today}`)).toBeAttached({ timeout: 30_000 })
      await wait(800)
      const wk = await weekAt(page, `[data-testid="week-now-${today}"]`)
      console.log('UX7.2 week teraz', JSON.stringify(wk))
      expect(wk!.cy - wk!.headBottom).toBeGreaterThan(30)
      expect(wk!.cy).toBeLessThan(wk!.viewH * 0.65)
      // Scrolled away by hand, then „Agenda” and back: the axis stands on „teraz” again.
      await page.mouse.move(700, 600)
      await page.mouse.wheel(0, 900)
      await wait(400)
      await page.getByTestId('week-mode-agenda').click()
      await expect(page.locator('[data-testid^="agenda-day-"]').first()).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('week-mode-week').click()
      await expect(page.getByTestId(`week-now-${today}`)).toBeAttached({ timeout: 30_000 })
      await wait(800)
      const back = await weekAt(page, `[data-testid="week-now-${today}"]`)
      console.log('UX7.2 week after agenda', JSON.stringify(back))
      expect(Math.abs(back!.scrollTop - wk!.scrollTop)).toBeLessThanOrEqual(4)
      await shot(page, 'UX7.2-04-tydzien-po-agendzie')
      // The week's arrows do not scroll the axis.
      await page.keyboard.press('PageDown')
      await expect(page.getByTestId(`week-now-${today}`)).toHaveCount(0, { timeout: 30_000 })
      await expect(page.getByTestId('week-loading')).toHaveCount(0, { timeout: 30_000 })
      await wait(1200)
      const nx = await weekAt(page, '[data-testid="week-hour-720"]')
      console.log('UX7.2 week next', JSON.stringify(nx))
      await shot(page, 'UX7.2-05-tydzien-nastepny')
      expect.soft(nx!.scrollTop, 'tydzień: PgDn („›”) nie przewija osi').toBe(back!.scrollTop)
      await page.keyboard.press('PageUp')
      await expect(page.getByTestId(`week-now-${today}`)).toBeAttached({ timeout: 30_000 })
      await expect(page.getByTestId('week-loading')).toHaveCount(0, { timeout: 30_000 })
      await wait(1200)
      const pv = await weekAt(page, '[data-testid="week-hour-720"]')
      console.log('UX7.2 week prev', JSON.stringify(pv))
      expect.soft(pv!.scrollTop, 'tydzień: PgUp („‹”) nie przewija osi').toBe(back!.scrollTop)
      // The arrow itself: Playwright scrolls to an element before clicking it, so the arrow is brought into view first and the
      // axis measured after that – the click alone must not move it (T2005).
      await page.getByTestId('week-next').scrollIntoViewIfNeeded()
      const before = await weekAt(page, '[data-testid="week-hour-720"]')
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId(`week-now-${today}`)).toHaveCount(0, { timeout: 30_000 })
      await expect(page.getByTestId('week-loading')).toHaveCount(0, { timeout: 30_000 })
      await wait(1200)
      const clicked = await weekAt(page, '[data-testid="week-hour-720"]')
      console.log('UX7.2 week arrow click', JSON.stringify({ before, clicked }))
      expect.soft(clicked!.scrollTop, 'tydzień: klik „›” nie przewija osi').toBe(before!.scrollTop)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX7.3 propozycja granicy na godzinie maksimum – jeden napis „propozycja · maksimum 19:00”, po zatwierdzeniu „granica · maksimum 19:00”', async () => {
  const at = runDayAt(10 * 60)
  const dir = tmp('ux73')
  // A work block running to 18:50: end + buffer is past 19:00 – the proposal caps at the maximum.
  const { today } = seedAwake(dir, [{ id: 'w', categoryId: 'analiza', startMin: 17 * 60, durationMin: 110, fixed: true, origin: 'user', note: '' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const merged = page.getByTestId('marker-propozycja')
      await expect(merged).toBeAttached({ timeout: 30_000 })
      await expect(merged).toContainText('propozycja · maksimum 19:00')
      await expect(page.getByTestId('marker-maksimum')).toHaveCount(1)
      await expect(page.getByTestId('marker-granica')).toHaveCount(0)
      const texts = await page.locator('[data-testid^="marker-"]').allTextContents()
      console.log('UX7.3 markers', JSON.stringify(texts))
      expect(texts.filter((t) => t.includes('maksimum')).length).toBe(1)
      await merged.scrollIntoViewIfNeeded()
      await settle(page)
      await shot(page, 'UX7.3-01-propozycja-maksimum')
      // Approve the boundary (the morning plan's „Zatwierdź”).
      await approveMorning(page)
      const g = page.getByTestId('marker-granica')
      await expect(g).toContainText('granica · maksimum 19:00', { timeout: 15_000 })
      await expect(page.getByTestId('marker-propozycja')).toHaveCount(0)
      const after = await page.locator('[data-testid^="marker-"]').allTextContents()
      expect(after.filter((t) => t.includes('maksimum')).length).toBe(1)
      await g.scrollIntoViewIfNeeded()
      await settle(page)
      await shot(page, 'UX7.3-02-granica-maksimum')
      void today
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX7.4 „+N” w miesiącu: „+2 bloki”/„+1 blok”, mieszane „+N pozycje” z rozbiciem w podpowiedzi', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux74')
  const { today } = seedAwake(dir, [], { at })
  const d1 = addDays(today, 1)
  const d2 = addDays(today, 2)
  const d3 = addDays(today, 3)
  const blk = (id: string, h: number) => ({ id, categoryId: 'inne', startMin: h * 60, durationMin: 45, fixed: true, origin: 'user', note: '' })
  // seedPlainDay answers every session „nie”; the blocks added to its file.
  const plain = (d: string, blocks: unknown[]) => {
    seedPlainDay(dir, d, 7 * 60)
    const f = join(dir, paths.day(d))
    const v = JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>
    writeFileSync(f, JSON.stringify({ ...v, blocks }, null, 2))
  }
  plain(d1, [8, 9, 10, 11, 12].map((h) => blk(`a${h}`, h)))
  plain(d2, [8, 9, 10, 11].map((h) => blk(`b${h}`, h)))
  // d3: the type's sessions left unanswered (planned) + 4 blocks – a mix.
  writeDay(dir, d3, { dayType: 'zwykly', wakeMin: 7 * 60, blocks: [13, 14, 15, 16].map((h) => blk(`c${h}`, h)) })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('month-grid')).toBeVisible({ timeout: 30_000 })
      const res: Record<string, { text: string | null; title: string | null; bars: number }> = {}
      for (const d of [d1, d2, d3]) {
        if (d.slice(0, 7) !== today.slice(0, 7)) {
          const t = await page.getByTestId('month-title').textContent()
          if (!(await page.getByTestId(`month-more-${d}`).count())) {
            await page.getByTestId('month-next').click()
            await expect(page.getByTestId('month-title')).not.toHaveText(t!)
          }
        }
        const more = page.getByTestId(`month-more-${d}`)
        await expect(more).toBeVisible({ timeout: 30_000 })
        const cell = page.getByTestId(`day-${d}`)
        const bars = await page.getByTestId(`month-bar-${d}`).count()
        res[d] = { text: await more.textContent(), title: (await more.getAttribute('title')) ?? (await cell.getAttribute('title')), bars }
      }
      console.log('UX7.4', JSON.stringify(res))
      expect(res[d1].text).toBe('+2 bloki')
      expect(res[d2].text).toBe('+1 blok')
      expect(res[d3].text).toMatch(/^\+\d+ pozycj[ei]$/)
      await page.getByTestId(`month-more-${d3}`).hover()
      await wait(700)
      await shot(page, 'UX7.4-01-miesiac-plus-n')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
