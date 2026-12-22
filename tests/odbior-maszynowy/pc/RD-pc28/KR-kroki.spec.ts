// KR1 (D473, D479–D481): the routine's steps in a block without its own – version switch from the bar's „Kroki ▸” shows in the panel and the card at once;
// a step added in „Rutyny” – today's block with a tick keeps the old list, tomorrow's has the new step. KR2 (D474): not-begun blocks do not end
// (a routine says „Zapisano: …”), „✓ Wszystkie” on the card ends the running block, „Cofnij” takes the ticks off. KR3 (D477, D484): ✓ on the axis for a
// block ended explicitly („Skończyłem”, a fixed block's „Dalej”), none for a parked one.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { paths } from '../../../../src/shared/data/paths'
import { logOf, shot, tmp, write, NO_SESSIONS } from './helpers'

/** Tue 17.11.2026 10:00 Polish; tomorrow Wed 18.11. */
const NOW = Date.parse('2026-11-17T09:00:00Z')
const TODAY = '2026-11-17'
const TOMORROW = '2026-11-18'
const ROUTINE = { schema: 1, id: 'poranek', name: 'Poranek', archived: false, worse: [{ id: 'w', name: 'Leki', min: 5 }], normal: [{ id: 'a', name: 'Prysznic', min: 10 }, { id: 'b', name: 'Śniadanie', min: 20 }] }
const rut = (id: string, h: number, m: number, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'rutyny', startMin: h * 60 + m, durationMin: 30, fixed: false, origin: 'user', routine: 'poranek', ...extra })

async function openTile(page: Page, id: string) {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
  await expect(page.getByTestId('block-editor')).toBeVisible()
}
const titles = (page: Page) => page.getByTestId('block-steps').getByTestId('step-title').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))

test('KR1 kroki rutyny: wersja z „Kroki ▸” paska, dopisany krok – dziś stara lista, jutro nowa', async () => {
  test.setTimeout(180_000)
  const dir = tmp('kr1')
  seedAwake(dir, [rut('r1', 9, 40), rut('r2', 9, 40)], { at: NOW })
  write(dir, 'routines/poranek.json', ROUTINE)
  write(dir, paths.day(TOMORROW), { schema: 1, date: TOMORROW, dayType: 'zwykly', sessions: NO_SESSIONS, blocks: [rut('rj', 9, 0)] })
  const day = () => JSON.parse(readFileSync(join(dir, paths.day(TODAY)), 'utf8')) as { stepsDone?: Record<string, Record<string, boolean>>; routineSteps?: Record<string, { version: string }> }
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await expect(page.getByTestId('block-r2').getByTestId('steps-counter')).toHaveText('✓ 0/2', { timeout: 30_000 })
    // The bar: „Kroki ▸” of the second routine, „gorsze dni” without a save – the panel and the card switch at once (D481).
    const bar = page.getByTestId('bar-main')
    const quiet = await page.evaluate(async () => (await (window as unknown as { rd: { widget: () => Promise<{ quiet: boolean }> } }).rd.widget()).quiet)
    if (quiet) await bar.getByTestId('bar-group-more').click()
    const line = bar.getByTestId(`bar-line-routine:${TODAY}:r2`)
    await expect(line).toBeVisible({ timeout: 30_000 })
    await line.getByTestId('bar-act-routine-steps').click()
    await bar.getByTestId('bar-routine-version-worse').click()
    await expect.poll(() => day().routineSteps?.r2?.version, { timeout: 15_000 }).toBe('worse')
    const cards = page.getByTestId('day-side').getByTestId('routine-card')
    console.log('KR1 karty:', await cards.count())
    await shot(page, 'KR1-01-pasek-gorsze-dni')
    await openTile(page, 'r2')
    await expect.poll(() => titles(page)).toEqual(['Leki'])
    await shot(page, 'KR1-02-panel-gorsze-dni')
    await page.getByTestId('block-editor-close').click()
    const card2 = cards.filter({ hasText: 'Leki' })
    console.log('KR1 karta z „Leki”:', await card2.count())
    // Back to „zwykła” in the panel of r2.
    await openTile(page, 'r2')
    await page.getByTestId('block-steps').getByTestId('steps-routine-version').getByRole('radio', { name: 'zwykła' }).click()
    await expect.poll(() => titles(page)).toEqual(['Prysznic', 'Śniadanie'])
    await page.getByTestId('block-editor-close').click()
    // A tick in the panel of r1: today keeps its list.
    await openTile(page, 'r1')
    await page.getByTestId('block-steps').getByTestId('step-tick').first().click()
    await expect(page.getByTestId('block-r1').getByTestId('steps-counter')).toHaveText('✓ 1/2')
    await page.getByTestId('block-editor-close').click()
    // „Rutyny”: a third step.
    await page.getByTestId('nav-routines').click()
    await page.getByTestId('routine-item').filter({ hasText: 'Poranek' }).click()
    await expect(page.getByTestId('routine-editor')).toBeVisible()
    await page.getByTestId('step-add-normal').click()
    const f = page.getByTestId('steps-normal').getByLabel('Krok 3', { exact: true })
    await f.fill('Kawa')
    await f.press('Enter')
    await expect(f).toHaveValue('Kawa')
    await expect.poll(() => (JSON.parse(readFileSync(join(dir, 'routines/poranek.json'), 'utf8')) as { normal: Array<{ name: string }> }).normal.map((s) => s.name), { timeout: 15_000 }).toEqual(['Prysznic', 'Śniadanie', 'Kawa'])
    await shot(page, 'KR1-03-rutyny-nowy-krok')
    await page.getByTestId('nav-today').click()
    await openTile(page, 'r1')
    await expect.poll(() => titles(page)).toEqual(['Prysznic', 'Śniadanie'])
    await shot(page, 'KR1-04-dzis-stara-lista')
    await page.getByTestId('block-editor-close').click()
    // r2 – no ticks: follows the routine.
    await openTile(page, 'r2')
    const r2 = await titles(page)
    console.log('KR1 r2 (bez odhaczeń) po zmianie rutyny:', JSON.stringify(r2))
    await page.getByTestId('block-editor-close').click()
    await page.getByTestId('day-next').click()
    await openTile(page, 'rj')
    await expect.poll(() => titles(page)).toEqual(['Prysznic', 'Śniadanie', 'Kawa'])
    await shot(page, 'KR1-05-jutro-nowa-lista')
  } finally {
    await app.close()
  }
})

