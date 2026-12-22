// RD-tel02 TEL-8.6: „Rozmiar tekstu” 100 / 115 / 130 % – at once, nothing cut or scrolling sideways on „Dziś”, „Sprawy” and the block's
// sheet; kept across a start, without a flash of the old size.
import { expect, test, type Page } from '@playwright/test'
import { prepare, connect, closeAll, shot, textSize, sideOverflow, outOfScreen, foldMorning } from './helpers'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

const scale = (page: Page) =>
  page.evaluate(() => ({
    layout: document.documentElement.clientWidth,
    vv: window.visualViewport?.scale ?? 0,
    meta: document.querySelector<HTMLMetaElement>('meta[name="viewport"]')?.content ?? '',
    scaled: document.documentElement.hasAttribute('data-text-scaled') || [...document.documentElement.attributes].map((a) => a.name).join(',')
  }))

test('TEL-8.6 rozmiar tekstu 100/115/130 %: od razu, bez przewijania w bok, pamiętany po starcie bez błysku', async ({ page }) => {
  const { srv } = await prepare(page, { minute: 9 * 60 + 50 })
  // The viewport the page had when its first screen came up (the flash check after the start).
  await page.addInitScript(() => {
    const w = window as unknown as { __firstVp?: string; __firstAt?: string }
    const obs = new MutationObserver(() => {
      const root = document.getElementById('root') ?? document.body
      if (!w.__firstVp && root && root.querySelector('[data-testid]')) {
        w.__firstVp = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')?.content ?? ''
        w.__firstAt = root.querySelector('[data-testid]')!.getAttribute('data-testid') ?? ''
      }
    })
    obs.observe(document, { childList: true, subtree: true })
  })
  await connect(page, srv)
  await foldMorning(page)
  const base = await scale(page)
  console.log('100', JSON.stringify(base))
  expect(base.layout).toBe(390)
  for (const label of ['115 %', '130 %', '100 %', '130 %']) {
    await textSize(page, label)
    const s = await scale(page)
    console.log(label, JSON.stringify(s))
    const want = Math.round(390 / (parseInt(label) / 100))
    // At once: the layout narrower by the size right after the tap (no restart).
    expect(s.layout, `${label}: layout width at once`).toBe(want)
    if (label !== '100 %') expect(s.vv, `${label}: zoom`).toBeCloseTo(parseInt(label) / 100, 1)
    const tag = label.replace(' %', '')
    await shot(page, `TEL-8.6-ustawienia-${tag}`)
    expect(await sideOverflow(page), `${label}: settings sideways`).toEqual([])
    // „Dziś”.
    await page.getByTestId('phone-nav-today').click()
    await expect(page.getByTestId('block-pcblock')).toBeVisible()
    await foldMorning(page)
    expect(await sideOverflow(page), `${label}: Dziś sideways`).toEqual([])
    expect(await outOfScreen(page), `${label}: Dziś buttons off screen`).toEqual([])
    await shot(page, `TEL-8.6-dzis-${tag}`)
    await page.getByTestId('block-pcblock').scrollIntoViewIfNeeded()
    await shot(page, `TEL-8.6-dzis-os-${tag}`)
    // The block's sheet.
    const tb = (await page.getByTestId('block-pcblock').boundingBox())!
    await page.getByTestId('block-pcblock').click({ position: { x: 10, y: Math.round(tb.height / 2) } })
    await expect(page.getByTestId('phone-block-sheet')).toBeVisible()
    await page.waitForTimeout(400)
    expect(await sideOverflow(page), `${label}: sheet sideways`).toEqual([])
    expect(await outOfScreen(page), `${label}: sheet buttons off screen`).toEqual([])
    await shot(page, `TEL-8.6-arkusz-${tag}`)
    await page.getByTestId('phone-sheet-close').click()
    await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
    // „Sprawy”.
    await page.getByTestId('phone-nav-requests').click()
    await page.waitForTimeout(400)
    // „Osoby” section of „Sprawy”: the field and „Dodaj” stay inside the screen, the button's word whole.
    await page.getByTestId('people-new').scrollIntoViewIfNeeded()
    const people = await page.getByTestId('people-new').evaluate((el) => {
      const btn = el.nextElementSibling as HTMLElement
      const r = btn.getBoundingClientRect()
      return { right: r.right, width: r.width, textW: btn.scrollWidth, screen: document.documentElement.clientWidth, text: btn.textContent }
    })
    console.log(label, 'OSOBY', JSON.stringify(people))
    await shot(page, `TEL-8.6-sprawy-osoby-${tag}`)
    expect.soft(people.textW, `${label}: „${people.text}” in „Osoby” – its word wider than the button`).toBeLessThanOrEqual(Math.ceil(people.width) + 1)
    expect.soft(await sideOverflow(page), `${label}: Sprawy sideways`).toEqual([])
    expect(await outOfScreen(page), `${label}: Sprawy buttons off screen`).toEqual([])
    await shot(page, `TEL-8.6-sprawy-${tag}`)
  }
  // Kept across a start (130 % last), the first screen already at 130 %.
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible({ timeout: 60_000 })
  const first = await page.evaluate(() => {
    const w = window as unknown as { __firstVp?: string; __firstAt?: string }
    return { vp: w.__firstVp, at: w.__firstAt }
  })
  console.log('FIRST', JSON.stringify(first))
  expect(first.vp, 'first screen at 130 %').toContain('width=300')
  const after = await scale(page)
  console.log('after reload', JSON.stringify(after))
  expect(after.layout).toBe(300)
  await page.getByTestId('phone-nav-today').click().catch(() => undefined)
  await shot(page, 'TEL-8.6-po-restarcie-130')
  await textSize(page, '130 %')
  await expect(page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' })).toBeChecked()
})
