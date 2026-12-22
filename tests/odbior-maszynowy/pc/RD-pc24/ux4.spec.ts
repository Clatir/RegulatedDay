// RD-pc24: UX4.1–UX4.3 (+ UX1.4 „✓ – Zgadza się”) – the evening ritual and the morning plan in the built app.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { settle, shot, tmp } from './helpers'

function seed(dir: string, at: number): string {
  const today = logicalDayOf(at)
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [{ id: 'mama', name: 'Mama', archived: false }], templates: defaultTemplates(), lectures: [], days: {} },
    at,
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
  const day = { schema: 1, date: today, dayType: 'zwykly', sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [{ id: 'late', categoryId: 'inne', startMin: 27 * 60, durationMin: 30, fixed: false }] }
  mkdirSync(join(dir, 'days', today.slice(0, 4)), { recursive: true })
  writeFileSync(join(dir, 'days', today.slice(0, 4), `${today}.json`), JSON.stringify(day))
  const rdFile = join(dir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: today }, null, 2))
  return today
}

function seedLog(dir: string, day: string, events: ReadonlyArray<Record<string, unknown>>): void {
  const d = join(dir, 'log', day.slice(0, 4), day)
  mkdirSync(d, { recursive: true })
  const lines = events.map((e, n) => JSON.stringify({ id: `seed-${n}`, c: 'seed', n, t: e.at, l: e.at, v: 1, day, dom: 'timer', ...e }))
  writeFileSync(join(d, 'seed.jsonl'), lines.join('\n') + '\n')
}

const lowerStart = (texts: string[]) => texts.map((t) => t.trim()).filter((t) => /^[a-ząćęłńóśźż]/.test(t))

