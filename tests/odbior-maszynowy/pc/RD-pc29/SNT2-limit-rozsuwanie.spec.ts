/**
 * RD-pc29 – SNT2.1 (limit 12, usunięcie z toastem i „Cofnij” na swoje miejsce) i SNT2.4 (rozsuwanie przesuwa też ukryte bloki,
 * „Przesunięto N bloków (w tym M ukrytych)” w oknie, pasek pulpitu bez dopisku).
 */
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOn, readJson, shot, tmp, writeJson } from './helpers'

test('SNT2.1: do 12 kalendarzy („Dodaj” wyłączone z podpowiedzią), usunięcie „Praca” – toast z liczbą kategorii i wydarzeń, „Cofnij” na to samo miejsce z kategorią', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('snt21')
  const { today } = seedAwake(dataDir, [{ id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }], { at })
  writeJson(dataDir, 'allday/ad1.json', { schema: 1, id: 'ad1', title: 'Konferencja', startDate: today, endDate: today, color: 'teal' })
  const notes: string[] = []
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      const rows = page.getByTestId('calendar-row')
      const add = async (n: string) => {
        const k = await rows.count()
        await page.getByTestId('calendar-new').fill(n)
        await page.getByTestId('calendar-new').press('Enter')
        await expect(rows).toHaveCount(k + 1, { timeout: 15_000 })
      }
      await add('Praca')
      await add('Dom')
      // „Inne obowiązki” into „Praca”, the event into „Praca”.
      const cat = page.locator('[data-testid="category-row"][data-category="inne"]')
      await cat.getByTestId('category-more').click()
      await cat.getByTestId('category-calendar').selectOption({ label: 'Praca' })
      await expect(cat.getByTestId('category-calendar').locator('option:checked')).toHaveText('Praca')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('allday-bar-ad1').click()
      await page.getByTestId('allday-calendar').selectOption({ label: 'Praca' })
      await page.getByTestId('allday-save').click()
      await expect.poll(() => readJson<{ calendarId?: string }>(join(dataDir, 'allday', 'ad1.json'))?.calendarId ?? null, { timeout: 15_000 }).not.toBeNull()
      if (await page.getByTestId('allday-card').count()) await page.keyboard.press('Escape')
      await page.getByTestId('nav-settings').click()
      for (let i = 4; i <= 12; i++) await add(`K${i}`)
      await expect(rows).toHaveCount(12)
      await expect(page.getByTestId('calendar-add')).toBeDisabled()
      await expect(page.getByTestId('calendar-new')).toBeDisabled()
      await expect(page.getByTestId('calendar-limit')).toHaveText('Najwyżej 12 kalendarzy – usuń któryś, żeby dodać nowy.')
      await page.getByTestId('calendar-limit').scrollIntoViewIfNeeded()
      await shot(page, 'SNT2.1-2-dwanascie-limit')
      // Remove „Praca” (2nd): the toast says what goes back to „Moje”.
      const ids = () => rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-calendar')))
      const before = await ids()
      await rows.nth(1).getByTestId('calendar-remove').click()
      await expect(rows).toHaveCount(11)
      const toast = page.getByRole('status').filter({ hasText: 'Usunięto kalendarz' })
      await expect(toast).toBeVisible()
      const text = (await toast.textContent())!.trim()
      notes.push(`toast: ${text}`)
      expect(text).toContain('Usunięto kalendarz „Praca”')
      expect(text).toContain('1 kategoria')
      expect(text).toContain('1 wydarzenie')
      const calOf = async () => {
        if (!(await cat.getByTestId('category-calendar').count())) await cat.getByTestId('category-more').click()
        return (await cat.getByTestId('category-calendar').locator('option:checked').textContent())?.trim()
      }
      await expect.poll(calOf, { timeout: 15_000 }).toBe('Moje')
      notes.push(`wydarzenie po usunięciu: calendarId=${readJson<{ calendarId?: string }>(join(dataDir, 'allday', 'ad1.json'))?.calendarId}`)
      await shot(page, 'SNT2.1-3-usuniecie-toast')
      // „Cofnij”: back at its place with its category.
      await toast.getByTestId('toast-action').click()
      await expect(rows).toHaveCount(12, { timeout: 15_000 })
      expect(await ids()).toEqual(before)
      await expect(rows.nth(1).getByLabel('Nazwa kalendarza')).toHaveValue('Praca')
      await expect.poll(calOf, { timeout: 15_000 }).toBe('Praca')
      const evCal = readJson<{ calendarId?: string }>(join(dataDir, 'allday', 'ad1.json'))?.calendarId
      notes.push(`wydarzenie po „Cofnij”: calendarId=${evCal}, Praca=${before[1]}`)
      await shot(page, 'SNT2.1-4-cofnij-na-miejsce')
    })
    expect(errors).toEqual([])
  } finally {
    test.info().annotations.push({ type: 'notatki', description: notes.join(' | ') })
    await app.close()
  }
  expect(blocksOn(dataDir, today).length).toBe(1)
})

