/**
 * RD-pc15 – N16.3–N16.7, N23.4: „Skopiuj tydzień do…” in the built app. The app's clock: Wednesday 10.02.2027 15:00 (ZT1).
 */
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { weekCopyId } from '../../../../src/shared/engine/weekCopy'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { DEFAULT_SESSIONS } from '../../../../src/shared/model/settings'
import { block, dotted, fileOf, key, logEvents, plAt, planOf, shot, tmp, write } from './helpers'

const NOW = plAt('2027-02-10', 15)
const TODAY = '2027-02-10'
const THIS_MON = '2027-02-08'
const NO_SESSIONS = Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no']))
const plain = (dir: string, date: string, blocks: unknown[] = [], extra: Record<string, unknown> = {}) =>
  write(dir, paths.day(date), { schema: 1, date, dayType: 'zwykly', sessions: NO_SESSIONS, blocks, ...extra })

async function openWeek(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 1400, height: 950 }).catch(() => undefined)
  await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
  await page.getByTestId('nav-week').click()
  await page.getByTestId('week-mode-week').click()
}

test('N16.3 + N16.4 + N23.4: kopia, Ctrl+Z / Ctrl+Y, druga kopia, kopia odwołana i zakotwiczona', async () => {
  const dir = tmp('n16-copy')
  seedAwake(dir, [], { at: NOW })
  const mon = addDays(THIS_MON, 7)
  const wed = addDays(mon, 2)
  const mon1 = addDays(mon, 7)
  const wed1 = addDays(wed, 7)
  const mon2 = addDays(mon, 14)
  const wed2 = addDays(wed, 14)
  plain(dir, mon, [block('x', 19 * 60, 30, 'Wieczór'), { id: 'a', categoryId: 'inne', anchor: 'x', durationMin: 15, fixed: false, name: 'Po wieczorze' }])
  plain(dir, wed, [block('sroda', 20 * 60, 30, 'Środa')])
  plain(dir, mon1, [block('moj', 12 * 60, 30, 'Mój')])
  for (const d of [wed1, mon2, wed2]) plain(dir, d)
  const cx = weekCopyId(mon1, mon, 'x')
  const ca = weekCopyId(mon1, mon, 'a')
  const cs = weekCopyId(wed1, wed, 'sroda')
  const ids = (d: string) => planOf(dir, d).map((b) => b.id).sort()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', mon)
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('na 1 tydzień: dodano 3 bloki', { timeout: 20_000 })
      await expect.poll(() => ids(mon1)).toEqual([ca, cx, 'moj'].sort())
      await expect.poll(() => ids(wed1)).toEqual([cs])
      await shot(page, 'N16.3-1-po-kopii')

      // N23.4 (the line still shown – its 15 min wait is the test „N23.4-wait”): Ctrl+Z – the copy gone from the next week; Ctrl+Y – back.
      await key(page, 'Control+KeyZ')
      await expect.poll(() => ids(mon1), { timeout: 20_000 }).toEqual(['moj'])
      await expect.poll(() => ids(wed1)).toEqual([])
      const undone = page.locator('[role="status"]', { hasText: 'Cofnięto' })
      await expect(undone).toBeVisible({ timeout: 15_000 })
      console.log('N23.4 toast undo:', await undone.first().innerText())
      expect(fileOf(dir, mon1).blocks.find((b) => b.id === 'moj')?.startMin).toBe(12 * 60)
      await shot(page, 'N23.4-1-ctrl-z')
      await expect(undone.getByTestId('toast-action')).toBeEnabled()
      await key(page, 'Control+KeyY')
      await expect.poll(() => ids(mon1), { timeout: 20_000 }).toEqual([ca, cx, 'moj'].sort())
      await expect.poll(() => ids(wed1)).toEqual([cs])
      const redone = page.locator('[role="status"]', { hasText: 'Ponowiono' })
      await expect(redone).toBeVisible({ timeout: 15_000 })
      console.log('N23.4 toast redo:', await redone.first().innerText())
      await shot(page, 'N23.4-2-ctrl-y')

      // N16.3: Ctrl+Z once more – every day as before the copy (the line's „Cofnij” is in tests/e2e/week-copy.spec.ts).
      await expect(redone.getByTestId('toast-action')).toBeEnabled()
      await key(page, 'Control+KeyZ')
      await expect.poll(() => ids(mon1), { timeout: 20_000 }).toEqual(['moj'])
      await expect.poll(() => ids(wed1)).toEqual([])
      await expect(page.locator('[role="status"]', { hasText: 'Cofnięto' }).first()).toBeVisible({ timeout: 15_000 })
      await shot(page, 'N16.3-2-ctrl-z-wszystkie-dni')
      // And the copy again for N16.4.
      await page.waitForTimeout(500)
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      await expect.poll(() => ids(mon1), { timeout: 20_000 }).toEqual([ca, cx, 'moj'].sort())

      // N16.4: the same copy a second time – nothing doubled.
      await page.waitForTimeout(500)
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const nothing = page.getByText(/Nic nie skopiowano/)
      await expect(nothing.first()).toBeVisible({ timeout: 20_000 })
      console.log('N16.4 second:', await nothing.first().innerText())
      await expect(nothing.first()).toContainText(/Nic nie skopiowano – bloki są już w planie \(\d+\)/)
      await shot(page, 'N16.4-1-druga-kopia')
      expect(fileOf(dir, mon1).blocks.length).toBe(3)
      expect(fileOf(dir, wed1).blocks.length).toBe(1)

    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.4b: kopia odwołana w celu (dziś) i zakotwiczona do niej', async () => {
  const dir = tmp('n16-anch')
  seedAwake(dir, [], { at: NOW })
  const prevWed = addDays(TODAY, -7)
  const anchored = { id: 'a', categoryId: 'inne', anchor: 'x', durationMin: 15, fixed: false, name: 'Po wieczorze' }
  plain(dir, prevWed, [block('x', 19 * 60, 30, 'Wieczór'), anchored])
  const cx = weekCopyId(TODAY, prevWed, 'x')
  const ca = weekCopyId(TODAY, prevWed, 'a')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-prev').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', addDays(THIS_MON, -7))
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toBeVisible({ timeout: 20_000 })
      console.log('N16.4b first:', await line.innerText())
      await expect.poll(() => planOf(dir, TODAY).map((b) => b.id)).toEqual(expect.arrayContaining([cx, ca]))
      // The copy cancelled today: „Odwołaj” in its menu in „Tydzień”.
      await page.getByTestId('week-next').click()
      const tile = page.getByTestId(`week-block-${TODAY}-${cx}`)
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right' })
      await page.getByTestId('block-menu-cancel').click()
      await expect.poll(() => logEvents(dir, TODAY, 'block.cancel').filter((e) => e.block === cx).length, { timeout: 20_000 }).toBe(1)
      await page.waitForTimeout(1500)
      console.log('N16.4b after cancel – plan today:', JSON.stringify(planOf(dir, TODAY)), 'log:', JSON.stringify(logEvents(dir, TODAY).map((e) => [e.k, e.block])))
      await shot(page, 'N16.4-2-odwolana-dzis')
      // The same copy again.
      await page.getByTestId('week-prev').click()
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      await page.waitForTimeout(2500)
      const lineText = (await line.isVisible().catch(() => false)) ? await line.innerText() : null
      const toastText = await page.locator('[role="status"]').allInnerTexts()
      console.log('N16.4b second – line:', lineText, 'toasts:', JSON.stringify(toastText))
      await shot(page, 'N16.4-3-ponownie-po-odwolaniu')
      expect(fileOf(dir, TODAY).blocks.filter((b) => b.id === cx).length).toBeLessThanOrEqual(1)
      expect(fileOf(dir, TODAY).blocks.filter((b) => b.id === cx).length).toBeLessThanOrEqual(1)
      expect([lineText ?? '', ...toastText].join(' ')).toMatch(/odwołane lub zaparkowane/)

      // The source gets a new block y (another computer's write): the copy adds it, and says what it left out.
      plain(dir, prevWed, [block('x', 19 * 60, 30, 'Wieczór'), anchored, block('y', 21 * 60, 30, 'Inny')])
      await page.getByTestId('week-next').click()
      await page.getByTestId('week-prev').click()
      await expect(page.getByTestId(`week-block-${prevWed}-y`)).toBeVisible({ timeout: 20_000 })
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      await expect(line).toContainText('dodano 1 blok', { timeout: 20_000 })
      const third = await line.innerText()
      console.log('N16.4b third – line:', third)
      await shot(page, 'N16.4-4-linia-pominieto')
      expect(third).toContain('pominięto 1 (odwołane lub zaparkowane w tym dniu)')
      expect(fileOf(dir, TODAY).blocks.filter((b) => b.id === cx).length).toBeLessThanOrEqual(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.4c: „(zakotwiczone do odwołanych)” – blok zakotwiczony dodany w źródle po odwołaniu kopii', async () => {
  const dir = tmp('n16-anch2')
  seedAwake(dir, [], { at: NOW })
  const prevWed = addDays(TODAY, -7)
  plain(dir, prevWed, [block('x', 19 * 60, 30, 'Wieczór')])
  const cx = weekCopyId(TODAY, prevWed, 'x')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-prev').click()
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      await expect.poll(() => planOf(dir, TODAY).map((b) => b.id), { timeout: 20_000 }).toContain(cx)
      await page.getByTestId('week-next').click()
      const tile = page.getByTestId(`week-block-${TODAY}-${cx}`)
      await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await tile.click({ button: 'right' })
      await page.getByTestId('block-menu-cancel').click()
      await expect.poll(() => logEvents(dir, TODAY, 'block.cancel').filter((e) => e.block === cx).length, { timeout: 20_000 }).toBe(1)
      plain(dir, prevWed, [block('x', 19 * 60, 30, 'Wieczór'), { id: 'a', categoryId: 'inne', anchor: 'x', durationMin: 15, fixed: false, name: 'Po wieczorze' }, block('y', 21 * 60, 30, 'Inny')])
      await page.getByTestId('week-prev').click()
      await expect(page.getByTestId(`week-block-${prevWed}-y`)).toBeVisible({ timeout: 20_000 })
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('dodano 1 blok', { timeout: 20_000 })
      const text = await line.innerText()
      console.log('N16.4c line:', text)
      await shot(page, 'N16.4-5-zakotwiczone')
      expect(text).toContain('pominięto 1 (odwołane lub zaparkowane w tym dniu)')
      expect(text).toContain('pominięto 1 (zakotwiczone do odwołanych)')
      expect(fileOf(dir, TODAY).blocks.filter((b) => b.id === cx).length).toBeLessThanOrEqual(1)
      expect(fileOf(dir, TODAY).blocks.map((b) => b.id)).not.toContain(weekCopyId(TODAY, prevWed, 'a'))
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N23.4-wait: kopia tygodnia – linia znika (15 min), potem Ctrl+Z i Ctrl+Y', async () => {
  test.setTimeout(30 * 60_000)
  const dir = tmp('n234')
  seedAwake(dir, [], { at: NOW })
  const mon = addDays(THIS_MON, 7)
  const mon1 = addDays(mon, 7)
  plain(dir, mon, [block('x', 19 * 60, 30, 'Wieczór')])
  plain(dir, mon1)
  const cx = weekCopyId(mon1, mon, 'x')
  const ids = () => planOf(dir, mon1).map((b) => b.id)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-next').click()
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('dodano 1 blok', { timeout: 20_000 })
      await expect.poll(ids, { timeout: 20_000 }).toEqual([cx])
      const t0 = Date.now()
      await expect(line).toBeHidden({ timeout: 17 * 60_000 })
      console.log('N23.4 line hidden after s:', Math.round((Date.now() - t0) / 1000))
      await key(page, 'Control+KeyZ')
      await expect.poll(ids, { timeout: 20_000 }).toEqual([])
      const undone = page.locator('[role="status"]', { hasText: 'Cofnięto' })
      await expect(undone).toBeVisible({ timeout: 15_000 })
      console.log('N23.4-wait undo:', await undone.innerText())
      await shot(page, 'N23.4-3-po-zniknieciu-linii-ctrl-z')
      await expect(undone.getByTestId('toast-action')).toBeEnabled()
      await key(page, 'Control+KeyY')
      await expect.poll(ids, { timeout: 20_000 }).toEqual([cx])
      const redone = page.locator('[role="status"]', { hasText: 'Ponowiono' })
      await expect(redone).toBeVisible({ timeout: 15_000 })
      console.log('N23.4-wait redo:', await redone.innerText())
      await shot(page, 'N23.4-4-po-zniknieciu-linii-ctrl-y')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.5: Ctrl+klik dwóch bloków → „Skopiuj do tygodni…” → „Następny tydzień”', async () => {
  const dir = tmp('n16-sel')
  seedAwake(dir, [], { at: NOW })
  const tue = addDays(THIS_MON, 8)
  const thu = addDays(tue, 2)
  plain(dir, tue, [block('w1', 19 * 60, 60, 'Pierwszy'), block('zostaje', 21 * 60, 30, 'Zostaje')])
  plain(dir, thu, [block('w2', 19 * 60, 60, 'Drugi'), block('inny', 21 * 60, 30, 'Inny')])
  for (const d of [addDays(tue, 7), addDays(thu, 7)]) plain(dir, d)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-next').click()
      const first = page.getByTestId(`week-block-${tue}-w1`)
      const second = page.getByTestId(`week-block-${thu}-w2`)
      await expect(first).toBeVisible({ timeout: 30_000 })
      await first.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await first.click({ modifiers: ['Control'] })
      await second.click({ modifiers: ['Control'] })
      await second.click({ button: 'right' })
      await page.getByTestId('block-menu-copyweeks').click()
      await shot(page, 'N16.5-1-menu')
      await page.getByTestId('block-menu-copyweeks-1').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toContainText('Skopiowano 2 bloki na 1 tydzień', { timeout: 20_000 })
      console.log('N16.5 line:', await line.innerText())
      await shot(page, 'N16.5-2-linia')
      await expect.poll(() => planOf(dir, addDays(tue, 7)).map((b) => b.id)).toEqual([weekCopyId(addDays(tue, 7), tue, 'w1')])
      await expect.poll(() => planOf(dir, addDays(thu, 7)).map((b) => b.id)).toEqual([weekCopyId(addDays(thu, 7), thu, 'w2')])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.6: „Wybierz tygodnie…” – klik, Ctrl+klik, „ten tydzień”, „źródło”, > 52 tygodnie', async () => {
  const dir = tmp('n16-pick')
  seedAwake(dir, [], { at: NOW })
  const mon = addDays(THIS_MON, 7)
  const sun = addDays(mon, -1)
  plain(dir, sun, [block('nd', 19 * 60, 30, 'Niedziela')])
  plain(dir, mon, [block('pn', 19 * 60, 30, 'Poniedziałek')])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-next').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', mon)
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-pick').click()
      const dlg = page.getByTestId('week-copy-weeks')
      await expect(dlg).toBeVisible()
      const day = (d: string) => dlg.getByTestId(`day-${d}`)
      // A day of the week copied from: marked „ten tydzień”, never selected.
      await expect(day(addDays(mon, 2))).toContainText('ten tydzień')
      await day(addDays(mon, 2)).click()
      await expect(day(addDays(mon, 2))).toHaveAttribute('aria-pressed', 'false')
      // A click on a day of the next week: its whole week.
      const w1 = addDays(mon, 7)
      await day(addDays(w1, 3)).click()
      for (let i = 0; i < 7; i++) await expect(day(addDays(w1, i))).toHaveAttribute('aria-pressed', 'true')
      await expect(dlg.getByTestId('week-copy-weeks-count')).toHaveText('Wybrane: 1 tydzień (7 dni)')
      // Ctrl+click adds a week, again takes it off.
      const w2 = THIS_MON
      await day(addDays(w2, 4)).click({ modifiers: ['Control'] })
      await expect(dlg.getByTestId('week-copy-weeks-count')).toContainText('Wybrane: 2 tygodnie (14 dni')
      await shot(page, 'N16.6-1-dwa-tygodnie')
      await day(addDays(w2, 6)).click({ modifiers: ['Control'] })
      await expect(dlg.getByTestId('week-copy-weeks-count')).toHaveText('Wybrane: 1 tydzień (7 dni)')
      await expect(day(w2)).toHaveAttribute('aria-pressed', 'false')
      // Ctrl+click on „ten tydzień” – still not selected.
      await day(mon).click({ modifiers: ['Control'] })
      await expect(day(mon)).toHaveAttribute('aria-pressed', 'false')
      await expect(dlg.getByTestId('week-copy-weeks-count')).toHaveText('Wybrane: 1 tydzień (7 dni)')
      // > 52 weeks in the fields.
      await dlg.getByTestId('week-copy-weeks-from').fill(dotted(addDays(mon, 7)))
      await dlg.getByTestId('week-copy-weeks-to').fill(dotted(addDays(mon, 7 + 53 * 7)))
      await expect(dlg.getByTestId('week-copy-weeks-count')).toHaveText('Zakres dłuższy niż 52 tygodnie – wybierz krótszy.')
      await expect(dlg.getByTestId('week-copy-weeks-ok')).toBeDisabled()
      await shot(page, 'N16.6-2-ponad-52')
      await page.keyboard.press('Escape')
      await expect(dlg).toBeHidden()

      // „3 dni” – Sunday and Monday selected across two weeks: Monday's day marked „źródło”, its week a target.
      await page.getByTestId('week-mode-3days').click()
      for (let i = 0; i < 10; i++) {
        if ((await page.getByTestId('three-title').getAttribute('data-middle')) === sun) break
        await page.getByTestId('three-next').click()
      }
      await expect(page.getByTestId('three-title')).toHaveAttribute('data-middle', sun)
      const a = page.getByTestId(`week-block-${sun}-nd`)
      const b = page.getByTestId(`week-block-${mon}-pn`)
      await a.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await a.click({ modifiers: ['Control'] })
      await b.click({ modifiers: ['Control'] })
      await b.click({ button: 'right' })
      await page.getByTestId('block-menu-copyweeks').click()
      await page.getByTestId('block-menu-copyweeks-pick').click()
      await expect(dlg).toBeVisible()
      await expect(day(mon)).toContainText('źródło')
      await expect(day(sun)).toContainText('ten tydzień')
      await day(addDays(mon, 2)).click()
      await expect(day(mon)).toHaveAttribute('aria-pressed', 'true')
      await shot(page, 'N16.6-3-zrodlo')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('N16.7: kopia z poprzedniego tygodnia na bieżący – minione dni bez zmian, dziś zakończone pominięte', async () => {
  const dir = tmp('n16-cur')
  seedAwake(dir, [block('dzis-moj', 16 * 60, 30, 'Dzisiejszy')], { at: NOW })
  const prevMon = addDays(THIS_MON, -7)
  const prevWed = addDays(prevMon, 2)
  const prevFri = addDays(prevMon, 4)
  plain(dir, prevMon, [block('pn', 19 * 60, 30, 'Poniedziałek')])
  plain(dir, prevWed, [block('rano', 10 * 60, 30, 'Rano'), block('wieczor', 20 * 60, 30, 'Wieczór')])
  plain(dir, prevFri, [block('pt', 19 * 60, 30, 'Piątek')])
  plain(dir, THIS_MON, [block('stary', 12 * 60, 30, 'Stary')])
  plain(dir, addDays(THIS_MON, 4))
  const before = JSON.stringify(fileOf(dir, THIS_MON))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await openWeek(page)
      await page.getByTestId('week-prev').click()
      await expect(page.getByTestId('week-title')).toHaveAttribute('data-week', prevMon)
      await page.getByTestId('week-copy').click()
      await page.getByTestId('week-copy-next-1').click()
      const mode = page.getByTestId('week-copy-mode')
      if (await mode.isVisible({ timeout: 3000 }).catch(() => false)) await page.getByTestId('week-copy-fill').click()
      const line = page.getByTestId('group-line-week')
      await expect(line).toBeVisible({ timeout: 20_000 })
      const text = await line.innerText()
      console.log('N16.7 line:', text)
      await page.getByTestId('week-next').click()
      await shot(page, 'N16.7-1-biezacy')
      expect(text).toMatch(/pominięto \d+ \(minione\)/)
      expect(JSON.stringify(fileOf(dir, THIS_MON))).toBe(before)
      const todayIds = planOf(dir, TODAY).map((b) => b.id)
      expect(todayIds).toContain(weekCopyId(TODAY, prevWed, 'wieczor'))
      expect(todayIds).not.toContain(weekCopyId(TODAY, prevWed, 'rano'))
      expect(todayIds).toContain('dzis-moj')
      expect(planOf(dir, addDays(THIS_MON, 4)).map((b) => b.id)).toEqual([weekCopyId(addDays(THIS_MON, 4), prevFri, 'pt')])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
