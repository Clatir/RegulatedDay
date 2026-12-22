// Machine acceptance RD-pc21 – 1.42.0-Z.1 … Z.3 (D694, D698): „Zaplanuj…” with the mini-„Dziś”, „Równolegle z „…””, a group beside a block.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { plDate } from '../../../../src/shared/format'
import { paths } from '../../../../src/shared/data/paths'
import { newTask } from '../../../../src/shared/model/requests'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, logged, seedLog, shot, startEv, tmp, write } from './helpers'

type Json = Record<string, unknown>
const putRecord = (dir: string, raw: Json): void => {
  mkdirSync(join(dir, 'requests'), { recursive: true })
  writeFileSync(join(dir, 'requests', `${raw.id as string}.json`), JSON.stringify(raw))
}
const NO = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const own = (id: string, startMin: number, durationMin: number, name: string, fixed = false) => ({ id, categoryId: 'inne', startMin, durationMin, fixed, origin: 'user', name })

async function beside(page: Page, row: ReturnType<Page['locator']>, id: string, choice: 'beside' | 'here') {
  const b = row.locator(`[data-testid="plan-axis-block"][data-id="${id}"]`)
  await b.scrollIntoViewIfNeeded()
  const menu = page.getByTestId('plan-axis-menu')
  await expect(async () => {
    await b.click()
    await expect(menu).toBeVisible({ timeout: 1000 })
    await page.getByTestId(`plan-axis-menu-${choice}`).click({ timeout: 1000 })
    await expect(menu).toHaveCount(0, { timeout: 1000 })
  }).toPass({ timeout: 20_000 })
}