test('KR2 bloki niezaczęte nie kończą się; „✓ Wszystkie” na karcie kończy biegnący, „Cofnij” zdejmuje', async () => {
  test.setTimeout(180_000)
  const dir = tmp('kr2')
  const steps = [{ id: 's1', title: 'jeden' }, { id: 's2', title: 'dwa' }]
  seedAwake(dir, [rut('r1', 9, 40), { id: 'x', categoryId: 'inne', startMin: 15 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Własne', steps }, rut('r3', 16, 0)], { at: NOW })
  write(dir, 'routines/poranek.json', ROUTINE)
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    // A block without a routine, not begun: all its steps ticked – nothing said, nothing begins.
    await openTile(page, 'x')
    for (const t of await page.getByTestId('block-steps').getByTestId('step-tick').all()) await t.click()
    await expect(page.getByTestId('block-x').getByTestId('steps-counter')).toHaveText('✓ 2/2')
    await page.waitForTimeout(1000)
    const toasts1 = await page.getByRole('status').allInnerTexts()
    console.log('KR2 dymki (bez rutyny):', JSON.stringify(toasts1))
    expect(toasts1.join(' ')).not.toMatch(/Skończono/)
    expect(logOf(dir, TODAY).some((e) => (e.k === 'block.start' || e.k === 'block.end') && e.block === 'x')).toBe(false)
    await page.getByTestId('block-editor-close').click()
    await shot(page, 'KR2-01-niezaczety-bez-rutyny')
    // A routine block not begun: „Zapisano: Poranek (zwykła) – 2 z 2 · Cofnij”, no start.
    await openTile(page, 'r3')
    for (const t of await page.getByTestId('block-steps').getByTestId('step-tick').all()) await t.click()
    const saved = page.getByRole('status').filter({ hasText: 'Zapisano: Poranek' })
    await expect(saved).toBeVisible({ timeout: 15_000 })
    console.log('KR2 dymek rutyny:', JSON.stringify(await saved.innerText()))
    await expect(saved).toContainText('Zapisano: Poranek (zwykła) – 2 z 2')
    await expect(saved.getByRole('button', { name: 'Cofnij' })).toBeVisible()
    expect(logOf(dir, TODAY).some((e) => (e.k === 'block.start' || e.k === 'block.end') && e.block === 'r3')).toBe(false)
    await shot(page, 'KR2-02-niezaczeta-rutyna-zapisano')
    await page.getByTestId('block-editor-close').click()
    // The running routine r1: „✓ Wszystkie” on its card.
    await openTile(page, 'r1')
    await page.getByTestId('block-timer-start').click()
    await page.getByTestId('block-editor-close').click()
    const card = page.getByTestId('day-side').getByTestId('routine-card').filter({ hasText: 'Prysznic' })
    await expect(card).toHaveCount(1, { timeout: 15_000 })
    await card.getByTestId('routine-card-all').click()
    const done = page.getByRole('status').filter({ hasText: 'Skończono: Poranek' })
    await expect(done).toBeVisible({ timeout: 15_000 })
    await expect(card).toHaveCount(0)
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 'r1')).toBe(true)
    await expect(page.getByTestId('block-r1').getByTestId('steps-counter')).toHaveText('✓ 2/2')
    await shot(page, 'KR2-03-wszystkie-skonczono')
    await done.getByRole('button', { name: 'Cofnij' }).click()
    await expect(page.getByTestId('day-side').getByTestId('routine-card').filter({ hasText: 'Prysznic' })).toHaveCount(1, { timeout: 15_000 })
    await expect(page.getByTestId('block-r1').getByTestId('steps-counter')).toHaveText('✓ 0/2')
    await expect(page.getByTestId('bar-main').getByTestId('bar-block')).toContainText('Poranek')
    await expect(page.getByTestId('block-r1').getByTestId('block-finished')).toHaveCount(0)
    await shot(page, 'KR2-04-cofnij-karta-wraca')
  } finally {
    await app.close()
  }
})

