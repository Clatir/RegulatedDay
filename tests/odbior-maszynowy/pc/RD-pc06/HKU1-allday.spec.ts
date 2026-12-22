// RD-pc06 · HKU1.1–HKU1.5: all-day and multi-day events (D405–D407). The strip of „Dziś” (new, edit, remove, „Cofnij”, budget),
// the week (bar over three columns, „+N więcej”, ‹ ›, sticky), „To wolne” (question, „Tak”, „Cofnij”, today → the dialog),
// the month, the morning plan and Ctrl K, the desktop bar's label.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addDays } from '../../../../src/shared/time/zone'
import { shortTitle } from '../../../../src/shared/widget'
import { budgetKept } from '../../../fixtures/budgetLine'
import { launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './helpers'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'

interface Stored { id: string; title: string; startDate: string; endDate: string; note?: string; color?: string; free?: boolean }
const stored = (dir: string): Stored[] => {
  const f = join(dir, 'allday')
  if (!existsSync(f)) return []
  return readdirSync(f).filter((x) => x.endsWith('.json')).map((x) => JSON.parse(readFileSync(join(f, x), 'utf8')) as Stored)
}
const dayType = (dir: string, date: string): string | null => {
  const p = join(dir, 'days', date.slice(0, 4), `${date}.json`)
  return existsSync(p) ? ((JSON.parse(readFileSync(p, 'utf8')) as { dayType?: string }).dayType ?? null) : null
}
function seedEvent(dir: string, e: { id: string; title: string; startDate: string; endDate: string; color?: string; note?: string }) {
  mkdirSync(join(dir, 'allday'), { recursive: true })
  writeFileSync(join(dir, 'allday', `${e.id}.json`), JSON.stringify({ schema: 1, color: 'amber', note: '', free: false, calendarId: null, updatedAt: Date.now(), ...e }, null, 2))
}
const pl = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
const dow = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7
const mondayOf = (d: string) => addDays(d, -dow(d))
const centre = async (page: Page, id: string) => {
  const b = (await page.getByTestId(id).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test('HKU1.1 pas w „Dziś”: nowe wydarzenie z kolorem i pogrubioną notatką, drugie w wolnym rzędzie, edycja, „Usuń” i „Cofnij”, budżet bez zmian', async () => {
  test.setTimeout(240_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-hku11-'))
  const { today } = seedAwake(dir, [{ id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-w1')).toBeVisible({ timeout: 30_000 })
      const summary = await page.getByTestId('day-summary').innerText()
      const strip = page.getByTestId('allday-today')
      await expect(strip).toBeVisible()
      await expect(strip).toHaveAttribute('data-rows', '1')
      await strip.scrollIntoViewIfNeeded()
      await shot(page, 'HKU1.1-1-pusty-pas')
      await page.getByTestId(`allday-cell-${today}`).click()
      const card = page.getByTestId('allday-card')
      await expect(card).toBeVisible()
      await page.getByTestId('allday-title').fill('Urodziny')
      await page.getByTestId('allday-color-rose').click()
      await card.getByRole('textbox', { name: 'Notatka' }).click()
      await page.keyboard.press('Control+b')
      await page.keyboard.type('Tort')
      await page.keyboard.press('Control+b')
      await page.keyboard.type(' o 18')
      await shot(page, 'HKU1.1-2-karta-nowego')
      await page.getByTestId('allday-save').click()
      await expect(card).toBeHidden()
      await expect.poll(() => stored(dir).map((e) => [e.title, e.color, e.note]), { timeout: 15_000 }).toEqual([['Urodziny', 'rose', '**Tort** o 18']])
      const id = stored(dir)[0]!.id
      const bar = page.getByTestId(`allday-bar-${id}`)
      await expect(bar).toBeVisible()
      const bg = await bar.evaluate((el) => getComputedStyle(el).borderLeftColor)
      console.log('HKU1.1 kolor belki (lewa krawędź):', bg)
      // Not on the axis of hours.
      expect(await page.locator('button[data-testid^="block-"]').filter({ hasText: 'Urodziny' }).count()).toBe(0)
      await expect.poll(async () => budgetKept(summary, await page.getByTestId('day-summary').innerText()), { timeout: 15_000 }).toBe(true)
      // The free row under the bar: a second event by a click.
      await expect(strip).toHaveAttribute('data-rows', '2')
      await strip.scrollIntoViewIfNeeded()
      const sb = (await strip.boundingBox())!
      await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height - 4)
      await expect(card).toHaveAttribute('data-new', 'true')
      await page.getByTestId('allday-title').fill('Kolacja')
      await page.getByTestId('allday-save').click()
      await expect(card).toBeHidden()
      await expect.poll(() => stored(dir).map((e) => e.title).sort(), { timeout: 15_000 }).toEqual(['Kolacja', 'Urodziny'])
      await expect(strip).toHaveAttribute('data-rows', '3')
      await strip.scrollIntoViewIfNeeded()
      await shot(page, 'HKU1.1-3-dwa-wydarzenia')
      // Edit the title.
      await bar.click()
      await page.getByTestId('allday-title').fill('Urodziny Ani')
      await page.getByTestId('allday-save').click()
      await expect(card).toBeHidden()
      await expect.poll(() => stored(dir).find((e) => e.id === id)?.title, { timeout: 15_000 }).toBe('Urodziny Ani')
      // Remove and „Cofnij”.
      await bar.click()
      await page.getByTestId('allday-remove').click()
      await expect(bar).toHaveCount(0)
      const line = page.getByTestId('allday-removed')
      await expect(line).toHaveText(/Usunięto „Urodziny Ani”/)
      await shot(page, 'HKU1.1-4-usunieto-cofnij')
      await expect.poll(() => stored(dir).some((e) => e.id === id), { timeout: 15_000 }).toBe(false)
      await page.getByTestId('allday-line-undo').click()
      await expect(bar).toBeVisible()
      await expect.poll(() => stored(dir).filter((e) => e.id === id).map((e) => [e.title, e.color, e.note]), { timeout: 15_000 }).toEqual([['Urodziny Ani', 'rose', '**Tort** o 18']])
      await expect.poll(async () => budgetKept(summary, await page.getByTestId('day-summary').innerText()), { timeout: 15_000 }).toBe(true)
      console.log('HKU1.1 podsumowanie przed / po:', JSON.stringify(summary), JSON.stringify(await page.getByTestId('day-summary').innerText()))
      await bar.click()
      await expect(card.locator('strong')).toHaveText('Tort')
      await shot(page, 'HKU1.1-5-po-cofnij-karta')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU1.2 „Tydzień”: belka środa–piątek, czwartek z „+N więcej”, wydarzenie przez koniec tygodnia ‹ / ›, pas przyklejony', async () => {
  test.setTimeout(240_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-hku12-'))
  const { today } = seedAwake(dir, [])
  const mon = addDays(mondayOf(today), 7)
  const [wed, thu, fri, sun] = [addDays(mon, 2), addDays(mon, 3), addDays(mon, 4), addDays(mon, 6)]
  for (let i = 1; i <= 4; i++) seedEvent(dir, { id: `t${i}`, title: `Czwartek ${i}`, startDate: thu, endDate: thu, color: 'teal' })
  seedEvent(dir, { id: 'sw', title: 'Wyjazd', startDate: sun, endDate: addDays(sun, 2), color: 'violet' })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', mon, { timeout: 30_000 })
      await expect(page.getByTestId(`week-day-${mon}`)).toBeVisible({ timeout: 30_000 })
      // Drag Wednesday → Friday.
      const a = await centre(page, `allday-cell-${wed}`)
      const c = await centre(page, `allday-cell-${fri}`)
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move((a.x + c.x) / 2, a.y, { steps: 4 })
      await page.mouse.move(c.x, c.y, { steps: 4 })
      await page.mouse.up()
      await expect(page.getByTestId('allday-card')).toBeVisible()
      await expect(page.getByTestId('allday-start')).toHaveValue(pl(wed))
      await expect(page.getByTestId('allday-end')).toHaveValue(pl(fri))
      await page.getByTestId('allday-title').fill('Konferencja')
      await page.getByTestId('allday-save').click()
      await expect(page.getByTestId('allday-card')).toBeHidden()
      await expect.poll(() => stored(dir).filter((e) => e.title === 'Konferencja').map((e) => [e.startDate, e.endDate]), { timeout: 15_000 }).toEqual([[wed, fri]])
      const kid = stored(dir).find((e) => e.title === 'Konferencja')!.id
      const kbar = page.getByTestId(`allday-bar-${kid}`)
      await expect(kbar).toBeVisible()
      const kb = (await kbar.boundingBox())!
      const hw = (await page.getByTestId(`week-day-${wed}`).boundingBox())!
      const hf = (await page.getByTestId(`week-day-${fri}`).boundingBox())!
      console.log('HKU1.2 belka vs nagłówki:', JSON.stringify({ bar: [kb.x, kb.x + kb.width], heads: [hw.x, hf.x + hf.width] }))
      expect(Math.abs(kb.x - hw.x)).toBeLessThan(6)
      expect(Math.abs(kb.x + kb.width - (hf.x + hf.width))).toBeLessThan(6)
      expect(await page.locator(`[data-testid="allday-bar-${kid}"]`).count()).toBe(1)
      // Thursday: at most 3 rows of bars, the rest „+N więcej”.
      const more = page.getByTestId(`allday-more-${thu}`)
      await expect(more).toBeVisible()
      const moreText = await more.innerText()
      const lanes = async () => (await page.locator('[data-testid^="allday-bar-"]').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent != null).map((e) => [e.getAttribute('data-testid'), e.getAttribute('data-lane')])))
      const shownBefore = await lanes()
      console.log('HKU1.2 „więcej”:', moreText, 'belki:', JSON.stringify(shownBefore))
      const maxLane = Math.max(...shownBefore.map((x) => Number(x[1])))
      expect(maxLane).toBeLessThanOrEqual(2)
      // Thursday has 5 events (Konferencja + 4): 3 shown → „+2 więcej”.
      expect(moreText).toBe('+2 więcej')
      await shot(page, 'HKU1.2-1-tydzien-konferencja-wiecej')
      await more.click()
      await expect(more).toHaveText('Zwiń')
      const shownOpen = await lanes()
      console.log('HKU1.2 po rozwinięciu:', JSON.stringify(shownOpen))
      expect(shownOpen.length).toBe(6)
      await shot(page, 'HKU1.2-2-rozwiniete')
      await more.click()
      await expect(more).toHaveText('+2 więcej')
      // Sunday → Tuesday: › on Sunday.
      const sw = page.getByTestId('allday-bar-sw')
      await expect(sw).toHaveAttribute('data-from', sun)
      await expect(sw).toHaveAttribute('data-to', sun)
      const swText = await sw.innerText()
      console.log('HKU1.2 niedziela:', JSON.stringify(swText))
      expect(swText).toContain('›')
      expect(swText).not.toContain('‹')
      // Sticky on scroll.
      await page.getByTestId('week-grid').evaluate((el) => el.scrollIntoView({ block: 'end' }))
      await page.mouse.wheel(0, 800)
      await page.waitForTimeout(500)
      await expect(kbar).toBeInViewport()
      const kb2 = (await kbar.boundingBox())!
      const head2 = (await page.getByTestId(`week-day-${wed}`).boundingBox())!
      console.log('HKU1.2 po przewinięciu – belka y / nagłówek y:', kb2.y, head2.y)
      expect(kb2.y).toBeGreaterThan(head2.y)
      await shot(page, 'HKU1.2-3-przewiniete')
      // Next week: ‹ and Monday–Tuesday.
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', addDays(mon, 7), { timeout: 30_000 })
      const sw2 = page.getByTestId('allday-bar-sw')
      await expect(sw2).toHaveAttribute('data-from', addDays(mon, 7), { timeout: 15_000 })
      await expect(sw2).toHaveAttribute('data-to', addDays(mon, 8))
      const sw2Text = await sw2.innerText()
      console.log('HKU1.2 następny tydzień:', JSON.stringify(sw2Text))
      expect(sw2Text).toContain('‹')
      expect(sw2Text).not.toContain('›')
      await shot(page, 'HKU1.2-4-nastepny-tydzien')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU1.3 „To wolne”: „Nie”, sama zmiana tytułu bez pytania, wyłącz/włącz – „Tak”, „Kalendarz”, „Cofnij”; od dziś – okno zmiany typu', async () => {
  test.setTimeout(720_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-hku13-'))
  const { today } = seedAwake(dir, [])
  const days = [addDays(today, 1), addDays(today, 2), addDays(today, 3)]
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const before = days.map((d) => dayType(dir, d))
      await page.getByTestId('allday-today').scrollIntoViewIfNeeded()
      await page.getByTestId(`allday-cell-${today}`).click()
      await page.getByTestId('allday-title').fill('Urlop')
      await page.getByTestId('allday-start').fill(pl(days[0]!))
      await page.getByTestId('allday-start').press('Enter')
      await page.getByTestId('allday-end').fill(pl(days[2]!))
      await page.getByTestId('allday-end').press('Enter')
      await page.getByTestId('allday-free').check()
      await page.getByTestId('allday-save').click()
      const ask = page.getByTestId('allday-free-ask')
      await expect(ask).toBeVisible({ timeout: 15_000 })
      console.log('HKU1.3 pytanie:', await ask.innerText())
      await shot(page, 'HKU1.3-1-pytanie-wolne')
      await page.getByTestId('allday-free-no').click()
      await expect(page.getByTestId('allday-card')).toBeHidden()
      for (const d of days) expect(dayType(dir, d)).not.toBe('wolne')
      // Go to tomorrow's „Dziś” to see the bar there.
      await page.getByTestId('day-next').click()
      const id = stored(dir)[0]!.id
      const bar = page.getByTestId(`allday-bar-${id}`)
      await expect(bar).toBeVisible({ timeout: 15_000 })
      await bar.click()
      await page.getByTestId('allday-title').fill('Urlop zimowy')
      await page.getByTestId('allday-save').click()
      await expect(page.getByTestId('allday-card')).toBeHidden({ timeout: 15_000 })
      await expect(ask).toHaveCount(0)
      await bar.click()
      await page.getByTestId('allday-free').uncheck()
      await page.getByTestId('allday-save').click()
      await expect(page.getByTestId('allday-card')).toBeHidden({ timeout: 15_000 })
      await expect(ask).toHaveCount(0)
      await bar.click()
      await page.getByTestId('allday-free').check()
      await page.getByTestId('allday-save').click()
      await expect(ask).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('allday-free-yes').click()
      await expect(page.getByTestId('allday-card')).toBeHidden()
      const line = page.getByTestId('allday-free-set')
      await expect(line).toBeVisible()
      console.log('HKU1.3 linia:', await line.innerText())
      for (const d of days) await expect.poll(() => dayType(dir, d), { timeout: 15_000 }).toBe('wolne')
      // „Kalendarz”: the three days „wolne”.
      await page.getByTestId('nav-calendar').click()
      if (days[2]!.slice(0, 7) !== today.slice(0, 7)) await page.getByTestId('month-next').click()
      for (const d of days.filter((x) => x.slice(0, 7) === days[2]!.slice(0, 7))) await expect(page.getByTestId(`day-${d}`)).toContainText('wolne', { timeout: 15_000 })
      await shot(page, 'HKU1.3-2-kalendarz-wolne')
      // „Cofnij” on top of „Dziś”.
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('allday-free-set')).toBeVisible()
      await page.getByTestId('allday-line-undo').click()
      for (const [i, d] of days.entries()) await expect.poll(() => dayType(dir, d), { timeout: 15_000 }).toBe(before[i])
      // „To wolne” from today to tomorrow, „Tak”: tomorrow at once, today – the dialog of the type of the day with „Wolne”.
      // Today must be made (day.create in the log – the leader writes it in its check) for the change during the day.
      const made = () => {
        const d = join(dir, 'log', today.slice(0, 4), today)
        if (!existsSync(d)) return false
        return readdirSync(d).some((f) => readFileSync(join(d, f), 'utf8').includes('"day.create"'))
      }
      await expect.poll(made, { timeout: 540_000, intervals: [5000] }).toBe(true)
      console.log('HKU1.3 dzień utworzony (day.create w logu)')
      await page.getByTestId('nav-week').click()
      await page.getByTestId('nav-today').click()
      if (await page.getByTestId('day-today').isEnabled()) await page.getByTestId('day-today').click()
      await page.getByTestId('allday-today').scrollIntoViewIfNeeded()
      const sb = (await page.getByTestId('allday-today').boundingBox())!
      await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height - 4)
      await expect(page.getByTestId('allday-card')).toHaveAttribute('data-new', 'true')
      await page.getByTestId('allday-title').fill('Wolne od dziś')
      await page.getByTestId('allday-end').fill(pl(days[0]!))
      await page.getByTestId('allday-end').press('Enter')
      await page.getByTestId('allday-free').check()
      await page.getByTestId('allday-save').click()
      await expect(ask).toBeVisible({ timeout: 15_000 })
      console.log('HKU1.3 pytanie od dziś:', await ask.innerText())
      await page.getByTestId('allday-free-yes').click()
      const dlg = page.getByRole('dialog')
      await expect(dlg).toBeVisible({ timeout: 15_000 })
      console.log('HKU1.3 okno dla dziś:', JSON.stringify(await dlg.innerText()))
      await expect.poll(() => dayType(dir, days[0]!), { timeout: 15_000 }).toBe('wolne')
      expect(dayType(dir, today)).not.toBe('wolne')
      await shot(page, 'HKU1.3-3-okno-typu-dnia-dzis')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU1.4 miesiąc (kropka, pierwsze, „+N”, lista w podpowiedzi), plan poranny „Dziś: Konferencja (2 z 3)”, Ctrl K po notatce', async () => {
  test.setTimeout(240_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-hku14-'))
  const { today } = seedAwake(dir, [])
  seedEvent(dir, { id: 'k1', title: 'Konferencja', startDate: addDays(today, -1), endDate: addDays(today, 1), color: 'teal', note: 'Sala w hotelu Kasprowy' })
  seedEvent(dir, { id: 'k2', title: 'Imieniny', startDate: today, endDate: today, color: 'rose' })
  seedEvent(dir, { id: 'k3', title: 'Pranie dywanów', startDate: today, endDate: today, color: 'amber' })
  seedEvent(dir, { id: 'k4', title: 'Wizyta u lekarza', startDate: today, endDate: today, color: 'violet' })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const line = page.getByTestId('morning-allday')
      await expect(line).toBeVisible({ timeout: 15_000 })
      console.log('HKU1.4 plan poranny:', JSON.stringify(await line.innerText()))
      await expect(line).toContainText('Dziś: Konferencja (2 z 3) · Imieniny · Pranie dywanów · Wizyta u lekarza')
      await expect(line.locator('button')).toHaveCount(0)
      await shot(page, 'HKU1.4-1-plan-poranny-linia')
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      const cell = page.getByTestId(`month-bars-${today}`)
      await expect(cell).toBeVisible({ timeout: 30_000 })
      console.log('HKU1.4 komórka dziś:', JSON.stringify(await cell.innerText()), 'title:', JSON.stringify(await page.getByTestId(`day-${today}`).getAttribute('title')))
      await expect(cell).toContainText('Konferencja')
      const moreEl = page.getByTestId(`month-more-${today}`)
      console.log('HKU1.4 „+N”:', (await moreEl.count()) ? JSON.stringify([await moreEl.innerText(), await moreEl.getAttribute('title')]) : '(brak)')
      const tip = (await page.getByTestId(`day-${today}`).getAttribute('title')) ?? ''
      for (const t of ['Konferencja', 'Imieniny', 'Pranie dywanów']) expect(tip + ((await moreEl.getAttribute('title').catch(() => '')) ?? '')).toContain(t)
      await expect(moreEl).toBeVisible()
      const dot = await cell.locator('[data-dot]').first().evaluate((el) => getComputedStyle(el).backgroundColor)
      console.log('HKU1.4 kropka:', dot)
      await shot(page, 'HKU1.4-2-kalendarz-komorka')
      for (const q of ['konf', 'Kasprowy']) {
        await page.keyboard.press('Control+k')
        await page.getByTestId('search-input').fill(q)
        const hit = page.locator('[data-testid="search-hit"][data-kind="allDay"]')
        await expect(hit).toHaveCount(1, { timeout: 15_000 })
        console.log(`HKU1.4 Ctrl K „${q}”:`, JSON.stringify(await hit.innerText()), 'grupy:', JSON.stringify(await page.getByTestId('search-head').allInnerTexts()))
        if (q === 'Kasprowy') await shot(page, 'HKU1.4-3-ctrlk-po-notatce')
        for (let i = 0; i < 12 && (await hit.getAttribute('aria-selected')) !== 'true'; i++) await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('week')).toBeVisible()
        await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', mondayOf(addDays(today, -1)))
        await expect(page.getByTestId('allday-title')).toHaveValue('Konferencja', { timeout: 15_000 })
        if (q === 'Kasprowy') await shot(page, 'HKU1.4-4-tydzien-z-karta')
        await page.getByTestId('allday-cancel').click()
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU1.5 pasek pulpitu: kropka, tytuł skrócony z „+1”, pełne po najechaniu bez zmiany wysokości; przy prośbie; bez wydarzeń – bez podpisu', async () => {
  test.setTimeout(240_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-hku15-'))
  const { today } = seedAwake(dir, [{ id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }])
  const long = 'Konferencja branżowa w Krakowie'
  seedEvent(dir, { id: 'k1', title: long, startDate: today, endDate: today, color: 'teal' })
  seedEvent(dir, { id: 'k2', title: 'Urlop', startDate: today, endDate: today, color: 'rose' })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const bar = await viewPage(app, 'bar')
      await expect(bar.getByTestId('bar-allday')).toBeVisible({ timeout: 30_000 })
      const text = bar.getByTestId('bar-allday-text')
      console.log('HKU1.5 podpis:', JSON.stringify(await text.innerText()), 'skrót:', shortTitle(long))
      await expect(text).toHaveText(`${shortTitle(long)} +1`)
      const desk = bar.getByTestId('bar-desktop')
      const h = (await desk.boundingBox())!
      await bar.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc06/HKU1.5-1-pasek-podpis.png' })
      await bar.getByTestId('bar-allday').hover()
      await expect(text).toHaveText(`${long} · Urlop`)
      const h2 = (await desk.boundingBox())!
      console.log('HKU1.5 pasek przed / po najechaniu:', JSON.stringify([h.height, h2.height, h.y, h2.y]))
      expect(h2.height).toBe(h.height)
      expect(h2.y).toBe(h.y)
      await bar.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc06/HKU1.5-2-pasek-najechanie.png' })
      await bar.mouse.move(0, 300)
      // Remove both: no label.
      for (const id of ['k1', 'k2']) {
        await page.getByTestId('allday-today').scrollIntoViewIfNeeded()
        await page.getByTestId(`allday-bar-${id}`).click()
        await page.getByTestId('allday-remove').click()
        await expect(page.getByTestId(`allday-bar-${id}`)).toHaveCount(0)
      }
      await expect(bar.getByTestId('bar-allday')).toHaveCount(0, { timeout: 30_000 })
      await bar.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc06/HKU1.5-3-pasek-bez-wydarzen.png' })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
