// RD-pc26 (resumed): UX9.2, UX18.4, UX15.5, UX11.3, UX14.6, UX15.2, UX15.4, UX19.2, UX19.3 – the points the first agent left or that failed.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { runDayAt } from '../../../helpers/testClock'
import { launch, viewPage, withMainLog, DAY_NUMBER } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { newTask } from '../../../../src/shared/model/requests'
import { paths } from '../../../../src/shared/data/paths'
import { templateJson } from '../../../../src/shared/model/defaults'
import { planBlock, type Template } from '../../../../src/shared/model/plan'
import { addDays } from '../../../../src/shared/time/zone'
import { settle, shot, tmp } from './helpers'

const allText = (dir: string): string => {
  let out = ''
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name))
      else if (/\.(json|jsonl|log|ndjson)$/.test(e.name)) out += readFileSync(join(d, e.name), 'utf8')
    }
  }
  walk(dir)
  return out
}
const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}
const planOf = (dir: string, date: string): Array<{ id: string; startMin: number; task?: string | null }> => {
  const f = join(dir, 'days', date.slice(0, 4), `${date}.json`)
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as { blocks: Array<{ id: string; startMin: number; task?: string | null }> }).blocks : []
}

/** Walks the morning plan's question steps (Strona B, goals, check-in) to its plan step. */
async function toPlanStep(page: Page) {
  for (let i = 0; i < 8; i++) {
    if (await page.getByTestId('morning-approve').isVisible().catch(() => false)) return
    if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) await page.getByTestId('side-b-done').click()
    else if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
    else if (await page.getByTestId('checkin-unfold').isVisible().catch(() => false)) await page.getByTestId('checkin-unfold').click()
    else if (await page.getByTestId('checkin-skip').isVisible().catch(() => false)) await page.getByTestId('checkin-skip').click()
    await settle(page)
    await page.waitForTimeout(300)
  }
}

test('UX9.2 „Zatwierdź” w nagłówku planu porannego – bez przewijania; dwuklik w oba – jedno zatwierdzenie', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux92')
  seedAwake(dataDir, [{ id: 'w', categoryId: 'analiza', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const plan = page.getByTestId('morning-plan')
      await expect(plan).toBeVisible({ timeout: 30_000 })
      await toPlanStep(page)
      const head = page.getByTestId('morning-approve')
      await expect(head).toBeVisible()
      await expect(head).toBeInViewport()
      const hb = (await head.boundingBox())!
      const pb = (await plan.boundingBox())!
      console.log('UX9.2 header approve y', hb.y, 'card y', pb.y, 'card h', pb.height)
      expect(hb.y - pb.y).toBeLessThan(60)
      const bottom = page.getByTestId('boundary-approve')
      console.log('UX9.2 bottom approve in viewport:', await bottom.isVisible().catch(() => false) ? await bottom.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight }) : 'none')
      await shot(page, 'UX9.2-01-naglowek')
      const count = () => allText(dataDir).split('"boundary.approve"').length - 1
      const before = count()
      // Double click on the header's, then on the bottom one at once (both share one „busy”).
      await Promise.all([head.dblclick(), bottom.dblclick({ force: true }).catch(() => undefined)])
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony', { timeout: 15_000 })
      await page.waitForTimeout(1500)
      const after = count()
      console.log('UX9.2 boundary.approve events', before, '->', after)
      expect(after - before).toBe(1)
      await shot(page, 'UX9.2-02-zatwierdzony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX18.4 błąd stoi do „×”, nie dubluje się, „×” nie zamyka szkicu bloku; błąd pola pod polem (D959)', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux184')
  seedAwake(dataDir, [{ id: 'e1', categoryId: 'analiza', startMin: 17 * 60, durationMin: 60, fixed: false, origin: 'user' }], { at })
  const work = mkdtempSync(join(tmpdir(), 'rd-pc26-pdf-'))
  const notPdf = join(work, 'nie-pdf.pdf')
  writeFileSync(notPdf, 'to nie jest plik PDF')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir, RD_E2E_PDF: notPdf }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId('calendar-zjazdy').click()
      const alert = page.getByRole('alert').filter({ hasText: 'Błąd' })
      await expect(alert).toHaveCount(1, { timeout: 15_000 })
      console.log('UX18.4 alert:', await alert.innerText())
      await expect(alert.getByTestId('toast-close')).toBeVisible()
      await shot(page, 'UX18.4-01-blad')
      await page.waitForTimeout(12_000)
      await expect(alert).toHaveCount(1)
      // The same error again: one toast, not two.
      await page.getByTestId('calendar-zjazdy').click()
      await page.waitForTimeout(1500)
      await expect(alert).toHaveCount(1)
      // A draft of a new block open; „×” of the error closes the error only.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-add').click()
      const ed = page.getByTestId('block-editor')
      await expect(ed).toBeVisible()
      await expect(ed.locator('h3').first()).toHaveText('Nowy blok')
      await shot(page, 'UX18.4-02-po-12s-szkic')
      // A deletion's „Cofnij” beside the standing error: both stand.
      await alert.getByTestId('toast-close').click()
      await expect(alert).toHaveCount(0)
      await expect(ed).toBeVisible()
      await expect(ed.locator('h3').first()).toHaveText('Nowy blok')
      await shot(page, 'UX18.4-03-po-x')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      // A field refused: „17h” in the budget – the reason under the field (D959), no toast in the corner.
      await page.getByTestId('nav-settings').click()
      const budget = page.getByTestId('setting-zwykly-budgetMin')
      await budget.scrollIntoViewIfNeeded()
      await budget.fill('17h')
      await budget.press('Enter')
      await settle(page)
      const fieldErr = page.locator('main [role="alert"]').filter({ hasNotText: 'Błąd' })
      await expect(fieldErr.first()).toBeVisible()
      console.log('UX18.4 field error:', await fieldErr.first().innerText(), 'toasts:', JSON.stringify(await page.getByTestId('toast').allInnerTexts()))
      await expect(page.getByTestId('toast')).toHaveCount(0)
      await shot(page, 'UX18.4-04-blad-pola')
    })
    console.log('UX18.4 page errors', JSON.stringify(errors))
  } finally {
    await app.close()
  }
})