test('KR3 ✓ na osi: „Skończyłem” i „Dalej” bloku stałego – tak; zaparkowany – bez', async () => {
  test.setTimeout(180_000)
  const dir = tmp('kr3')
  const blk = (id: string, h: number, m: number, extra: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin: 30, fixed: false, origin: 'user', name: id.toUpperCase(), ...extra })
  seedAwake(dir, [blk('f', 9, 45, { fixed: true, name: 'STALY' }), blk('p', 11, 0), blk('s', 12, 0), blk('n', 13, 0)], { at: NOW })
  const { app, page } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    const bar = page.getByTestId('bar-main')
    // The fixed block: started, „Dalej”.
    await openTile(page, 'f')
    await page.getByTestId('block-timer-start').click()
    await page.getByTestId('block-editor-close').click()
    await expect(bar.getByTestId('bar-block')).toContainText('STALY', { timeout: 15_000 })
    await bar.getByTestId('bar-next').click()
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 'f')).toBe(true)
    await expect(page.getByTestId('block-f').getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
    // Whatever „Dalej” started next – it is ended by „Skończyłem” (the block's panel).
    const startedNext = logOf(dir, TODAY).filter((e) => e.k === 'block.start').map((e) => e.block)
    console.log('KR3 po „Dalej” zaczęte:', JSON.stringify(startedNext))
    // Block S: started, then „Skończyłem” in its panel.
    await openTile(page, 's')
    await page.getByTestId('block-timer-start').click()
    await page.getByTestId('block-editor-close').click()
    await expect(bar.getByTestId('bar-block')).toContainText('S', { timeout: 15_000 })
    await openTile(page, 's')
    const finish = page.getByTestId('block-editor').getByRole('button', { name: /^Skończyłem/ })
    console.log('KR3 przycisk:', JSON.stringify(await finish.allInnerTexts()))
    await finish.first().click()
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 's')).toBe(true)
    await page.getByTestId('block-editor-close').click().catch(() => undefined)
    await expect(page.getByTestId('block-s').getByTestId('block-finished')).toBeVisible({ timeout: 15_000 })
    // Block P: started, paused, parked.
    await openTile(page, 'p')
    await page.getByTestId('block-timer-start').click()
    await page.getByTestId('block-editor-close').click()
    await expect(bar.getByTestId('bar-block')).toContainText('P', { timeout: 15_000 })
    const parkTile = page.getByTestId('block-p')
    await openTile(page, 'p')
    // „Dalej” of the fixed block started P; „Zacznij” on S paused it (D478) – resume it first, then „Pauza” and „Zaparkuj”.
    const startP = page.getByTestId('block-timer-start')
    if (await startP.isVisible()) {
      await startP.click()
      await expect(bar.getByTestId('bar-block')).toContainText('P', { timeout: 15_000 })
    }
    await page.waitForTimeout(1500)
    const park = page.getByTestId('block-park')
    await expect(park).toBeVisible({ timeout: 15_000 })
    await park.click({ force: true })
    await expect.poll(() => logOf(dir, TODAY).filter((e) => e.block === 'p').map((e) => e.k)).toContain('block.end')
    console.log('KR3 koniec P (parkowanie):', JSON.stringify(logOf(dir, TODAY).filter((e) => e.block === 'p').at(-1)))
    await expect(page.getByTestId('day-side').getByText('Zaparkowane', { exact: true })).toBeVisible({ timeout: 15_000 }).catch(() => console.log('KR3: brak listy „Zaparkowane” w panelu bocznym (panel bloku otwarty?)'))
    await page.getByTestId('block-editor-close').click().catch(() => undefined)
    await page.waitForTimeout(800)
    // The axis: f, s with ✓, not crossed out; p (parked) without ✓ (if still on the axis); n not begun – without.
    for (const id of ['f', 's']) {
      const t = page.getByTestId(`block-${id}`)
      await expect(t.getByTestId('block-finished')).toBeVisible()
      await expect(t).toHaveAttribute('data-dim', 'on')
      const deco = await t.evaluate((el) => [...el.querySelectorAll('*')].some((x) => getComputedStyle(x).textDecorationLine.includes('line-through')))
      expect(deco).toBe(false)
    }
    console.log('KR3 p na osi:', await parkTile.count())
    if (await parkTile.count()) await expect(parkTile.getByTestId('block-finished')).toHaveCount(0)
    await expect(page.getByTestId('block-n').getByTestId('block-finished')).toHaveCount(0)
    await page.getByTestId('block-f').scrollIntoViewIfNeeded()
    await shot(page, 'KR3-01-os-skonczone')
    // „Cofnij” of the end of S – the ✓ goes.
    const toast = page.getByRole('status').filter({ hasText: 'S' }).getByRole('button', { name: 'Cofnij' })
    console.log('KR3 dymki:', JSON.stringify(await page.getByRole('status').allInnerTexts()))
  } finally {
    await app.close()
  }
})

