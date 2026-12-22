/**
 * RD-pc29 – SNT2.1–SNT2.5 kalendarze jako warstwy (D419, D425, D427, D428). Jeden przebieg na folderze: dziś (zegar 07:00) blok „Inne obowiązki” 10:00
 * („zebranie kwartalne alfa”), blok „Nauka” 9:00 (widoczny), wydarzenia całodniowe „Konferencja” (potem w „Praca”) i „Urodziny” („Moje”); jutro blok
 * „Inne obowiązki”; pojutrze dzień tylko z blokiem „Inne obowiązki” (Agenda).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { paths } from '../../../../src/shared/data/paths'
import { blocksOn, readJson, shot, tmp, writeJson } from './helpers'

const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const sameWeek = (a: string, b: string) => {
  const mon = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7))
  return mon(a) === mon(b)
}

async function chipsState(page: Page): Promise<string[]> {
  return page.getByTestId('calendar-chip').evaluateAll((els) => els.map((e) => `${(e.textContent ?? '').trim()}:${e.getAttribute('aria-pressed')}`))
}

test('SNT2.1–SNT2.5: kalendarze w Ustawieniach, pole „Kalendarz”, żetony nad widokami, ukrycie tylko w widoku, Ctrl K z ukrytego kalendarza', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = tmp('snt2')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, note: 'zebranie kwartalne alfa' },
      { id: 'v1', categoryId: 'nauka', startMin: 9 * 60, durationMin: 30, fixed: false, name: 'Widoczny' },
      { id: 'r1', categoryId: 'inne', startMin: 7 * 60, durationMin: 30, fixed: false, name: 'Trwający' }
    ],
    { at }
  )
  const tomorrow = addDays(today, 1)
  const after = addDays(today, 2)
  writeJson(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: NO_SESSIONS, blocks: [{ id: 't1', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false }] })
  writeJson(dataDir, paths.day(after), { schema: 1, date: after, dayType: 'zwykly', wakeMin: 6 * 60, sessions: NO_SESSIONS, blocks: [{ id: 'p1', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false }] })
  writeJson(dataDir, 'allday/ad1.json', { schema: 1, id: 'ad1', title: 'Konferencja', startDate: today, endDate: today, color: 'teal' })
  writeJson(dataDir, 'allday/ad3.json', { schema: 1, id: 'ad3', title: 'Urodziny', startDate: today, endDate: today, color: 'rose' })
  const notes: string[] = []
  const first = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const userData = first.userData
  try {
    await withMainLog(userData, async () => {
      const { page } = first
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
      // The running block „Trwający” (Inne obowiązki → later „Praca”).
      await page.evaluate(() => window.rd.timer({ a: 'start', block: 'r1' }))
      await expect.poll(() => page.evaluate(async () => (await window.rd.widget()).block?.name ?? null), { timeout: 30_000 }).toBe('Trwający')

      // SNT2.3: one calendar – no chips in any view.
      await expect(page.getByTestId('calendar-chips')).toHaveCount(0)
      await expect(page.getByTestId('calendar-chip')).toHaveCount(0)
      await page.getByTestId('nav-week').click()
      for (const m of ['week', '3days', 'agenda']) {
        await page.getByTestId(`week-mode-${m}`).click()
        await page.waitForTimeout(300)
        await expect(page.getByTestId('calendar-chip')).toHaveCount(0)
        await expect(page.getByTestId('calendar-hidden-count')).toHaveCount(0)
      }
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('nav-calendar').click()
      await page.waitForTimeout(300)
      await expect(page.getByTestId('calendar-chip')).toHaveCount(0)
      // SNT2.2: the all-day card has no „Kalendarz” with one calendar.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('allday-bar-ad1').click()
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await expect(page.getByTestId('allday-calendar')).toHaveCount(0)
      await shot(page, 'SNT2.2-1-karta-bez-pola-kalendarz')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('allday-card')).toHaveCount(0)
      const summaryBefore = (await page.getByTestId('day-summary').first().textContent())!.trim()

      // SNT2.1: the settings.
      await page.getByTestId('nav-settings').click()
      const rows = page.getByTestId('calendar-row')
      await expect(rows).toHaveCount(1)
      await expect(rows.first().getByLabel('Nazwa kalendarza')).toHaveValue('Moje')
      await expect(rows.first().getByTestId('calendar-remove')).toHaveCount(0)
      const newField = page.getByTestId('calendar-new')
      await newField.fill('Praca')
      await page.getByTestId('calendar-add').click()
      await expect(rows).toHaveCount(2)
      await expect(newField).toHaveValue('')
      await expect(rows.nth(1).getByLabel('Nazwa kalendarza')).toHaveValue('Praca')
      const colorOf = async (i: number) => rows.nth(i).getByTestId('calendar-color').evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-pressed') === 'true'))
      const c0 = await colorOf(0)
      const c1 = await colorOf(1)
      notes.push(`kolor „Moje”=${c0}, „Praca”=${c1}`)
      expect(c1).not.toBe(c0)
      expect(c1).toBeGreaterThanOrEqual(0)
      // Empty name: nothing added.
      await expect(page.getByTestId('calendar-add')).toBeDisabled()
      // Rename and recolour „Praca” (and back to „Praca”).
      const pracaName = rows.nth(1).getByLabel('Nazwa kalendarza')
      await pracaName.fill('Praca 2')
      await pracaName.press('Enter')
      await expect.poll(() => JSON.stringify(readJson(join(dataDir, 'rd.json'))), { timeout: 15_000 }).toContain('Praca 2')
      await pracaName.fill('Praca')
      await pracaName.press('Enter')
      const newColor = (c1 + 2) % 9
      await rows.nth(1).getByTestId('calendar-color').nth(newColor).click()
      await expect.poll(() => colorOf(1), { timeout: 15_000 }).toBe(newColor)
      // „Moje”: rename and recolour work; then back to „Moje”.
      const mojeName = rows.nth(0).getByLabel('Nazwa kalendarza')
      await mojeName.fill('Moje własne')
      await mojeName.press('Enter')
      await expect.poll(() => JSON.stringify(readJson(join(dataDir, 'rd.json'))), { timeout: 15_000 }).toContain('Moje własne')
      await mojeName.fill('Moje')
      await mojeName.press('Enter')
      await rows.nth(0).getByTestId('calendar-color').nth((c0 + 1) % 9).click()
      await expect.poll(() => colorOf(0), { timeout: 15_000 }).toBe((c0 + 1) % 9)
      await expect(rows.nth(0).getByTestId('calendar-remove')).toHaveCount(0)

      // SNT2.2: the category „Inne obowiązki” into „Praca”, back to „Moje”, and into „Praca” again.
      const row = page.locator('[data-testid="category-row"][data-category="inne"]')
      await row.getByTestId('category-more').click()
      const sel = row.getByTestId('category-calendar')
      await expect(sel.locator('option:checked')).toHaveText('Moje')
      await sel.selectOption({ label: 'Praca' })
      await expect(sel.locator('option:checked')).toHaveText('Praca')
      await sel.selectOption({ label: 'Moje' })
      await expect(sel.locator('option:checked')).toHaveText('Moje')
      await sel.selectOption({ label: 'Praca' })
      await expect(sel.locator('option:checked')).toHaveText('Praca')
      await shot(page, 'SNT2.1-1-ustawienia-kalendarze')

      // SNT2.2: the all-day card – „Kalendarz”, „Moje” by default; „Praca” saved and kept.
      await page.getByTestId('nav-today').click()
      const summaryAfter = (await page.getByTestId('day-summary').first().textContent())!.trim()
      notes.push(`podsumowanie dnia przed/po przypisaniu: „${summaryBefore}” / „${summaryAfter}”`)
      expect(summaryAfter).toBe(summaryBefore)
      await page.getByTestId('allday-bar-ad1').click()
      const calSel = page.getByTestId('allday-calendar')
      await expect(calSel).toBeVisible()
      await expect(calSel.locator('option:checked')).toHaveText('Moje')
      await calSel.selectOption({ label: 'Praca' })
      await page.getByTestId('allday-save').click()
      await expect.poll(() => readJson<{ calendarId?: string }>(join(dataDir, 'allday', 'ad1.json'))?.calendarId ?? null, { timeout: 15_000 }).not.toBeNull()
      await expect(page.getByTestId('allday-card')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined)
      if (await page.getByTestId('allday-card').count()) await page.keyboard.press('Escape')
      await page.getByTestId('allday-bar-ad1').click()
      await expect(page.getByTestId('allday-calendar').locator('option:checked')).toHaveText('Praca')
      await shot(page, 'SNT2.2-2-karta-kalendarz-praca')
      await page.keyboard.press('Escape')
      if (await page.getByTestId('allday-card').count()) await page.keyboard.press('Escape')

      // SNT2.3: chips over „Dziś” – in the settings' order, with colour; nothing hidden.
      await expect(page.getByTestId('calendar-chip')).toHaveCount(2)
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:true'])
      await expect(page.getByTestId('calendar-hidden-count')).toHaveCount(0)
      const hoursBefore = await page.getByTestId('today').getByTestId('timeline-hours').evaluate((el) => [el.firstElementChild?.textContent, el.lastElementChild?.textContent, (el as HTMLElement).style.height])
      const bandsBefore = (await page.getByTestId('energy-bands').textContent())!.replace(/\s+/g, ' ')
      const cutoffBefore = await page.getByTestId('today').locator('[data-testid^="marker-"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}@${(e as HTMLElement).style.top}`).sort().join(','))
      await shot(page, 'SNT2.3-1-zetony-dzis')
      // Unchecked „Praca”: the block and the event leave the axis, „ukryte: N”; hours, energy, markers the same; the bar keeps the running block.
      await page.getByTestId('calendar-chip').filter({ hasText: 'Praca' }).click()
      await expect(page.getByTestId('block-w1')).toHaveCount(0)
      await expect(page.getByTestId('block-r1')).toHaveCount(0)
      await expect(page.getByTestId('allday-bar-ad1')).toHaveCount(0)
      await expect(page.getByTestId('allday-bar-ad3')).toBeVisible()
      await expect(page.getByTestId('block-v1')).toBeVisible()
      const hiddenToday = (await page.getByTestId('calendar-hidden-count').textContent())!.trim()
      notes.push(`Dziś po odznaczeniu: „${hiddenToday}” (bloki w1, r1 + wydarzenie ad1)`)
      expect(hiddenToday).toMatch(/^ukryte: [1-9]/)
      const hoursAfter = await page.getByTestId('today').getByTestId('timeline-hours').evaluate((el) => [el.firstElementChild?.textContent, el.lastElementChild?.textContent, (el as HTMLElement).style.height])
      expect(hoursAfter).toEqual(hoursBefore)
      const bandsAfter = (await page.getByTestId('energy-bands').textContent())!.replace(/\s+/g, ' ')
      expect(bandsAfter).toBe(bandsBefore)
      const cutoffAfter = await page.getByTestId('today').locator('[data-testid^="marker-"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}@${(e as HTMLElement).style.top}`).sort().join(','))
      expect(cutoffAfter).toBe(cutoffBefore)
      expect((await page.getByTestId('day-summary').first().textContent())!.trim()).toBe(summaryBefore)
      // SNT2.4: the desktop bar (its view's data) still shows the running block of the hidden calendar.
      const bar = await page.evaluate(async () => {
        const w = await window.rd.widget()
        return { block: w.block?.name ?? null, lines: w.lines.map((l) => `${l.id}:${l.text}`) }
      })
      notes.push(`pasek pulpitu przy ukryciu: blok=${bar.block}`)
      expect(bar.block).toBe('Trwający')
      await shot(page, 'SNT2.3-2-dzis-praca-ukryta')

      // „Tydzień”, „3 dni”, „Agenda”, month: the same choice; the week counts the whole week.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      if (await page.getByTestId('week-today').isEnabled()) await page.getByTestId('week-today').click()
      await expect(page.getByTestId(`week-col-${today}`)).toBeVisible({ timeout: 30_000 })
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:false'])
      await expect(page.getByTestId(`week-block-${today}-w1`)).toHaveCount(0)
      await expect(page.getByTestId(`week-block-${today}-v1`)).toBeVisible()
      const hiddenWeek = (await page.getByTestId('calendar-hidden-count').textContent())!.trim()
      notes.push(`Tydzień: „${hiddenWeek}” (jutro w tym tygodniu: ${sameWeek(today, tomorrow)}, pojutrze: ${sameWeek(today, after)})`)
      const nToday = Number(hiddenToday.replace(/\D+/g, ''))
      const nWeek = Number(hiddenWeek.replace(/\D+/g, ''))
      const extra = (sameWeek(today, tomorrow) ? 1 : 0) + (sameWeek(today, after) ? 1 : 0)
      expect(nWeek).toBe(nToday + extra)
      await shot(page, 'SNT2.3-3-tydzien-ukryte')
      await page.getByTestId('week-mode-3days').click()
      await page.waitForTimeout(300)
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:false'])
      await page.getByTestId('week-mode-agenda').click()
      await page.waitForTimeout(300)
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:false'])
      const agendaHidden = page.getByTestId(`agenda-hidden-${after}`)
      if (await page.getByTestId(`agenda-day-${after}`).count()) {
        await expect(agendaHidden).toContainText('ukryte')
        await expect(page.getByTestId(`agenda-empty-${after}`)).toHaveCount(0)
        notes.push(`Agenda – pojutrze: „${(await agendaHidden.textContent())?.trim()}”`)
      } else notes.push('Agenda – pojutrza nie ma w widoku')
      await shot(page, 'SNT2.3-4-agenda')
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('nav-calendar').click()
      await page.waitForTimeout(500)
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:false'])
      const loadHidden = await page.getByTestId(`month-load-${today}`).getAttribute('data-level').catch(() => null)
      await page.getByTestId('calendar-chip').filter({ hasText: 'Praca' }).click()
      const loadShown = await page.getByTestId(`month-load-${today}`).getAttribute('data-level').catch(() => null)
      notes.push(`kropka obciążenia dziś: ukryte=${loadHidden}, pokazane=${loadShown}`)
      expect(loadHidden).toBe(loadShown)
      await page.getByTestId('calendar-chip').filter({ hasText: 'Praca' }).click()
      await shot(page, 'SNT2.3-5-miesiac')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('block-w1')).toHaveCount(0)

      // SNT2.5: Ctrl K on the block of the hidden calendar – the panel, the tile with „z ukrytego kalendarza Praca”, chips unchanged, not counted.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('kwartalne')
      await expect(page.locator('[data-testid="search-hit"][data-kind="block"]')).toHaveCount(1, { timeout: 30_000 })
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-w1')).toHaveAttribute('data-hidden-calendar', 'Praca')
      await expect(page.getByTestId('block-w1').getByTestId('hidden-calendar')).toContainText('z ukrytego kalendarza Praca')
      notes.push(`panel bloku zawiera podpis: ${((await page.getByTestId('block-editor').textContent()) ?? '').includes('z ukrytego kalendarza')}`)
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:false'])
      const hiddenWithPanel = (await page.getByTestId('calendar-hidden-count').textContent())!.trim()
      notes.push(`ukryte przy otwartym panelu z Ctrl K: „${hiddenWithPanel}” (bez: „${hiddenToday}”)`)
      expect(Number(hiddenWithPanel.replace(/\D+/g, ''))).toBe(nToday - 1)
      await shot(page, 'SNT2.5-1-ctrlk-blok-ukryty')
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-w1')).toHaveCount(0)
      // Ctrl K on the event of „Praca”: its card opens; unchecking… it is already hidden – check „Praca”, open the card, uncheck: the card closes.
      const pracaChip = page.getByTestId('calendar-chip').filter({ hasText: 'Praca' })
      // The chip toggled by the keyboard (focus + Space): no pointer press outside the card (D563 P4: a click beside the card saves and closes it).
      const toggleByKey = async () => {
        await pracaChip.focus()
        await page.keyboard.press('Space')
      }
      await pracaChip.click()
      await expect(pracaChip).toHaveAttribute('aria-pressed', 'true')
      await page.getByTestId('allday-bar-ad1').click()
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await toggleByKey()
      await expect(pracaChip).toHaveAttribute('aria-pressed', 'false')
      await expect(page.getByTestId('allday-card')).toHaveCount(0)
      // The card of an event of „Moje” stays when „Praca” is unchecked (keyboard).
      await toggleByKey()
      await expect(pracaChip).toHaveAttribute('aria-pressed', 'true')
      await page.getByTestId('allday-bar-ad3').click()
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await toggleByKey()
      await expect(pracaChip).toHaveAttribute('aria-pressed', 'false')
      await page.waitForTimeout(500)
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await shot(page, 'SNT2.5-2-karta-moje-zostaje')
      await page.keyboard.press('Escape')
      if (await page.getByTestId('allday-card').count()) await page.keyboard.press('Escape')
      // The same with the mouse: the press on the chip is a click beside the card (D563 P4) – the card closes, saving nothing changed.
      await pracaChip.click()
      await page.getByTestId('allday-bar-ad3').click()
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await pracaChip.click()
      await page.waitForTimeout(500)
      notes.push(`karta „Moje” po kliknięciu myszą w żeton „Praca”: ${(await page.getByTestId('allday-card').count()) ? 'zostaje' : 'zamyka się (klik obok karty, D563 P4)'}`)
      await expect(pracaChip).toHaveAttribute('aria-pressed', 'false')
      if (await page.getByTestId('allday-card').count()) await page.keyboard.press('Escape')
      // Ctrl K on the event of the hidden „Praca”: the card opens with the bar shown.
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('Konferencja')
      const evHit = page.locator('[data-testid="search-hit"]').filter({ hasText: 'Konferencja' }).first()
      await expect(evHit).toBeVisible({ timeout: 30_000 })
      await evHit.click()
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await expect(page.getByTestId('allday-bar-ad1')).toBeVisible()
      expect(await chipsState(page)).toEqual(['Moje:true', 'Praca:false'])
      await shot(page, 'SNT2.5-3-ctrlk-wydarzenie-ukryte')
      await page.keyboard.press('Escape')
      if (await page.getByTestId('allday-card').count()) await page.keyboard.press('Escape')
      await expect(page.getByTestId('allday-bar-ad1')).toHaveCount(0)
    })
  } finally {
    test.info().annotations.push({ type: 'notatki', description: notes.join(' | ') })
    await first.app.close()
  }
  // SNT2.3: the window opened again – still unchecked.
  const second = await launch({ userData, env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      const { page } = second
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('calendar-chip').filter({ hasText: 'Praca' })).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
      await expect(page.getByTestId('block-w1')).toHaveCount(0)
      await page.getByTestId('calendar-chip').filter({ hasText: 'Praca' }).click()
      await expect(page.getByTestId('block-w1')).toBeVisible()
      await shot(page, 'SNT2.3-6-po-restarcie-zaznaczona')
    })
  } finally {
    await second.app.close()
  }
  expect(blocksOn(dataDir, today).length).toBeGreaterThan(0)
  expect(readFileSync(join(dataDir, 'rd.json'), 'utf8')).toContain('Praca')
})
