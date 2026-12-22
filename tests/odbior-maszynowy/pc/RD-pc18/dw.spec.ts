// RD-pc18: 1.61.0-DW.1 („Tydzień” – hours whole or none, „regeneracja … (minimum …)”, „granica: —”), DW.2 (narrow „Dziś” – the panel over the axis),
// DW.3 (the keyboard on the axis: Tab, ↑ / ↓, Enter, Esc, arrows in a text field, Shift+↓, Home).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { placeLogical } from '../../../../src/shared/time/day'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { plAt, shot, tmpData } from './helpers'

// A Thursday: Monday–Wednesday of the week are past days without data.
const AT = plAt('2026-12-17T15:00')
const MONDAY = '2026-12-14'

const b = (id: string, h: number, m: number, dur: number, cat: string, extra: Record<string, unknown> = {}) => ({ id, categoryId: cat, startMin: h * 60 + m, durationMin: dur, fixed: false, origin: 'user', ...extra })

async function start(width: number): Promise<{ app: Awaited<ReturnType<typeof launch>>['app']; page: Page; userData: string; today: string }> {
  const dataDir = tmpData('dw')
  const { today } = seedAwake(
    dataDir,
    [
      b('h1', 5, 0, 15, 'analiza', { name: 'Krótki pierwszy' }),
      b('h2', 5, 0, 15, 'nauka', { name: 'Krótki drugi', alongside: 'h1' }),
      b('p1', 6, 0, 90, 'analiza', { name: 'Raport miesięczny' }),
      b('p2', 6, 0, 90, 'nauka', { name: 'Kurs angielskiego', alongside: 'p1' }),
      b('a1', 8, 0, 60, 'analiza', { name: 'Raport tygodniowy' }),
      b('a2', 9, 30, 60, 'nauka', { name: 'Kurs angielskiego' }),
      b('a3', 11, 0, 60, 'projekty', { name: 'Ogród na balkonie' }),
      b('a4', 13, 0, 60, 'inne', { name: 'Rozmowa kwartalna' }),
      b('a5', 16, 0, 60, 'analiza', { name: 'Przegląd notatek' })
    ],
    { at: AT }
  )
  // Monday and Tuesday: the computer was used (presence), nothing else – no confirmed end of work, so „granica: —”.
  for (const day of [MONDAY, '2026-12-15']) {
    const blk = { id: `w-${day}`, categoryId: 'analiza', name: 'Praca', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user' }
    seedPlainDay(dataDir, day)
    const dayFile = join(dataDir, 'days', day.slice(0, 4), `${day}.json`)
    const dj = JSON.parse(readFileSync(dayFile, 'utf8'))
    writeFileSync(dayFile, JSON.stringify({ ...dj, blocks: [blk] }, null, 2))
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra })
    const lines = [
      ev('presence.first', 'meta', placeLogical(day, 7 * 60)),
      ev('block.start', 'timer', placeLogical(day, 9 * 60), { block: blk.id, bg: false, planned: blk, how: 'click' }),
      ev('block.end', 'timer', placeLogical(day, 10 * 60), { block: blk.id })
    ]
    mkdirSync(join(dataDir, 'log', day.slice(0, 4), day), { recursive: true })
    writeFileSync(join(dataDir, 'log', day.slice(0, 4), day, 'seed.jsonl'), lines.join('\n') + '\n')
  }
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir, RD_WORK_AREA: `${width}x800` }, now: AT })
  return { app, page, userData, today }
}

