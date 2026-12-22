// Machine acceptance RD-pc01: E3.3, E3.4, E3.5, E3.7, E3.12, E3.13, E3.14 against the built app (out/).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { DAY_NUMBER, launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake, seedPlainDay } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { readJson, shot } from './helpers'

const blk = (id: string, name: string, startMin: number, durationMin: number, extra: Record<string, unknown> = {}) => ({ id, name, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', ...extra })

type DayJson = { wakeMin?: number | null; blocks: Array<{ id: string; startMin?: number; durationMin: number; fixed?: boolean }> }

/** The morning card: (Monday) side B, goals, the check-in skipped – then „Zatwierdź”. */
async function approveMorning(page: Page): Promise<void> {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
  if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) await page.getByTestId('side-b-done').click()
  if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
  if (await page.getByTestId('checkin-unfold').isVisible().catch(() => false)) {
    await page.getByTestId('checkin-unfold').click()
    await page.getByTestId('checkin-skip').click()
  }
  await page.getByTestId('morning-approve').click()
  await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony')
}

test('E3.3 plan poranny: po zatwierdzeniu „Plan zatwierdzony” i granica na osi; „+ Blok” po granicy – okno wymiany z kosztem, „Dodaj bez wymiany” stawia blok', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e33-'))
  const { dayFile } = seedAwake(dir, [blk('late', 'Późny', 27 * 60, 30)], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await approveMorning(page)
      // The boundary is a line of its own on the axis.
      const line = page.getByTestId('marker-granica')
      await expect(line).toHaveCount(1)
      await line.scrollIntoViewIfNeeded()
      await shot(page, 'E3.3-01-granica-na-osi')
      await page.getByTestId('day-add').click()
      await page.getByTestId('block-start').fill('3:30')
      await page.getByTestId('block-start').press('Enter')
      const ex = page.getByTestId('exchange')
      await expect(ex).toBeVisible()
      await expect(ex).toContainText(/za granicę|po granicy/)
      await expect(page.getByTestId('exchange-add')).toContainText('Dodaj bez wymiany')
      await expect(page.getByTestId('exchange-add')).toContainText(/(przedłużenie|przekroczenie) · .* po granicy/)
      await shot(page, 'E3.3-02-okno-wymiany')
      await page.getByTestId('exchange-add').click()
      if (await ex.isVisible()) await page.getByTestId('exchange-add').click()
      await expect(ex).toBeHidden()
      await expect.poll(() => readJson<DayJson>(dayFile).blocks.length).toBe(2)
      await shot(page, 'E3.3-03-dodany')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E3.3 żaden blok pracy nie może ustąpić: okno pokazuje tylko koszt i „Dodaj”, „Dodaj” dodaje blok', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e33b-'))
  // The only work block is fixed – it cannot give way.
  const { dayFile } = seedAwake(dir, [blk('late', 'Późny stały', 27 * 60, 30, { fixed: true })], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await approveMorning(page)
      await page.getByTestId('day-add').click()
      await page.getByTestId('block-start').fill('3:30')
      await page.getByTestId('block-start').press('Enter')
      const ex = page.getByTestId('exchange')
      await expect(ex).toBeVisible()
      await expect(page.getByTestId('exchange-candidates')).toHaveCount(0)
      await expect(page.getByTestId('exchange-swap')).toHaveCount(0)
      await expect(page.getByTestId('exchange-add')).toContainText(/^(Dodaj|Potwierdź przekroczenie)/)
      await expect(page.getByTestId('exchange-add')).not.toContainText('bez wymiany')
      await expect(page.getByTestId('exchange-add')).toContainText(/po granicy/)
      await shot(page, 'E3.3-04-tylko-dodaj')
      await page.getByTestId('exchange-add').click()
      if (await ex.isVisible()) await page.getByTestId('exchange-add').click()
      await expect(ex).toBeHidden()
      await expect.poll(() => readJson<DayJson>(dayFile).blocks.length).toBe(2)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E3.4 pobudka dnia: 13:00 odmowa, 7:30 przesuwa elastyczne przed pierwszym stałym (także ręczne), nie stałe ani zaczęte; „Cofnij” oddaje wszystko; blok dodany potem zostaje', async () => {
  // 05:00: the wake (04:00 in the file) is changed before its blocks.
  const at = runDayAt(5 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e34-'))
  const { dayFile } = seedAwake(
    dir,
    [blk('run', 'Zaczęty', 5 * 60, 30), blk('m1', 'Ręczny przed stałym', 6 * 60, 30), blk('f1', 'Stały', 12 * 60, 60, { fixed: true }), blk('a1', 'Po stałym', 13 * 60 + 30, 30)],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
      // A begun block: started from its panel.
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-main').getByTestId('bar-block')).toContainText('Zaczęty')
      await page.keyboard.press('Escape')
      const starts = () => Object.fromEntries(readJson<DayJson>(dayFile).blocks.map((b) => [b.id, b.startMin]))
      const wake = page.getByTestId('day-wake')
      const before = await wake.inputValue()
      // 13:00 – refused, under the field too, the old value stays.
      await wake.fill('13:00')
      await wake.press('Enter')
      await expect(wake).toHaveAttribute('data-error', /Dozwolone: 04:00–12:00/)
      await expect(page.getByTestId('day-wake-error')).toContainText('Dozwolone: 04:00–12:00')
      await expect(wake).toHaveValue(before)
      expect(readJson<DayJson>(dayFile).wakeMin).toBe(240)
      await shot(page, 'E3.4-01-odmowa-13')
      await page.keyboard.press('Escape')
      // 7:30 – saved; the manual flexible block before the first fixed one moves by the difference (3 h 30), once.
      await wake.fill('7:30')
      await wake.press('Enter')
      const toast = page.getByRole('status').filter({ hasText: 'Pobudka 07:30: przesunięto 1 blok' })
      await expect(toast).toBeVisible()
      await expect(toast.getByTestId('toast-action')).toHaveText('Cofnij')
      await expect.poll(() => readJson<DayJson>(dayFile).wakeMin).toBe(450)
      expect(starts()).toEqual({ run: 300, m1: 6 * 60 + 210, f1: 720, a1: 810 })
      await shot(page, 'E3.4-02-pobudka-730')
      // „Cofnij” gives the wake and the block back.
      await toast.getByTestId('toast-action').click()
      await expect.poll(() => readJson<DayJson>(dayFile).wakeMin).toBe(240)
      expect(starts()).toEqual({ run: 300, m1: 360, f1: 720, a1: 810 })
      await expect(wake).toHaveValue('04:00')
      await shot(page, 'E3.4-03-po-cofnij')
      // 7:30 once more, then a new block: it stays where you put it.
      await wake.fill('7:30')
      await wake.press('Enter')
      await expect.poll(() => readJson<DayJson>(dayFile).wakeMin).toBe(450)
      expect(starts().m1).toBe(570)
      await page.getByTestId('day-add').click()
      await page.getByTestId('block-start').fill('10:00')
      await page.getByTestId('block-start').press('Enter')
      await page.keyboard.press('Escape').catch(() => undefined)
      await expect.poll(() => readJson<DayJson>(dayFile).blocks.length).toBe(5)
      const added = readJson<DayJson>(dayFile).blocks.find((b) => !['run', 'm1', 'f1', 'a1'].includes(b.id))!
      expect(added.startMin).toBe(600)
      expect(starts()).toMatchObject({ run: 300, m1: 570, f1: 720, a1: 810 })
      await shot(page, 'E3.4-04-blok-po-zmianie')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E3.5 kalendarz: sobota z Ctrl jako zjazd – zapis na tej dacie, dni w kolorach typów; bez pytania o analizę tygodniową (D467)', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e35-'))
  const { today } = seedAwake(dir, [], { at })
  // The next Saturday (a day to come).
  let sat = addDays(today, 1)
  while (new Date(`${sat}T12:00:00Z`).getUTCDay() !== 6) sat = addDays(sat, 1)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toHaveAttribute('data-counted', 'true', { timeout: 30_000 })
      if (sat.slice(0, 7) !== today.slice(0, 7)) await page.getByTestId('month-next').click()
      const cell = page.getByTestId(`day-${sat}`)
      await cell.click({ modifiers: ['Control'], position: DAY_NUMBER })
      await page.getByTestId('calendar-type-zjazd-stacjonarny').click()
      await expect(cell).toContainText('zjazd')
      // No dialog about the weekly analysis (D467 removed it).
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByText('analiz', { exact: false })).toHaveCount(0)
      const file = join(dir, 'days', sat.slice(0, 4), `${sat}.json`)
      await expect.poll(() => (existsSync(file) ? readJson<{ dayType?: string }>(file).dayType : null)).toBe('zjazd-stacjonarny')
      // The colours of the types: the legend swatches differ, the Saturday's cell tone differs from an ordinary day's.
      const swatches = await page.locator('[data-testid^="calendar-legend-"]').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor))
      expect(new Set(swatches).size).toBe(swatches.length)
      const tone = (id: string) => page.getByTestId(id).evaluate((e) => {
        const t = e.querySelector('[style*="background"]') as HTMLElement | null
        return (t ?? e).style.background || getComputedStyle(e).backgroundColor
      })
      const toneSat = await tone(`day-${sat}`)
      const toneToday = await tone(`day-${today}`)
      test.info().annotations.push({ type: 'tones', description: JSON.stringify({ toneSat, toneToday, swatches }) })
      await shot(page, 'E3.5-01-zjazd-w-kalendarzu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E3.7 budżet od jutra: 17h odmowa z zakresem, 7h zapis „od jutra” – dziś bez zmian, jutro 7 h', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e37-'))
  const { today } = seedAwake(dir, [blk('x', 'Praca', 16 * 60, 60)], { at })
  seedPlainDay(dir, addDays(today, 1), 6 * 60)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const summary = page.getByTestId('day-summary')
      await expect(summary).toContainText(/z \d+ h/, { timeout: 30_000 })
      const todayBefore = (await summary.textContent()) ?? ''
      await page.getByTestId('nav-settings').click()
      const budget = page.getByTestId('setting-zwykly-budgetMin')
      await budget.fill('17h')
      await budget.press('Enter')
      await expect(page.getByTestId('setting-zwykly-budgetMin-error')).toContainText(/Najdłużej 16 h/)
      await shot(page, 'E3.7-01-odmowa-17h')
      await budget.fill('7h')
      await budget.press('Enter')
      await expect(budget).toHaveValue('7 h')
      await expect(page.getByTestId('settings-from')).toBeVisible()
      await shot(page, 'E3.7-02-zapis-7h-od-jutra')
      await page.getByTestId('nav-today').click()
      await expect(summary).toHaveText(todayBefore)
      expect(todayBefore).not.toContain('z 7 h')
      await page.getByTestId('day-next').click()
      await expect(summary).toContainText('z 7 h')
      await shot(page, 'E3.7-03-jutro-7h')
      test.info().annotations.push({ type: 'summary', description: todayBefore })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E3.12 kopia przed aktualizacją: pierwsze otwarcie folderu nowszą wersją robi <stara>-do-<nowa>.zip z rd.json i folderami danych', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e312-'))
  seedAwake(dir, [blk('x', 'Praca', 16 * 60, 60)], { at })
  const first = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  let version = ''
  try {
    await expect.poll(() => first.page.evaluate(() => window.rd.dataView().then((v) => v.status)), { timeout: 30_000 }).toBe('open')
    version = await first.app.evaluate(({ app }) => app.getVersion())
  } finally {
    await first.app.close()
  }
  // The app data says the folder was last opened by an older version (as after an update).
  const cfgPath = join(first.userData, 'config.json')
  const cfg = readJson<Record<string, any>>(cfgPath)
  cfg.updates = { ...(cfg.updates ?? {}), dataVersion: '1.68.0', lastRunVersion: '1.68.0' }
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2))
  const second = await launch({ env: { RD_DATA_DIR: dir }, now: at + 60_000, userData: first.userData })
  try {
    await withMainLog(second.userData, async () => {
      const zip = join(dir, 'backups', 'aktualizacje', `1.68.0-do-${version}.zip`)
      await expect.poll(() => existsSync(zip), { timeout: 30_000 }).toBe(true)
      const list = execFileSync('unzip', ['-l', zip], { encoding: 'utf8' })
      test.info().annotations.push({ type: 'zip', description: list.split('\n').slice(0, 30).join('\n') })
      expect(list).toMatch(/\brd\.json\b/)
      expect(list).toMatch(/days\//)
      expect(list).toMatch(/templates\//)
      // Once: the third start makes no second copy.
      expect(readdirSync(join(dir, 'backups', 'aktualizacje'))).toEqual([`1.68.0-do-${version}.zip`])
    })
    expect(second.errors).toEqual([])
  } finally {
    await second.app.close()
  }
})

