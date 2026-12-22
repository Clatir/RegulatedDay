// RD-pc07: SNT4.4 (attachments of a template and a series in the days, own one only in its day, removal and „Cofnij”) and
// SNT4b.1 („Usuń z szablonu” and removing a template – attachments to the bin, „Cofnij” brings them back).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { newSeries } from '../../../../src/shared/engine/series'
import { seriesJson } from '../../../../src/shared/model/series'
import { planBlock } from '../../../../src/shared/model/plan'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { NOW, TODAY, TOMORROW, attachmentRecords, seedFolder, shot } from './helpers'

const SETUP = '2020-01-01'

/** „Szablon B” for Tuesdays and Wednesdays (today and tomorrow): Blok A 9:00, Blok C 10:30. */
function seedB(prefix: string, extra?: (dir: string) => void): string {
  const dir = seedFolder(prefix, {
    templates: (ts) => [
      ...ts,
      {
        id: 'tplb',
        name: 'Szablon B',
        dayType: 'zwykly',
        weekdays: [2, 3],
        archived: false,
        versions: [
          {
            from: SETUP,
            budgetMin: null,
            maxMin: null,
            blocks: [
              planBlock({ id: 'ta', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, origin: 'template', name: 'Blok A' }),
              planBlock({ id: 'tc', categoryId: 'inne', startMin: 10 * 60 + 30, durationMin: 30, origin: 'template', name: 'Blok C' })
            ]
          }
        ]
      }
    ]
  })
  extra?.(dir)
  return dir
}

async function openTemplateBlock(page: Page, template: string, name: string): Promise<void> {
  await page.getByTestId('nav-templates').click()
  await page.getByTestId('template-item').filter({ hasText: template }).click()
  const tile = page.getByTestId('template-timeline').locator('button[data-testid^="block-"]').filter({ hasText: name })
  await tile.scrollIntoViewIfNeeded()
  await openBlock(tile)
  await expect(page.getByTestId('block-editor')).toBeVisible()
}

const dayTile = (page: Page, name: string) => page.getByTestId('today').locator('button[data-testid^="block-"]').filter({ hasText: name })

async function goToday(page: Page): Promise<void> {
  await page.getByTestId('nav-today').click()
  await expect(page.getByTestId('today')).toBeVisible()
  if (await page.getByTestId('day-today').isEnabled()) await page.getByTestId('day-today').click()
}