test('1.42.0-Z.1 „Zaplanuj…” dziś: pionowa mini-oś z nazwami, godzinami, lukami i „teraz”; klik w lukę (tuż za krótkim blokiem) – godzina; nic przed „Postaw na osi”', async () => {
  const at = runDayAt()
  const dataDir = tmp('z1')
  const { today } = seedAwake(
    dataDir,
    [own('run', hm(14, 30), 60, 'Pisanie'), own('sh', hm(15, 45), 10, 'Krótki'), own('lo', hm(16, 30), 60, 'Spotkanie'), own('lo2', hm(17, 30), 30, 'Po spotkaniu')],
    { at }
  )
  seedLog(dataDir, today, [startEv('run', placeLogical(today, hm(14, 30)), { durationMin: 60 })])
  putRecord(dataDir, newTask('t1', at - 60_000, today, { title: 'Raport', list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const row = page.getByTestId('cases-today-list').getByTestId('case-row')
      await expect(row).toHaveCount(1)
      await row.getByTestId('case-plan-open').click()
      const axis = row.getByTestId('plan-axis')
      await expect(axis).toHaveAttribute('data-date', today, { timeout: 15_000 })
      // Vertical: taller than wide; blocks with names and hours; gaps; the line „teraz”.
      const box = (await row.getByTestId('plan-axis-scroll').boundingBox())!
      test.info().annotations.push({ type: 'axis', description: `${Math.round(box.width)}×${Math.round(box.height)}` })
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="sh"]')).toContainText('Krótki')
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="run"]')).toContainText('Pisanie')
      await expect(row.getByTestId('plan-axis-now')).toHaveCount(1)
      expect(await row.getByTestId('plan-axis-gap').count()).toBeGreaterThan(0)
      await shot(page, '1.42.0-Z.1-1-mini-dzis')
      // It scrolls.
      const scroll = row.getByTestId('plan-axis-scroll')
      const scrollable = await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)
      expect(scrollable).toBe(true)
      const before = await scroll.evaluate((el) => el.scrollTop)
      await scroll.evaluate((el) => el.scrollBy(0, 120))
      expect(await scroll.evaluate((el) => el.scrollTop)).not.toBe(before)
      // The gap right after the short block (15:55): a click at its top edge enters the hour, no menu.
      const gap = row.locator(`[data-testid="plan-axis-gap"][data-start="${hm(15, 55)}"]`)
      await gap.scrollIntoViewIfNeeded()
      await gap.click({ position: { x: 20, y: 1 } })
      await expect(page.getByTestId('plan-axis-menu')).toHaveCount(0)
      await expect(row.getByTestId('case-plan-start')).toHaveValue('15:55')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-start', String(hm(15, 55)))
      // 16:15 – Spotkanie and Po spotkaniu drawn pushed (their old places dashed); nothing saved yet.
      await row.getByTestId('case-plan-start').fill('16:15')
      await row.getByTestId('case-plan-start').press('Enter')
      await expect(row.locator('[data-testid="plan-axis-block"][data-id="lo"]')).toHaveAttribute('data-start', String(hm(16, 45)))
      await expect(row.getByTestId('plan-axis-was').first()).toBeVisible()
      const text = (await row.getByTestId('plan-axis-text').textContent()) ?? ''
      test.info().annotations.push({ type: 'text', description: text })
      await shot(page, '1.42.0-Z.1-2-cien-i-przesuniete')
      expect(blocksOf(dataDir, today).some((b) => b.task === 't1')).toBe(false)
      expect(blocksOf(dataDir, today).find((b) => b.id === 'lo')!.startMin).toBe(hm(16, 30))
      await row.getByTestId('case-plan-save').click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.task === 't1')?.startMin, { timeout: 15_000 }).toBe(hm(16, 15))
      expect(blocksOf(dataDir, today).find((b) => b.id === 'lo')!.startMin).toBe(hm(16, 45))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.42.0-Z.2 klik w blok: „Równolegle” – w grupie bloku; przy biegnącym – od teraz bez startu; przy minionym – nieaktywne; „Godzina tutaj” na zaczętym – nie z przeszłości', async () => {
  const at = runDayAt()
  const dataDir = tmp('z2')
  const { today } = seedAwake(dataDir, [own('mp', hm(12), 60, 'Miniony stały', true), own('run', hm(14, 30), 60, 'Pisanie'), own('fut', hm(16, 30), 60, 'Spotkanie'), own('aft', hm(17, 30), 30, 'Po spotkaniu')], { at })
  seedLog(dataDir, today, [startEv('run', placeLogical(today, hm(14, 30)), { durationMin: 60 })])
  for (const [i, id] of ['t1', 't2', 't3'].entries()) putRecord(dataDir, newTask(id, at - (i + 1) * 60_000, today, { title: `Sprawa ${i + 1}`, list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const rowOf = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      // 1) beside a block ahead: the sprawa in its group, from its start, its own length; the block stays, nothing pushed.
      let row = rowOf('t1')
      await row.getByTestId('case-plan-open').click()
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', today, { timeout: 15_000 })
      await beside(page, row, 'fut', 'beside')
      await expect(row.getByTestId('plan-axis-shadow')).toHaveAttribute('data-beside', 'true')
      await expect(row.getByTestId('case-plan-start')).toHaveValue('16:30')
      await shot(page, '1.42.0-Z.2-1-rownolegle-cien')
      expect(blocksOf(dataDir, today).some((b) => b.task)).toBe(false)
      await row.getByTestId('case-plan-save').click()
      await expect(page.getByRole('status').filter({ hasText: 'Zaplanowano „Sprawa 1” równolegle z „' })).toHaveCount(1)
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.task === 't1')?.alongside ?? null, { timeout: 15_000 }).toBe('fut')
      const t1 = blocksOf(dataDir, today).find((b) => b.task === 't1')!
      expect([t1.startMin, t1.durationMin]).toEqual([hm(16, 30), 30])
      expect(blocksOf(dataDir, today).find((b) => b.id === 'fut')!.startMin).toBe(hm(16, 30))
      expect(blocksOf(dataDir, today).find((b) => b.id === 'aft')!.startMin).toBe(hm(17, 30))
      // 2) beside the running one: from now, waiting for „Zacznij” (no start written).
      row = rowOf('t2')
      await row.getByTestId('case-plan-open').click()
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', today, { timeout: 15_000 })
      await beside(page, row, 'run', 'beside')
      const startText = await row.getByTestId('case-plan-start').inputValue()
      test.info().annotations.push({ type: 'run-beside-start', description: startText })
      expect(startText >= '15:00').toBe(true)
      await shot(page, '1.42.0-Z.2-2-obok-biegnacego')
      await row.getByTestId('case-plan-save').click()
      await expect.poll(() => blocksOf(dataDir, today).find((b) => b.task === 't2')?.alongside ?? null, { timeout: 15_000 }).toBe('run')
      const t2 = blocksOf(dataDir, today).find((b) => b.task === 't2')!
      expect(t2.startMin!).toBeGreaterThanOrEqual(hm(15))
      await page.waitForTimeout(1500)
      expect(logged(dataDir, today).filter((e) => e.k === 'block.start' && e.block === t2.id)).toEqual([])
      // 3) the past block: „Równolegle” off; „Godzina tutaj” on the begun one – not an hour in the past.
      row = rowOf('t3')
      await row.getByTestId('case-plan-open').click()
      await expect(row.getByTestId('plan-axis')).toHaveAttribute('data-date', today, { timeout: 15_000 })
      const mp = row.locator('[data-testid="plan-axis-block"][data-id="mp"]')
      await row.getByTestId('plan-axis-scroll').evaluate((el) => el.scrollBy(0, -2000))
      await mp.scrollIntoViewIfNeeded()
      const menu = page.getByTestId('plan-axis-menu')
      await expect(async () => {
        await mp.click()
        await expect(menu).toBeVisible({ timeout: 1000 })
      }).toPass({ timeout: 20_000 })
      const off = page.getByTestId('plan-axis-menu-beside')
      const disabled = (await off.getAttribute('aria-disabled')) ?? (await off.isDisabled() ? 'disabled' : null)
      test.info().annotations.push({ type: 'past-beside', description: `${disabled} · ${(await off.getAttribute('aria-description')) ?? ''}` })
      expect(disabled).toBeTruthy()
      await shot(page, '1.42.0-Z.2-3-miniony-nieaktywne')
      await page.keyboard.press('Escape')
      await beside(page, row, 'run', 'here')
      const here = await row.getByTestId('case-plan-start').inputValue()
      test.info().annotations.push({ type: 'here-on-running', description: here })
      expect(here >= '15:00').toBe(true)
      await shot(page, '1.42.0-Z.2-4-godzina-tutaj-zaczety')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.42.0-Z.3 grupa 3 spraw „Równolegle” przy limicie 2: jedna obok, reszta zaraz po grupie, nota, jedno „Cofnij”', async () => {
  const dataDir = tmp('z3')
  const { today } = seedAwake(dataDir, [])
  const rdFile = join(dataDir, 'rd.json')
  const rd = JSON.parse(readFileSync(rdFile, 'utf8')) as Json & { general?: Json }
  rd.general = { ...(rd.general ?? {}), parallelMax: 2 }
  writeFileSync(rdFile, JSON.stringify(rd, null, 2))
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), { schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 6 * 60, sessions: NO, blocks: [own('x', 360, 180, 'Rano'), own('y', 570, 60, 'Spotkanie'), own('z', 720, 60, 'Popołudnie')] })
  for (const [i, id] of ['g1', 'g2', 'g3'].entries()) putRecord(dataDir, newTask(id, Date.now() - (i + 1) * 1000, today, { title: `Grupa ${i + 1}`, list: 'today', estimateMin: 30 })!)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      const rowOf = (id: string) => page.locator(`[data-testid="case-row"][data-case="${id}"]`)
      await expect(rowOf('g1')).toBeVisible({ timeout: 15_000 })
      await rowOf('g1').click({ position: { x: 4, y: 4 } })
      await rowOf('g2').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await rowOf('g3').click({ position: { x: 4, y: 4 }, modifiers: ['Control'] })
      await rowOf('g3').click({ button: 'right', position: { x: 4, y: 4 } })
      await expect(page.getByTestId('context-menu')).toContainText('Zmień 3 sprawy')
      await page.getByTestId('cases-menu-plan').click()
      const dlg = page.getByTestId('plan-group')
      await expect(dlg).toBeVisible({ timeout: 15_000 })
      await dlg.getByTestId('plan-group-date').fill(plDate(tomorrow))
      await dlg.getByTestId('plan-group-date').press('Enter')
      await expect(dlg.getByTestId('plan-axis')).toHaveAttribute('data-date', tomorrow, { timeout: 15_000 })
      await beside(page, dlg as unknown as ReturnType<Page['locator']>, 'y', 'beside')
      await page.waitForTimeout(800)
      await shot(page, '1.42.0-Z.3-1-okienko-grupy-nota')
      test.info().annotations.push({ type: 'dialog', description: (await dlg.textContent()) ?? '' })
      await expect(dlg).toContainText('Najwyżej 2 bloki naraz – zmienisz w Ustawieniach', { timeout: 15_000 })
      expect(blocksOf(dataDir, tomorrow).some((b) => b.task)).toBe(false)
      await dlg.getByTestId('plan-group-save').click()
      const saved = () =>
        blocksOf(dataDir, tomorrow)
          .filter((b) => b.task)
          .map((b) => [b.task, b.startMin, b.alongside ?? null])
          .sort((a, b) => Number(a[1]) - Number(b[1]))
      await expect.poll(() => saved().length, { timeout: 15_000 }).toBe(3)
      const s = saved()
      test.info().annotations.push({ type: 'saved', description: JSON.stringify(s) })
      expect(s.filter((x) => x[2] === 'y').length).toBe(1)
      expect(s.filter((x) => x[2] === 'y')[0]![1]).toBe(570)
      expect(s.filter((x) => x[2] !== 'y').map((x) => x[1])).toEqual([630, 660])
      const line = page.getByTestId('group-line-cases')
      await expect(line).toContainText('Najwyżej 2 bloki naraz')
      test.info().annotations.push({ type: 'line', description: (await line.textContent()) ?? '' })
      await shot(page, '1.42.0-Z.3-2-linia-po-zapisie')
      await page.getByTestId('group-line-cases-undo').click()
      await expect.poll(() => saved().length, { timeout: 15_000 }).toBe(0)
      expect(blocksOf(dataDir, tomorrow).map((b) => [b.id, b.startMin])).toEqual([['x', 360], ['y', 570], ['z', 720]])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