test('SNT2.4: rozsuwanie przy ukrytym „Praca” przesuwa też ukryty blok; linia w oknie „… (w tym M ukrytych)”; pasek pulpitu bez dopisku', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('snt24')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'v1', categoryId: 'nauka', startMin: 12 * 60, durationMin: 60, fixed: false, name: 'Widoczny' },
      { id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, name: 'Ukryty' },
      { id: 'w2', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, name: 'Ukryty 2' }
    ],
    { at }
  )
  const notes: string[] = []
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-v1')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('calendar-new').fill('Praca')
      await page.getByTestId('calendar-add').click()
      const cat = page.locator('[data-testid="category-row"][data-category="inne"]')
      await cat.getByTestId('category-more').click()
      await cat.getByTestId('category-calendar').selectOption({ label: 'Praca' })
      await expect(cat.getByTestId('category-calendar').locator('option:checked')).toHaveText('Praca')
      await page.getByTestId('nav-today').click()
      await page.getByTestId('calendar-chip').filter({ hasText: 'Praca' }).click()
      await expect(page.getByTestId('block-w1')).toHaveCount(0)
      // Drag „Widoczny” (12:00) onto 10:00 – the place of the hidden blocks.
      const tile = page.getByTestId('block-v1')
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const box = (await tile.boundingBox())!
      const x = box.x + box.width / 2
      const y = box.y + 12
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y - 20, { steps: 4 })
      await page.mouse.move(x, y - 132, { steps: 8 })
      await page.mouse.up()
      await page.waitForTimeout(1500)
      const after1 = blocksOn(dataDir, today).map((b) => `${b.id}@${b.startMin}`)
      const line1 = (await page.getByTestId('group-line-today').textContent().catch(() => null)) ?? ''
      const allText = await page.locator('[role="status"]').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))
      notes.push(`po przeciągnięciu: plik=${after1.join(',')}; linia=„${line1.trim()}”; komunikaty=${JSON.stringify(allText)}`)
      await shot(page, 'SNT2.4-1-po-przeciagnieciu')
      // A „Rozsuń” offered by the line: take it.
      const spread = page.getByRole('button', { name: 'Rozsuń' })
      if (await spread.count()) {
        await spread.first().click()
        await page.waitForTimeout(1500)
      }
      const after2 = blocksOn(dataDir, today)
      const line2 = (await page.getByTestId('group-line-today').textContent().catch(() => null)) ?? ''
      const msgs2 = await page.locator('[role="status"]').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))
      notes.push(`po rozsunięciu: plik=${after2.map((b) => `${b.id}@${b.startMin}`).join(',')}; linia=„${line2.trim()}”; komunikaty=${JSON.stringify(msgs2)}`)
      await shot(page, 'SNT2.4-2-rozsuniete')
      const v1 = after2.find((b) => b.id === 'v1')!
      const w1 = after2.find((b) => b.id === 'w1')!
      // The hidden blocks are not left under the moved one.
      expect(v1.startMin).toBe(10 * 60)
      expect(w1.startMin! >= v1.startMin! + v1.durationMin).toBe(true)
      const lineText = [line2, ...msgs2].join(' ')
      // The desktop bar's lines: no word of the hidden ones.
      const bar = await page.evaluate(async () => (await window.rd.widget()).lines.map((l) => `${l.id}:${l.text}`))
      notes.push(`linie paska pulpitu: ${JSON.stringify(bar)}`)
      // The panel's „Długość” lengthening a visible block onto the hidden ones (another way to push).
      await page.getByTestId('block-v1').click()
      await page.getByTestId('block-duration').fill('3h')
      await page.getByTestId('block-duration').press('Enter')
      await page.waitForTimeout(1500)
      const line3 = (await page.getByTestId('group-line-today').textContent().catch(() => null)) ?? ''
      const msgs3 = await page.locator('[role="status"]').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))
      notes.push(`po wydłużeniu w panelu: plik=${blocksOn(dataDir, today).map((b) => `${b.id}@${b.startMin}+${b.durationMin}`).join(',')}; linia=„${line3.trim()}”; komunikaty=${JSON.stringify(msgs3)}`)
      await shot(page, 'SNT2.4-3-wydluzenie-panel')
      expect(lineText, 'linia w oknie po „Rozsuń” przy ukrytych blokach').toMatch(/Przesunięto \d+ blok\S* \(w tym \d+ ukryt\S*\)/)
      expect(bar.join(' ')).not.toContain('ukryt')
    })
    expect(errors).toEqual([])
  } finally {
    test.info().annotations.push({ type: 'notatki', description: notes.join(' | ') })
    await app.close()
  }
})
