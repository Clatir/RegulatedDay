/**
 * RD-pc12 – N17.2–N17.9: „Przesuń resztę dnia o…” in the built app (Dziś, Tydzień, Szablony).
 * The points were written for 1.38.0 (D584); 1.39.0 made the shift rigid (D672, D677) and 1.47.0 moves fixed blocks too (D736) – the
 * assertions follow the rules in force, each test says which.
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, hm, mondayOf, shot, startsOf, tmp, write } from './helpers'

const restDay = (date: string) => ({
  schema: 1,
  date,
  wakeMin: 12 * 60,
  blocks: [
    { id: 'a', categoryId: 'inne', startMin: hm(18), durationMin: 60, fixed: false, name: 'A' },
    { id: 'b', categoryId: 'inne', startMin: hm(19), durationMin: 75, fixed: false, name: 'B' },
    { id: 'f', categoryId: 'inne', startMin: hm(20, 30), durationMin: 60, fixed: true, name: 'F' },
    { id: 'c', categoryId: 'inne', startMin: hm(21, 30), durationMin: 30, fixed: false, name: 'C' },
    { id: 'd', categoryId: 'inne', startMin: hm(23), durationMin: 30, fixed: false, name: 'D' }
  ]
})

async function restPick(page: import('@playwright/test').Page, dir: 'later' | 'earlier', min: number, name?: string) {
  if (name) await shot(page, name)
  const why = await page.getByTestId('block-menu-rest').getAttribute('aria-description')
  if (why) throw new Error(`„Przesuń resztę dnia o…” wyłączona: ${why}`)
  await page.getByTestId('block-menu-rest').click()
  await page.getByTestId(`block-menu-rest-${dir}`).click()
  await page.getByTestId(`block-menu-rest-${dir}-${min}`).click()
}

test('N17.2 „Cofnij” Ctrl+Z po „Później o 30” z A (przykład N17.1) – wszystkie godziny jak przed zmianą', async () => {
  const dataDir = tmp('n17-2')
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), restDay(tomorrow))
  const before = blocksOf(dataDir, tomorrow)
  const startsBefore = startsOf(dataDir, tomorrow)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-a')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right' })
      await restPick(page, 'later', 30)
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toEqual({ a: hm(18, 30), b: hm(19, 30), f: hm(21), c: hm(22), d: hm(23, 30) })
      await expect(page.getByTestId('group-line-today')).toContainText('Przesunięto 5 bloków')
      await shot(page, 'N17.2-1-po-przesunieciu')
      // Ctrl+Z (not the line's button) – the focus on the page, no field.
      await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined)
      await page.keyboard.press('Control+z')
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toEqual(startsBefore)
      expect(blocksOf(dataDir, tomorrow)).toEqual(before)
      await expect(page.getByTestId('block-f')).toContainText('20:30')
      await expect(page.getByTestId('block-b')).toContainText('19:00')
      await shot(page, 'N17.2-2-po-ctrl-z')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.3 od trwającego bloku „Później o 15”: trwający zostaje, elastyczne po nim +15 (D736: stały też +15)', async () => {
  const at = runDayAt()
  const dataDir = tmp('n17-3')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'x', categoryId: 'inne', startMin: hm(15), durationMin: 45, fixed: false, origin: 'user', name: 'X' },
      { id: 'b', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'B' },
      { id: 'f', categoryId: 'inne', startMin: hm(16, 30), durationMin: 60, fixed: true, origin: 'user', name: 'F' },
      { id: 'c', categoryId: 'inne', startMin: hm(18), durationMin: 30, fixed: false, origin: 'user', name: 'C' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-x').click()
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      const tile = page.getByTestId('block-x')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      const xBefore = startsOf(dataDir, today).x
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right' })
      await restPick(page, 'later', 15, 'N17.3-0-menu')
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toMatchObject({ b: hm(16, 15), f: hm(16, 45), c: hm(18, 15) })
      expect(startsOf(dataDir, today).x).toBe(xBefore)
      // The running block still runs, from where it began.
      expect(await page.evaluate(async () => (await window.rd.widget()).block?.name ?? null)).toBe('X')
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Przesunięto 3 bloki')
      await expect(line).not.toContainText('pominięto')
      await shot(page, 'N17.3-1-trwajacy-plus-15')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.4 „Wcześniej o 60” dziś: nic przed teraz, zakotwiczony zaraz za nim, następny za zakotwiczonym', async () => {
  const at = runDayAt()
  const dataDir = tmp('n17-4')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: hm(15, 20), durationMin: 30, fixed: false, origin: 'user', name: 'A' },
      { id: 'b', categoryId: 'inne', startMin: hm(15, 50), durationMin: 30, fixed: false, origin: 'user', name: 'B' },
      { id: 'y', categoryId: 'inne', startMin: null, anchor: 'b', durationMin: 15, fixed: false, origin: 'user', name: 'Y' },
      { id: 'd', categoryId: 'inne', startMin: hm(16, 40), durationMin: 30, fixed: false, origin: 'user', name: 'D' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const tile = page.getByTestId('block-b')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await shot(page, 'N17.4-1-przed')
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right' })
      await restPick(page, 'earlier', 60)
      await expect.poll(() => startsOf(dataDir, today).b, { timeout: 15_000 }).not.toBe(hm(15, 50))
      const s = startsOf(dataDir, today) as Record<string, number | null>
      const nowMin = hm(15) // the app clock started at 15:00 seconds ago
      // Never before now (15:00 of the app's clock, a minute's slack for the run).
      expect(s.b!).toBeGreaterThanOrEqual(nowMin)
      expect(s.b!).toBeLessThanOrEqual(nowMin + 3)
      // The anchored Y right after B (its hour now written), D behind Y, A (before the rest) untouched.
      expect(s.y).toBe(s.b! + 30)
      expect(s.d!).toBeGreaterThanOrEqual(s.y! + 15)
      expect(s.d!).toBeGreaterThanOrEqual(nowMin)
      expect(s.a).toBe(hm(15, 20))
      await expect(page.getByTestId('group-line-today')).toContainText('Przesunięto')
      await shot(page, 'N17.4-2-wczesniej-60')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.5 „Tydzień”: Ctrl+klik bloków dwóch dni → „Później o 15” – każdy dzień od swojego, jedna linia, jedno „Cofnij” dla obu', async () => {
  const dataDir = tmp('n17-5')
  const { today } = seedAwake(dataDir, [])
  const tue = addDays(mondayOf(today), 8)
  const wed = addDays(tue, 1)
  const day = (date: string) => ({
    schema: 1,
    date,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    blocks: [
      { id: 'a', categoryId: 'inne', startMin: hm(18), durationMin: 30, fixed: false, name: 'A' },
      { id: 'b', categoryId: 'inne', startMin: hm(19), durationMin: 30, fixed: false, name: 'B' },
      { id: 'c', categoryId: 'inne', startMin: hm(20), durationMin: 30, fixed: false, name: 'C' }
    ]
  })
  write(dataDir, paths.day(tue), day(tue))
  write(dataDir, paths.day(wed), day(wed))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      await page.getByTestId('week-next').click()
      const tueB = page.getByTestId(`week-block-${tue}-b`)
      const wedA = page.getByTestId(`week-block-${wed}-a`)
      await expect(tueB).toBeVisible({ timeout: 30_000 })
      await tueB.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tueB.click({ modifiers: ['Control'] })
      await wedA.click({ modifiers: ['Control'] })
      await wedA.click({ button: 'right' })
      await expect(page.getByTestId('block-menu')).toHaveAttribute('aria-label', 'Zmień 2 bloki')
      await restPick(page, 'later', 15)
      // Tuesday from B (A stays), Wednesday from A.
      await expect.poll(() => [startsOf(dataDir, tue), startsOf(dataDir, wed)], { timeout: 15_000 }).toEqual([
        { a: hm(18), b: hm(19, 15), c: hm(20, 15) },
        { a: hm(18, 15), b: hm(19, 15), c: hm(20, 15) }
      ])
      await expect(page.locator('[data-testid="group-line-week"]')).toHaveCount(1)
      await expect(page.getByTestId('group-line-week')).toContainText('Przesunięto 5 bloków')
      await shot(page, 'N17.5-1-dwa-dni')
      await page.getByTestId('group-line-week-undo').click()
      await expect.poll(() => [startsOf(dataDir, tue), startsOf(dataDir, wed)], { timeout: 15_000 }).toEqual([
        { a: hm(18), b: hm(19), c: hm(20) },
        { a: hm(18), b: hm(19), c: hm(20) }
      ])
      await expect(page.getByTestId('group-line-week')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.6 ostatni stały blok dnia (Dziś, Tydzień) i „Szablony” – D736: pozycja czynna przy stałym; w „Szablonach” jej nie ma', async () => {
  const dataDir = tmp('n17-6')
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    blocks: [
      { id: 'a', categoryId: 'inne', startMin: hm(18), durationMin: 30, fixed: false, name: 'A' },
      { id: 'f', categoryId: 'inne', startMin: hm(20), durationMin: 60, fixed: true, name: 'F' }
    ]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const f = page.getByTestId('block-f')
      await expect(f).toBeVisible({ timeout: 30_000 })
      await f.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await f.click({ button: 'right' })
      const rest = page.getByTestId('block-menu-rest')
      await expect(rest).toBeVisible()
      const disabledDay = await rest.evaluate((el) => el.getAttribute('aria-disabled') ?? (el as HTMLButtonElement).disabled?.toString() ?? null)
      await rest.click()
      await expect(page.getByTestId('block-menu-rest-later')).toBeVisible()
      await shot(page, 'N17.6-1-dzis-staly-menu')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('block-menu')).toHaveCount(0)
      test.info().annotations.push({ type: 'dzis-aria-disabled', description: String(disabledDay) })

      await page.getByTestId('nav-week').click()
      await page.getByTestId('week-mode-week').click()
      const thisMonday = mondayOf(today)
      if (tomorrow >= addDays(thisMonday, 7)) await page.getByTestId('week-next').click()
      const wf = page.getByTestId(`week-block-${tomorrow}-f`)
      await expect(wf).toBeVisible({ timeout: 30_000 })
      await wf.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await wf.click({ button: 'right' })
      await page.getByTestId('block-menu-rest').click()
      await expect(page.getByTestId('block-menu-rest-later')).toBeVisible()
      await shot(page, 'N17.6-2-tydzien-staly-menu')
      await page.getByTestId('block-menu-rest-later').click()
      await page.getByTestId('block-menu-rest-later-15').click()
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toEqual({ a: hm(18), f: hm(20, 15) })
      await page.getByTestId('group-line-week-undo').click()
      await expect.poll(() => startsOf(dataDir, tomorrow), { timeout: 15_000 }).toEqual({ a: hm(18), f: hm(20) })

      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const axis = page.getByTestId('template-timeline')
      const tiles = axis.locator('[data-tile-id]')
      await expect(tiles.first()).toBeVisible({ timeout: 30_000 })
      const n = Math.min(await tiles.count(), 5)
      test.info().annotations.push({ type: 'szablon-kafle', description: String(await tiles.count()) })
      // Every block of the template: the menu has no „Przesuń resztę dnia o…”.
      for (let i = 0; i < n; i++) {
        await tiles.nth(i).evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await tiles.nth(i).click({ button: 'right', force: true })
        if (i === 0) await shot(page, 'N17.6-3a-szablon-po-prawym')
        await expect(page.getByTestId('block-menu')).toBeVisible()
        await expect(page.getByTestId('block-menu-rest')).toHaveCount(0)
        if (i === n - 1) await shot(page, 'N17.6-3-szablon-menu')
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('block-menu')).toHaveCount(0)
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.8 koniec doby: stały 03:57 i bloki przesuwane za niego – każdy w planie (≤ 03:59), linia „za końcem doby”', async () => {
  const dataDir = tmp('n17-8')
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  write(dataDir, paths.day(tomorrow), {
    schema: 1,
    date: tomorrow,
    dayType: 'zwykly',
    wakeMin: 12 * 60,
    blocks: [
      { id: 'x', categoryId: 'inne', startMin: hm(26, 30), durationMin: 30, fixed: false, name: 'X' },
      { id: 'y', categoryId: 'inne', startMin: hm(27, 20), durationMin: 15, fixed: false, name: 'Y' },
      { id: 'f', categoryId: 'inne', startMin: hm(27, 57), durationMin: 2, fixed: true, name: 'F' }
    ]
  })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('day-next').click()
      const tile = page.getByTestId('block-x')
      await expect(tile).toBeVisible({ timeout: 30_000 })
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right' })
      await restPick(page, 'later', 60)
      await expect(page.getByTestId('group-line-today')).toContainText('za końcem doby', { timeout: 15_000 })
      const s = startsOf(dataDir, tomorrow) as Record<string, number>
      expect(Object.keys(s).sort()).toEqual(['f', 'x', 'y'])
      for (const id of ['x', 'y', 'f']) expect(s[id]).toBeLessThanOrEqual(hm(27, 59))
      expect(s.x).toBe(hm(27, 30))
      expect(s.y).toBeGreaterThan(s.x)
      expect(s.f).toBeGreaterThanOrEqual(s.y)
      for (const id of ['x', 'y', 'f']) await expect(page.getByTestId(`block-${id}`)).toBeVisible()
      await shot(page, 'N17.8-1-koniec-doby')
      test.info().annotations.push({ type: 'starts', description: JSON.stringify(s) })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.9a blok zaczęty bez planu („Pracuję” – startNew) – „Później o 15” od miejsca, w którym biegł; linia bez „pominięto”', async () => {
  const at = runDayAt()
  const dataDir = tmp('n17-9')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'A' },
      { id: 'b', categoryId: 'inne', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'B' },
      { id: 'e', categoryId: 'inne', startMin: hm(19), durationMin: 30, fixed: false, origin: 'user', name: 'E' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // 1) a block begun without a plan (running).
      expect(await page.evaluate(() => window.rd.timer({ a: 'startNew', block: 'x', categoryId: 'inne', durationMin: 30 }))).toMatchObject({ ok: true })
      const x = page.getByTestId('block-x')
      await expect(x).toBeVisible({ timeout: 30_000 })
      await x.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await x.click({ button: 'right' })
      await restPick(page, 'later', 15, 'N17.9-0-menu-bez-planu')
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toMatchObject({ a: hm(16, 15), b: hm(17, 15), e: hm(19, 15) })
      const line = page.getByTestId('group-line-today')
      await expect(line).toContainText('Przesunięto 3 bloki')
      await expect(line).not.toContainText('pominięto')
      await shot(page, 'N17.9-1-bez-planu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N17.9b blok planu skończony (biegł ~15:00, plan 19:00) – „Później o 15” od miejsca, w którym biegł; linia bez „pominięto”', async () => {
  const at = runDayAt()
  const dataDir = tmp('n17-9b')
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: hm(16), durationMin: 30, fixed: false, origin: 'user', name: 'A' },
      { id: 'b', categoryId: 'inne', startMin: hm(17), durationMin: 30, fixed: false, origin: 'user', name: 'B' },
      { id: 'e', categoryId: 'inne', startMin: hm(19), durationMin: 30, fixed: false, origin: 'user', name: 'E' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const line = page.getByTestId('group-line-today')
      // 2) the plan's block E (19:00) begun now and finished – it ran at ~15:00: the rest from there (A, B), E itself stays.
      expect(await page.evaluate(() => window.rd.timer({ a: 'start', block: 'e' }))).toMatchObject({ ok: true })
      await page.waitForTimeout(1500)
      expect(await page.evaluate(() => window.rd.timer({ a: 'finish', block: 'e' }))).toMatchObject({ ok: true })
      const e = page.getByTestId('block-e')
      await expect(e).toBeVisible({ timeout: 15_000 })
      await e.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await e.click({ button: 'right' })
      await restPick(page, 'later', 15, 'N17.9-0-menu-skonczony')
      await expect.poll(() => startsOf(dataDir, today), { timeout: 15_000 }).toMatchObject({ a: hm(16, 15), b: hm(17, 15) })
      expect(startsOf(dataDir, today).e).toBe(hm(19))
      await expect(line).toContainText('Przesunięto 2 bloki')
      await expect(line).not.toContainText('pominięto')
      await shot(page, 'N17.9-2-skonczony')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
