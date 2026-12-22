/**
 * RD-pc29 – I5 (klik osi „Dziś” nic nie tworzy, D496), U2 (nowy blok zapisuje się sam, szkic na osi, D461, D466) i U5 (pole „Koniec”, D464).
 * Zegar aplikacji przypięty na 07:00 dnia logicznego (dzień zwykły bez sesji, pusty plan).
 */
import { expect, test } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { blocksOn, clickEmptyAxis, hourLabelY, shot, tmp } from './helpers'

const plusDays = (d: string, n: number) => addDays(d, n)

test('I5 + U2: Dziś – goły klik osi nic, przeciągnięcie daje szkic i blok (sam się zapisuje, „Dodano blok · Cofnij”); „+ Blok” 20:00 i „Cofnij”; Szablony – klik dodaje blok; Tydzień – dwa dni, „Dodano 2 bloki”', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('i5')
  const { today } = seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      const today$ = page.getByTestId('today')
      // I5 / U2: a bare click on the empty axis – nothing: no panel, no draft tile, nothing in the file.
      await clickEmptyAxis(page, today$)
      await page.waitForTimeout(600)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      expect(blocksOn(dataDir, today)).toEqual([])
      // U2: a click on the axis and right away on the day's title – no block left.
      await clickEmptyAxis(page, today$)
      await page.getByTestId('day-title').click()
      await page.waitForTimeout(800)
      expect(blocksOn(dataDir, today)).toEqual([])
      await shot(page, 'I5-1-klik-osi-nic')

      // I5: a drag 10:00–11:00 – a draft (dashed tile with hours) and a block.
      const a = await hourLabelY(today$, '10:00')
      const b = await hourLabelY(today$, '11:00', false)
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move(a.x, a.y + 20, { steps: 4 })
      await page.mouse.move(a.x, b.y, { steps: 6 })
      await page.mouse.up()
      const tile = page.getByTestId('draft-tile')
      await expect(tile).toBeVisible()
      await expect(tile).toHaveCSS('border-top-style', 'dashed')
      await expect(page.getByTestId('draft-tile-hours')).toContainText('10:00–11:00')
      await expect(page.getByTestId('block-add')).toHaveCount(0)
      await shot(page, 'I5-2-przeciagniecie-szkic')
      // U2: the name typed and a click on the day's title saves it – no „Dodaj”.
      await page.getByTestId('block-name').fill('Spotkanie')
      // D466: the tile follows start / end / length (not the name typed, which is not committed yet).
      await expect(tile).toBeVisible()
      await page.getByTestId('day-title').click()
      await expect.poll(() => blocksOn(dataDir, today).map((x) => [x.startMin, x.durationMin, x.name]), { timeout: 15_000 }).toEqual([[600, 60, 'Spotkanie']])
      await expect(page.getByRole('status').filter({ hasText: 'Dodano blok' })).toBeVisible()
      await expect(page.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await shot(page, 'U2-1-zapis-sam-dodano-blok')

      // U2: „+ Blok”, start 20:00, Enter – saved at the first field; „Cofnij” in the toast takes it away.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.getByTestId('block-start').fill('20:00')
      await page.getByTestId('block-start').press('Enter')
      await expect.poll(() => blocksOn(dataDir, today).map((x) => x.startMin), { timeout: 15_000 }).toEqual([600, 1200])
      // The panel stays open with the field kept.
      await expect(page.getByTestId('block-start')).toHaveValue('20:00')
      await expect(page.getByRole('status').filter({ hasText: 'Dodano blok' }).last()).toBeVisible()
      await page.getByTestId('toast-action').last().click()
      await expect.poll(() => blocksOn(dataDir, today).map((x) => x.startMin), { timeout: 15_000 }).toEqual([600])
      await page.keyboard.press('Escape')

      // I5: „Szablony” – a click on the empty axis still adds a block.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const tpl = page.getByTestId('template-timeline')
      await expect(tpl).toBeVisible()
      const before = await tpl.locator('[data-block-title]').count()
      await clickEmptyAxis(page, tpl)
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => tpl.locator('[data-block-title]').count(), { timeout: 15_000 }).toBe(before + 1)
      await shot(page, 'I5-3-szablony-klik-dodaje')
      await page.keyboard.press('Escape')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('U2: Tydzień – przeciągnięcie przez dwa dni i klik obok okienka zapisuje dwa bloki („Dodano 2 bloki · Cofnij”)', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u2w')
  const { today } = seedAwake(dataDir, [], { at })
  // Next week's Tuesday and Wednesday – plain empty days.
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const nextMon = plusDays(today, 7 - dow)
  const tue = plusDays(nextMon, 1)
  const wed = plusDays(nextMon, 2)
  seedPlainDay(dataDir, tue)
  seedPlainDay(dataDir, wed)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId(`week-col-${tue}`)).toBeVisible({ timeout: 30_000 })
      const l10 = page.getByTestId('week-hour-600')
      await l10.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const y10 = (await l10.boundingBox())!
      const y11 = (await page.getByTestId('week-hour-660').boundingBox())!
      const ct = (await page.getByTestId(`week-col-${tue}`).boundingBox())!
      const cw = (await page.getByTestId(`week-col-${wed}`).boundingBox())!
      const ya = y10.y + y10.height / 2
      const yb = y11.y + y11.height / 2
      await page.mouse.move(ct.x + ct.width / 2, ya)
      await page.mouse.down()
      await page.mouse.move(ct.x + ct.width / 2, ya + 20, { steps: 4 })
      await page.mouse.move(cw.x + cw.width / 2, yb, { steps: 8 })
      await page.mouse.up()
      const small = page.getByTestId('week-new')
      await expect(small).toBeVisible()
      await expect(small).toHaveAttribute('data-dates', `${tue},${wed}`)
      await expect(page.getByTestId('week-new-add')).toHaveCount(0)
      await shot(page, 'U2-2-tydzien-dwa-dni-okienko')
      await page.getByTestId('week-title').click()
      await expect(small).toBeHidden()
      await expect.poll(() => [blocksOn(dataDir, tue).length, blocksOn(dataDir, wed).length], { timeout: 15_000 }).toEqual([1, 1])
      await expect(page.getByRole('status').filter({ hasText: 'Dodano 2 bloki' })).toBeVisible()
      await expect(page.getByTestId('toast-action')).toHaveText('Cofnij')
      await shot(page, 'U2-3-tydzien-dodano-2-bloki')
      // A bare click on an empty place and a click beside the small window – nothing is left.
      const thu = plusDays(nextMon, 3)
      const ch = (await page.getByTestId(`week-col-${thu}`).boundingBox())!
      const n = blocksOn(dataDir, thu).length
      await page.mouse.click(ch.x + ch.width / 2, ya)
      await expect(small).toBeVisible()
      await page.getByTestId('week-title').click()
      await expect(small).toBeHidden()
      await page.waitForTimeout(800)
      expect(blocksOn(dataDir, thu).length).toBe(n)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('U5: pole „Koniec” – 22:00→9:00 = 11 h i „+1 dzień”; 9:00→10:30 = 1 h 30 min, długość 45 min → 9:45; blok „po bloku” – „ok. HH:MM”', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('u5')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'n1', categoryId: 'inne', startMin: 22 * 60, durationMin: 60, fixed: false, name: 'Nocny' },
      { id: 'm1', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, name: 'Ranny' },
      { id: 'p1', categoryId: 'inne', startMin: 14 * 60, durationMin: 60, fixed: false, name: 'Pierwszy' },
      { id: 'p2', categoryId: 'inne', anchor: 'p1', startMin: null, durationMin: 30, fixed: false, name: 'Po bloku' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-n1')).toBeVisible({ timeout: 30_000 })
      const span = (id: string) => blocksOn(dataDir, today).find((x) => x.id === id)
      // 22:00 → end 9:00: 11 h, „+1 dzień”, the start stays.
      await page.getByTestId('block-n1').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-end').fill('9:00')
      await page.getByTestId('block-end').press('Enter')
      await expect.poll(() => [span('n1')?.startMin, span('n1')?.durationMin], { timeout: 15_000 }).toEqual([22 * 60, 11 * 60])
      await expect(page.getByTestId('block-duration')).toHaveValue('11 h')
      await expect(page.getByTestId('block-end-day')).toHaveText('+1 dzień')
      await expect(page.getByTestId('block-start')).toHaveValue('22:00')
      await shot(page, 'U5-1-koniec-nastepnej-doby')
      await page.keyboard.press('Escape')
      // 9:00 → end 10:30: 1 h 30 min; then the length 45 min: end 9:45.
      await page.getByTestId('block-m1').click()
      await expect(page.getByTestId('block-start')).toHaveValue('09:00')
      await page.getByTestId('block-end').fill('10:30')
      await page.getByTestId('block-end').press('Enter')
      await expect.poll(() => [span('m1')?.startMin, span('m1')?.durationMin], { timeout: 15_000 }).toEqual([9 * 60, 90])
      await expect(page.getByTestId('block-duration')).toHaveValue('1 h 30 min')
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect(page.getByTestId('block-end')).toHaveValue('09:45')
      await expect.poll(() => [span('m1')?.startMin, span('m1')?.durationMin], { timeout: 15_000 }).toEqual([9 * 60, 45])
      await shot(page, 'U5-2-dlugosc-45')
      await page.keyboard.press('Escape')
      // A block „po bloku”: the end is the text „ok. HH:MM”.
      await page.getByTestId('block-p2').click()
      await expect(page.getByTestId('block-end-forecast')).toHaveText(/^ok\. \d{2}:\d{2}$/)
      await expect(page.getByTestId('block-end')).toHaveCount(0)
      await shot(page, 'U5-3-po-bloku-ok')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
