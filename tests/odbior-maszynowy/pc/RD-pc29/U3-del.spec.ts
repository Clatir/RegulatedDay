/**
 * RD-pc29 – U3 Del z potwierdzeniem (D462), od 17.12.2026 jedna zasada D1079: jeden blok – od razu z „Cofnij”; dwa i więcej oraz blok serii – pytanie.
 * Tu: blok własny, blok serii (pytanie o zakres zamiast drugiego okna), blok z szablonu, krok, wydarzenie całodniowe, pole tekstowe.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { newSeries } from '../../../../src/shared/engine/series'
import { seriesJson } from '../../../../src/shared/model/series'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOn, rawDay, shot, tmp, writeJson } from './helpers'

test('U3: Del – blok (D1079 od razu + „Cofnij”), blok serii (pytanie o zakres), blok z szablonu, krok (pytanie, Esc, Enter, „Cofnij”), wydarzenie całodniowe, Del w polu', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u3')
  const { today } = seedAwake(
    dataDir,
    [{ id: 'o1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, name: 'Własny', steps: [{ id: 's1', title: 'Pierwszy krok', order: 0 }, { id: 's2', title: 'Drugi krok', order: 1 }] }],
    { at }
  )
  const sblock = { categoryId: 'nauka', variantId: null, startMin: 15 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Seria nauki', routine: null }
  mkdirSync(join(dataDir, 'series'), { recursive: true })
  writeFileSync(join(dataDir, 'series', 'sr1.json'), JSON.stringify(seriesJson(newSeries('sr1', sblock as never, today, { kind: 'daily' }, 'held', { until: null, count: null }))))
  writeJson(dataDir, 'allday/ad1.json', { schema: 1, id: 'ad1', title: 'Konferencja', startDate: today, endDate: today, color: 'teal' })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const notes: string[] = []
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-o1')).toBeVisible({ timeout: 30_000 })
      const tiles = await page.locator('[data-testid^="block-"][data-block-title]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}:${e.getAttribute('data-block-title')}`))
      notes.push(`kafelki: ${tiles.join(', ')}`)

      // Own block: Del removes at once (D1079), „Cofnij” brings it back.
      await page.getByTestId('block-o1').click()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect.poll(() => blocksOn(dataDir, today).map((b) => b.id), { timeout: 15_000 }).toEqual([])
      await expect(page.getByTestId('toast-action')).toHaveText('Cofnij')
      await shot(page, 'U3-1-blok-del-od-razu-cofnij')
      await page.getByTestId('toast-action').click()
      await expect.poll(() => blocksOn(dataDir, today).map((b) => b.id), { timeout: 15_000 }).toEqual(['o1'])

      // Del in the name field: only text.
      await page.getByTestId('block-o1').click()
      const name = page.getByTestId('block-name')
      await name.click()
      await page.keyboard.press('Home')
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect(name).toHaveValue('łasny')
      await page.keyboard.press('Escape')
      await expect(name).toHaveValue('Własny')
      expect(blocksOn(dataDir, today).map((b) => b.id)).toEqual(['o1'])

      // A step: a click beside its fields selects it, Del asks with its name; Esc leaves it; Del + Enter removes it.
      const row = page.locator('[data-step-id="s2"]')
      await row.scrollIntoViewIfNeeded()
      await row.focus()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask')).toContainText('Usunąć „Drugi krok”?')
      const box = (await page.getByTestId('delete-ask').boundingBox())!
      notes.push(`okno pytania: środek x=${Math.round(box.x + box.width / 2)} y=${Math.round(box.y + box.height / 2)} (okno 1280×900)`)
      expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(80)
      await shot(page, 'U3-2-krok-pytanie')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      expect(blocksOn(dataDir, today)[0]!.steps.map((s) => s.title)).toEqual(['Pierwszy krok', 'Drugi krok'])
      await row.focus()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('delete-ask-yes')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect.poll(() => blocksOn(dataDir, today)[0]!.steps.map((s) => s.title), { timeout: 15_000 }).toEqual(['Pierwszy krok'])
      const undo = page.getByTestId('toast-action')
      notes.push(`krok – „Cofnij” po usunięciu: ${await undo.count()}`)
      if (await undo.count()) {
        await undo.last().click()
        await expect.poll(() => blocksOn(dataDir, today)[0]!.steps.map((s) => s.title), { timeout: 15_000 }).toEqual(['Pierwszy krok', 'Drugi krok'])
      }
      await page.getByTestId('block-editor-close').click()

      // A block of the series: Del asks about the range – one window, not a second one.
      const seriesTile = page.locator('[data-testid^="block-"][data-block-title="Seria nauki"]').first()
      await expect(seriesTile).toBeVisible()
      await seriesTile.click()
      await page.keyboard.press('Delete')
      await expect(page.getByTestId('series-scope')).toBeVisible()
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await shot(page, 'U3-3-seria-zakres')
      await page.getByTestId('series-scope-only').click()
      await expect(page.getByTestId('series-scope')).toHaveCount(0)
      await expect(page.getByTestId('delete-ask')).toHaveCount(0)
      await expect(page.locator('[data-block-title="Seria nauki"]')).toHaveCount(0, { timeout: 15_000 })
      notes.push(`seria – „Cofnij” po „Tylko to”: ${await page.getByTestId('toast-action').count()}`)

      // All-day event: its bar selected, Del.
      const bar = page.getByTestId('allday-bar-ad1')
      if (await bar.count()) {
        await bar.click()
        const card = page.getByTestId('allday-card')
        await expect(card).toBeVisible()
        const focusedTag = await page.evaluate(() => `${document.activeElement?.tagName}:${document.activeElement?.getAttribute('data-testid')}`)
        // The focus out of the fields: a click on the card's own background (its top-left corner).
        await card.click({ position: { x: 6, y: 6 } })
        const focusedAfter = await page.evaluate(() => `${document.activeElement?.tagName}:${document.activeElement?.getAttribute('data-testid')}`)
        await page.keyboard.press('Delete')
        await page.waitForTimeout(500)
        const ask = await page.getByTestId('delete-ask').count()
        const askText = ask ? await page.getByTestId('delete-ask').textContent() : ''
        notes.push(`całodniowe: fokus po otwarciu=${focusedTag}, po kliku w kartę=${focusedAfter}, pytanie po Del=${ask} „${(askText ?? '').trim().slice(0, 60)}”`)
        await shot(page, 'U3-4-calodniowe-del')
        if (ask) {
          await page.keyboard.press('Escape')
          await expect(page.getByTestId('delete-ask')).toHaveCount(0)
          expect(existsSync(join(dataDir, 'allday', 'ad1.json'))).toBe(true)
          await card.click({ position: { x: 6, y: 6 } })
          await page.keyboard.press('Delete')
          await expect(page.getByTestId('delete-ask-yes')).toBeFocused()
          await page.keyboard.press('Enter')
          await expect.poll(() => readdirSync(join(dataDir, 'allday')).filter((f) => f.endsWith('.json')).length, { timeout: 15_000 }).toBe(0)
          await page.waitForTimeout(500)
          const undoLine = await page.getByTestId('allday-line-undo').count()
          notes.push(`całodniowe – „Cofnij” (linia): ${undoLine}`)
          await shot(page, 'U3-5-calodniowe-cofnij')
          if (undoLine) {
            await page.getByTestId('allday-line-undo').click()
            await expect.poll(() => readdirSync(join(dataDir, 'allday')).filter((f) => f.endsWith('.json')).length, { timeout: 15_000 }).toBe(1)
          }
        }
      } else notes.push('całodniowe: brak paska allday-bar-ad1')
    })
    expect(errors).toEqual([])
  } finally {
    test.info().annotations.push({ type: 'notatki', description: notes.join(' | ') })
    await app.close()
  }
  expect(rawDay(dataDir, today)).not.toBeNull()
})
