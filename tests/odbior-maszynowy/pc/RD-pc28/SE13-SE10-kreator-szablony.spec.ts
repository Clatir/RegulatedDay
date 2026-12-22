// SE13 (D515, T1350, T1417): the wizard on a new folder – the step „Sesje” with the zones New York / London / Poland; after „Zakończ” the sessions are
// entries of the templates and in today's day. SE10 (D515): „Szablony” in the week the USA changes its clocks – sessions and the wake an hour earlier,
// tiles whole and clickable.
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { shot } from './helpers'
import { templateFrom } from '../../../../src/shared/model/plan'

/** Tue 20.10.2026 10:00 Polish (CEST): NY 08:00 EDT = 14:00 here; the week 26.10–30.10: Europe on CET, the USA still on EDT – NY at 13:00. */
const NOW = Date.parse('2026-10-20T08:00:00Z')

test('SE13 kreator na nowym folderze – strefy sesji, sesje w szablonach i w dniu; SE10 tydzień zmiany czasu w „Szablonach”', async () => {
  test.setTimeout(240_000)
  const oneDrive = mkdtempSync(join(tmpdir(), 'rd-pc28-se13-'))
  const folder = join(oneDrive, 'RegulatedDay')
  const { app, page } = await launch({ env: { OneDrive: oneDrive }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('wizard')).toBeVisible({ timeout: 60_000 })
    await page.getByTestId('wizard-first').click()
    for (let i = 0; i < 5; i++) await page.getByTestId('wizard-next').click()
    await expect(page.getByTestId('wizard-step')).toContainText('Sesje')
    const nyZone = page.getByLabel('NY: strefa')
    const labels = await nyZone.locator('option').allInnerTexts()
    console.log('SE13 strefy NY:', labels)
    expect(labels.join('|')).toMatch(/Nowy Jork/)
    expect(labels.join('|')).toMatch(/Londyn/)
    expect(labels.join('|')).toMatch(/Polska/)
    // A zone chosen: London's session in London's time.
    const lonZone = page.getByLabel('Londyn: strefa')
    const lonOptions = await lonZone.locator('option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, o.textContent]))
    console.log('SE13 strefy Londyn:', JSON.stringify(lonOptions))
    const london = lonOptions.find(([, t]) => /Londyn/.test(String(t)))![0] as string
    await lonZone.selectOption(london)
    await expect(lonZone).toHaveValue(london)
    await shot(page, 'SE13-01-krok-sesje')
    for (let i = 0; i < 20 && !(await page.getByTestId('wizard-finish').isVisible()); i++) await page.getByTestId('wizard-next').click()
    await shot(page, 'SE13-02-podsumowanie')
    await page.getByTestId('wizard-finish').click()
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    // The templates hold the sessions as entries.
    const tpl = templateFrom(JSON.parse(readFileSync(join(folder, 'templates', 'zwykly.json'), 'utf8')))!
    const entries = tpl.versions.flatMap((v) => v.blocks).filter((b) => b.session)
    console.log('SE13 wpisy sesji zwykly:', JSON.stringify(entries.map((b) => [b.id, b.startMin, b.session!.zone])))
    expect(entries.map((b) => b.id).sort()).toEqual(expect.arrayContaining(['londyn', 'ny']))
    expect(entries.find((b) => b.id === 'londyn')!.session!.zone).toBe('Europe/London')
    console.log('SE13 szablony:', readdirSync(join(folder, 'templates')))
    // Today (Tuesday, an ordinary day): both sessions on the axis.
    const axis = page.getByTestId('day-scroll')
    await expect(axis.locator('[data-testid^="block-"]').filter({ hasText: 'NY' }).first()).toBeVisible({ timeout: 30_000 })
    await expect(axis.locator('[data-testid^="block-"]').filter({ hasText: 'Londyn' }).first()).toBeVisible()
    await axis.locator('[data-testid^="block-"]').filter({ hasText: 'NY' }).first().scrollIntoViewIfNeeded()
    await shot(page, 'SE13-03-dzis-z-sesjami')
    const nyText = await axis.locator('[data-testid^="block-"]').filter({ hasText: 'NY' }).first().innerText()
    console.log('SE13 NY dziś:', nyText)

    // SE10: „Szablony” → the ordinary day, changes from Tuesday 27.10 (the week of the shift).
    await page.getByTestId('nav-templates').click()
    await page.getByTestId('template-item').filter({ hasText: 'Dzień zwykły' }).first().click()
    await expect(page.getByTestId('template-editor')).toBeVisible()
    const tl = page.getByTestId('template-timeline')
    const tileNy = tl.getByTestId('block-ny')
    await expect(tileNy).toBeVisible()
    const before = await tileNy.innerText()
    const beforeWake = await tl.innerText()
    await tileNy.scrollIntoViewIfNeeded()
    await shot(page, 'SE10-01-szablon-zwykly-tydzien-normalny')
    const from = page.getByTestId('template-from')
    await from.fill('27.10.2026')
    await from.press('Enter')
    await expect(page.getByTestId('template-editor')).toContainText('27.10.2026')
    await expect(tileNy).toBeVisible()
    const after = await tileNy.innerText()
    console.log('SE10 NY przed / po:', JSON.stringify(before), JSON.stringify(after))
    expect(before).toContain('14:00')
    expect(after).toContain('13:00')
    const tileLon = tl.getByTestId('block-londyn')
    console.log('SE10 Londyn po:', JSON.stringify(await tileLon.innerText()))
    // Whole: inside the axis.
    const ax = (await tl.getByTestId('timeline-axis').boundingBox())!
    for (const t of [tileNy, tileLon]) {
      const b = (await t.boundingBox())!
      expect(b.height).toBeGreaterThan(40)
      expect(b.x + b.width).toBeLessThanOrEqual(ax.x + ax.width + 1)
    }
    const wakeLines = (s: string) => s.split('\n').filter((l) => /pobudka/i.test(l))
    console.log('SE10 pobudka przed / po:', JSON.stringify(wakeLines(beforeWake)), JSON.stringify(wakeLines(await tl.innerText())))
    await tileNy.scrollIntoViewIfNeeded()
    await shot(page, 'SE10-02-tydzien-zmiany-czasu')
    // Clickable: the panel of the entry opens.
    const box = (await tileNy.boundingBox())!
    await tileNy.click({ position: { x: 10, y: Math.round(box.height / 2) } })
    await expect(page.getByTestId('block-editor')).toBeVisible()
    await expect(page.getByTestId('block-session-zone')).toHaveValue('America/New_York')
    await shot(page, 'SE10-03-klik-kafelka')
    await page.getByTestId('block-editor-close').click()

    // SE11: a day of „zjazd zdalny” (Thursday 22.10) has the sessions of its template; „Usuń” of the template „Zjazd zdalny” takes them away.
    const sessionTiles = () => page.getByTestId('day-scroll').locator('[data-testid^="block-"]').filter({ hasText: /^(NY|Londyn)|Sesja/ })
    await page.getByTestId('nav-today').click()
    await page.getByTestId('day-next').click()
    await page.getByTestId('day-next').click()
    await expect(page.getByTestId('today')).toContainText('22.10.2026')
    await page.getByTestId('day-type').click()
    await page.getByTestId('type-zjazd-zdalny').click()
    await expect(page.getByTestId('day-type')).toHaveText(/zdalny/i)
    await page.waitForTimeout(1500)
    const beforeRemove = await page.getByTestId('day-scroll').innerText()
    console.log('SE11 dzień zjazdu zdalnego przed usunięciem:', JSON.stringify(beforeRemove.replace(/\s+/g, ' ').slice(0, 600)))
    await shot(page, 'SE11-01-zjazd-zdalny-przed')
    await page.getByTestId('nav-templates').click()
    const remote = page.getByTestId('template-item').filter({ hasText: /zdalny/i })
    console.log('SE11 szablony zdalne:', await remote.allInnerTexts())
    await remote.first().click()
    await expect(page.getByTestId('template-editor')).toBeVisible()
    await page.getByTestId('template-editor').getByRole('button', { name: 'Usuń', exact: true }).click()
    await expect(page.getByTestId('template-item').filter({ hasText: /zdalny/i })).toHaveCount(0)
    await shot(page, 'SE11-02-szablon-usuniety')
    await page.getByTestId('nav-today').click()
    await expect(page.getByTestId('today')).toContainText('22.10.2026')
    await expect(page.getByTestId('day-type')).toHaveText(/zdalny/i)
    await page.waitForTimeout(1500)
    const afterRemove = await page.getByTestId('day-scroll').innerText()
    console.log('SE11 dzień zjazdu zdalnego po usunięciu:', JSON.stringify(afterRemove.replace(/\s+/g, ' ').slice(0, 600)))
    await shot(page, 'SE11-03-zjazd-zdalny-po')
    expect(afterRemove).not.toMatch(/\bNY\b/)
    expect(afterRemove).not.toMatch(/Londyn/)
  } finally {
    await app.close()
  }
})
