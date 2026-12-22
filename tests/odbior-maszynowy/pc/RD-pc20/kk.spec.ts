/**
 * RD-pc20 – 1.45.0-KK.1–KK.6: konfigurator kosztów (D722–D733) on the built app – the steps a person walks, with screens.
 * Seeded: „Inne obowiązki” with costs of yours (7 · 3 · 3 · 3 – hand-set, D728), today and tomorrow a block of „Analiza”.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { posOf } from '../../../../src/renderer/features/costWizard/axis'
import { DEFAULT_SCALE } from '../../../../src/shared/engine/costWizard'
import { paths } from '../../../../src/shared/data/paths'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { hm, NO_SESSIONS, seedWith, shot, tmp, write } from './helpers'

const row = (page: Page, key: string) => page.locator(`[data-testid="cost-row"][data-key="${key}"]`)
async function clickAxis(page: Page, key: string, value: number) {
  const b = (await page.getByTestId(`axis-${key}`).boundingBox())!
  await page.mouse.click(b.x + posOf(value, DEFAULT_SCALE) * b.width, b.y + b.height / 2)
}

test('1.45.0-KK.1–KK.6 konfigurator kosztów: krok 1, lista, ręczne koszty, podsumowanie, zapis od jutra, „Cofnij”, drugi przebieg', async () => {
  const dataDir = tmp('kk')
  const inne = DEFAULT_SETTINGS.categories.inne!
  const { today } = seedWith(dataDir, [{ id: 'an', categoryId: 'analiza', startMin: hm(20), durationMin: 60, fixed: false, origin: 'user', name: 'Analiza dziś' }], { bedtimeMin: hm(27, 59) }, {
    categories: { ...DEFAULT_SETTINGS.categories, inne: { ...inne, costs: { head: 7, emotions: 3, senses: 3, body: 3 } }, projekty: { ...DEFAULT_SETTINGS.categories.projekty!, costs: { head: 11, emotions: 1, senses: 3, body: 0 } } }
  })
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 8 * 60,
    sessions: NO_SESSIONS,
    blocks: [{ id: 'an2', categoryId: 'analiza', startMin: hm(10), durationMin: 60, fixed: false, name: 'Analiza jutro' }]
  })
  const lastPatch = () => {
    try {
      const rd = JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { settings?: Array<{ from?: string; patch: { categories?: Record<string, { costs?: Record<string, number> }> } }> }
      return rd.settings?.at(-1)
    } catch {
      return undefined
    }
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // KK.1 – the button in „Kategorie”.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      await page.getByTestId('cost-wizard-open').scrollIntoViewIfNeeded()
      await shot(page, '1.45.0-KK.1-0-kategorie-przycisk')
      await page.getByTestId('cost-wizard-open').click()
      await expect(page.getByTestId('cost-wizard')).toBeVisible()
      await expect(page.getByTestId('cost-wizard')).toContainText('Ustawienia')
      await expect(page.getByTestId('cost-wizard')).toContainText('Konfigurator kosztów')
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 1 z 6 · Wzorce')
      for (const [i, v] of DEFAULT_SCALE.entries()) await expect(page.getByTestId(`cost-wizard-scale-${i}`)).toHaveValue(String(v))
      await expect(page.getByTestId('cost-wizard-regen-line')).toContainText('−')
      for (const [p, name] of [['head', 'Głowa'], ['emotions', 'Emocje'], ['senses', 'Bodźce'], ['body', 'Ciało']] as const) {
        await expect(page.getByTestId(`cost-wizard-card-${p}`)).toContainText(name)
      }
      await shot(page, '1.45.0-KK.1-1-krok1')
      // A bad order: 2 after 3 (as „6 przed 3”) – the red frame, no „Dalej”.
      await page.getByTestId('cost-wizard-scale-1').fill('2')
      await expect(page.getByTestId('cost-wizard-scale-1')).toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByTestId('cost-wizard-scale-error')).toBeVisible()
      await expect(page.getByTestId('cost-wizard-next')).toBeDisabled()
      await shot(page, '1.45.0-KK.1-2-zla-skala')
      await page.getByTestId('cost-wizard-scale-1').fill('6')
      await expect(page.getByTestId('cost-wizard-next')).toBeEnabled()
      // A number of the scale changed: the pattern's number follows it.
      await page.getByTestId('cost-wizard-scale-4').fill('30')
      await page.getByTestId('cost-wizard-item-head-heavy').selectOption('c:analiza')
      const word = page.getByTestId('cost-wizard-word-head-heavy')
      const words = await word.locator('option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, o.textContent]))
      test.info().annotations.push({ type: 'slowa-ciezki', description: JSON.stringify(words) })
      await expect(page.getByTestId('cost-wizard-number-head-heavy')).toHaveText('30')
      await page.getByTestId('cost-wizard-scale-4').fill('25')
      await expect(page.getByTestId('cost-wizard-number-head-heavy')).toHaveText('25')
      // Card colours against the energy lanes (the pools' colours).
      const cardColors = await page.evaluate(() =>
        ['head', 'emotions', 'senses', 'body'].map((p) => {
          const el = document.querySelector(`[data-testid="cost-wizard-card-${p}"]`) as HTMLElement
          const cs = getComputedStyle(el)
          return [p, cs.borderTopColor, cs.borderLeftColor, cs.backgroundColor, el.innerHTML.match(/(color|background)[^;"]*/g)?.slice(0, 3)]
        })
      )
      test.info().annotations.push({ type: 'kolory-kart', description: JSON.stringify(cardColors) })
      await shot(page, '1.45.0-KK.1-3-wzorzec-analiza-25')

      // KK.2 – the list of Głowa.
      await page.getByTestId('cost-wizard-next').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 2 z 6 · Głowa')
      await expect(page.getByTestId('cost-group').first()).toBeVisible()
      const groups = await page.getByTestId('cost-group').allTextContents()
      test.info().annotations.push({ type: 'grupy', description: JSON.stringify(groups) })
      const names = await page.getByTestId('cost-row').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-key')}|${e.querySelector('span')?.textContent}`))
      test.info().annotations.push({ type: 'wiersze', description: JSON.stringify(names) })
      // A variant „↳” under its subcategory.
      const keys = names.map((n) => n.split('|')[0]!)
      const iV = keys.findIndex((k) => k.startsWith('v:regeneracja/'))
      const iC = keys.indexOf('c:regeneracja')
      expect(iC).toBeGreaterThanOrEqual(0)
      expect(iV).toBeGreaterThan(iC)
      expect(names[iV]).toContain('↳')
      expect(names.some((n) => /· 1 h \(domyślnie\)/.test(n))).toBe(true)
      const tab = page.getByTestId('cost-wizard-tab-head')
      const tabBefore = (await tab.textContent()) ?? ''
      await shot(page, '1.45.0-KK.2-1-glowa')
      // Filter „nieustawione”, set a row by a click on its axis – it stays under the hand; the tab's counter grows.
      await page.getByTestId('cost-wizard-filter').getByRole('radio', { name: 'nieustawione' }).click()
      await expect(row(page, 'c:nauka')).toHaveCount(1)
      await clickAxis(page, 'c:nauka', 10)
      await expect(row(page, 'c:nauka').getByTestId('cost-value')).toHaveText('10')
      await page.waitForTimeout(400)
      await expect(row(page, 'c:nauka')).toHaveCount(1)
      await page.keyboard.press('ArrowRight')
      await expect(row(page, 'c:nauka').getByTestId('cost-value')).toHaveText('11')
      await expect(row(page, 'c:nauka')).toHaveCount(1)
      const tabAfter = (await tab.textContent()) ?? ''
      test.info().annotations.push({ type: 'licznik', description: `${tabBefore} → ${tabAfter}` })
      expect(tabAfter).not.toBe(tabBefore)
      await shot(page, '1.45.0-KK.2-2-filtr-nieustawione-po-ustawieniu')
      // Delete takes the number off.
      await page.keyboard.press('Delete')
      await expect(row(page, 'c:nauka').getByTestId('cost-value')).toHaveText('—')
      await page.getByTestId('cost-wizard-filter').getByRole('radio', { name: 'ustawione ręcznie' }).click()
      await shot(page, '1.45.0-KK.2-3-filtr-recznie')
      const handRows = await page.getByTestId('cost-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
      test.info().annotations.push({ type: 'recznie', description: JSON.stringify(handRows) })
      expect(handRows).toContain('c:inne')
      await page.getByTestId('cost-wizard-filter').getByRole('radio', { name: 'wszystkie' }).click()
      await page.getByTestId('cost-wizard-search').fill('nauk')
      await expect(row(page, 'c:nauka')).toHaveCount(1)
      await expect(row(page, 'c:analiza')).toHaveCount(0)
      await page.getByTestId('cost-wizard-search').fill('')

      // KK.3 – „Inne obowiązki” (yours): the dashed circle, „Zostaw” / „Ustal od nowa”.
      const inneRow = row(page, 'c:inne')
      await inneRow.scrollIntoViewIfNeeded()
      await expect(inneRow.getByTestId('axis-ghost')).toBeVisible()
      await expect(inneRow.getByTestId('cost-keep')).toBeVisible()
      await expect(inneRow.getByTestId('cost-redo')).toBeVisible()
      // The built-in „Analiza” with its starting cost does not ask.
      await expect(row(page, 'c:journaling').getByTestId('cost-keep')).toHaveCount(0)
      await shot(page, '1.45.0-KK.3-1-reczny-pyta')
      await inneRow.getByTestId('cost-redo').click()
      // T3484/T3523: after „Ustal od nowa” the circle stays, no number yet – the first step starts from the present number (7).
      await expect(inneRow.getByTestId('axis-ghost')).toBeVisible()
      await expect(inneRow.getByTestId('cost-state')).toContainText('było 7')
      test.info().annotations.push({ type: 'po-ustal', description: `${await inneRow.getByTestId('cost-value').textContent()} | ${await inneRow.getByTestId('cost-state').textContent()}` })
      await page.keyboard.press('ArrowRight')
      await expect(inneRow.getByTestId('cost-value')).toHaveText('8')
      await shot(page, '1.45.0-KK.3-2-ustal-od-nowa')
      // „Zostaw” on „Projekty” (yours too) – greyed, no slider; the numbers stay.
      const proj = row(page, 'c:projekty')
      await proj.scrollIntoViewIfNeeded()
      await proj.getByTestId('cost-keep').click()
      await expect(page.getByTestId('axis-c:projekty')).toHaveAttribute('aria-disabled', 'true')
      expect(await proj.getAttribute('class')).toContain('text-muted')
      await page.getByTestId('cost-wizard-tab-emotions').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('Emocje')
      await expect(page.getByTestId('axis-c:projekty')).toHaveAttribute('aria-disabled', 'true')
      await shot(page, '1.45.0-KK.3-3-zostaw')

      // KK.4 – summary.
      await page.getByTestId('cost-wizard-tab-body').click()
      await page.getByTestId('cost-wizard-next').click()
      await expect(page.getByTestId('cost-wizard-step')).toContainText('krok 6 z 6 · Podsumowanie')
      const summary = (key: string) => page.locator(`[data-testid="summary-row"][data-key="${key}"]`)
      await expect(summary('c:analiza')).toContainText('9 → 25')
      await expect(summary('c:inne')).toContainText('7 → 8')
      await expect(summary('c:projekty')).toContainText('Zostaw')
      await expect(summary('c:projekty').getByTestId('summary-tick')).toHaveCount(0)
      const sumText = await page.getByTestId('cost-wizard-summary').innerText()
      test.info().annotations.push({ type: 'podsumowanie', description: sumText.slice(0, 1500) })
      const fromText = await page.getByTestId('cost-wizard').innerText()
      test.info().annotations.push({ type: 'zmiana-od', description: (fromText.match(/Zmiana od[^\n]*\n?[^\n]*/) ?? [''])[0] })
      await shot(page, '1.45.0-KK.4-1-podsumowanie')
      // Before „Zapisz” nothing changed in the file.
      expect(JSON.stringify(lastPatch() ?? {})).not.toContain('"head":25')
      await page.getByTestId('cost-wizard-ladder').click()
      await shot(page, '1.45.0-KK.4-2-drabinka')
      const ladder = await page.getByTestId('summary-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
      test.info().annotations.push({ type: 'drabinka', description: JSON.stringify(ladder) })
      await page.getByTestId('cost-wizard-ladder').click()
      // Untick „Inne” – crossed out, not saved.
      await summary('c:inne').getByTestId('summary-tick').uncheck()
      await expect(summary('c:inne')).toHaveAttribute('data-off', 'true')
      const saveText = (await page.getByTestId('cost-wizard-save').textContent()) ?? ''
      test.info().annotations.push({ type: 'zapisz', description: saveText })
      await shot(page, '1.45.0-KK.4-3-odznaczony')
      await page.getByTestId('cost-wizard-save').click()
      await expect(page.getByTestId('cost-wizard')).toHaveCount(0)
      await expect(page.getByTestId('group-line-settings')).toContainText(/Zapisano koszty \d+ wydarze/)
      test.info().annotations.push({ type: 'linia-zapis', description: (await page.getByTestId('group-line-settings').textContent()) ?? '' })
      await expect.poll(() => lastPatch()?.patch.categories?.analiza?.costs?.head, { timeout: 15_000 }).toBe(25)
      expect(lastPatch()?.patch.categories?.inne).toBeUndefined()
      expect(lastPatch()?.patch.categories?.projekty).toBeUndefined()
      test.info().annotations.push({ type: 'od', description: String(lastPatch()?.from) })
      await shot(page, '1.45.0-KK.4-4-zapisano')
      // The tiles: today's „Analiza” keeps 9, tomorrow's shows 25 (the change from tomorrow).
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-an-cost')).toContainText('9', { timeout: 30_000 })
      const todayCost = await page.getByTestId('block-an-cost').textContent()
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-an2-cost')).toContainText('25', { timeout: 30_000 })
      test.info().annotations.push({ type: 'kafelki', description: `dziś ${todayCost} · jutro ${await page.getByTestId('block-an2-cost').textContent()}` })
      await shot(page, '1.45.0-KK.4-5-jutro-25')
      // „Cofnij” in the line under „Kategorie”.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      await page.getByTestId('group-line-settings-undo').click()
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-an2-cost')).toContainText('9', { timeout: 30_000 })
      await expect(page.getByTestId('block-an2-cost')).not.toContainText('25')

      // KK.6 – save again, change one cost by hand, run once more.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('toc-settings-categories').click()
      await page.getByTestId('cost-wizard-open').click()
      await expect(page.getByTestId('cost-wizard-hint')).toContainText('wzorce jak ostatnio')
      test.info().annotations.push({ type: 'podpowiedz', description: (await page.getByTestId('cost-wizard-hint').textContent()) ?? '' })
      await shot(page, '1.45.0-KK.6-1-wzorce-jak-ostatnio')
      await expect(page.getByTestId('cost-wizard-number-head-heavy')).toHaveText('25')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