for (const width of [1280, 860]) {
  test(`1.61.0-DW.1 – „Tydzień” przy ${width} px`, async () => {
    const { app, page, userData, today } = await start(width)
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-week').click()
        await expect(page.getByTestId(`week-block-${today}-a1`)).toBeVisible({ timeout: 30_000 })
        const rows = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('[data-testid^="week-hours-"]')].map((r) => {
            const t = r.querySelector<HTMLElement>('[data-tile-time]')
            const tile = r.closest<HTMLElement>('[data-testid^="week-block-"]')
            return {
              id: r.getAttribute('data-testid'),
              hidden: t?.hasAttribute('data-hidden') ?? null,
              text: t?.textContent ?? '',
              cut: !t?.hasAttribute('data-hidden') && r.scrollWidth > r.clientWidth + 1,
              ellipsis: /…/.test(t?.textContent ?? ''),
              title: tile?.getAttribute('title') ?? ''
            }
          })
        )
        console.log(JSON.stringify(rows))
        expect(rows.length).toBeGreaterThan(0)
        expect(rows.filter((r) => r.cut || r.ellipsis)).toEqual([])
        // Every shown hour is whole (HH:MM–HH:MM); a hidden one is in the tile's hint.
        for (const r of rows) {
          if (!r.hidden) expect(r.text).toMatch(/\d\d:\d\d/)
          expect(r.title).toMatch(/\d\d:\d\d–\d\d:\d\d/)
        }
        await expect(page.getByTestId(`week-regen-${today}`)).toHaveText(/^regeneracja\s\d+\smin(\s✓)?\s\(minimum\s\d+\)$/)
        const heads = await page.locator('[data-testid^="week-regen-"]').allTextContents()
        expect(heads.join(' | ')).not.toMatch(/ z \d+ min/)
        const mon = page.getByTestId(`week-boundary-${MONDAY}`)
        await expect(mon).toContainText('granica: —')
        const title = await mon.getAttribute('title')
        expect(title && title.length > 15).toBe(true)
        console.log('heads', heads, 'monday title', title)
        await page.getByTestId(`week-block-${today}-p2`).hover()
        await shot(page, `1.61.0-DW.1-${width}`)
      })
    } finally {
      await app.close()
    }
  })
}

test('1.61.0-DW.2 – „Dziś” przy 860 px: panel nad osią, klik w inny blok, Esc', async () => {
  const { app, page, userData } = await start(860)
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-a2')).toBeVisible({ timeout: 30_000 })
      const win = await page.evaluate(() => window.innerWidth)
      await page.getByTestId('block-a2').scrollIntoViewIfNeeded()
      await shot(page, '1.61.0-DW.2-01-bez-panelu')
      await openBlock(page.getByTestId('block-a2'))
      const editor = page.getByTestId('block-editor')
      await expect(editor).toBeVisible()
      const axis = (await page.getByTestId('timeline-axis').boundingBox())!
      const panel = (await editor.boundingBox())!
      console.log('win', win, 'axis', axis, 'panel', panel)
      expect(axis.width).toBeGreaterThan(0.55 * win)
      expect(panel.x).toBeGreaterThan(axis.x)
      // Names of the blocks not cut to a few letters: the visible part of each name of the axis is wider than 60 px.
      const names = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-axis="true"] [data-tile-id]')].map((t) => ({ id: t.dataset.tileId, w: Math.round(t.getBoundingClientRect().width) }))
      )
      console.log('tiles', JSON.stringify(names))
      expect(names.filter((n) => n.w < 150 && !['h1', 'h2', 'p1', 'p2'].includes(n.id!))).toEqual([])
      await shot(page, '1.61.0-DW.2-02-panel-nad-osia')
      await openBlock(page.getByTestId('block-a3'))
      await expect(page.getByTestId('block-a3')).toHaveAttribute('data-selected', 'true')
      await expect(editor).toBeVisible()
      await shot(page, '1.61.0-DW.2-03-inny-blok')
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)
      // The block that was under the panel can be clicked again after it closes.
      await openBlock(page.getByTestId('block-a2'))
      await expect(page.getByTestId('block-a2')).toHaveAttribute('data-selected', 'true')
      await page.keyboard.press('Escape')
      await shot(page, '1.61.0-DW.2-04-po-esc')
    })
  } finally {
    await app.close()
  }
})

