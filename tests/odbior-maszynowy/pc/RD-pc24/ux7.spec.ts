// RD-pc24: UX7.1 – the axis of „Dziś” opens with „teraz” in view (evening, 20:00), a card over the axis stays in view from its top, no jumps later.
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { settle, shot, tmp } from './helpers'

const geo = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('[data-testid="day-scroll"]') as HTMLElement
    const r = box.getBoundingClientRect()
    const now = (document.querySelector('[data-testid="marker-teraz"]') ?? document.querySelector('[data-testid="marker-now-chip"]')) as HTMLElement | null
    const card = document.querySelector('[data-testid="morning-plan"]') as HTMLElement | null
    const sticky = parseFloat(getComputedStyle(box).getPropertyValue('--sticky-head') || '0') || 0
    return {
      top: r.top,
      height: r.height,
      scrollTop: box.scrollTop,
      sticky,
      now: now ? now.getBoundingClientRect().top - r.top : null,
      card: card ? card.getBoundingClientRect().top - r.top : null
    }
  })

test('UX7.1 oś „Dziś” wieczorem – „teraz” na ok. 1/3 bez przewijania, po „Tydzień” i powrocie też; karta planu porannego widoczna od góry; brak skoków', async () => {
  const at = runDayAt(20 * 60)
  const dataDir = tmp('ux71')
  seedAwake(dataDir, [{ id: 'e1', categoryId: 'inne', startMin: 21 * 60, durationMin: 60, fixed: false, origin: 'user', note: '' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-e1')).toBeAttached({ timeout: 30_000 })
      await page.waitForTimeout(1200)
      // With the morning plan not approved: its card is in view from its top.
      const g0 = await geo(page)
      console.log('UX7.1 with card', JSON.stringify(g0))
      await shot(page, 'UX7.1-01-karta-planu')
      if (g0.card != null) expect(g0.card).toBeGreaterThanOrEqual(-1)
      // Through the morning plan to its end (check-in saved, boundary approved): the card goes.
      const morning = page.getByTestId('morning-plan')
      for (let i = 0; i < 8 && (await morning.isVisible().catch(() => false)); i++) {
        const next = morning.locator('button:visible:enabled').filter({ hasText: /^(Dalej|Pomiń|Zapisz|Zatwierdź)$/ }).last()
        if (!(await next.isVisible().catch(() => false))) break
        await next.click()
        await settle(page)
      }
      // „Tydzień” and back.
      await page.keyboard.press('Control+3')
      await expect(page.getByTestId('day-scroll')).toHaveCount(0)
      await page.evaluate(() => {
        const w = window as unknown as { __log: string[] }
        w.__log = []
        const t0 = performance.now()
        const seen = new WeakSet<Element>()
        new MutationObserver(() => {
          const mp = document.querySelector('[data-testid="morning-plan"]')
          const box = document.querySelector('[data-testid="day-scroll"]') as HTMLElement | null
          if (box && !seen.has(box)) {
            seen.add(box)
            box.addEventListener('scroll', () => w.__log.push(`${Math.round(performance.now() - t0)} scroll ${box.scrollTop}`))
          }
          w.__log.push(`${Math.round(performance.now() - t0)} mp=${mp ? (mp.getAttribute('data-prompt-card') ?? 'no') : 'none'} axis=${!!document.querySelector('[data-testid="timeline-axis"]')} teraz=${!!document.querySelector('[data-testid="marker-teraz"]')} top=${box?.scrollTop ?? '-'}`)
        }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-prompt-card'] })
      })
      await page.keyboard.press('Control+1')
      await expect(page.getByTestId('day-scroll')).toBeVisible()
      await page.waitForTimeout(1200)
      const g1 = await geo(page)
      console.log('UX7.1 after week', JSON.stringify(g1))
      const log = await page.evaluate(() => (window as unknown as { __log: string[] }).__log)
      console.log('UX7.1 focus', await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a ? `${a.tagName} ${a.dataset.testid ?? ''} ${a.innerText?.slice(0, 40) ?? ''}` : null }))
      console.log('UX7.1 mount log', JSON.stringify([...new Set(log)].slice(0, 40)))
      console.log('UX7.1 prompt cards', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-prompt-card]')].map((e) => (e as HTMLElement).dataset.testid ?? e.firstElementChild?.getAttribute('data-testid') ?? e.tagName))))
      console.log('UX7.1 markers', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid^="marker-"]')].map((e) => (e as HTMLElement).dataset.testid))))
      await shot(page, 'UX7.1-02-po-tygodniu')
      expect(g1.now).not.toBeNull()
      const visible = g1.height - g1.sticky
      const frac = (g1.now! - g1.sticky) / visible
      console.log('UX7.1 now fraction', frac.toFixed(3), 'morning card present', await morning.isVisible().catch(() => false))
      expect(g1.now!).toBeGreaterThan(0)
      expect.soft(g1.now!).toBeLessThan(g1.height)
      // Found: right after „Zatwierdź” of the morning plan, Ctrl+3 → Ctrl+1 opens „Dziś” at the card (the card still a prompt for ~300 ms at
      // mounting), and the axis stays there after the card stops asking – „teraz” far below the view.
      expect.soft(Math.abs(frac - 1 / 3)).toBeLessThan(0.08)
      // The same by the side menu's „Dziś”: „teraz” at a third.
      await page.keyboard.press('Control+3')
      await expect(page.getByTestId('day-scroll')).toHaveCount(0)
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('day-scroll')).toBeVisible()
      await page.waitForTimeout(1200)
      const gm = await geo(page)
      const fm = (gm.now! - gm.sticky) / (gm.height - gm.sticky)
      console.log('UX7.1 via menu', JSON.stringify(gm), 'fraction', fm.toFixed(3))
      await shot(page, 'UX7.1-02b-po-tygodniu-menu')
      expect(Math.abs(fm - 1 / 3)).toBeLessThan(0.08)
      // A scroll of your own, then a click on the axis: the axis does not move by itself.
      await page.mouse.move(500, 600)
      await page.mouse.wheel(0, 240)
      await page.waitForTimeout(800)
      const s1 = (await geo(page)).scrollTop
      await page.mouse.click(230, 700)
      await page.waitForTimeout(2500)
      const s2 = (await geo(page)).scrollTop
      console.log('UX7.1 scroll after wheel', gm.scrollTop, s1, s2)
      expect(s1).not.toBe(gm.scrollTop)
      expect(Math.abs(s2 - s1)).toBeLessThanOrEqual(1)
      await shot(page, 'UX7.1-03-po-przewinieciu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  // A new start on the same folder (the plan approved now): where does „teraz” stand at opening?
  const again = await launch({ env: { RD_DATA_DIR: dataDir }, now: at + 60_000 })
  try {
    await withMainLog(again.userData, async () => {
      await again.page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(again.page.getByTestId('block-e1')).toBeAttached({ timeout: 30_000 })
      await again.page.waitForTimeout(1500)
      const g = await geo(again.page)
      console.log('UX7.1 relaunch', JSON.stringify(g), 'fraction', ((g.now! - g.sticky) / (g.height - g.sticky)).toFixed(3))
      console.log('UX7.1 relaunch prompt cards', JSON.stringify(await again.page.evaluate(() => [...document.querySelectorAll('[data-prompt-card]')].map((e) => (e as HTMLElement).dataset.testid ?? e.firstElementChild?.getAttribute('data-testid') ?? e.tagName))))
      await shot(again.page, 'UX7.1-04-ponowne-uruchomienie')
      await again.page.keyboard.press('Control+3')
      await expect(again.page.getByTestId('day-scroll')).toHaveCount(0)
      await again.page.keyboard.press('Control+1')
      await again.page.waitForTimeout(1500)
      const h = await geo(again.page)
      console.log('UX7.1 relaunch after week', JSON.stringify(h), 'fraction', ((h.now! - h.sticky) / (h.height - h.sticky)).toFixed(3))
      await shot(again.page, 'UX7.1-05-ponowne-po-tygodniu')
    })
  } finally {
    await again.app.close()
  }
})