test('UX4.1–UX4.3 rytuał: „Zatwierdź” rano, przyciski z wielkiej litery, „Zgadza się”, Enter / Esc w „Pracowałem do”, „Zamknij dzień” z „Cofnij”', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux4')
  seed(dataDir, at)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Morning plan: the approve button is „Zatwierdź”, all buttons start upper-case.
      const morning = page.getByTestId('morning-plan')
      if (await morning.isVisible().catch(() => false)) {
        const approve = page.getByTestId('boundary-approve')
        if (await approve.count()) await expect(approve).toHaveText('Zatwierdź')
        const mb = await morning.locator('button:visible').allInnerTexts()
        console.log('UX4.3 morning buttons', JSON.stringify(mb))
        expect(lowerStart(mb)).toEqual([])
        await shot(page, 'UX4.3-01-plan-poranny')
        // Step through the morning plan to the boundary: its button is „Zatwierdź”, not „Zatwierdź plan”.
        for (let i = 0; i < 6 && !(await page.getByTestId('boundary-approve').isVisible().catch(() => false)); i++) {
          const next = morning.locator('button:visible:enabled').filter({ hasText: /^(Dalej|Pomiń|Zapisz)$/ }).last()
          if (!(await next.isVisible().catch(() => false))) break
          console.log('UX4.3 morning step', await next.innerText())
          await next.click()
          await settle(page)
        }
        await expect(page.getByTestId('boundary-approve')).toHaveText('Zatwierdź')
        await page.getByTestId('boundary-approve').scrollIntoViewIfNeeded()
        const mb2 = await morning.locator('button:visible').allInnerTexts()
        console.log('UX4.3 morning buttons at boundary', JSON.stringify(mb2))
        expect(lowerStart(mb2)).toEqual([])
        await shot(page, 'UX4.3-03-zatwierdz-rano')
      } else console.log('UX4.3 morning plan not shown')

      await openBlock(page.getByTestId('block-late'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Inne obowiązki')
      await page.evaluate(() => window.rd.widgetAction('endWork'))
      const ritual = page.getByTestId('ritual')
      await expect(ritual).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('ritual-unfold').click()
      await settle(page)
      await ritual.scrollIntoViewIfNeeded()
      await shot(page, 'UX4.3-02-rytual')
      const rb = await ritual.locator('button:visible').allInnerTexts()
      console.log('UX4.3 ritual buttons', JSON.stringify(rb))
      expect(lowerStart(rb)).toEqual([])
      // UX4.1: „Zamknij dzień” – toast „Zamknięto …: po rytuale · Cofnij”, „Cofnij” opens the day again.
      await page.getByTestId('ritual-close').click()
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o')
      const toast = page.getByRole('status').filter({ has: page.getByTestId('toast-action') })
      await expect(toast.first()).toBeVisible()
      const tt = await toast.first().innerText()
      console.log('UX4.1 toast', JSON.stringify(tt))
      expect(tt).toMatch(/Zamknięto .+: po rytuale/)
      expect(tt).toContain('Cofnij')
      await shot(page, 'UX4.1-01-dymek')
      await toast.first().getByTestId('toast-action').click()
      await expect(page.getByTestId('ritual-close')).toBeVisible({ timeout: 10_000 })
      await expect(page.getByTestId('ritual-left')).not.toContainText('dzień zamknięty o')
      await shot(page, 'UX4.1-02-po-cofnij')
      // Again, and how long the toast stands.
      await page.getByTestId('ritual-close').click()
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o')
      const t0 = Date.now()
      await expect(page.getByRole('status').filter({ hasText: 'po rytuale' })).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: 'po rytuale' })).toHaveCount(0, { timeout: 30_000 })
      console.log('UX4.1 toast stood ms', Date.now() - t0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function eveningRow(mode: 'enter' | 'save'): Promise<string> {
  const at = runDayAt(22 * 60)
  const dataDir = tmp(`ux42-${mode}`)
  const today = seed(dataDir, at)
  const { placeLogical } = await import('../../../../src/shared/time/day')
  const dayFile = join(dataDir, 'days', today.slice(0, 4), `${today}.json`)
  const d = JSON.parse(readFileSync(dayFile, 'utf8'))
  writeFileSync(dayFile, JSON.stringify({ ...d, blocks: [{ id: 'w', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false }] }))
  const s = placeLogical(today, 10 * 60)
  const e = placeLogical(today, 11 * 60)
  seedLog(dataDir, today, [
    { k: 'block.start', block: 'w', at: s, bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 60, tag: null, fixed: false }, confirmUntil: null, how: 'click' },
    { k: 'block.end', block: 'w', at: e, done: true, rule: null }
  ])
  let rowAfter = ''
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(1500)
      await shot(page, `UX4.2-00-wieczor-${mode}`)
      const ritual = page.getByTestId('ritual')
      if (!(await ritual.isVisible().catch(() => false))) {
        const bar = page.getByRole('button', { name: 'Rytuał', exact: true })
        if (await bar.count()) await bar.first().click()
      }
      await expect(ritual).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('ritual-unfold').click()
      await settle(page)
      const ok = page.getByTestId('ritual-workEnd-ok')
      await expect(ok).toBeVisible()
      await expect(ok).toHaveAttribute('title', 'Zgadza się')
      await expect(ok).toHaveAttribute('aria-label', 'Zgadza się')
      await ok.hover()
      await page.waitForTimeout(1200)
      await shot(page, `UX1.4-02-zgadza-sie-${mode}`)
      const rb = await ritual.locator('button:visible').allInnerTexts()
      console.log('UX4.3 ritual buttons (2)', JSON.stringify(rb))
      expect(lowerStart(rb)).toEqual([])
      const row = page.getByTestId('ritual-row-workEnd')
      await page.getByTestId('ritual-workEnd-workedUntil').click()
      const time = page.getByTestId('ritual-time-workedUntil')
      await expect(time).toBeVisible()
      const ebtn = await ritual.locator('button:visible').allInnerTexts()
      console.log('UX4.3 editor buttons', JSON.stringify(ebtn))
      expect(lowerStart(ebtn)).toEqual([])
      const startVal = await time.inputValue()
      await time.fill('13:15')
      await time.press('Escape')
      await expect(time).toBeVisible()
      await expect(time).toHaveValue(startVal)
      await time.press('Escape')
      await expect(time).toHaveCount(0)
      await expect(ritual).toBeVisible()
      await expect(row).not.toContainText('13:15')
      await page.getByTestId('ritual-workEnd-workedUntil').click()
      await expect(time).toBeVisible()
      await time.fill('12:30')
      await shot(page, `UX4.2-01-edytor-${mode}`)
      // A pause like a person's: a click on „Zapisz” right where „Pracowałem do …” was within the double-click time is ignored on purpose (T5206).
      await page.waitForTimeout(1000)
      if (mode === 'enter') await time.press('Enter')
      else await page.getByTestId('ritual-time-save-workedUntil').click()
      await expect(time).toHaveCount(0)
      await expect(ritual).toBeVisible()
      await settle(page)
      await page.waitForTimeout(800)
      const rowText = await row.innerText()
      console.log('UX4.2 row after', mode, JSON.stringify(rowText))
      rowAfter = rowText
      await shot(page, `UX4.2-02-po-${mode}`)
      const log = readFileSync(join(dataDir, 'log', today.slice(0, 4), today, `${(await page.evaluate(() => window.rd.dataView())).computer}.jsonl`), 'utf8')
      console.log('UX4.2 log', log.split('\n').filter((l) => /ritual|workEnd|explain|work\./.test(l)).map((l) => l.slice(0, 200)).join('\n'))
      // The editor's Enter wrote the end at 12:30 (as „Zapisz” does – see the next test).
      expect(log).toMatch(/"k":"work.end"[^\n]*"end":\d+/)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
  return rowAfter
}

test('UX4.2 + UX1.4 wiersz „Koniec pracy” niepotwierdzony: „✓ – Zgadza się”, „Pracowałem do …” – Enter zapisuje jak „Zapisz”, Esc Esc zamyka edytor', async () => {
  const byEnter = await eveningRow('enter')
  const bySave = await eveningRow('save')
  expect(byEnter).toBe(bySave)
})
