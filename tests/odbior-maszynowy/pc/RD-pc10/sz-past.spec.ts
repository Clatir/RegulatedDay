import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { sessionBlockId, templateBlockId } from '../../../../src/shared/engine/createDay'
import { templateJson } from '../../../../src/shared/model/defaults'
import { ALL_DAYS_YES, planBlock, type Template } from '../../../../src/shared/model/plan'
import { logicalMinuteOf } from '../../../../src/shared/time/day'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { NOW, TODAY, blk, fileOf, logOf, plainDay, planned, shot, tmp, write } from './helpers'

const tpl = (id: string, name: string, blocks: ReturnType<typeof planBlock>[]): Template => ({
  id,
  name,
  dayType: 'weekend',
  weekdays: [6],
  archived: false,
  versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks }]
})
const pb = (id: string, h: number, m: number, durationMin: number, extra: Record<string, unknown> = {}) =>
  planBlock({ id, categoryId: 'inne', startMin: h * 60 + m, durationMin, name: id.toUpperCase(), origin: 'template', ...extra })
const PLAN = tpl('plan', 'Plan', [pb('r1', 8, 0, 30), pb('r2', 9, 0, 30), pb('r3', 11, 30, 60), pb('r4', 19, 0, 30)])

async function openTemplate(page: Page, name: string) {
  await page.getByTestId('nav-templates').click()
  await page.getByTestId('template-item').filter({ hasText: name }).click()
  await expect(page.getByTestId('template-name')).toHaveValue(name)
}