test('UX15.5 Pokój: nota o nutach z „?”, podpowiedź statusu dnia', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux155')
  const { today } = seedAwake(dataDir, [], { at })
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: addDays(today, -10), gameFrom: addDays(today, -10) }, null, 2))
  for (let i = 1; i <= 6; i++) {
    const d = addDays(today, -i)
    write(dataDir, `days/${d.slice(0, 4)}/${d}.json`, { schema: 1, date: d, dayType: 'zwykly', wakeMin: 7 * 60, blocks: [{ id: `p${i}`, categoryId: 'analiza', startMin: 9 * 60, durationMin: 120, fixed: false, origin: 'user' }] })
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-room').click()
      const note = page.getByTestId('room-note')
      await expect(note).toBeVisible({ timeout: 30_000 })
      console.log('UX15.5 note:', (await note.innerText()).replace(/\n+/g, ' | '))
      const days = page.locator('[data-testid^="room-day-"]')
      const n = await days.count()
      const titles = await days.evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.testid, e.getAttribute('title')]))
      console.log('UX15.5 days:', n, JSON.stringify(titles.slice(0, 3)))
      // Steps of the game need frozen days of the real engine – none in this seed (unit test ux15-room checks the hints of the days).
      for (const [, t] of titles) expect((t ?? '').length).toBeGreaterThan(20)
      if (n) await days.first().hover()
      await shot(page, 'UX15.5-01-pokoj')
      const marks = note.locator('button')
      console.log('UX15.5 help marks in note:', await marks.count())
      expect(await marks.count()).toBeGreaterThanOrEqual(1)
      await marks.first().click()
      await expect(page.getByTestId('help-concepts')).toBeVisible()
      const current = page.locator('[data-testid^="concept-"][data-current="true"]')
      console.log('UX15.5 current concept:', await current.getAttribute('data-testid'))
      await expect(current).toHaveAttribute('data-testid', 'concept-notes')
      await shot(page, 'UX15.5-02-pomoc')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX11.3 pasek schowany „×” – wybór innego miejsca w makiecie pokazuje go od razu w nowym miejscu', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux113')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      const barWin = () => app.evaluate(({ BrowserWindow, screen }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Regulated Day – pasek')
        return w ? { shown: w.isVisible(), b: w.getBounds(), onTop: w.isAlwaysOnTop(), wa: screen.getPrimaryDisplay().workArea } : null
      })
      await expect.poll(async () => (await barWin())?.shown, { timeout: 30_000 }).toBe(true)
      const before = (await barWin())!
      console.log('UX11.3 before', JSON.stringify(before))
      const bar = await viewPage(app, 'bar')
      await page.getByTestId('nav-settings').click()
      await page.getByTestId('settings-bar').scrollIntoViewIfNeeded()
      await bar.getByTestId('bar-close').click()
      await expect.poll(async () => (await barWin())?.shown).toBe(false)
      const shownLog: boolean[] = []
      await page.getByTestId('bar-place-1-top-right').click()
      for (let i = 0; i < 30; i++) {
        const s = await barWin()
        shownLog.push(!!s?.shown)
        if (s?.shown) break
        await page.waitForTimeout(200)
      }
      const after = (await barWin())!
      console.log('UX11.3 after', JSON.stringify(after), 'polls', shownLog.length)
      expect(after.shown).toBe(true)
      await expect(page.getByTestId('bar-place-1-top-right')).toHaveAttribute('aria-pressed', 'true')
      // New place: top right of the work area – not the old bottom-left.
      expect(after.b.y).toBeLessThan(after.wa.y + after.wa.height / 2)
      expect(after.b.x + after.b.width).toBeGreaterThan(after.wa.x + after.wa.width / 2)
      expect(after.b.y).not.toBe(before.b.y)
      expect(after.onTop).toBe(false)
      await shot(page, 'UX11.3-01-nowe-miejsce')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX14.6 wycofanie na drugim komputerze (ten sam folder, po kolei): wiersza nie ma na żadnym, bez pytania, inna zmiana zostaje', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux146')
  seedAwake(dataDir, [], { at })
  const rd = () => JSON.parse(readFileSync(join(dataDir, 'rd.json'), 'utf8')) as { settings: Array<{ id: string; from: string; patch: Record<string, unknown> }> }
  const userA = mkdtempSync(join(tmpdir(), 'rd-pc26-ua-'))
  const userB = mkdtempSync(join(tmpdir(), 'rd-pc26-ub-'))
  const plannedRows = (page: Page) => page.getByTestId('settings-planned').locator('li[data-testid^="settings-planned-"]')
  // A: a change of the reserve from tomorrow.
  {
    const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData: userA })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-settings').click()
        const reserve = page.getByTestId('setting-reserve')
        await reserve.scrollIntoViewIfNeeded()
        await reserve.fill('12')
        await reserve.press('Enter')
        await expect.poll(() => rd().settings.filter((c) => c.patch.reserve !== undefined).length, { timeout: 15_000 }).toBe(1)
        await expect(plannedRows(page).filter({ hasText: 'Rezerwa energii' })).toHaveCount(1)
      })
    } finally {
      await app.close()
    }
  }
  // B: sees the row (after „sync” – the same folder) and withdraws it; meanwhile A's other change (written into the file) stays.
  {
    const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData: userB })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-settings').click()
        const row = plannedRows(page).filter({ hasText: 'Rezerwa energii' })
        await expect(row).toHaveCount(1, { timeout: 15_000 })
        await row.scrollIntoViewIfNeeded()
        await row.getByRole('button', { name: 'Wycofaj' }).click()
        await expect(row).toHaveCount(0)
        await expect.poll(() => rd().settings.filter((c) => c.patch.reserve !== undefined).length).toBe(0)
        await expect(page.getByTestId('conflict')).toHaveCount(0)
        await shot(page, 'UX14.6-01-wycofano-na-B')
      })
    } finally {
      await app.close()
    }
  }
  // A again: no row, no question of a conflict.
  {
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at, userData: userA })
    try {
      await withMainLog(userData, async () => {
        await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-settings').click()
        await page.getByTestId('settings-planned').scrollIntoViewIfNeeded().catch(() => undefined)
        await expect(plannedRows(page).filter({ hasText: 'Rezerwa energii' })).toHaveCount(0)
        const dialogs = await page.getByRole('dialog').count()
        const body = await page.locator('body').innerText()
        console.log('UX14.6 A after: dialogs', dialogs, 'conflict words:', /konflikt|Która wersja|zmieniono na innym/i.test(body))
        expect(dialogs).toBe(0)
        expect(/konflikt/i.test(body)).toBe(false)
        await shot(page, 'UX14.6-02-A-po-synchronizacji')
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('UX15.2 Ctrl K → „twardy koniec”, Enter – „Jak to działa” na pojęciu; komenda „Jak to działa”; pojęcia w oknie; Esc zamyka', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux152')
  seedAwake(dataDir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('twardy koniec')
      const hit = page.locator('[data-testid="search-hit"][data-kind="help"]').first()
      await expect(hit).toContainText('Twardy koniec projektów')
      const groups = await page.locator('[data-testid="search"], [role="dialog"]').first().innerText()
      console.log('UX15.2 search text:', groups.replace(/\n+/g, ' | ').slice(0, 300))
      expect(groups).toContain('Pojęcia')
      await shot(page, 'UX15.2-01-ctrlk')
      const selectedFirst = await page.locator('[role="option"][aria-selected="true"]').first().innerText().catch(() => '(?)')
      console.log('UX15.2 selected before Enter:', selectedFirst)
      await page.keyboard.press('Enter')
      await settle(page)
      await page.waitForTimeout(600)
      const win = page.getByTestId('help-concepts')
      const opened = await win.isVisible().catch(() => false)
      console.log('UX15.2 Enter opened concepts window:', opened, 'page settings visible:', await page.getByTestId('settings-toc').isVisible().catch(() => false))
      await shot(page, 'UX15.2-01b-po-enter')
      if (!opened) {
        // The rest of the point checked by the way the concept is reached with the keys: ↓ to it, Enter.
        await page.keyboard.press('Control+k')
        await page.getByTestId('search-input').fill('twardy koniec')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
      }
      await expect(win).toBeVisible()
      expect.soft(opened, 'Enter po wpisaniu „twardy koniec” otwiera „Jak to działa”').toBe(true)
      await expect(page.getByTestId('concept-hardEnd')).toHaveAttribute('data-current', 'true')
      await expect(page.getByTestId('concept-hardEnd')).toBeInViewport()
      const concepts = await page.locator('[data-testid^="concept-"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid))
      const text = await win.innerText()
      console.log('UX15.2 concepts:', JSON.stringify(concepts))
      for (const w of ['G · E · B · C', 'głowa', 'emocje', 'bodźce', 'ciało', 'rezerwa', 'granica', 'maksimum', 'pula projektów', 'twardy koniec', 'nuty', 'dzień ochronny', 'bez danych']) expect.soft(text.toLowerCase(), w).toContain(w.toLowerCase())
      for (const c of ['pools', 'reserve', 'boundary', 'maximum', 'projectPool', 'hardEnd', 'notes', 'protectiveDay', 'noData']) expect(concepts).toContain(`concept-${c}`)
      await shot(page, 'UX15.2-02-twardy-koniec')
      await page.keyboard.press('Escape')
      await expect(win).toHaveCount(0)
      await page.keyboard.press('Control+k')
      await page.getByTestId('search-input').fill('Jak to działa')
      await page.keyboard.press('Enter')
      await expect(win).toBeVisible()
      await shot(page, 'UX15.2-03-komenda')
      await page.keyboard.press('Escape')
      await expect(win).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX15.4 kreator: podsumowanie – „Zmień · Osoby” wraca do kroku; nazwy jak w Ustawieniach', async () => {
  const oneDrive = mkdtempSync(join(tmpdir(), 'rd-pc26-onedrive-'))
  const { app, page, userData, errors } = await launch({ env: { OneDrive: oneDrive } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('wizard')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('wizard-finish-defaults')).toHaveCount(0)
      await page.getByTestId('wizard-first').click()
      const texts: string[] = []
      for (let i = 0; i < 20 && !(await page.getByTestId('wizard-finish').isVisible()); i++) {
        texts.push(await page.getByTestId('wizard').innerText())
        await page.getByTestId('wizard-next').click()
      }
      const all = texts.join('\n')
      console.log('UX15.4 has „Zajęcia stacjonarne”:', all.includes('Zajęcia stacjonarne'), '„Przypnij w OneDrive”:', all.includes('Przypnij w OneDrive'))
      await expect(page.getByTestId('wizard-summary')).toBeVisible()
      await shot(page, 'UX15.4-01-podsumowanie')
      await page.getByTestId('wizard-goto-people').click()
      await expect(page.getByTestId('wizard-step')).toContainText('Osoby')
      console.log('UX15.4 step after link:', await page.getByTestId('wizard-step').innerText())
      await shot(page, 'UX15.4-02-osoby')
      expect(all).toContain('Zajęcia stacjonarne')
      expect(all).toContain('Przypnij w OneDrive')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX19.2 panel Spraw przy „Tygodniu”: nagłówek dnia i dzień miniony nic nie zapisują', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux192')
  const { today } = seedAwake(dataDir, [], { at })
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
  writeFileSync(join(dataDir, 'requests', 'k1.json'), JSON.stringify(newTask('k1', at, today, { title: 'Sprawa do tygodnia', estimateMin: 30 })))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1500, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week-cases-toggle')).toHaveAttribute('aria-expanded', 'false')
      await expect(page.getByTestId('cases-panel')).toHaveCount(0)
      // The week before: every day gone by.
      await page.getByTestId('week-prev').click()
      const monday = (await page.getByTestId('week-title').getAttribute('data-week'))!
      const wed = addDays(monday, 2)
      await expect(page.getByTestId(`week-col-${wed}`)).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('week-cases-toggle').click()
      await expect(page.getByTestId('case-chip')).toContainText('Sprawa do tygodnia', { timeout: 30_000 })
      const drag = async (to: { x: number; y: number }, name: string) => {
        const chip = (await page.getByTestId('case-chip').boundingBox())!
        const from = { x: chip.x + 30, y: chip.y + chip.height / 2 }
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.mouse.move(from.x - 12, from.y + 4, { steps: 3 })
        await page.mouse.move(to.x, to.y, { steps: 8 })
        const band = page.getByTestId('week-case-drop')
        const info = (await band.count()) ? { denied: await band.getAttribute('data-denied'), text: await band.innerText().catch(() => '') , date: await band.getAttribute('data-date') } : null
        console.log(`UX19.2 ${name} band:`, JSON.stringify(info))
        await shot(page, `UX19.2-${name}`)
        await page.mouse.up()
        await page.waitForTimeout(1200)
      }
      const col = (await page.getByTestId(`week-col-${wed}`).boundingBox())!
      await page.getByTestId('week-hour-720').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const hy = (await page.getByTestId('week-hour-720').boundingBox())!
      await drag({ x: col.x + col.width / 2, y: hy.y + hy.height / 2 }, '01-dzien-miniony')
      expect(planOf(dataDir, wed).some((b) => b.task === 'k1')).toBe(false)
      console.log('UX19.2 toasts after past drop:', JSON.stringify(await page.getByTestId('toast').allInnerTexts()))
      // The header of a day of next week: nothing saved.
      await page.getByTestId('week-next').click()
      await page.getByTestId('week-next').click()
      const m2 = (await page.getByTestId('week-title').getAttribute('data-week'))!
      const wed2 = addDays(m2, 2)
      await expect(page.getByTestId(`week-col-${wed2}`)).toBeVisible({ timeout: 30_000 })
      const head = (await page.getByTestId(`week-day-${wed2}`).boundingBox())!
      await drag({ x: head.x + head.width / 2, y: head.y + head.height / 2 }, '02-naglowek')
      expect(planOf(dataDir, wed2).some((b) => b.task === 'k1')).toBe(false)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('UX19.3 „Zastosuj szablon ▸”: bez zarchiwizowanych; menu nagłówka dnia w „Tygodniu”; dziś pyta o godziny; po zapisie zaznaczenie znika', async () => {
  const at = runDayAt(15 * 60)
  const dataDir = tmp('ux193')
  const { today } = seedAwake(dataDir, [], { at })
  const mk = (id: string, name: string, archived: boolean): Template => ({
    id,
    name,
    dayType: 'zwykly',
    weekdays: [7],
    archived,
    versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: 'x1', categoryId: 'inne', startMin: 22 * 60 + 30, durationMin: 60, name: 'Pierwszy', origin: 'template' })] }]
  })
  write(dataDir, paths.record('template', 'trening'), templateJson(mk('trening', 'Trening', false)))
  write(dataDir, paths.record('template', 'stary'), templateJson(mk('stary', 'Stary archiwalny', true)))
  const d1 = addDays(today, 3)
  const d2 = addDays(today, 4)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-calendar').click()
      await page.getByTestId(`day-${d1}`).click({ modifiers: ['Control'], position: DAY_NUMBER })
      await page.getByTestId(`day-${d2}`).click({ modifiers: ['Control'], position: DAY_NUMBER })
      await page.getByTestId(`day-${d2}`).click({ button: 'right' })
      await page.getByTestId('calendar-menu-apply').click()
      const items = await page.locator('[data-testid^="calendar-menu-apply-"]').allInnerTexts()
      console.log('UX19.3 submenu:', JSON.stringify(items))
      await expect(page.getByTestId('calendar-menu-apply-trening')).toBeVisible()
      await expect(page.getByTestId('calendar-menu-apply-stary')).toHaveCount(0)
      await shot(page, 'UX19.3-01-kalendarz-podmenu')
      await page.getByTestId('calendar-menu-apply-trening').click()
      await expect.poll(() => planOf(dataDir, d1).length, { timeout: 15_000 }).toBeGreaterThan(0)
      await expect.poll(() => page.locator('[data-testid^="day-"][aria-pressed="true"]').count()).toBe(0)
      // Today: the window of hours first – nothing saved before „Zastosuj”.
      const todayBefore = planOf(dataDir, today).length
      await page.getByTestId(`day-${today}`).click({ button: 'right' })
      await page.getByTestId('calendar-menu-apply').click()
      await page.getByTestId('calendar-menu-apply-trening').click()
      await expect(page.getByTestId('template-apply-confirm')).toBeVisible({ timeout: 10_000 })
      await page.waitForTimeout(800)
      expect(planOf(dataDir, today).length).toBe(todayBefore)
      await shot(page, 'UX19.3-02-dzis-pyta')
      await page.keyboard.press('Escape')
      // „Tydzień”: the right click on a day's header.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week-title')).toBeVisible({ timeout: 30_000 })
      const wk = (await page.getByTestId('week-title').getAttribute('data-week'))!
      const d5 = addDays(today, 5) <= addDays(wk, 6) ? addDays(today, 5) : addDays(today, 1)
      await expect(page.getByTestId(`week-col-${d5}`)).toBeVisible({ timeout: 30_000 })
      console.log('UX19.3 week', wk, 'day', d5)
      await page.getByTestId(`week-day-${d5}`).click({ button: 'right' })
      await expect(page.getByTestId('week-day-menu')).toBeVisible()
      await page.getByTestId('week-day-menu-apply').click()
      const wItems = await page.locator('[data-testid^="week-day-menu-apply-"]').allInnerTexts()
      console.log('UX19.3 week submenu:', JSON.stringify(wItems))
      await expect(page.getByTestId('week-day-menu-apply-stary')).toHaveCount(0)
      await shot(page, 'UX19.3-03-tydzien-menu')
      await page.getByTestId('week-day-menu-apply-trening').click()
      await expect.poll(() => planOf(dataDir, d5).length, { timeout: 15_000 }).toBeGreaterThan(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
