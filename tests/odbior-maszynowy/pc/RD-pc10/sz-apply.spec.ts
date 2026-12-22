import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { templateBlockId } from '../../../../src/shared/engine/createDay'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock, type Template } from '../../../../src/shared/model/plan'
import { logicalMinuteOf } from '../../../../src/shared/time/day'
import { DAY_NUMBER, launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TODAY, TOMORROW, blk, fileOf, logOf, plainDay, planned, shot, tmp, write } from './helpers'

const YESTERDAY = '2026-11-16'
const tpl = (id: string, name: string, blocks: ReturnType<typeof planBlock>[]): Template => ({
  id,
  name,
  dayType: 'weekend',
  weekdays: [6],
  archived: false,
  versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks }]
})
const pb = (id: string, h: number, m: number, durationMin: number, extra: Record<string, unknown> = {}) =>
  planBlock({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin, name: id.toUpperCase(), origin: 'template', ...extra })

async function openTemplate(page: Page, name: string) {
  await page.getByTestId('nav-templates').click()
  await page.getByTestId('template-item').filter({ hasText: name }).click()
  await expect(page.getByTestId('template-name')).toHaveValue(name)
}

test('SZ2 okno „Wybierz dni…”: 8 cyfr, Ctrl/Shift w miesiącu, licznik, zła data', async () => {
  const dir = tmp('sz2')
  seedAwake(dir, [], { at: NOW })
  write(dir, paths.record('template', 'plan'), templateJson(tpl('plan', 'Plan', [pb('r1', 20, 0, 30)])))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openTemplate(page, 'Plan')
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      const d = page.getByTestId('template-apply-days')
      const from = d.getByTestId('template-apply-days-from')
      const to = d.getByTestId('template-apply-days-to')
      await from.fill('19112026')
      await expect(from).toHaveValue('19.11.2026')
      await to.fill('21112026')
      await expect(to).toHaveValue('21.11.2026')
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 3 dni')
      for (const x of ['2026-11-19', '2026-11-20', '2026-11-21']) await expect(d.getByTestId(`day-${x}`)).toHaveAttribute('aria-pressed', 'true')
      await shot(page, 'SZ2-1-osiem-cyfr-zakres')
      // Klik – jeden dzień; Ctrl dokłada i zdejmuje; Shift dokłada zakres od ostatniego.
      const cell = (x: string) => d.getByTestId(`day-${x}`)
      await cell('2026-11-23').click({ position: DAY_NUMBER })
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 1 dzień')
      await cell('2026-11-25').click({ position: DAY_NUMBER, modifiers: ['Control'] })
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 2 dni')
      await cell('2026-11-27').click({ position: DAY_NUMBER, modifiers: ['Shift'] })
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 4 dni')
      await expect(from).toHaveValue('23.11.2026')
      await expect(to).toHaveValue('27.11.2026')
      await cell('2026-11-25').click({ position: DAY_NUMBER, modifiers: ['Control'] })
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 3 dni')
      await expect(cell('2026-11-25')).toHaveAttribute('aria-pressed', 'false')
      await expect(cell('2026-11-24')).toHaveAttribute('aria-pressed', 'false')
      await shot(page, 'SZ2-2-ctrl-shift')
      // Nieistniejąca data – czerwona ramka, zaznaczenie bez zmian.
      const pressed = () => d.locator('[data-testid^="day-"][aria-pressed="true"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-testid')))
      await from.click()
      await from.press('Control+a')
      await from.pressSequentially('31112026', { delay: 30 })
      await expect(from).toHaveAttribute('aria-invalid', 'true')
      console.log('SZ2 zła data (wpisana z klawiatury): Od =', await from.inputValue(), 'licznik =', await d.getByTestId('template-apply-days-count').textContent(), 'zaznaczone =', await pressed())
      await expect(d.getByTestId('template-apply-days-ok')).toBeDisabled()
      await shot(page, 'SZ2-3-zla-data')
      await from.press('Tab')
      await page.waitForTimeout(300)
      console.log('SZ2 po opuszczeniu pola: licznik', await d.getByTestId('template-apply-days-count').textContent(), 'Od =', await from.inputValue(), 'invalid =', await from.getAttribute('aria-invalid'), 'zaznaczone =', await pressed())
      await shot(page, 'SZ2-4-zla-data-po-tab')
      // Zaznaczenie bez zmian (D544/SZ2) – 23, 26, 27.11.
      expect(await pressed()).toEqual(['day-2026-11-23', 'day-2026-11-26', 'day-2026-11-27'])
      const border = await from.evaluate((el) => getComputedStyle(el.closest('[aria-invalid]') ?? el).borderColor)
      console.log('SZ2 ramka pola przy złej dacie:', border)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SZ4 + SZ5 + SZ1/SZ3 „Dziś”: okno godzin i minionych, wg planu z zaliczeniem, „Nie dodawaj minionych”, „Cofnij”, „Jutro” bez okna, zakres bez dziś', async () => {
  const dir = tmp('sz45')
  seedAwake(dir, [], { at: NOW })
  plainDay(dir, YESTERDAY, [], { wakeMin: 6 * 60 })
  // Jutro z własnym blokiem w godzinach wieczornego bloku szablonu (kolizja), typ i pobudka do sprawdzenia.
  plainDay(dir, TOMORROW, [blk('moj', 19, 0, 30)], { wakeMin: 7 * 60 })
  const t = tpl('plan', 'Plan', [pb('r1', 8, 0, 30), pb('r2', 9, 0, 30), pb('r3', 11, 30, 60), pb('r4', 19, 0, 30)])
  write(dir, paths.record('template', 'plan'), templateJson(t))
  const id = (date: string, b: string) => templateBlockId(date, 'plan', b)
  const startsOf = (date: string) => Object.fromEntries(planned(dir, date).map((b) => [b.id, b.startMin]))
  const tplIds = (date: string) => new Set(['r1', 'r2', 'r3', 'r4'].map((b) => id(date, b)))
  const ends = (date: string) => logOf(dir, date).filter((e) => e.k === 'block.end' && tplIds(date).has(String(e.block)))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openTemplate(page, 'Plan')
      const confirm = page.getByTestId('template-apply-confirm')
      const line = page.getByTestId('group-line-template')

      // SZ4: okno „Zastosuj „Plan” do dziś”, domyślne wybory; zmiana + „Anuluj”, ponowne otwarcie – znów domyślne.
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-today').click()
      await expect(confirm).toContainText('Zastosuj „Plan” do dziś')
      await expect(confirm.getByTestId('template-apply-confirm-hours')).toContainText('Godziny dziś')
      await expect(confirm.getByTestId('template-apply-confirm-past')).toContainText('Minione bloki')
      await expect(confirm.getByTestId('template-apply-confirm-hours-plan')).toBeChecked()
      await expect(confirm.getByTestId('template-apply-confirm-past-done')).toBeChecked()
      await shot(page, 'SZ4-1-okno-dzis')
      await confirm.getByTestId('template-apply-confirm-hours-now').check()
      await confirm.getByTestId('template-apply-confirm-past-skip').check()
      await confirm.getByTestId('template-apply-confirm-cancel').click()
      await expect(confirm).toBeHidden()
      expect(planned(dir, TODAY)).toHaveLength(0)
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-today').click()
      await expect(confirm.getByTestId('template-apply-confirm-hours-plan')).toBeChecked()
      await expect(confirm.getByTestId('template-apply-confirm-past-done')).toBeChecked()

      // SZ5: wg planu + jako zrealizowane: poranne w godzinach szablonu z zaliczeniem, trwający od teraz niezaczęty, wieczorny o 19:00.
      const before = Math.floor(logicalMinuteOf(TODAY, await app.evaluate(() => Date.now())))
      await confirm.getByTestId('template-apply-confirm-ok').click()
      await expect(line).toContainText('dodano 4 bloki (w tym 2 zrealizowane)')
      console.log('SZ5 linia wg planu:', await line.textContent())
      await expect.poll(() => startsOf(TODAY)[id(TODAY, 'r4')], { timeout: 15_000 }).toBe(19 * 60)
      const s = startsOf(TODAY)
      console.log('SZ5 starty dziś:', s, 'teraz ~', before)
      expect(s[id(TODAY, 'r1')]).toBe(8 * 60)
      expect(s[id(TODAY, 'r2')]).toBe(9 * 60)
      console.log('SZ5 r3 w pliku:', s[id(TODAY, 'r3')], '(szablon 690, teraz', before, ')')
      await expect.poll(() => ends(TODAY).map((e) => [e.block, e.done]), { timeout: 15_000 }).toEqual([[id(TODAY, 'r1'), true], [id(TODAY, 'r2'), true]])
      expect(logOf(dir, TODAY).filter((e) => e.k === 'block.start' && e.block === id(TODAY, 'r3'))).toHaveLength(0)
      await shot(page, 'SZ5-1-linia-wg-planu')
      // Oś „Dziś”: poranne z ✓, energia.
      await page.getByTestId('nav-today').click()
      const r1 = page.getByTestId(`block-${id(TODAY, 'r1')}`)
      await expect(r1).toBeVisible({ timeout: 15_000 })
      await r1.evaluate((el) => el.scrollIntoView({ block: 'start' }))
      const r3 = page.getByTestId(`block-${id(TODAY, 'r3')}`)
      console.log('SZ5 r3 na osi:', await r3.textContent())
      console.log('SZ5 stan r1/r3:', await r1.getAttribute('data-state'), await page.getByTestId(`block-${id(TODAY, 'r3')}`).getAttribute('data-state'), 'tekst r1:', await r1.textContent())
      await shot(page, 'SZ5-2-os-dzis-zrealizowane')
      await page.mouse.wheel(0, -2000)
      await shot(page, 'SZ5-3-energia')
      // „Cofnij” – zdejmuje bloki i ✓.
      await openTemplate(page, 'Plan')
      await page.getByTestId('group-line-template-undo').click()
      await expect.poll(() => planned(dir, TODAY).length, { timeout: 15_000 }).toBe(0)
      const undone = new Set(logOf(dir, TODAY).filter((e) => e.k === 'undo').map((e) => String(e.target)))
      expect(logOf(dir, TODAY).filter((e) => (e.k === 'block.end' || e.k === 'block.start') && tplIds(TODAY).has(String(e.block))).every((e) => undone.has(String(e.id)))).toBe(true)

      // SZ5: „Nie dodawaj minionych” – poranne nie dochodzą, linia „pominięto 2 (minione)”.
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-today').click()
      await confirm.getByTestId('template-apply-confirm-past-skip').check()
      await confirm.getByTestId('template-apply-confirm-ok').click()
      await expect(line).toContainText('pominięto 2 (minione)')
      console.log('SZ5 linia bez minionych:', await line.textContent())
      await expect.poll(() => Object.keys(startsOf(TODAY)).sort(), { timeout: 15_000 }).toEqual([id(TODAY, 'r3'), id(TODAY, 'r4')].sort())
      await shot(page, 'SZ5-4-bez-minionych')
      await page.getByTestId('group-line-template-undo').click()
      await expect.poll(() => planned(dir, TODAY).length, { timeout: 15_000 }).toBe(0)

      // SZ4/SZ1: „Jutro” – bez okna godzin; kolizja z „Mój” – pytanie „Bloki „Plan” kolidują z planem”.
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-tomorrow').click()
      await expect(confirm).toHaveCount(0)
      const mode = page.getByTestId('template-apply-mode')
      await expect(mode).toContainText('Bloki „Plan” kolidują z planem')
      await expect(mode.getByTestId('template-apply-fill')).toHaveText('Uzupełnij luki')
      await expect(mode.getByTestId('template-apply-overwrite')).toHaveText('Nadpisz plan')
      await shot(page, 'SZ1-1-kolizja')
      await mode.getByTestId('template-apply-overwrite').click()
      await expect.poll(() => Object.keys(startsOf(TOMORROW)).sort(), { timeout: 15_000 }).toEqual([id(TOMORROW, 'r1'), id(TOMORROW, 'r2'), id(TOMORROW, 'r3'), id(TOMORROW, 'r4')].sort())
      const tf = fileOf(dir, TOMORROW) as unknown as Record<string, unknown>
      expect(tf.dayType).toBe('zwykly')
      expect(tf.wakeMin).toBe(7 * 60)
      console.log('SZ1 linia po nadpisaniu:', await line.textContent())
      await expect(page.getByTestId('group-line-template-undo')).toHaveText('Cofnij')
      // SZ1: drugi raz – bez pytania i bez dublowania.
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-tomorrow').click()
      await expect(mode).toHaveCount(0)
      await page.waitForTimeout(800)
      expect(planned(dir, TOMORROW).filter((b) => tplIds(TOMORROW).has(b.id))).toHaveLength(4)
      // SZ3: „Odwołaj w…” → „Jutro” – zdejmuje tylko bloki szablonu (po nadpisaniu „Mój” był odwołany).
      await page.getByTestId('template-revoke').click()
      await page.getByTestId('template-revoke-tomorrow').click()
      await expect(line).toContainText('odwołan')
      console.log('SZ3 linia odwołania:', await line.textContent())
      await expect.poll(() => planned(dir, TOMORROW).filter((b) => tplIds(TOMORROW).has(b.id)).length, { timeout: 15_000 }).toBe(0)
      await shot(page, 'SZ3-1-odwolaj-jutro')

      // SZ4: „Wybierz dni…” – wczoraj i jutro bez dziś: okno „… do 2 dni” bez „Godziny dziś”; z dziś – z grupą.
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      const d = page.getByTestId('template-apply-days')
      await d.getByTestId(`day-${YESTERDAY}`).click({ position: DAY_NUMBER })
      await d.getByTestId(`day-${TOMORROW}`).click({ position: DAY_NUMBER, modifiers: ['Control'] })
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 2 dni')
      await d.getByTestId('template-apply-days-ok').click()
      await expect(confirm).toContainText('do 2 dni')
      await expect(confirm.getByTestId('template-apply-confirm-hours')).toHaveCount(0)
      await expect(confirm.getByTestId('template-apply-confirm-past')).toBeVisible()
      await shot(page, 'SZ4-2-okno-2-dni-bez-dzis')
      await confirm.getByTestId('template-apply-confirm-cancel').click()
      await expect(confirm).toBeHidden()
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      await d.getByTestId('template-apply-days-from').fill('16112026')
      await d.getByTestId('template-apply-days-to').fill('18112026')
      await expect(d.getByTestId('template-apply-days-count')).toContainText('Wybrane: 3 dni')
      await d.getByTestId('template-apply-days-ok').click()
      await expect(confirm).toContainText('do 3 dni')
      await expect(confirm.getByTestId('template-apply-confirm-hours')).toBeVisible()
      await shot(page, 'SZ4-3-okno-3-dni-z-dzis')
      // „Odwołaj w…” nie pokazuje okna godzin.
      await confirm.getByTestId('template-apply-confirm-cancel').click()
      await page.getByTestId('template-revoke').click()
      await page.getByTestId('template-revoke-today').click()
      await expect(confirm).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
