// RD-pc07: HKU2.1–HKU2.4, HKU3.1, HKU3.2 – due dates, dates of doing, words of the quick capture, the card „Terminy”, priorities, matrix.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { plDate } from '../../../../src/shared/format'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { newTask } from '../../../../src/shared/model/requests'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TODAY, shot } from './helpers'

type Json = Record<string, unknown>
const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests'))
      .filter((n) => n.endsWith('.json'))
      .map((n) => JSON.parse(readFileSync(join(dir, 'requests', n), 'utf8')) as Json)
  } catch {
    return []
  }
}
const put = (dir: string, raw: Json | null): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw!.id as string}.json`), JSON.stringify(raw))
}
const blocksOf = (dir: string, date: string) => {
  try {
    return dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')), date).blocks
  } catch {
    return []
  }
}
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 12, from.y + 4, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}
const center = async (l: Locator) => {
  const b = (await l.boundingBox())!
  return { x: b.x + Math.min(b.width / 2, 60), y: b.y + b.height / 2 }
}
const T = NOW
const seeded = (prefix: string) => {
  const dir = mkdtempSync(join(tmpdir(), `rd-pc07-${prefix}-`))
  seedAwake(dir, [], { at: NOW })
  return dir
}
const listRows = (page: Page, list: string) => page.getByTestId(`cases-${list}-list`).getByTestId('case-row')
const titles = (rows: Locator) => rows.getByTestId('case-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))

/** Past the morning plan's steps before „Terminy” (the goals, the check-in) when they stand. */
async function toMorningCards(page: Page): Promise<void> {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
  if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
  if (await page.getByTestId('goals-skip').isVisible()) await page.getByTestId('goals-skip').click()
  if (await page.getByTestId('checkin-unfold').isVisible()) await page.getByTestId('checkin-unfold').click()
  if (await page.getByTestId('checkin-skip').isVisible()) await page.getByTestId('checkin-skip').click()
}

test('HKU2.1 + HKU3.1: znaczki „Termin jutro”, „Po terminie”, „Termin za 5 dni”, kolejność (termin, P1, P3, P4, bez), zrobiona bez znaczka i paska; znaczek i pasek w panelu przy osi i na kafelku', async () => {
  const dir = seeded('due')
  put(dir, newTask('a', T, TODAY, { title: 'Bez terminu' }))
  put(dir, newTask('b', T - 1, TODAY, { title: 'Za pięć dni', dueDate: addDays(TODAY, 5) }))
  put(dir, newTask('c', T - 2, TODAY, { title: 'Przeterminowana', dueDate: addDays(TODAY, -2) }))
  put(dir, newTask('d', T - 3, TODAY, { title: 'Na jutro' }))
  put(dir, newTask('z', T - 4, TODAY, { title: 'Zrobiona z terminem', dueDate: addDays(TODAY, 1), list: 'done', priority: 'p1' }))
  // HKU3.1 on „Dziś”: P1, P3, P4, none, one P4 with a due date tomorrow.
  put(dir, newTask('p4', T - 10, TODAY, { title: 'Ani to ani to', list: 'today', priority: 'p4' }))
  put(dir, newTask('p3', T - 11, TODAY, { title: 'Pilne', list: 'today', priority: 'p3' }))
  put(dir, newTask('p1', T - 12, TODAY, { title: 'Ważne i pilne', list: 'today', priority: 'p1' }))
  put(dir, newTask('p0', T - 13, TODAY, { title: 'Bez priorytetu', list: 'today' }))
  put(dir, newTask('pd', T - 14, TODAY, { title: 'Z terminem P4', list: 'today', priority: 'p4', dueDate: addDays(TODAY, 1) }))
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      // „Terminy” of the row: „Jutro”.
      const inbox = listRows(page, 'inbox')
      await expect(inbox).toHaveCount(4)
      const d = inbox.filter({ has: page.locator('input[value="Na jutro"]') })
      await d.getByTestId('case-expand').click()
      await d.getByTestId('case-dates-open').click()
      await d.getByTestId('case-due-tomorrow').click()
      await expect.poll(() => records(dir).find((r) => r.id === 'd')!.dueDate).toBe(addDays(TODAY, 1))
      await d.getByTestId('case-expand').click().catch(() => undefined)
      // The badges, the order: overdue, tomorrow, in 5 days, then the one without.
      await expect.poll(() => titles(inbox)).toEqual(['Przeterminowana', 'Na jutro', 'Za pięć dni', 'Bez terminu'])
      await expect(inbox.nth(0).getByTestId('case-due').first()).toHaveText('Po terminie')
      await expect(inbox.nth(0).getByTestId('case-due').first()).toHaveAttribute('data-tone', 'over')
      await expect(inbox.nth(1).getByTestId('case-due').first()).toHaveText('Termin jutro')
      await expect(inbox.nth(2).getByTestId('case-due').first()).toHaveText('Termin za 5 dni')
      await expect(inbox.nth(3).getByTestId('case-due')).toHaveCount(0)
      // The badge stands at the start of the status line.
      const firstText = await inbox.nth(2).getByTestId('case-line').evaluate((el) => {
        const due = el.querySelector('[data-testid="case-due"]')!
        const status = el.querySelector('[data-testid="case-status"]')
        return status ? Boolean(due.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING) : true
      })
      expect(firstText).toBe(true)
      // HKU3.1: „Dziś” – the one with a due date first, then P1, P3, P4, none.
      const today = listRows(page, 'today')
      await expect.poll(() => titles(today)).toEqual(['Z terminem P4', 'Ważne i pilne', 'Pilne', 'Ani to ani to', 'Bez priorytetu'])
      const prio = (i: number) => today.nth(i).getByTestId('case-priority')
      await expect(prio(1)).toHaveAttribute('data-priority', 'p1')
      await expect(prio(2)).toHaveAttribute('data-priority', 'p3')
      await expect(prio(3)).toHaveAttribute('data-priority', 'p4')
      await expect(today.nth(4).getByTestId('case-priority')).toHaveCount(0)
      const colors = await Promise.all([1, 2, 3].map((i) => prio(i).evaluate((el) => getComputedStyle(el).backgroundColor)))
      expect(new Set(colors).size).toBe(3)
      await shot(page, 'HKU2.1-HKU3.1-1-listy')
      // The done one: no badge, no stripe.
      if (await page.getByTestId('cases-done-list').count() === 0) await page.getByText(/Zrobione/).first().click().catch(() => undefined)
      const done = page.locator('[data-testid="case-row"][data-case="z"]')
      if (await done.count()) {
        await expect(done.getByTestId('case-due')).toHaveCount(0)
        await expect(done.getByTestId('case-priority')).toHaveCount(0)
      }
      // Planned on „Dziś”: the panel's chip and the block's tile carry the badge and the stripe.
      await page.getByTestId('nav-today').click()
      const chip = page.getByTestId('cases-panel-today').getByTestId('case-chip').filter({ hasText: 'Ważne i pilne' })
      await expect(chip.getByTestId('case-priority')).toHaveAttribute('data-priority', 'p1')
      const chipD = page.getByTestId('cases-panel-today').getByTestId('case-chip').filter({ hasText: 'Z terminem P4' })
      await expect(chipD.getByTestId('case-due')).toHaveText('Termin jutro')
      for (const [title, at] of [['Ważne i pilne', 13 * 60], ['Z terminem P4', 14 * 60]] as const) {
        await page.getByTestId('timeline-axis').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        const axis = (await page.getByTestId('timeline-axis').boundingBox())!
        const lo = Number(await page.getByTestId('timeline-axis').getAttribute('data-lo'))
        const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
        const n = blocksOf(dir, TODAY).length
        await drag(page, await center(page.getByTestId('cases-panel-today').getByTestId('case-chip').filter({ hasText: title })), { x: axis.x + axis.width / 3, y: axis.y + (at - lo) * ppm + 1 })
        await expect.poll(() => blocksOf(dir, TODAY).length, { timeout: 15_000 }).toBe(n + 1)
      }
      const idOf = (title: string) => (records(dir).find((r) => r.title === title)!.block as string)
      await expect.poll(() => records(dir).filter((r) => r.block != null).length).toBe(2)
      const tP1 = page.getByTestId(`block-${idOf('Ważne i pilne')}`)
      const tDue = page.getByTestId(`block-${idOf('Z terminem P4')}`)
      await expect(tP1.getByTestId('block-priority')).toHaveAttribute('data-priority', 'p1')
      await expect(tDue.getByTestId('block-due')).toHaveText('Termin jutro')
      await expect(tDue.getByTestId('block-priority')).toHaveAttribute('data-priority', 'p4')
      await tP1.scrollIntoViewIfNeeded()
      await shot(page, 'HKU2.1-HKU3.1-2-kafelki')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU2.2: „Wykonać” – jutro → „W tym tygodniu”, za miesiąc → Skrzynka z „wykonać …”, z „Dziś” pojutrze → schodzi, data miniona – „Ta data już minęła” bez zmiany listy; następnego dnia rano pierwsza na „Dziś”', async () => {
  const dir = seeded('do')
  put(dir, newTask('j', T, TODAY, { title: 'Jutro' }))
  put(dir, newTask('m', T - 1, TODAY, { title: 'Za miesiąc' }))
  put(dir, newTask('p', T - 2, TODAY, { title: 'Pojutrze z Dziś', list: 'today' }))
  put(dir, newTask('w', T - 3, TODAY, { title: 'Tydzień temu' }))
  const setDo = async (page: Page, title: string, date: string, list: string) => {
    const row = listRows(page, list).filter({ has: page.locator(`input[value="${title}"]`) })
    await row.getByTestId('case-expand').click()
    await row.getByTestId('case-dates-open').click()
    await row.getByTestId('case-do-date').fill(plDate(date))
    await row.getByTestId('case-do-date').press('Enter')
  }
  let L = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(L.userData, async () => {
      const { page } = L
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await setDo(page, 'Jutro', addDays(TODAY, 1), 'inbox')
      await expect.poll(() => titles(listRows(page, 'week'))).toEqual(['Jutro'])
      await setDo(page, 'Za miesiąc', '2027-01-22', 'inbox')
      await expect.poll(() => records(dir).find((r) => r.id === 'm')!.doDate).toBe('2027-01-22')
      await expect(listRows(page, 'inbox').filter({ has: page.locator('input[value="Za miesiąc"]') }).getByTestId('case-status')).toContainText('wykonać')
      await setDo(page, 'Pojutrze z Dziś', addDays(TODAY, 2), 'today')
      await expect.poll(() => titles(listRows(page, 'today'))).toEqual([])
      await expect.poll(() => titles(listRows(page, 'week'))).toEqual(expect.arrayContaining(['Jutro', 'Pojutrze z Dziś']))
      await setDo(page, 'Tydzień temu', addDays(TODAY, -7), 'inbox')
      const w = listRows(page, 'inbox').filter({ has: page.locator('input[value="Tydzień temu"]') })
      await expect(w.getByTestId('case-do-note')).toHaveText('Ta data już minęła')
      await expect.poll(() => titles(listRows(page, 'inbox'))).toEqual(expect.arrayContaining(['Za miesiąc', 'Tydzień temu']))
      await shot(page, 'HKU2.2-1-dzis')
    })
    expect(L.errors).toEqual([])
  } finally {
    await L.app.close()
  }
  // The next morning (Wed 23.12, 07:00 Polish time).
  L = await launch({ now: Date.parse('2026-12-23T06:00:00Z'), env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(L.userData, async () => {
      const { page } = L
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await expect.poll(() => titles(listRows(page, 'today'))).toEqual(['Jutro'])
      await expect.poll(() => titles(listRows(page, 'week'))).toEqual(['Pojutrze z Dziś'])
      await expect.poll(() => titles(listRows(page, 'inbox'))).toEqual(expect.arrayContaining(['Za miesiąc', 'Tydzień temu']))
      await shot(page, 'HKU2.2-2-nastepny-dzien')
    })
    expect(L.errors).toEqual([])
  } finally {
    await L.app.close()
  }
})

const QUICK_TITLE = 'Regulated Day – Do Skrzynki'
async function quickPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 200; i++) {
    for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') return p
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Okno „Do Skrzynki” nie pojawiło się.')
}

test('HKU2.3: „Zapłacić rachunek !pt @jutro” w okienku „Do Skrzynki” – podgląd i zapis bez słów; „Rata 1/2 !20.11” i „Raport !2026-12-05” na stronie „Sprawy”', async () => {
  const dir = seeded('quick')
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await app.evaluate(({ BrowserWindow }, title) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === title)!
        w.show()
        w.focus()
        w.webContents.send('rd:onQuickShown')
      }, QUICK_TITLE)
      const q = await quickPage(app)
      await q.getByTestId('quick-title').fill('Zapłacić rachunek !pt @jutro')
      await expect(q.getByTestId('quick-preview')).toHaveText(/^Termin: pt .* · Wykonać: jutro$/)
      const preview = await q.getByTestId('quick-preview').textContent()
      await q.screenshot({ path: join('test-results/odbior-maszynowy/RD-pc07', 'HKU2.3-1-podglad-okienko.png') })
      await q.getByTestId('quick-title').press('Enter')
      await expect.poll(() => records(dir).map((r) => [r.title, r.dueDate, r.doDate])).toEqual([['Zapłacić rachunek', '2026-12-25', '2026-12-23']])
      expect(preview).toContain('25.12')
      // „Sprawy”: two more.
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await page.keyboard.press('Control+KeyN')
      const field = page.getByTestId('case-add-title')
      await expect(field).toBeFocused()
      await field.fill('Rata 1/2 !20.11')
      await expect(page.getByTestId('case-add-preview')).toContainText('Termin:')
      const p2 = await page.getByTestId('case-add-preview').textContent()
      await field.press('Enter')
      await expect.poll(() => records(dir).length).toBe(2)
      await page.keyboard.press('Control+KeyN')
      await page.getByTestId('case-add-title').fill('Raport !2026-12-05')
      const p3 = await page.getByTestId('case-add-preview').textContent()
      await page.getByTestId('case-add-title').press('Enter')
      await expect.poll(() => records(dir).length).toBe(3)
      const rata = records(dir).find((r) => String(r.title).startsWith('Rata'))!
      const raport = records(dir).find((r) => String(r.title).startsWith('Raport'))!
      expect(rata.title).toBe('Rata 1/2')
      expect(String(rata.dueDate)).toMatch(/^\d{4}-11-20$/)
      expect(raport.title).toBe('Raport')
      expect(raport.dueDate).toBe('2026-12-05')
      test.info().annotations.push({ type: 'podglady', description: `${preview} | ${p2} | ${p3} | rata ${String(rata.dueDate)}` })
      await shot(page, 'HKU2.3-2-sprawy')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU2.4: karta „Terminy” – termin dziś i pojutrze (bez bloku), „Pomiń” i „Na Dziś”; próg 1 dzień – pojutrze znika', async () => {
  const dir = seeded('card')
  put(dir, newTask('a', T, TODAY, { title: 'Termin dziś', dueDate: TODAY }))
  put(dir, newTask('b', T - 1, TODAY, { title: 'Termin pojutrze', dueDate: addDays(TODAY, 2) }))
  put(dir, newTask('c', T - 2, TODAY, { title: 'Druga pojutrze', dueDate: addDays(TODAY, 2) }))
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await toMorningCards(page)
      const card = page.getByTestId('deadline-card')
      await expect(card).toBeVisible()
      await expect(card.getByTestId('deadline-item')).toHaveCount(3)
      await shot(page, 'HKU2.4-1-karta-terminy')
      // Before the step of requests and tasks: the card comes before it in the page.
      const before = await page.evaluate(() => {
        const c = document.querySelector('[data-testid="deadline-card"]')
        const q = document.querySelector('[data-testid="queue-pick"]')
        return !q || Boolean(c!.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING)
      })
      expect(before).toBe(true)
      await card.getByTestId('deadline-item').filter({ hasText: 'Termin pojutrze' }).getByTestId('deadline-skip').click()
      await expect(card.getByTestId('deadline-item')).toHaveCount(2)
      await card.getByTestId('deadline-item').filter({ hasText: 'Termin dziś' }).getByTestId('deadline-today').click()
      await expect.poll(() => records(dir).find((r) => r.id === 'a')!.list).toBe('today')
      await expect(card.getByTestId('deadline-item')).toHaveCount(1)
      await expect(card).toContainText('Druga pojutrze')
      // The threshold 1 day: the one due the day after tomorrow leaves the card (the card goes, nothing else stands on it).
      await page.getByTestId('nav-settings').click()
      const field = page.getByTestId('setting-deadlineDays')
      await field.fill('1')
      await field.press('Enter')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('deadline-card')).toHaveCount(0, { timeout: 15_000 })
      await shot(page, 'HKU2.4-2-prog-1-dzien')
      // Back to 2: „Druga pojutrze” is there again, the skipped one stays hidden today.
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('setting-deadlineDays').fill('2')
      await page.getByTestId('setting-deadlineDays').press('Enter')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('deadline-card').getByTestId('deadline-item')).toHaveCount(1, { timeout: 15_000 })
      await expect(page.getByTestId('deadline-card')).toContainText('Druga pojutrze')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('HKU3.2: macierz – cztery pola i „Bez priorytetu”, przeciągnięcie zapisuje od razu, puszczenie po Esc nic nie zmienia, zrobionych nie ma; pamięć po zmianie strony', async () => {
  const dir = seeded('matrix')
  put(dir, newTask('a', T, TODAY, { title: 'Ważna', priority: 'p2' }))
  put(dir, newTask('b', T - 1, TODAY, { title: 'Druga ważna', priority: 'p2' }))
  put(dir, newTask('c', T - 2, TODAY, { title: 'Pilna dziś', priority: 'p3', list: 'today' }))
  put(dir, newTask('z', T - 3, TODAY, { title: 'Zrobiona P1', priority: 'p1', list: 'done' }))
  const { app, page, userData, errors } = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('cases-view-matrix').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      for (const f of ['matrix-p1', 'matrix-p2', 'matrix-p3', 'matrix-p4', 'matrix-none']) await expect(page.getByTestId(f)).toBeVisible()
      await expect(page.getByTestId('cases-matrix')).not.toContainText('Zrobiona P1')
      await shot(page, 'HKU3.2-1-macierz')
      // Dragged from „Ważne” to „Ważne i pilne”.
      await drag(page, await center(page.getByTestId('matrix-p2').getByTestId('matrix-card').filter({ hasText: 'Druga ważna' })), await center(page.getByTestId('matrix-p1')))
      await expect.poll(() => records(dir).find((r) => r.id === 'b')!.priority).toBe('p1')
      // Another to „Bez priorytetu”.
      await drag(page, await center(page.getByTestId('matrix-p2').getByTestId('matrix-card').filter({ hasText: 'Ważna' })), await center(page.getByTestId('matrix-none')))
      await expect.poll(() => records(dir).find((r) => r.id === 'a')!.priority ?? null).toBe(null)
      // A drag given up (Esc before the release, as the pointer leaving the window ends it) – nothing changes.
      const from = await center(page.getByTestId('matrix-p3').getByTestId('matrix-card'))
      const to = await center(page.getByTestId('matrix-p4'))
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(from.x - 12, from.y + 4, { steps: 3 })
      await page.mouse.move(to.x, to.y, { steps: 8 })
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await page.waitForTimeout(1000)
      expect(records(dir).find((r) => r.id === 'c')!.priority).toBe('p3')
      // Filter „Dziś”, away and back: the matrix with the filter.
      await page.getByTestId('matrix-filter-today').click()
      await expect(page.getByTestId('matrix-card')).toHaveCount(1)
      await page.getByTestId('nav-today').click()
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('cases-matrix')).toBeVisible()
      await expect(page.getByTestId('matrix-filter-today')).toHaveAttribute('aria-pressed', 'true')
      await shot(page, 'HKU3.2-2-po-powrocie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