test('SZ6 „W czasie rzeczywistym – od teraz”: pierwszy elastyczny teraz, odstępy, stały i sesja na miejscu, poza dobą pominięty, miniony stały wg wyboru; szablon po teraz – wcześniej', async () => {
  const dir = tmp('sz6')
  seedAwake(dir, [], { at: NOW })
  const t = tpl('teraz', 'Teraz', [
    pb('f1', 6, 0, 60),
    pb('f2', 8, 0, 30),
    pb('px', 9, 0, 30, { fixed: true }),
    pb('fx', 15, 0, 60, { fixed: true }),
    planBlock({ id: 'ny2', categoryId: 'sesja', startMin: 15 * 60 + 30, durationMin: 390, fixed: true, origin: 'template', session: { zone: 'America/New_York', markets: ['NYSE'], days: [...ALL_DAYS_YES] } }),
    pb('late', 23, 0, 120)
  ])
  const e = tpl('wieczor', 'Wieczór', [pb('e1', 18, 0, 30), pb('e2', 19, 0, 30)])
  write(dir, paths.record('template', t.id), templateJson(t))
  write(dir, paths.record('template', e.id), templateJson(e))
  const id = (tp: string, b: string) => templateBlockId(TODAY, tp, b)
  const starts = () => Object.fromEntries(planned(dir, TODAY).map((b) => [b.id, b.startMin]))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openTemplate(page, 'Teraz')
      const confirm = page.getByTestId('template-apply-confirm')
      const line = page.getByTestId('group-line-template')
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-today').click()
      await confirm.getByTestId('template-apply-confirm-hours-now').check()
      const nowMin = async () => Math.floor(logicalMinuteOf(TODAY, await app.evaluate(() => Date.now())))
      const before = await nowMin()
      await confirm.getByTestId('template-apply-confirm-ok').click()
      await expect(line).toContainText('dodano')
      const after = await nowMin()
      console.log('SZ6 linia:', await line.textContent())
      await expect.poll(() => starts()[id('teraz', 'f1')], { timeout: 15_000 }).toBeDefined()
      const s = starts()
      console.log('SZ6 starty:', s, 'teraz', before, '–', after, 'sesja', sessionBlockId(TODAY, 'ny2'))
      const f1 = s[id('teraz', 'f1')]!
      expect(f1).toBeGreaterThanOrEqual(before)
      expect(f1).toBeLessThanOrEqual(after)
      expect(s[id('teraz', 'f2')]).toBe(f1 + 120)
      expect(s[id('teraz', 'fx')]).toBe(15 * 60)
      expect(s[id('teraz', 'px')]).toBe(9 * 60)
      expect(s[id('teraz', 'late')]).toBeUndefined()
      await expect(line).toContainText('pominięto 1 (poza dobą)')
      const sess = fileOf(dir, TODAY).blocks.find((b) => b.id === sessionBlockId(TODAY, 'ny2'))
      console.log('SZ6 sesja w pliku:', sess ? sess.startMin : 'brak (sesje dnia z odpowiedzi)')
      const done = logOf(dir, TODAY).filter((x) => x.k === 'block.end' && x.block === id('teraz', 'px'))
      console.log('SZ6 miniony stały px – koniec zrobiony:', done.map((x) => x.done))
      expect(done.map((x) => x.done)).toEqual([true])
      await shot(page, 'SZ6-1-linia-od-teraz')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId(`block-${id('teraz', 'f1')}`)).toBeVisible({ timeout: 15_000 })
      await page.getByTestId(`block-${id('teraz', 'px')}`).evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await shot(page, 'SZ6-2-os-od-teraz')
      await openTemplate(page, 'Teraz')
      await page.getByTestId('group-line-template-undo').click()
      await expect.poll(() => Object.keys(starts()).filter((k) => k.length > 0 && Object.values({}).length === 0 && [id('teraz', 'f1'), id('teraz', 'f2'), id('teraz', 'fx'), id('teraz', 'px')].includes(k)).length, { timeout: 15_000 }).toBe(0)

      // Szablon zaczynający się po teraz (18:00): przesunięty wcześniej – e1 teraz, e2 godzinę po nim.
      await openTemplate(page, 'Wieczór')
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-today').click()
      await confirm.getByTestId('template-apply-confirm-hours-now').check()
      const b2 = await nowMin()
      await confirm.getByTestId('template-apply-confirm-ok').click()
      await expect.poll(() => starts()[id('wieczor', 'e1')], { timeout: 15_000 }).toBeDefined()
      const a2 = await nowMin()
      const e1 = starts()[id('wieczor', 'e1')]!
      expect(e1).toBeGreaterThanOrEqual(b2)
      expect(e1).toBeLessThanOrEqual(a2)
      expect(starts()[id('wieczor', 'e2')]).toBe(e1 + 60)
      console.log('SZ6 Wieczór od teraz:', e1, starts()[id('wieczor', 'e2')])
      await shot(page, 'SZ6-3-wieczor-wczesniej')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SZ7 + SZ8 dni minione: „Nie dodawaj minionych” nic nie dopisuje, „Dodaj jako zrealizowane” – bloki z ✓, „Cofnij” przywraca', async () => {
  const dir = tmp('sz7')
  seedAwake(dir, [], { at: NOW })
  const D1 = '2026-11-12'
  const D2 = '2026-11-13'
  plainDay(dir, D1, [], { wakeMin: 6 * 60 })
  plainDay(dir, D2, [], { wakeMin: 6 * 60 })
  write(dir, paths.record('template', PLAN.id), templateJson(PLAN))
  const tid = (date: string) => new Set(['r1', 'r2', 'r3', 'r4'].map((b) => templateBlockId(date, 'plan', b)))
  const ofTpl = (date: string) => planned(dir, date).filter((b) => tid(date).has(b.id))
  const doneEnds = (date: string) => logOf(dir, date).filter((x) => x.k === 'block.end' && tid(date).has(String(x.block)) && x.done === true)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openTemplate(page, 'Plan')
      const confirm = page.getByTestId('template-apply-confirm')
      const line = page.getByTestId('group-line-template')
      const pick = async () => {
        await page.getByTestId('template-apply').click()
        await page.getByTestId('template-apply-pick').click()
        const d = page.getByTestId('template-apply-days')
        await d.getByTestId('template-apply-days-from').fill('12112026')
        await d.getByTestId('template-apply-days-to').fill('13112026')
        await expect(d.getByTestId('template-apply-days-count')).toContainText('2 dni')
        await d.getByTestId('template-apply-days-ok').click()
        await expect(confirm).toContainText('do 2 dni')
        await expect(confirm.getByTestId('template-apply-confirm-hours')).toHaveCount(0)
      }
      await pick()
      await confirm.getByTestId('template-apply-confirm-past-skip').check()
      await shot(page, 'SZ7-1-okno-minione')
      await confirm.getByTestId('template-apply-confirm-ok').click()
      const msg = page.getByText(/pominięto \d+ \(minione\)|Nic nie dodano|Nic nie zapisano|już minęły/).first()
      await msg.waitFor({ timeout: 8_000 }).catch(() => undefined)
      await shot(page, 'SZ7-2a-komunikat')
      const said = (await msg.textContent().catch(() => null)) ?? (await page.locator('body').innerText()).slice(0, 400)
      console.log('SZ7 „Nie dodawaj minionych”:', said)
      await shot(page, 'SZ7-2-nie-dodawaj')
      expect(said).toMatch(/pominięto 8 \(minione\)|już minęły \(8\)/)
      expect(ofTpl(D1)).toHaveLength(0)
      expect(ofTpl(D2)).toHaveLength(0)

      await pick()
      await confirm.getByTestId('template-apply-confirm-ok').click()
      await expect(line).toContainText('dodano 8 bloków (w tym 8 zrealizowanych)', { timeout: 15_000 })
      console.log('SZ7/SZ8 „Dodaj jako zrealizowane”:', await line.textContent())
      await expect.poll(() => [ofTpl(D1).length, ofTpl(D2).length], { timeout: 15_000 }).toEqual([4, 4])
      await expect.poll(() => [doneEnds(D1).length, doneEnds(D2).length], { timeout: 15_000 }).toEqual([4, 4])
      expect(ofTpl(D1).map((b) => b.startMin).sort((a, b) => a! - b!)).toEqual([480, 540, 690, 1140])
      await shot(page, 'SZ7-3-dodaj-zrealizowane')
      // Kalendarz – podgląd tych dni.
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toBeVisible()
      await shot(page, 'SZ7-4-kalendarz')
      await page.getByTestId(`day-${D1}`).click()
      await page.waitForTimeout(800)
      await shot(page, 'SZ7-5-dzien-miniony')
      await openTemplate(page, 'Plan')
      await page.getByTestId('group-line-template-undo').click()
      await expect.poll(() => [ofTpl(D1).length, ofTpl(D2).length], { timeout: 15_000 }).toEqual([0, 0])
      const undone = (date: string) => new Set(logOf(dir, date).filter((x) => x.k === 'undo').map((x) => String(x.target)))
      await expect.poll(() => [doneEnds(D1).every((x) => undone(D1).has(String(x.id))), doneEnds(D2).every((x) => undone(D2).has(String(x.id)))], { timeout: 20_000 }).toEqual([true, true])
      console.log('SZ7 po „Cofnij” – fakty cofnięte w obu dniach')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SZ5 blok szablonu w czasie Twojego biegu – pominięty „w tym czasie coś trwało”, Twój bieg bez zmian', async () => {
  test.setTimeout(400_000)
  const dir = tmp('sz5run')
  const AT8 = Date.parse('2026-11-17T07:00:00Z')
  seedAwake(dir, [blk('own', 8, 0, 30)], { at: AT8 })
  write(dir, paths.record('template', PLAN.id), templateJson(PLAN))
  // Rano: Twój blok biegnie 08:00 → ok. 08:01.
  {
    const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir }, now: AT8 })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 })
        await expect(page.getByTestId('block-own')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('block-own').click()
        await page.getByTestId('block-timer-start').click({ timeout: 15_000 })
        await expect(page.getByTestId('block-pause')).toBeVisible({ timeout: 15_000 })
        await page.waitForTimeout(65_000)
        await page.getByTestId('block-pause').click()
        await page.waitForTimeout(1500)
      })
    } finally {
      await app.close()
    }
  }
  const ownEvents = () => logOf(dir, TODAY).filter((x) => x.block === 'own').map((x) => `${x.k}`)
  const ownBefore = ownEvents()
  console.log('SZ5 bieg rano:', ownBefore)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: NOW })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 })
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openTemplate(page, 'Plan')
      await page.getByTestId('template-apply').click()
      await page.getByTestId('template-apply-today').click()
      await page.getByTestId('template-apply-confirm-ok').click()
      const mode = page.getByTestId('template-apply-mode')
      await page.waitForTimeout(1000)
      if (await mode.isVisible()) {
        console.log('SZ5 pytanie kolizji:', await mode.textContent())
        await mode.getByTestId('template-apply-fill').click()
      }
      const line = page.getByTestId('group-line-template')
      await expect(line).toContainText('dodano', { timeout: 15_000 })
      console.log('SZ5 linia z biegiem rano:', await line.textContent())
      await shot(page, 'SZ5-5-w-tym-czasie-cos-trwalo')
      await expect(line).toContainText('w tym czasie coś trwało')
      const ids = planned(dir, TODAY).map((b) => b.id)
      expect(ids).not.toContain(templateBlockId(TODAY, 'plan', 'r1'))
      expect(ids).toContain('own')
      expect(ownEvents()).toEqual(ownBefore)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
