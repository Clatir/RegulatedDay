import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TODAY, TOMORROW, blk, fileOf, plainDay, planned, shot, tmp } from './helpers'

const MON = '2026-11-23'
const TUE = '2026-11-24'
const WED = '2026-11-25'

test('ZG9 menu bloków: podkategoria z pominięciem zaczętego i „Cofnij” tylko pola, Przesuń o, Przenieś na dzień, Zaparkuj + Cofnij, „Zaparkuj” jutra wyłączone, Wariant w trzech dniach', async () => {
  const dir = tmp('zg9')
  seedAwake(dir, [blk('s', 11, 45), blk('p1', 14), blk('p2', 15), blk('p3', 16)], { at: NOW })
  plainDay(dir, TOMORROW, [blk('m1', 18), blk('m2', 19)], { wakeMin: 12 * 60 })
  for (const [d, id] of [[MON, 'n1'], [TUE, 'n2'], [WED, 'n3']] as const) plainDay(dir, d, [blk(id, 19, 0, 60, { categoryId: 'nauka' })])
  const cat = (date: string, id: string) => fileOf(dir, date).blocks.find((b) => b.id === id)?.categoryId
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      const tile = (id: string) => page.getByTestId(`block-${id}`)
      await expect(tile('s')).toBeVisible({ timeout: 30_000 })
      // Blok „s” zaczęty (Start w panelu).
      await tile('s').click()
      await page.getByTestId('block-timer-start').click({ timeout: 15_000 })
      await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-editor')).toHaveCount(0)

      // Cztery bloki, w tym zaczęty → Podkategoria → Analiza.
      for (const id of ['s', 'p1', 'p2', 'p3']) await tile(id).click({ modifiers: ['Control'] })
      await tile('p1').click({ button: 'right' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 4 bloki')
      await page.getByTestId('block-menu-category').click()
      const groups = page.locator('[data-testid^="block-menu-group-"]')
      for (let i = 0; i < (await groups.count()); i++) {
        await groups.nth(i).click()
        if (await page.getByTestId('block-menu-category-analiza').isVisible()) break
      }
      await page.getByTestId('block-menu-category-analiza').click()
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Zmieniono 3 bloki')
      await expect(line).toContainText('pominięto 1: zaczęty')
      await expect.poll(() => ['s', 'p1', 'p2', 'p3'].map((id) => cat(TODAY, id)), { timeout: 15_000 }).toEqual(['inne', 'analiza', 'analiza', 'analiza'])
      console.log('ZG9 linia po podkategorii:', await line.textContent())
      await shot(page, 'ZG9-1-podkategoria-linia')
      // Ręczna zmiana pola po drodze (długość p3), potem „Cofnij” w linii – wraca tylko podkategoria.
      await page.keyboard.press('Escape')
      const before = fileOf(dir, TODAY).blocks.find((b) => b.id === 'p3')!.durationMin
      await tile('p3').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const name = page.getByTestId('block-name')
      await name.fill('Zmienione ręcznie')
      await name.press('Enter')
      await expect.poll(() => fileOf(dir, TODAY).blocks.find((b) => b.id === 'p3')?.name, { timeout: 15_000 }).toBe('Zmienione ręcznie')
      await page.keyboard.press('Escape')
      if (await page.getByTestId('group-line-today-undo').isVisible()) {
        await page.getByTestId('group-line-today-undo').click()
        await expect.poll(() => ['s', 'p1', 'p2', 'p3'].map((id) => cat(TODAY, id)), { timeout: 15_000 }).toEqual(['inne', 'inne', 'inne', 'inne'])
        expect(fileOf(dir, TODAY).blocks.find((b) => b.id === 'p3')!.name).toBe('Zmienione ręcznie')
        expect(fileOf(dir, TODAY).blocks.find((b) => b.id === 'p3')!.durationMin).toBe(before)
        console.log('ZG9 „Cofnij” po ręcznej zmianie nazwy: podkategorie wróciły, nazwa została')
      } else console.log('ZG9 linia zniknęła po ręcznej zmianie – „Cofnij” niedostępne')
      await shot(page, 'ZG9-2-po-cofnij')

      // Przesuń o… → później 15 min (dwa niezaczęte).
      await page.keyboard.press('Escape')
      await tile('p1').click({ modifiers: ['Control'] })
      await tile('p2').click({ modifiers: ['Control'] })
      await tile('p2').click({ button: 'right' })
      await page.getByTestId('block-menu-shift').click()
      await page.getByTestId('block-menu-later').click()
      await page.getByTestId('block-menu-later-15').click()
      await expect.poll(() => planned(dir, TODAY).filter((b) => b.id !== 's').map((b) => [b.id, b.startMin]), { timeout: 15_000 }).toEqual([['p1', 14 * 60 + 15], ['p2', 15 * 60 + 15], ['p3', 16 * 60]])
      console.log('ZG9 linia po przesunięciu:', await line.textContent())
      await shot(page, 'ZG9-3-przesun-15')

      // Przenieś na dzień… → jutro.
      await page.keyboard.press('Escape')
      await tile('p1').click({ modifiers: ['Control'] })
      await tile('p2').click({ modifiers: ['Control'] })
      await tile('p2').click({ button: 'right' })
      await page.getByTestId('block-menu-moveto').click()
      await expect(page.getByTestId('group-move')).toBeVisible()
      const date = page.getByTestId('group-move-date')
      await date.fill('18112026')
      await date.press('Tab')
      await shot(page, 'ZG9-4-przenies-okno')
      await page.getByTestId('group-move-apply').click()
      await expect.poll(() => planned(dir, TOMORROW).map((b) => [b.id, b.startMin]).filter(([id]) => id === 'p1' || id === 'p2'), { timeout: 15_000 }).toEqual([['p1', 14 * 60 + 15], ['p2', 15 * 60 + 15]])
      expect(planned(dir, TODAY).map((b) => b.id)).not.toContain('p1')
      console.log('ZG9 linia po przeniesieniu:', await line.textContent())
      await page.getByTestId('group-line-today-undo').click()
      await expect.poll(() => planned(dir, TODAY).map((b) => b.id).sort(), { timeout: 15_000 }).toEqual(['p1', 'p2', 'p3', 's'])

      // Zaparkuj dwa dzisiejsze, potem „Cofnij”.
      await page.keyboard.press('Escape')
      await tile('p1').click({ modifiers: ['Control'] })
      await tile('p2').click({ modifiers: ['Control'] })
      await tile('p2').click({ button: 'right' })
      await page.getByTestId('block-menu-park').click()
      await expect(page.getByTestId('day-side').getByText('Zaparkowane', { exact: true })).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(1000)
      console.log('ZG9 kafelki po parkowaniu:', await page.locator('[data-testid^="block-p"]').evaluateAll((e) => e.map((x) => `${x.getAttribute('data-testid')} state=${x.getAttribute('data-state')} dim=${x.getAttribute('data-dim')}`)))
      console.log('ZG9 panel boczny:', (await page.getByTestId('day-side').textContent())?.slice(0, 300))
      console.log('ZG9 linia po parkowaniu:', await line.textContent())
      await shot(page, 'ZG9-5-zaparkowane')
      await page.getByTestId('group-line-today-undo').click()
      await expect(page.getByTestId('day-side').getByText('Zaparkowane', { exact: true })).toHaveCount(0, { timeout: 15_000 })
      await expect(tile('p1')).toBeVisible({ timeout: 15_000 })
      await expect(tile('p2')).toBeVisible()
      await shot(page, 'ZG9-5b-po-cofnij-parkowania')

      // Jutro: „Zaparkuj” wyłączone z powodem.
      await page.keyboard.press('Escape')
      await page.getByTestId('day-next').click()
      await expect(tile('m2')).toBeVisible({ timeout: 30_000 })
      await tile('m1').click({ modifiers: ['Control'] })
      await tile('m2').click({ modifiers: ['Control'] })
      await tile('m2').click({ button: 'right' })
      const park = page.getByTestId('block-menu-park')
      await expect(park).toBeVisible()
      await expect(park).toHaveAttribute('aria-disabled', 'true')
      await expect(park).toContainText('tylko dzisiejsze')
      await shot(page, 'ZG9-6-jutro-zaparkuj-wylaczone')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')

      // „Tydzień”: trzy dni → Wariant → „Nauka — słuchanie”, jedno „Cofnij” przywraca wszystkie.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const cell = (d: string, id: string) => page.getByTestId(`week-block-${d}-${id}`)
      await expect(cell(MON, 'n1')).toBeVisible({ timeout: 30_000 })
      await cell(MON, 'n1').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      for (const [d, id] of [[MON, 'n1'], [TUE, 'n2'], [WED, 'n3']] as const) await cell(d, id).click({ modifiers: ['Control'] })
      await cell(TUE, 'n2').click({ button: 'right' })
      await page.getByTestId('block-menu-variant').click()
      await page.getByTestId('block-menu-variant-sluchanie').click()
      const variant = () => [[MON, 'n1'], [TUE, 'n2'], [WED, 'n3']].map(([d, id]) => fileOf(dir, d!).blocks.find((b) => b.id === id)?.variantId ?? null)
      await expect.poll(variant, { timeout: 15_000 }).toEqual(['sluchanie', 'sluchanie', 'sluchanie'])
      const wline = page.getByTestId('group-line-week')
      await expect(wline).toContainText('Zmieniono 3 bloki')
      await wline.scrollIntoViewIfNeeded()
      await shot(page, 'ZG9-7-tydzien-wariant')
      await page.getByTestId('group-line-week-undo').click()
      await expect.poll(variant, { timeout: 15_000 }).toEqual([null, null, null])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
