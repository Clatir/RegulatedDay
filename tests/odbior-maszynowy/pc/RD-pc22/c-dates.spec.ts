// Machine acceptance RD-pc22 – 1.38.2-C.5 … C.8 (D660): short dates in the fields of a date, the window of days („Skopiuj ten dzień do…”), „pt” in
// „Od” of an all-day event and of the CSV export, the quick capture „kup 2111 śrub”. The app's clock: Wednesday 18.11.2026 15:00 (Warsaw), as the
// examples of the points.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'
import { dataOpen, launch, viewPage, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, readJson, shot, tmp } from './helpers'

type Json = Record<string, unknown>
const AT = Date.parse('2026-11-18T14:00:00Z')
const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const records = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'requests'))
      .filter((n) => n.endsWith('.json'))
      .map((n) => JSON.parse(readFileSync(join(dir, 'requests', n), 'utf8')) as Json)
  } catch {
    return []
  }
}

test('1.38.2-C.5 skrócone daty w polu „Termin” sprawy: 2111, 311, 211126, jutro, pt, +3, -3; 131 i 3102 – „Nie ma takiego dnia.”, abc – przykłady', async () => {
  const dataDir = tmp('c5')
  const { today } = seedAwake(dataDir, [], { at: AT })
  expect(today).toBe('2026-11-18')
  putRecord(dataDir, newTask('t1', AT, today, { title: 'Zapłacić podatek' })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = page.getByTestId('cases-inbox-list').getByTestId('case-row')
      await expect(row).toHaveCount(1, { timeout: 15_000 })
      await row.getByTestId('case-expand').click()
      await row.getByTestId('case-dates-open').click()
      const field = row.getByTestId('case-due-date')
      const due = () => records(dataDir).find((r) => r.id === 't1')!.dueDate
      const cases: Array<[string, string]> = [
        ['2111', '2026-11-21'],
        ['311', '2027-11-03'],
        ['211126', '2026-11-21'],
        ['jutro', '2026-11-19'],
        ['pt', '2026-11-20'],
        ['+3', '2026-11-21'],
        ['-3', '2026-11-15']
      ]
      const seen: string[] = []
      for (const [typed, iso] of cases) {
        // A value other than the last, so every write is seen.
        await field.fill('01.01.2030')
        await field.press('Enter')
        await expect.poll(due, { timeout: 10_000 }).toBe('2030-01-01')
        await field.fill(typed)
        await field.press('Enter')
        await expect.poll(due, { timeout: 10_000 }).toBe(iso)
        await expect(field).toHaveValue(`${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`)
        const shown = await field.inputValue()
        seen.push(`${typed} → ${shown}`)
      }
      test.info().annotations.push({ type: 'daty', description: seen.join(' | ') })
      await shot(page, '1.38.2-C.5-1-termin-minus-3')
      for (const typed of ['131', '3102']) {
        await field.fill(typed)
        await field.press('Enter')
        await expect(page.getByText('Nie ma takiego dnia.')).toBeVisible({ timeout: 10_000 })
        expect(due()).toBe('2026-11-15')
        if (typed === '131') await shot(page, '1.38.2-C.5-2-131-nie-ma-dnia')
        await page.keyboard.press('Escape').catch(() => undefined)
      }
      await field.fill('abc')
      await field.press('Enter')
      await expect(page.getByText('Nie rozumiem tej daty – wpisz np. 21.10.2026, 2110, jutro, pt albo +3.')).toBeVisible({ timeout: 10_000 })
      expect(due()).toBe('2026-11-15')
      await shot(page, '1.38.2-C.5-3-abc-przyklady')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-C.6 okno dni „Skopiuj ten dzień do…”: „2511” i „2711” bez skoków przy pisaniu, po wyjściu z pola pełne daty, kopia na 3 dni jednym kliknięciem; 8 cyfr bez skoku roku', async () => {
  const dataDir = tmp('c6')
  const { today } = seedAwake(dataDir, [{ id: 'k1', categoryId: 'analiza', startMin: hm(17), durationMin: 60, fixed: false, origin: 'user', name: 'Do skopiowania' }], { at: AT })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-k1')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-copy').click()
      const dialog = page.getByTestId('copy-dialog')
      await expect(dialog).toBeVisible()
      const from = dialog.getByTestId('copy-dialog-from')
      const to = dialog.getByTestId('copy-dialog-to')
      const count = dialog.getByTestId('copy-dialog-count')
      const monthText = async () => (await dialog.getByTestId('copy-dialog-month').textContent().catch(() => null)) ?? (await dialog.innerText()).match(/(styczeń|luty|marzec|kwiecień|maj|czerwiec|lipiec|sierpień|wrzesień|październik|listopad|grudzień) \d{4}/i)?.[0] ?? ''
      const month0 = await monthText()
      // Typing „25112026” key by key: no jump of month or year, no selection until the eighth digit.
      await from.click()
      const steps: string[] = []
      for (const ch of '25112026') {
        await page.keyboard.type(ch)
        steps.push(`${await from.inputValue()} [${await monthText()}] ${await count.textContent()}`)
        expect(await monthText()).toBe(month0)
      }
      await expect(from).toHaveValue('25.11.2026')
      test.info().annotations.push({ type: '8 cyfr', description: steps.join(' | ') })
      await from.fill('')
      // „2511”: while typing – no date yet, nothing selected.
      const typing: string[] = []
      for (const ch of '2511') {
        await page.keyboard.type(ch)
        typing.push(`${await from.inputValue()} / ${await count.textContent()}`)
        expect((await count.textContent()) ?? '').not.toMatch(/^Wybrane/)
        expect(await monthText()).toBe(month0)
      }
      test.info().annotations.push({ type: 'pisanie 2511', description: typing.join(' | ') })
      await shot(page, '1.38.2-C.6-1-w-trakcie-pisania')
      // Leaving the field: 25.11.2026.
      await to.click()
      await expect(from).toHaveValue('25.11.2026')
      await page.keyboard.type('2711')
      await expect(dialog.getByTestId('copy-apply')).toHaveText('Skopiuj (3)')
      await shot(page, '1.38.2-C.6-2-do-2711-przed-kliknieciem')
      // One click copies onto three days (the digits waiting in „Do” settle with it).
      await dialog.getByTestId('copy-apply').click()
      const targets = ['2026-11-25', '2026-11-26', '2026-11-27']
      await expect.poll(() => targets.map((d) => blocksOf(dataDir, d).some((b) => b.name === 'Do skopiowania')), { timeout: 15_000 }).toEqual([true, true, true])
      expect(readJson(join(dataDir, paths.day('2026-11-28')))).toBeNull()
      await shot(page, '1.38.2-C.6-3-po-kopii')
      expect(today).toBe('2026-11-18')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function openAllDay(page: Page, today: string) {
  await page.getByTestId(`allday-cell-${today}`).click()
  await expect(page.getByTestId('allday-card')).toBeVisible({ timeout: 15_000 })
}

test('1.38.2-C.7 „pt” w „Od”: wydarzenie całodniowe – najbliższy piątek od jutra; eksport CSV – ostatni piątek przed dziś', async () => {
  const dataDir = tmp('c7')
  const { today } = seedAwake(dataDir, [], { at: AT })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openAllDay(page, today)
      const start = page.getByTestId('allday-start')
      await start.fill('pt')
      await start.press('Tab')
      await expect(start).toHaveValue('20.11.2026')
      await shot(page, '1.38.2-C.7-1-wydarzenie-pt')
      await page.keyboard.press('Escape')
      await page.getByTestId('nav-settings').click()
      const csv = page.getByTestId('csv-from')
      await csv.scrollIntoViewIfNeeded()
      await csv.fill('pt')
      await csv.press('Tab')
      await expect(csv).toHaveValue('13.11.2026')
      await shot(page, '1.38.2-C.7-2-csv-pt')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.38.2-C.8 szybki zapis „Do Skrzynki”: „kup 2111 śrub” – tytuł bez zmian, bez daty (pasek okna, okienko „Do Skrzynki”, pole Spraw)', async () => {
  const dataDir = tmp('c8')
  seedAwake(dataDir, [], { at: AT })
  const tasks = () => records(dataDir).map((r) => [r.title, r.dueDate ?? null, r.doDate ?? null])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: AT })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpen(page)
      // The bar of the main window: „+ Do Skrzynki” – its field.
      const bar = page.getByTestId('bar-main')
      await bar.getByTestId('bar-quick').click()
      await bar.getByTestId('bar-quick-title').fill('kup 2111 śrub')
      await shot(page, '1.38.2-C.8-1-pasek-przed-enter')
      await bar.getByTestId('bar-quick-title').press('Enter')
      await expect.poll(tasks, { timeout: 15_000 }).toEqual([['kup 2111 śrub', null, null]])
      // The window „Do Skrzynki” of the desktop bar.
      const desktop = await viewPage(app, 'bar')
      await desktop.getByTestId('bar-quick').click()
      let q: Page | null = null
      for (let i = 0; i < 100 && !q; i++) {
        for (const p of app.windows()) if ((await p.evaluate(() => document.documentElement.dataset.view).catch(() => null)) === 'quick') q = p
        if (!q) await new Promise((r) => setTimeout(r, 100))
      }
      expect(q).not.toBeNull()
      await q!.getByTestId('quick-title').fill('kup 2111 śrub')
      await expect(q!.getByTestId('quick-preview')).toHaveCount(0)
      await q!.getByTestId('quick-title').press('Enter')
      await expect.poll(tasks, { timeout: 15_000 }).toEqual([
        ['kup 2111 śrub', null, null],
        ['kup 2111 śrub', null, null]
      ])
      // „Sprawy”: the field of a new task.
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await page.keyboard.press('Control+KeyN')
      await expect(page.getByTestId('case-add-title')).toBeFocused()
      await page.getByTestId('case-add-title').fill('kup 2111 śrub')
      await expect(page.getByTestId('case-add-preview')).toHaveCount(0)
      await page.getByTestId('case-add-title').press('Enter')
      await expect.poll(() => tasks().length, { timeout: 15_000 }).toBe(3)
      expect(tasks()).toEqual([
        ['kup 2111 śrub', null, null],
        ['kup 2111 śrub', null, null],
        ['kup 2111 śrub', null, null]
      ])
      await shot(page, '1.38.2-C.8-2-sprawy-trzy-bez-dat')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