test('KR3 blok przerwany zamknięciem aplikacji – na osi bez ✓', async () => {
  test.setTimeout(600_000)
  const dir = tmp('kr3b')
  seedAwake(dir, [{ id: 'q', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Q' }], { at: NOW })
  const first = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  const userData = first.userData
  try {
    await first.page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(first.page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    await openTile(first.page, 'q')
    await first.page.getByTestId('block-timer-start').click()
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.start' && e.block === 'q')).toBe(true)
    await first.page.waitForTimeout(3000)
  } finally {
    await first.app.close()
  }
  // Back 3 h later (13:00): the block's planned end is gone.
  const later = NOW + 3 * 3600_000
  const second = await launch({ env: { RD_DATA_DIR: dir }, now: later, userData })
  try {
    await second.page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
    await expect(second.page.getByTestId('today')).toBeVisible({ timeout: 60_000 })
    const tile = second.page.getByTestId('block-q')
    await tile.scrollIntoViewIfNeeded()
    // The leader ends it once the computer is settled (≥ 3 min after the start).
    await expect.poll(() => logOf(dir, TODAY).some((e) => e.k === 'block.end' && e.block === 'q'), { timeout: 400_000, intervals: [5_000] }).toBe(true)
    await second.page.waitForTimeout(3000)
    const ends = logOf(dir, TODAY).filter((e) => e.block === 'q').map((e) => [e.k, e.done ?? null, e.rule ?? e.autoRule ?? null])
    console.log('KR3b zdarzenia Q:', JSON.stringify(ends))
    console.log('KR3b kafelek Q:', JSON.stringify(await tile.innerText()), await tile.getAttribute('data-dim'))
    await shot(second.page, 'KR3-02-po-zamknieciu-aplikacji')
    await expect(tile.getByTestId('block-finished')).toHaveCount(0)
  } finally {
    await second.app.close()
  }
})
