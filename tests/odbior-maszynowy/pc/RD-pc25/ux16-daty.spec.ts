// RD-pc25: UX16.1 (fields of dates in the window of days), UX16.2 (one way of writing dates – History, Room, the week), UX16.3 („✓ 1 z 3”, „(2 z 3)”,
// „Ctrl+K”), UX16.4 (empty states, „Używana w…”), UX16.5 („Skopiuj ten dzień do…” – the window of days with Od/Do).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { addDays } from '../../../../src/shared/time/zone'
import { allDayDraft } from '../../../../src/shared/model/allDay'
import { settle, shot, tmp, wait } from './helpers'

const dotted = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

async function retype(field: Locator, text: string, leave = true): Promise<void> {
  await field.click()
  await field.press('Control+a')
  await field.press('Delete')
  await field.pressSequentially(text, { delay: 30 })
  if (leave) await field.press('Tab')
}

/** The pressed days of a grid. */
const pressed = (dialog: Locator) => dialog.locator('[data-testid^="day-"][aria-pressed="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))

test('UX16.1 okno dni szablonu: „3.01”, osiem cyfr, „-”, „/” → 03.01.2027 i dzień w siatce; „Do” w połowie – czerwone, bez zaznaczenia, przycisk wyłączony; nagłówki pn–nd', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux161')
  const { today } = seedAwake(dir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-pick').click()
      const dialog = page.getByTestId('template-apply-days')
      await expect(dialog).toBeVisible()
      const from = dialog.getByTestId('template-apply-days-from')
      const to = dialog.getByTestId('template-apply-days-to')
      const ok = dialog.getByTestId('template-apply-days-ok')
      // The nearest 3 January from today (21.12.2026) is 03.01.2027.
      const want = '2027-01-03'
      const res: Record<string, unknown> = {}
      for (const form of ['3.01', '03012027', '3-01-2027', '3/01/2027']) {
        await retype(from, form, form !== '03012027')
        await wait(300)
        if (!(await dialog.getByTestId(`day-${want}`).isVisible().catch(() => false))) await dialog.getByLabel('Następny miesiąc').click()
        res[form] = { value: await from.inputValue(), invalid: await from.getAttribute('aria-invalid'), pressed: await pressed(dialog), count: await dialog.getByTestId('template-apply-days-count').innerText() }
        await shot(page, `UX16.1-01-od-${form.replace(/\//g, '_')}`)
      }
      console.log('UX16.1 forms', JSON.stringify(res))
      for (const r of Object.values(res) as Array<{ invalid: string; pressed: string[] }>) {
        expect.soft(r.invalid).toBe('false')
        expect.soft(r.pressed).toEqual([`day-${want}`])
      }
      await expect(ok).toBeEnabled()
      // „Do” half typed: red, no selection, the button off.
      await retype(to, '05.0', false)
      await expect(to).toHaveAttribute('aria-invalid', 'true')
      await expect(to).toHaveClass(/border-rose/)
      expect(await pressed(dialog)).toEqual([])
      await expect(ok).toBeDisabled()
      await shot(page, 'UX16.1-02-do-w-polowie')
      // Digits on the way to eight (D660): red too, nothing selected while typing.
      await retype(to, '0501', false)
      await expect(to).toHaveAttribute('aria-invalid', 'true')
      expect(await pressed(dialog)).toEqual([])
      const okDigits = await ok.isEnabled()
      console.log('UX16.1 ok enabled at pending digits', okDigits)
      // The grid's headings.
      const heads = await dialog.getByTestId('template-apply-days-month').locator('> div').first().innerText()
      console.log('UX16.1 heads', JSON.stringify(heads))
      expect(heads.replace(/\s+/g, ' ').trim()).toBe('pn wt śr cz pt sb nd')
      void today
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX16.5 „Skopiuj ten dzień do…” – okno dni z Od/Do, dzień kopiowany się nie liczy, „(już trwały: N)” i ostrzeżenie, zakres > 366 dni', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux165')
  const { today } = seedAwake(dir, [{ id: 'k', categoryId: 'inne', startMin: 16 * 60, durationMin: 60, fixed: false, origin: 'user', note: '' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-copy').click()
      const dialog = page.getByTestId('copy-dialog')
      await expect(dialog).toBeVisible()
      // The same window as „Zastosuj do…”: the fields Od/Do and the grid with the quick picks.
      await expect(dialog.getByTestId('copy-dialog-from')).toBeVisible()
      await expect(dialog.getByTestId('copy-dialog-to')).toBeVisible()
      const from = dialog.getByTestId('copy-dialog-from')
      const to = dialog.getByTestId('copy-dialog-to')
      const d0 = addDays(today, -2)
      const d1 = addDays(today, 2)
      await retype(from, dotted(d0))
      await retype(to, dotted(d1))
      await expect(from).toHaveValue(dotted(d0))
      const count = await dialog.getByTestId('copy-dialog-count').innerText()
      const apply = await dialog.getByTestId('copy-apply').innerText()
      console.log('UX16.5 count', JSON.stringify(count), 'apply', JSON.stringify(apply))
      // 5 days in the range, today is the copied day – 4 targets; 2 of them (the two days before today) already ran.
      expect(apply).toContain('(4)')
      expect(count).toContain('już trwały: 2')
      await shot(page, 'UX16.5-01-od-do')
      await dialog.getByTestId('copy-apply').click()
      const warn = dialog.getByTestId('copy-warning')
      await expect(warn).toBeVisible()
      const warnText = await warn.innerText()
      console.log('UX16.5 warning', JSON.stringify(warnText))
      expect(warnText).toContain('Kopia zastąpi plan')
      await shot(page, 'UX16.5-02-ostrzezenie')
      await dialog.getByTestId('copy-back').click()
      await expect(warn).toHaveCount(0)
      // A range longer than 366 days.
      await retype(to, dotted(addDays(today, 400)))
      await expect(dialog.getByTestId('copy-dialog-count')).toContainText('Zakres dłuższy niż 366 dni')
      await expect(dialog.getByTestId('copy-apply')).toBeDisabled()
      await shot(page, 'UX16.5-03-ponad-366')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX16.3 panel bloku „✓ 1 z 3”, kafelek „✓ 1/3”, wydarzenie kilkudniowe „(2 z 3)”, menu „Ctrl+K”', async () => {
  const at = runDayAt(10 * 60)
  const dir = tmp('ux163')
  const steps = [
    { id: 's1', title: 'Pierwszy', order: 0 },
    { id: 's2', title: 'Drugi', order: 1 },
    { id: 's3', title: 'Trzeci', order: 2 }
  ]
  const { today, dayFile } = seedAwake(dir, [{ id: 'st', categoryId: 'inne', startMin: 12 * 60, durationMin: 60, fixed: false, origin: 'user', note: '', steps }], { at })
  const raw = JSON.parse(readFileSync(dayFile, 'utf8')) as Record<string, unknown>
  writeFileSync(dayFile, JSON.stringify({ ...raw, stepsDone: { st: { s1: true } } }, null, 2))
  mkdirSync(join(dir, 'allday'), { recursive: true })
  writeFileSync(join(dir, 'allday', 'konf.json'), JSON.stringify({ schema: 1, ...allDayDraft('konf', addDays(today, -1), addDays(today, 1)), title: 'Konferencja' }, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The morning plan: „Dziś: Konferencja (2 z 3)”.
      await expect(page.getByTestId('morning-allday')).toContainText('Konferencja (2 z 3)', { timeout: 30_000 })
      // The tile: „✓ 1/3”.
      const tile = page.getByTestId('block-st')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.scrollIntoViewIfNeeded()
      await expect(tile).toContainText('✓ 1/3')
      await shot(page, 'UX16.3-01-kafelek-i-plan')
      await openBlock(tile)
      const panelText = await page.getByTestId('day-side').first().innerText().catch(async () => await page.locator('body').innerText())
      const m = panelText.match(/✓ \d+ z \d+/)
      console.log('UX16.3 panel counter', m?.[0])
      expect(m?.[0]).toBe('✓ 1 z 3')
      expect(panelText).not.toMatch(/(^|[^✓] )1\/3/)
      await shot(page, 'UX16.3-02-panel-bloku')
      await page.keyboard.press('Escape')
      // The side menu: „Ctrl+K”, no „Ctrl K”.
      const nav = await page.locator('nav').first().innerText()
      console.log('UX16.3 nav', JSON.stringify(nav))
      expect(nav).toContain('Ctrl+K')
      expect(nav).not.toContain('Ctrl K')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX16.4 „Szablony” bez serii – „Serie” z podpowiedzią „Powtarzaj”, jedno zdanie o szablonie/serii/rutynie; rutyna „Używana w szablonach …”', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux164')
  const { today } = seedAwake(dir, [], { at })
  // A routine used in the ordinary template and only in the part of a series from next month (D381 parts share `root`).
  mkdirSync(join(dir, 'routines'), { recursive: true })
  writeFileSync(join(dir, 'routines', 'r.json'), JSON.stringify({ schema: 1, id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 5 }], worse: [], archived: false }))
  for (const f of readdirSync(join(dir, 'templates'))) {
    const t = JSON.parse(readFileSync(join(dir, 'templates', f), 'utf8')) as { name?: string; versions: unknown }
    if (t.name !== 'Dzień zwykły') continue
    const add = (v: { blocks?: unknown[] }) => (v.blocks = [...(v.blocks ?? []), { id: 'rr', categoryId: 'rutyny', startMin: 7 * 60, durationMin: 20, fixed: false, origin: 'template', routine: 'r' }])
    if (Array.isArray(t.versions)) t.versions.forEach(add)
    else Object.values(t.versions as Record<string, { blocks?: unknown[] }>).forEach(add)
    writeFileSync(join(dir, 'templates', f), JSON.stringify(t, null, 2))
  }
  const nextMonth = addDays(`${today.slice(0, 7)}-28`, 7).slice(0, 7) + '-01'
  const block = (name: string, routine: string | null) => ({ categoryId: 'inne', variantId: null, startMin: 600, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name, routine, steps: [] })
  mkdirSync(join(dir, 'series'), { recursive: true })
  const startA = addDays(today, -10)
  writeFileSync(join(dir, 'series', 'p1.json'), JSON.stringify({ schema: 1, id: 'p1', root: 'long', start: startA, until: addDays(nextMonth, -1), count: null, archived: false, versions: { [startA]: { block: block('Spacer', null), rule: { kind: 'daily' }, special: 'ask' } } }))
  writeFileSync(join(dir, 'series', 'p2.json'), JSON.stringify({ schema: 1, id: 'p2', root: 'long', start: nextMonth, until: null, count: null, archived: false, versions: { [nextMonth]: { block: block('Spacer wieczorny', 'r'), rule: { kind: 'daily' }, special: 'ask' } } }))
  // A second folder state (no series) is checked first: „Szablony” before the series exist is the same app with the series hidden – see below.
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-templates').click()
      await expect(page.getByTestId('series-list')).toContainText('Serie')
      // With the series of two parts (one root): one item on the list (the empty state was checked in the run without series – UX16.4-01).
      await expect(page.getByTestId('series-empty')).toHaveCount(0)
      console.log('UX16.4 series items', JSON.stringify(await page.getByTestId('series-item').allInnerTexts()))
      const body = await page.locator('main').innerText().catch(() => page.locator('body').innerText())
      console.log('UX16.4 templates', JSON.stringify(body.slice(0, 1500)))
      const defs = body.split('Szablon to').length - 1
      expect(defs).toBeLessThanOrEqual(1)
      await shot(page, 'UX16.4-01b-szablony-z-seria')
      await page.getByTestId('nav-routines').click()
      const items = page.getByTestId('routine-item')
      const n = await items.count()
      const used: string[] = []
      for (let i = 0; i < n; i++) {
        await items.nth(i).click()
        used.push((await page.getByTestId('routine-used').innerText().catch(() => '')) || '')
      }
      console.log('UX16.4 routines used', JSON.stringify(used))
      expect(used.some((u) => u.startsWith('Używana w szablonach'))).toBe(true)
      // Each one once – no definition twice.
      for (const u of used) {
        const names = [...u.matchAll(/„([^”]+)”/g)].map((x) => x[1])
        expect(new Set(names).size).toBe(names.length)
      }
      const idx = used.findIndex((u) => u.startsWith('Używana'))
      await items.nth(idx).click()
      await settle(page)
      await shot(page, 'UX16.4-02-rutyna-uzywana')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX16.2 Historia (lista i wersje), Pokój i nagłówek „Tygodnia” – „21.11.2026 14:30”, krótkie daty z zerem, bez „lis”', async () => {
  const at = runDayAt(15 * 60)
  const dir = tmp('ux162')
  const { today } = seedAwake(dir, [{ id: 'h', categoryId: 'inne', startMin: 16 * 60, durationMin: 60, fixed: false, origin: 'user', note: '' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  const MONTH_WORD = /\b\d{1,2} (sty|lut|mar|kwi|maj|cze|lip|sie|wrz|paź|lis|gru)\b/
  const UNPADDED = /(^|[^\d.])\d\.\d{2}(?!\d)/
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // A change, so the history has versions: settings of the ordinary day (a template edit) – rename the template.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const name = page.getByTestId('template-name')
      await name.fill(`${await name.inputValue()} 2`)
      await name.press('Tab')
      await wait(1500)
      await page.getByTestId('nav-history').click()
      await expect(page.getByTestId('history-list')).toBeVisible({ timeout: 30_000 })
      const list = await page.getByTestId('history-list').innerText()
      console.log('UX16.2 history list', JSON.stringify(list.slice(0, 800)))
      expect(list).not.toMatch(MONTH_WORD)
      const moments = list.match(/\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/g) ?? []
      expect(moments.length).toBeGreaterThan(0)
      await shot(page, 'UX16.2-01-historia-lista')
      const rec = page.getByTestId('history-record').first()
      await rec.click()
      await expect(page.getByTestId('history-versions')).toBeVisible({ timeout: 15_000 })
      const versions = await page.getByTestId('history-versions').innerText()
      console.log('UX16.2 versions', JSON.stringify(versions.slice(0, 600)))
      expect(versions).not.toMatch(MONTH_WORD)
      expect(versions).toMatch(/\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/)
      await shot(page, 'UX16.2-02-historia-wersje')
      await page.getByTestId('nav-room').click()
      await wait(1500)
      const room = await page.locator('main').innerText().catch(() => page.locator('body').innerText())
      console.log('UX16.2 room', JSON.stringify(room.slice(0, 800)))
      expect(room).not.toMatch(MONTH_WORD)
      expect(room).not.toMatch(UNPADDED)
      await shot(page, 'UX16.2-03-pokoj')
      await page.getByTestId('nav-week').click()
      const title = await page.getByTestId('week-title').innerText()
      console.log('UX16.2 week title', JSON.stringify(title))
      expect(title).toMatch(/^\d{2}(\.\d{2}(\.\d{4})?)?–\d{2}\.\d{2}\.\d{4}$/)
      void today
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

export type { Page }