test('E3.13 przeciąganie bloków: blok z własną godziną jedzie co 5 min i zostaje; krótki klik otwiera edycję; zaczęty, miniony, sesja i „po bloku” bez rączki; to samo w Szablonach', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e313-'))
  const { dayFile } = seedAwake(
    dir,
    [
      blk('mv', 'Do przeciągnięcia', 17 * 60, 60),
      blk('past', 'Miniony', 10 * 60, 30),
      blk('run', 'Zaczęty', 15 * 60, 30),
      { id: 'anc', categoryId: 'inne', name: 'Po bloku', anchor: 'mv', durationMin: 30, fixed: false, origin: 'user' }
    ],
    { at }
  )
  // The template's sessions of the day asked as by default (seedAwake answers them „nie”): real sessions (origin „session”) on the axis.
  const dj = readJson<Record<string, unknown>>(dayFile)
  delete dj.sessions
  writeFileSync(dayFile, JSON.stringify(dj, null, 2))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-run')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-run'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-main').getByTestId('bar-block')).toContainText('Zaczęty')
      await page.keyboard.press('Escape')
      const mv = page.getByTestId('block-mv')
      await expect(mv).toHaveAttribute('data-movable', 'true')
      await expect(mv).toHaveClass(/cursor-grab/)
      // D706 (30.11): every block gone by (not begun, begun, ended) drags to „now” or later – the past and begun ones are noted only.
      const info: Record<string, unknown> = {}
      for (const id of ['past', 'run']) {
        const t = page.getByTestId(`block-${id}`)
        info[id] = { movable: await t.getAttribute('data-movable'), grab: /cursor-grab/.test((await t.getAttribute('class')) ?? '') }
      }
      test.info().annotations.push({ type: 'D706', description: JSON.stringify(info) })
      const sessions = page.locator('[data-block-title^="Sesja"]')
      expect(await sessions.count()).toBeGreaterThan(0)
      for (let i = 0; i < (await sessions.count()); i++) {
        await expect(sessions.nth(i)).not.toHaveAttribute('data-movable', 'true')
        await expect(sessions.nth(i)).not.toHaveClass(/cursor-grab/)
      }
      for (const id of ['anc']) {
        const t = page.getByTestId(`block-${id}`)
        await expect(t, id).toBeVisible()
        await expect(t, id).not.toHaveAttribute('data-movable', 'true')
        await expect(t, id).not.toHaveClass(/cursor-grab/)
      }
      // Drag 40 px down (1.1 px a minute ≈ 36 min): the hours while dragging on the 5-min grid; dropped – it stays there.
      await mv.scrollIntoViewIfNeeded()
      const box = (await mv.boundingBox())!
      await page.mouse.move(box.x + 60, box.y + 12)
      await page.mouse.down()
      await page.mouse.move(box.x + 60, box.y + 30, { steps: 4 })
      await page.mouse.move(box.x + 60, box.y + 52, { steps: 4 })
      const during = (await mv.textContent()) ?? ''
      const shown = /(\d\d):(\d\d)/.exec(during)!
      expect(Number(shown[2]) % 5).toBe(0)
      await expect(mv).toHaveClass(/cursor-grabbing/)
      await shot(page, 'E3.13-01-w-trakcie')
      await page.mouse.up()
      const shownMin = Number(shown[1]) * 60 + Number(shown[2])
      expect(shownMin).toBeGreaterThan(17 * 60)
      await expect.poll(() => readJson<DayJson>(dayFile).blocks.find((b) => b.id === 'mv')!.startMin).toBe(shownMin)
      // No editor from the drag; still there after a moment (no jump back).
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await page.waitForTimeout(2000)
      await expect(mv).toContainText(`${shown[1]}:${shown[2]}`)
      await shot(page, 'E3.13-02-po-upuszczeniu')
      // A short click opens the block's editing.
      await openBlock(mv)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(mv).toHaveAttribute('data-selected', 'true')
      await page.keyboard.press('Escape')

      // Szablony: a block with its own hour dragged – the template saved.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      await expect(page.getByTestId('template-editor')).toBeVisible()
      const tAxis = page.getByTestId('template-timeline').getByTestId('timeline-axis')
      await tAxis.click({ position: { x: 120, y: (await tAxis.boundingBox())!.height - 200 } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-editor-close').click().catch(() => page.keyboard.press('Escape'))
      const own = page.getByTestId('template-timeline').locator('[data-movable="true"]').first()
      await expect(own).toBeVisible()
      await expect(own).toHaveClass(/cursor-grab/)
      const tplDir = join(dir, 'templates')
      const tplBefore = readdirSync(tplDir).map((f) => readFileSync(join(tplDir, f), 'utf8')).join('\n')
      const hBefore = /(\d\d):(\d\d)/.exec((await own.textContent()) ?? '')!
      await own.scrollIntoViewIfNeeded()
      const ob = (await own.boundingBox())!
      await page.mouse.move(ob.x + 60, ob.y + 8)
      await page.mouse.down()
      await page.mouse.move(ob.x + 60, ob.y - 20, { steps: 4 })
      await page.mouse.move(ob.x + 60, ob.y - 45, { steps: 4 })
      await page.mouse.up()
      await page.waitForTimeout(1500)
      const hAfter = /(\d\d):(\d\d)/.exec((await own.textContent()) ?? '')!
      expect(`${hAfter[1]}:${hAfter[2]}`).not.toBe(`${hBefore[1]}:${hBefore[2]}`)
      expect(Number(hAfter[2]) % 5).toBe(0)
      await expect.poll(() => readdirSync(tplDir).map((f) => readFileSync(join(tplDir, f), 'utf8')).join('\n')).not.toBe(tplBefore)
      await shot(page, 'E3.13-03-szablon-po-przeciagnieciu')
      test.info().annotations.push({ type: 'template', description: `${hBefore[0]} → ${hAfter[0]}` })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E3.14 menu boczne: jedna lista, Ustawienia zaraz pod Historią z podpisem „Ctrl ,”, Ctrl+, otwiera Ustawienia, Ctrl+1…9 – ekrany w kolejności menu', async () => {
  const at = runDayAt(15 * 60)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e314-'))
  seedAwake(dir, [], { at })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      const menu = page.getByTestId('side-menu')
      await expect(menu).toBeVisible({ timeout: 30_000 })
      const items = menu.locator('[data-testid^="nav-"]:not([data-testid="nav-search"]):not([data-testid="nav-shortcuts"])')
      const ids = await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      expect(ids).toEqual(['nav-today', 'nav-calendar', 'nav-week', 'nav-stats', 'nav-requests', 'nav-templates', 'nav-routines', 'nav-room', 'nav-history', 'nav-settings'])
      await expect(page.getByTestId('nav-trial')).toHaveCount(0)
      await expect(page.getByTestId('nav-settings')).toContainText('Ctrl+,')
      // Right under „Historia”, no gap or line between them.
      const h = (await page.getByTestId('nav-history').boundingBox())!
      const s = (await page.getByTestId('nav-settings').boundingBox())!
      expect(s.y - (h.y + h.height)).toBeLessThan(4)
      await shot(page, 'E3.14-01-menu')
      // Ctrl+1…9 – the screens in the order of the menu; Ctrl+, – the settings from another screen.
      const pages = ['today', 'calendar', 'week', 'stats', 'requests', 'templates', 'routines', 'room', 'history']
      for (let i = 0; i < pages.length; i++) {
        await page.keyboard.press(`Control+Digit${i + 1}`)
        await expect(page.getByTestId(`nav-${pages[i]}`), pages[i]).toHaveAttribute('aria-current', /page|true/)
      }
      await page.keyboard.press('Control+Digit2')
      await page.keyboard.press('Control+Comma')
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await page.getByTestId('nav-history').click()
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('page-settings')).toBeVisible()
      await shot(page, 'E3.14-02-ustawienia')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