test('1.61.0-DW.3 – klawiatura na osi „Dziś”', async () => {
  const { app, page, userData } = await start(1280)
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('block-a1')).toBeVisible({ timeout: 30_000 })
      if (await page.getByTestId('morning-toggle').count()) await page.getByTestId('morning-toggle').click()
      await page.getByTestId('menu-hide').focus()
      const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.tileId ?? null)
      let steps = 0
      for (; steps < 30; steps++) {
        await page.keyboard.press('Tab')
        if (await focused()) break
      }
      const first = await focused()
      console.log('tabs to axis', steps, 'first', first)
      expect(first).not.toBeNull()
      await shot(page, '1.61.0-DW.3-01-obrys-na-bloku')
      // ↓ a few times: the next blocks, each with its panel open.
      const order: string[] = []
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('ArrowUp')
        order.push((await focused())!)
      }
      console.log('up order', order)
      expect(new Set(order).size).toBe(3)
      await expect(page.getByTestId(`block-${order[2]}`)).toHaveAttribute('data-selected', 'true')
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const scrollY = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)
      await page.keyboard.press('ArrowDown')
      expect(await focused()).toBe(order[1])
      await shot(page, '1.61.0-DW.3-02-strzalki-panel')
      // Arrows in a text field of the panel stay in the field.
      const name = page.getByTestId('block-editor').locator('input[type="text"], input:not([type]), textarea').first()
      await name.focus()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowUp')
      await expect(page.getByTestId(`block-${order[1]}`)).toHaveAttribute('data-selected', 'true')
      expect(await page.evaluate(() => document.activeElement?.tagName)).toMatch(/INPUT|TEXTAREA/)
      // Keyboard only, as a person: back on the tile (Shift+Tab out of the field until a tile has the focus), Enter, Esc, then Tab on.
      const desc = () => page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a ? `${a.tagName} ${a.getAttribute('data-testid')} tile=${a.dataset.tileId ?? a.closest<HTMLElement>('[data-tile-id]')?.dataset.tileId ?? '-'} cost=${a.hasAttribute('data-cost-of')}` : 'none' })
      await page.getByTestId(`block-${order[1]}`).focus()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('block-editor')).toBeVisible()
      console.log('after Enter', await desc())
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      console.log('after Esc', await desc())
      const stopsNow = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-axis="true"] [data-tile-id]')].filter((t) => t.tabIndex === 0).map((t) => `${t.dataset.tileId} sel=${t.dataset.selected ?? '-'}`).join(',') + ' costs:' + [...document.querySelectorAll<HTMLElement>('[data-axis="true"] [data-cost-of]')].filter((c) => c.tabIndex >= 0).map((c) => c.closest<HTMLElement>('[data-tile-id]')?.dataset.tileId).join(','))
      console.log('stops after Esc', await stopsNow())
      await shot(page, '1.61.0-DW.3-03a-po-esc')
      await page.keyboard.press('Tab')
      const afterEsc = await desc()
      console.log('after Tab', afterEsc)
      await shot(page, '1.61.0-DW.3-03b-tab-po-esc')
      // Expected: the cost of this block (order[1]). Seen: the tile of the axis' default stop (BUG – soft, to go on).
      expect.soft(afterEsc, 'po Esc następny Tab ma trafić w koszt tego bloku').toContain(`tile=${order[1]} cost=true`)
      await page.keyboard.press('Tab')
      console.log('after Tab2', await desc())
      await page.keyboard.press('Tab')
      console.log('after Tab3', await desc())
      // The same with the panel open (no Esc): Tab from the tile – its cost, then out of the axis.
      await page.getByTestId(`block-${order[1]}`).focus()
      await page.keyboard.press('Enter')
      await page.getByTestId(`block-${order[1]}`).focus()
      await page.keyboard.press('Tab')
      expect(await desc()).toContain(`tile=${order[1]} cost=true`)
      await shot(page, '1.61.0-DW.3-03-tab-koszt')
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => document.activeElement?.closest('[data-axis="true"]') != null)).toBe(false)
      await page.keyboard.press('Escape')
      // Shift+↓ extends the selection; Home goes back to today.
      await openBlock(page.getByTestId('block-a2'))
      await page.getByTestId('block-a2').focus()
      await page.keyboard.press('Shift+ArrowDown')
      const selected = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-axis="true"] [data-tile-id][data-marked="true"]')].map((t) => t.dataset.tileId))
      console.log('shift+down selected', selected, 'scroll before', scrollY)
      expect(selected).toEqual(['a2', 'a3'])
      await expect(page.getByTestId('axis-selection')).toContainText('Zaznaczone: 2')
      await shot(page, '1.61.0-DW.3-04-shift-strzalka')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // PgDn – the next day; Home – back to today.
      const dateOf = () => page.getByTestId('today').getAttribute('data-date')
      const before = await page.locator('[data-testid="day-title"], h1, h2').first().textContent()
      await page.mouse.click(5, 300)
      await page.keyboard.press('PageDown')
      await page.waitForTimeout(500)
      const next = await page.locator('[data-testid="day-title"], h1, h2').first().textContent()
      await page.keyboard.press('Home')
      await page.waitForTimeout(500)
      const back = await page.locator('[data-testid="day-title"], h1, h2').first().textContent()
      console.log('title', before, '| PgDn', next, '| Home', back, await dateOf())
      expect(next).not.toBe(before)
      expect(back).toBe(before)
    })
  } finally {
    await app.close()
  }
})
