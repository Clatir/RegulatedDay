// EN1–EN3: energy beside the axis of „Dziś” (lanes, D500 → D1032 option) and the strip of „Tydzień” / „3 dni” (D500, D422).
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { blk, NO_SESSIONS, plusDays, seedFolder, shot } from './helpers'

const AT = runDayAt(15 * 60)

function seed(prefix: string, checkin: boolean, days: (today: string) => Record<string, Record<string, unknown>>) {
  const today = logicalDayOf(AT)
  return seedFolder(prefix, AT, { checkin, days: days(today) })
}

test('EN1 pasy G·E·B·C przy osi „Dziś” (opcja D1032) – kreska rezerwy, jaśniej poniżej, liczby przy „teraz”, podpowiedź, legenda', async () => {
  const { dir } = seed('en1', true, (today) => ({
    [today]: {
      dayType: 'zwykly',
      wakeMin: 240,
      sessions: NO_SESSIONS,
      blocks: [
        blk('a1', 9 * 60, 120, 'analiza', { name: 'Analiza rynku', costs: { head: 40, emotions: 10, senses: 20, body: 0 } }),
        blk('a2', 15 * 60 + 30, 120, 'analiza', { name: 'Raport', costs: { head: 40, emotions: 20, senses: 30, body: 0 } }),
        blk('a3', 18 * 60, 60, 'nauka', { name: 'Kurs', costs: { head: 20, emotions: 5, senses: 10, body: 0 } })
      ]
    }
  }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-a2')).toBeVisible({ timeout: 30_000 })
      // Default (D1032): no lanes beside the axis, the bands B+ over it.
      await expect(page.getByTestId('energy-bands')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('energy-track')).toHaveCount(0)
      await shot(page, 'EN1-1-domyslnie-pasy-B+')
      // The option of the lanes beside the axis.
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      const track = page.getByTestId('energy-track')
      await expect(track).toBeVisible({ timeout: 15_000 })
      for (const p of ['head', 'emotions', 'senses', 'body']) {
        await expect(track.getByTestId(`energy-lane-${p}`)).toHaveCount(1)
        await expect(track.getByTestId(`energy-reserve-${p}`)).toHaveCount(1)
      }
      // Lighter below the reserve: the full bar is clipped to above the reserve, the lighter one under it.
      const op = await track.evaluate((el) => {
        const full = el.querySelector('[data-testid="energy-bar-full-head"]')!.getAttribute('opacity')
        const below = el.querySelector('[data-testid="energy-bar-head"]')!.getAttribute('opacity')
        return { full: Number(full), below: Number(below) }
      })
      expect(op.below).toBeLessThan(op.full)
      // The numbers at „now” centred on the line – the line in the middle of the view (under the stuck bands B+ nothing takes the pointer).
      const nl0 = (await track.getByTestId('energy-now-line').boundingBox())!
      await page.getByTestId('day-scroll').evaluate((el, dy) => void (el.scrollTop += dy), nl0.y - 600)
      await page.waitForTimeout(300)
      const nowLine = await track.getByTestId('energy-now-line').boundingBox()
      const chips: { y: number; text: string }[] = []
      for (const p of ['head', 'emotions', 'senses', 'body']) {
        const c = track.getByTestId(`energy-now-${p}`)
        await expect(c).toBeVisible()
        const b = (await c.boundingBox())!
        chips.push({ y: b.y + b.height / 2, text: (await c.textContent())!.trim() })
      }
      for (const c of chips) expect(Math.abs(c.y - nowLine!.y)).toBeLessThan(4)
      // Hover at the „now” line: the hint's numbers equal the chips.
      const tb = (await track.boundingBox())!
      const at = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-testid]')?.getAttribute('data-testid'), [tb.x + tb.width / 2, nowLine!.y])
      test.info().annotations.push({ type: 'pod kursorem', description: String(at) })
      await page.mouse.move(tb.x + tb.width / 2 - 5, nowLine!.y - 5)
      await page.mouse.move(tb.x + tb.width / 2, nowLine!.y, { steps: 3 })
      const hover = page.getByTestId('energy-hover')
      await expect(hover).toBeVisible()
      const hoverText = (await hover.textContent())!
      expect(hoverText).toMatch(/^\d\d:\d\d · głowa \d+ · emocje \d+ · bodźce \d+ · ciało \d+/)
      await shot(page, 'EN1-2-pasy-przy-osi-hover-teraz')
      const nums = hoverText.match(/głowa (\d+) · emocje (\d+) · bodźce (\d+) · ciało (\d+)/)!.slice(1)
      expect(chips.map((c) => c.text)).toEqual(nums)
      // Hover lower: another hour and numbers.
      await page.mouse.move(tb.x + tb.width / 2, nowLine!.y + 200)
      await expect(hover).toBeVisible()
      // Legend under „?”.
      await page.mouse.move(10, 10)
      await page.getByTestId('energy-legend-toggle').first().click()
      const legend = page.getByTestId('energy-legend')
      await expect(legend).toContainText('energia 0–100')
      await expect(legend).toContainText('G głowa')
      await expect(legend).toContainText('E emocje')
      await expect(legend).toContainText('B bodźce')
      await expect(legend).toContainText('rezerwa')
      await expect(legend).toContainText('jaśniej – na rezerwie albo niżej')
      await shot(page, 'EN1-3-legenda')
      // The letters stay on top while scrolling.
      await page.getByTestId('day-scroll').evaluate((el) => void (el.scrollTop += 400))
      await page.waitForTimeout(300)
      await shot(page, 'EN1-4-po-przewinieciu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('EN2 pasek energii w „Tygodniu” i „3 dniach” – najsłabsza pula, jutro „przyjęte”, wczoraj bez paska, podpowiedź w niedzieli, legenda', async () => {
  const today = logicalDayOf(AT)
  const tomorrow = plusDays(today, 1)
  const yesterday = plusDays(today, -1)
  const { dir } = seed('en2', true, () => ({
    [today]: {
      dayType: 'zwykly',
      wakeMin: 240,
      sessions: NO_SESSIONS,
      blocks: [blk('t1', 16 * 60, 120, 'analiza', { name: 'Raport', costs: { head: 60, emotions: 10, senses: 30, body: 0 } }), blk('t2', 19 * 60, 60, 'inne', { name: 'Zakupy' })]
    },
    [tomorrow]: { dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [blk('j1', 10 * 60, 90, 'analiza', { name: 'Analiza jutro' })] },
    [yesterday]: { dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [blk('w1', 10 * 60, 60, 'inne', { name: 'Wczoraj' })] }
  }))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir, RD_WORK_AREA: '1400x900' }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await expect(page.locator('[data-testid^="week-col-"]')).toHaveCount(7, { timeout: 30_000 })
      const strip = page.getByTestId(`week-energy-${today}`)
      await expect(strip).toBeVisible({ timeout: 30_000 })
      await expect(strip).not.toHaveAttribute('data-assumed', 'true')
      await expect(page.getByTestId(`week-blocks-${today}`)).toHaveCSS('left', '6px')
      // Blocks right of the strip – nothing covers them.
      const sb = (await strip.boundingBox())!
      const tile = page.getByTestId(`week-block-${today}-t1`)
      if (await tile.count()) {
        const bb = (await tile.boundingBox())!
        expect(bb.x).toBeGreaterThanOrEqual(sb.x + sb.width - 0.5)
      }
      // The weakest pool: hover at a few heights – the strip's colour pool at that place equals the lowest number in the hint.
      const rects = await strip.locator('rect[data-pool]').evaluateAll((els) => els.map((e) => ({ pool: e.getAttribute('data-pool'), state: e.getAttribute('data-state'), y: Number(e.getAttribute('y')), h: Number(e.getAttribute('height')) })))
      expect(rects.length).toBeGreaterThan(0)
      const hit = page.getByTestId(`week-energy-hit-${today}`)
      const hb = (await hit.boundingBox())!
      const names: Record<string, string> = { head: 'głowa', emotions: 'emocje', senses: 'bodźce', body: 'ciało' }
      let checked = 0
      for (const r of rects.filter((x) => x.h > 6).slice(0, 6)) {
        const y = hb.y + r.y + r.h / 2
        if (y < 140 || y > 880) continue
        await page.mouse.move(hb.x + 2, y)
        const hv = page.getByTestId(`week-energy-hover-${today}`)
        if (!(await hv.isVisible().catch(() => false))) continue
        const t = (await hv.textContent())!
        const vals = Object.entries(names).map(([p, n]) => [p, Number(t.match(new RegExp(`${n} (\\d+)`))?.[1] ?? NaN)] as const).filter(([, v]) => !Number.isNaN(v))
        const min = Math.min(...vals.map(([, v]) => v))
        const weakest = vals.filter(([, v]) => v === min).map(([p]) => p)
        expect(weakest, `pasek ${r.pool} przy „${t}”`).toContain(r.pool)
        checked++
      }
      expect(checked).toBeGreaterThan(0)
      await page.mouse.move(hb.x + 2, hb.y + rects[rects.length - 1]!.y + 2)
      await shot(page, 'EN2-1-tydzien-hover-dzis')
      // Sunday at the right edge: the hint whole, left of the strip.
      const sunday = plusDays(today, 6)
      const sun = page.getByTestId(`week-energy-hit-${sunday}`)
      await expect(page.getByTestId(`week-energy-${sunday}`)).toHaveAttribute('data-assumed', 'true')
      const sunB = (await sun.boundingBox())!
      await page.mouse.move(sunB.x + 2, sunB.y + Math.min(400, sunB.height / 2))
      const sh = page.getByTestId(`week-energy-hover-${sunday}`)
      await expect(sh).toBeVisible()
      const shb = (await sh.boundingBox())!
      const vw = page.viewportSize()!.width
      expect(shb.x).toBeGreaterThanOrEqual(0)
      expect(shb.x + shb.width).toBeLessThanOrEqual(vw)
      await shot(page, 'EN2-2-niedziela-hover')
      // The legend over the columns.
      const legend = page.getByTestId('week-energy-legend')
      if (!(await legend.isVisible().catch(() => false))) await page.getByTestId('week-energy-legend-toggle').click()
      await expect(legend).toContainText('energia 0–100')
      const legendText = (await legend.textContent())!
      // „3 dni”: yesterday without a strip, today full, tomorrow lighter with „przyjęte”.
      await page.getByTestId('week-mode-3days').click()
      await expect(page.locator('[data-testid^="week-col-"]')).toHaveCount(3)
      await expect(page.getByTestId(`week-energy-${yesterday}`)).toHaveCount(0)
      await expect(page.getByTestId(`week-blocks-${yesterday}`)).not.toHaveCSS('left', '6px')
      await expect(page.getByTestId(`week-energy-${today}`)).toBeVisible()
      await expect(page.getByTestId(`week-energy-${tomorrow}`)).toHaveAttribute('data-assumed', 'true', { timeout: 30_000 })
      await expect(page.getByTestId(`week-energy-assumed-${tomorrow}`)).toHaveText('przyjęte')
      const opa = async (d: string) => Number(await page.getByTestId(`week-energy-${d}`).locator('rect[data-state="ok"]').first().getAttribute('opacity'))
      expect(await opa(tomorrow)).toBeLessThan(await opa(today))
      await shot(page, 'EN2-3-trzy-dni')
      // The drop preview stands where the blocks are: hold tomorrow's block and move it down a little.
      const jt = page.getByTestId(`week-block-${tomorrow}-j1`)
      if (await jt.count()) {
        const jb = (await jt.boundingBox())!
        await page.mouse.move(jb.x + 20, jb.y + 10)
        await page.mouse.down()
        for (let i = 1; i <= 8; i++) await page.mouse.move(jb.x + 20, jb.y + 10 + i * 8)
        const drop = page.getByTestId('week-drop')
        if (await drop.isVisible().catch(() => false)) {
          const db = (await drop.boundingBox())!
          const stripB = (await page.getByTestId(`week-energy-${tomorrow}`).boundingBox())!
          expect(db.x).toBeGreaterThanOrEqual(stripB.x + stripB.width - 0.5)
          await shot(page, 'EN2-4-podglad-przeciagania')
        }
        await page.keyboard.press('Escape')
        await page.mouse.up()
      }
      test.info().annotations.push({ type: 'legenda', description: legendText })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
