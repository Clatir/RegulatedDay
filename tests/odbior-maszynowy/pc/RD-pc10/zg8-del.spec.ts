import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TOMORROW, blk, plainDay, planned, shot, tmp } from './helpers'

test('ZG8 Del na zaznaczeniu ≥ 2: sprawy i bloki – jedno pytanie, Esc zostawia, Enter usuwa, linia z „Cofnij”; jeden element – D1079', async () => {
  const dir = tmp('zg8')
  seedAwake(dir, [], { at: NOW })
  plainDay(dir, TOMORROW, [blk('a', 18), blk('b', 19), blk('c', 20), blk('d', 21)], { wakeMin: 12 * 60 })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })

      // Sprawy: trzy nowe, Ctrl+klik wszystkich, Del – jedno pytanie „Usunąć 3 sprawy?”.
      await page.getByTestId('nav-requests').click()
      for (let i = 0; i < 4; i++) await page.getByTestId('request-new').click()
      const rows = page.getByTestId('case-row')
      await expect(rows).toHaveCount(4)
      for (let i = 0; i < 4; i++) {
        const note = page.getByTestId('request-note').nth(i)
        await note.fill(`sprawa ${i + 1}`)
        await note.press('Enter')
        await expect(note).toHaveValue(`sprawa ${i + 1}`)
      }
      await rows.nth(0).click({ position: { x: 4, y: 4 } })
      await rows.nth(1).click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await rows.nth(2).click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await page.keyboard.press('Delete')
      const ask = page.getByTestId('delete-ask')
      await expect(ask).toContainText('Usunąć 3 sprawy?')
      await shot(page, 'ZG8-1-pytanie-3-sprawy')
      // Esc anuluje – nic nie znika.
      await page.keyboard.press('Escape')
      await expect(ask).toHaveCount(0)
      await expect(rows).toHaveCount(4)
      // Del + Enter – usuwa trzy jedną zmianą, linia „Usunięto 3 sprawy · Cofnij”, pytanie nie wraca dla każdej.
      await page.keyboard.press('Delete')
      await expect(ask).toContainText('Usunąć 3 sprawy?')
      await page.keyboard.press('Enter')
      await expect(rows).toHaveCount(1)
      await expect(ask).toHaveCount(0)
      const line = page.getByTestId('group-line-cases')
      await expect(line).toContainText('Usunięto 3 sprawy')
      await expect(page.getByTestId('group-line-cases-undo')).toHaveText('Cofnij')
      await shot(page, 'ZG8-2-linia-usunieto-3-sprawy')
      await page.getByTestId('group-line-cases-undo').click()
      await expect(rows).toHaveCount(4)
      // W polu tekstowym Del kasuje tekst, nie usuwa zaznaczonych.
      await rows.nth(0).click({ position: { x: 4, y: 4 } })
      await rows.nth(1).click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      const note = page.getByTestId('request-note').nth(3)
      await note.click()
      await page.keyboard.press('Home')
      await page.keyboard.press('Delete')
      await expect(ask).toHaveCount(0)
      await expect(note).toHaveValue(/^prawa 4$/)
      await page.keyboard.press('Escape')
      await expect(rows).toHaveCount(4)

      // Bloki (oś jutra – godzina testu bez znaczenia): trzy Ctrl+klik, Del – „Usunąć 3 bloki?”, Esc zostawia, Enter usuwa.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-next').click()
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      await expect(tile('d')).toBeVisible({ timeout: 30_000 })
      await tile('a').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile('a').click({ modifiers: ['Control'] })
      await tile('b').click({ modifiers: ['Control'] })
      await tile('c').click({ modifiers: ['Control'] })
      await page.keyboard.press('Delete')
      await expect(ask).toContainText('Usunąć 3 bloki?')
      await shot(page, 'ZG8-3-pytanie-3-bloki')
      await page.keyboard.press('Escape')
      await expect(ask).toHaveCount(0)
      expect(planned(dir, TOMORROW).map((b) => b.id)).toEqual(['a', 'b', 'c', 'd'])
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask-yes')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect.poll(() => planned(dir, TOMORROW).map((b) => b.id), { timeout: 15_000 }).toEqual(['d'])
      await expect(page.getByTestId('group-line-today')).toContainText('3')
      await shot(page, 'ZG8-4-po-usunieciu-blokow')
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => planned(dir, TOMORROW).map((b) => b.id).sort(), { timeout: 15_000 }).toEqual(['a', 'b', 'c', 'd'])

      // Jeden zaznaczony blok – D1079: usunięty od razu, bez pytania, z „Cofnij”.
      await expect(tile('a')).toBeVisible()
      await tile('a').click({ modifiers: ['Control'] })
      await expect(tile('a')).toHaveAttribute('data-marked', 'true')
      console.log('ZG8 zaznaczone przed Del:', await page.locator('[data-testid^="block-"][data-marked="true"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-testid'))))
      console.log('ZG8 fokus przed Del:', await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName))
      await page.keyboard.press('Delete')
      await page.waitForTimeout(1500)
      await shot(page, 'ZG8-5-jeden-zaznaczony-del')
      console.log('ZG8 po Del jednego:', planned(dir, TOMORROW).map((b) => b.id), 'pytanie:', await ask.count(), await ask.textContent().catch(() => null))
      await expect(ask).toHaveCount(0)
      await expect.poll(() => planned(dir, TOMORROW).map((b) => b.id).sort(), { timeout: 15_000 }).toEqual(['b', 'c', 'd'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