test('SNT4.4: załącznik szablonu i serii w dniu jutrzejszym („z szablonu” / „z serii”, bez „Usuń”), dodany w „Dziś” tylko w tym dniu, usunięcie załącznika i bloku z „Cofnij”', async () => {
  const dir = seedB('tpl-ser', (d) => {
    const block = { categoryId: 'nauka', variantId: null, startMin: 18 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: 'Seria S', routine: null }
    mkdirSync(join(d, 'series'), { recursive: true })
    writeFileSync(join(d, 'series', 'sr1.json'), JSON.stringify(seriesJson(newSeries('sr1', block as never, TODAY, { kind: 'daily' }, 'held', { until: null, count: null }))))
    mkdirSync(join(d, 'days', '2026'), { recursive: true })
    writeFileSync(join(d, 'days', '2026', `${TODAY}.json`), JSON.stringify({ schema: 1, date: TODAY, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 20 * 60, durationMin: 60, fixed: false, name: 'Blok W' }] }))
  })
  const src = mkdtempSync(join(tmpdir(), 'rd-pc07-src-'))
  const pdf = join(src, 'plik.pdf')
  writeFileSync(pdf, Buffer.alloc(1024, 0x41))
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir, RD_E2E_ATTACH: pdf } })
  const rows = page.getByTestId('attachment')
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Template: a file to Blok A.
      await openTemplateBlock(page, 'Szablon B', 'Blok A')
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      // Series: a link.
      await page.getByTestId('templates-back').click().catch(() => undefined)
      await page.getByTestId('series-item').click()
      await expect(page.getByTestId('series-editor')).toBeVisible()
      await page.getByTestId('attach-link-add').click()
      await page.getByTestId('attach-link-input').fill('example.org/seria')
      await page.getByTestId('attach-link-input').press('Enter')
      await expect(rows).toHaveCount(1, { timeout: 30_000 })

      // Tomorrow: both, tagged, without „Usuń”.
      await goToday(page)
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).toContainText('23.12')
      await openBlock(dayTile(page, 'Blok A'))
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByTestId('attachment-origin')).toHaveText('z szablonu')
      await expect(page.getByTestId('attachment-remove')).toHaveCount(0)
      await expect(page.getByTestId('attachment-rename')).toHaveCount(0)
      await page.getByTestId('attachments').scrollIntoViewIfNeeded()
      await shot(page, 'SNT4.4-1-jutro-z-szablonu')
      await page.keyboard.press('Escape')
      await openBlock(dayTile(page, 'Seria S'))
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByTestId('attachment-origin')).toHaveText('z serii')
      await expect(page.getByTestId('attachment-remove')).toHaveCount(0)
      await page.getByTestId('attachments').scrollIntoViewIfNeeded()
      await shot(page, 'SNT4.4-2-jutro-z-serii')
      await page.keyboard.press('Escape')

      // Today: a file of its own to the series' occurrence – only in this day.
      await goToday(page)
      await openBlock(dayTile(page, 'Seria S'))
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      const own = rows.filter({ hasNot: page.getByTestId('attachment-origin') })
      await expect(own).toHaveCount(1)
      await expect(own.getByTestId('attachment-remove')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).toContainText('23.12')
      await openBlock(dayTile(page, 'Seria S'))
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByTestId('attachment-origin')).toHaveText('z serii')
      await page.keyboard.press('Escape')

      // Removal of the attachment and „Cofnij”.
      await goToday(page)
      await openBlock(dayTile(page, 'Seria S'))
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      await rows.filter({ hasNot: page.getByTestId('attachment-origin') }).getByTestId('attachment-remove').click()
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await page.getByTestId('toast-action').last().click()
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      await page.keyboard.press('Escape')

      // A block of today with an attachment removed and back with „Cofnij” – with its attachment.
      await openBlock(dayTile(page, 'Blok W'))
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await expect(dayTile(page, 'Blok W').getByTestId('attach-badge')).toHaveText('📎1')
      await page.getByTestId('block-remove').click()
      await expect(dayTile(page, 'Blok W')).toHaveCount(0, { timeout: 30_000 })
      const wRec = () => attachmentRecords(dir).filter((r) => (r.owner as { blockId?: string }).blockId === 'w1')
      await expect.poll(() => wRec().map((r) => typeof r.removedAt)).toEqual(['number'])
      await shot(page, 'SNT4.4-3-blok-usuniety')
      await page.getByRole('status').filter({ hasText: 'Cofnij' }).last().getByTestId('toast-action').click()
      await expect(dayTile(page, 'Blok W')).toHaveCount(1, { timeout: 30_000 })
      await expect(dayTile(page, 'Blok W').getByTestId('attach-badge')).toHaveText('📎1')
      await expect.poll(() => wRec().map((r) => r.removedAt)).toEqual([null])
      await openBlock(dayTile(page, 'Blok W'))
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await shot(page, 'SNT4.4-4-blok-po-cofnij')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT4b.1: „Usuń z szablonu (Blok A)” – pasek „Usunięty z szablonu: Blok A · Cofnij”, załącznik szablonu i własny jutra do kosza, dzisiejszy zostaje; „Cofnij”; usunięcie szablonu z „Cofnij”', async () => {
  const dir = seedB('tpl-rm')
  const src = mkdtempSync(join(tmpdir(), 'rd-pc07-src-'))
  const pdf = join(src, 'plik.pdf')
  writeFileSync(pdf, Buffer.alloc(1024, 0x41))
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir, RD_E2E_ATTACH: pdf } })
  const rows = page.getByTestId('attachment')
  type Rec = ReturnType<typeof attachmentRecords>[number]
  const state = () => {
    const all = attachmentRecords(dir)
    const pick = (f: (r: Rec) => boolean) => all.filter(f).map((r) => (r.removedAt == null ? 'jest' : 'kosz'))
    return {
      szablon: pick((r) => r.owner.scope === 'template'),
      dzis: pick((r) => r.owner.scope === 'day' && r.owner.date === TODAY),
      jutro: pick((r) => r.owner.scope === 'day' && r.owner.date === TOMORROW)
    }
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openTemplateBlock(page, 'Szablon B', 'Blok A')
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      // Own attachments of today and tomorrow to Blok A.
      await goToday(page)
      await openBlock(dayTile(page, 'Blok A'))
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).toContainText('23.12')
      await openBlock(dayTile(page, 'Blok A'))
      await page.getByTestId('attach-pick').click()
      await expect(rows).toHaveCount(2, { timeout: 30_000 })
      await page.keyboard.press('Escape')
      await expect.poll(state).toEqual({ szablon: ['jest'], dzis: ['jest'], jutro: ['jest'] })

      // „Usuń z szablonu (Blok A)”.
      await openTemplateBlock(page, 'Szablon B', 'Blok A')
      await expect(page.getByTestId('template-block-remove')).toHaveText('Usuń z szablonu (Blok A)')
      await page.getByTestId('template-block-remove').click()
      const toast = page.getByRole('status').filter({ hasText: 'Usunięty z szablonu: Blok A' })
      await expect(toast).toBeVisible({ timeout: 30_000 })
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await shot(page, 'SNT4b.1-1-pasek-usuniety-z-szablonu')
      await expect.poll(state).toEqual({ szablon: ['kosz'], dzis: ['jest'], jutro: ['kosz'] })
      await toast.getByTestId('toast-action').click()
      await expect.poll(state).toEqual({ szablon: ['jest'], dzis: ['jest'], jutro: ['jest'] })
      await expect(page.getByTestId('template-timeline').locator('button[data-testid^="block-"]').filter({ hasText: 'Blok A' })).toHaveCount(1)

      // Removed and back: before „Cofnij” today keeps Blok A with its own attachment, tomorrow has no Blok A.
      await page.getByTestId('template-block-remove').click().catch(async () => {
        await openTemplateBlock(page, 'Szablon B', 'Blok A')
        await page.getByTestId('template-block-remove').click()
      })
      await expect.poll(state).toEqual({ szablon: ['kosz'], dzis: ['jest'], jutro: ['kosz'] })
      await goToday(page)
      await expect(dayTile(page, 'Blok A')).toHaveCount(1)
      await openBlock(dayTile(page, 'Blok A'))
      await expect(rows).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByTestId('attachment-origin')).toHaveCount(0)
      await shot(page, 'SNT4b.1-2-dzis-zostaje-z-wlasnym')
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('day-title')).toContainText('23.12')
      await expect(dayTile(page, 'Blok A')).toHaveCount(0)
      await expect(dayTile(page, 'Blok C')).toHaveCount(1)
      // Back by the undo stack (Ctrl+Z) – the line is gone after leaving the page.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').filter({ hasText: 'Szablon B' }).click()
      await page.keyboard.press('Control+z')
      await expect.poll(state, { timeout: 30_000 }).toEqual({ szablon: ['jest'], dzis: ['jest'], jutro: ['jest'] })

      // The whole template: „Usuń” and „Cofnij”.
      await page.getByTestId('template-editor').getByRole('button', { name: 'Usuń', exact: true }).click()
      const t2 = page.getByRole('status').filter({ hasText: 'Usunięty szablon: Szablon B' })
      await expect(t2).toBeVisible({ timeout: 30_000 })
      await expect(t2.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect.poll(state).toEqual({ szablon: ['kosz'], dzis: ['jest'], jutro: ['kosz'] })
      await shot(page, 'SNT4b.1-3-pasek-usuniety-szablon')
      await t2.getByTestId('toast-action').click()
      await expect.poll(state).toEqual({ szablon: ['jest'], dzis: ['jest'], jutro: ['jest'] })
      await expect(page.getByTestId('template-item').filter({ hasText: 'Szablon B' })).toHaveCount(1, { timeout: 30_000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
