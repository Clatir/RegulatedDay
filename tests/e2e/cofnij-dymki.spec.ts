/**
 * Paczka C przeglądu intuicyjności (D975, D976, D959) na komputerze: przeniesienie bloku przeciągnięciem i zmiana długości krawędzią kończą się dymkiem
 * „co się stało · Cofnij” (klik i Ctrl+Z to ten sam krok, jeden raz); nałożenie na inny blok – sama linia nad osią, bez dymka; nowy dymek „Cofnij”
 * zastępuje stojący; odrzucona wartość pola – komunikat tylko pod polem, bez czerwonego dymka w rogu.
 * Bloki stoją jutro (dzień przyszły: przeciąganie jak dziś, bez zegara dnia bieżącego).
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { logicalClock } from '../../src/shared/format'
import { DEFAULT_SESSIONS } from '../../src/shared/model/settings'
import { addDays } from '../../src/shared/time/zone'
import { launch, openBlock, withMainLog } from './app'
import { seedAwake } from './seedAwake'

interface Seeded {
  dataDir: string
  tomorrowFile: string
}

const block = (id: string, name: string, startMin: number, durationMin: number) => ({ id, name, categoryId: 'inne', startMin, durationMin, fixed: false })

/** Jutro: dwa bloki (Raport 10:00–11:00, Notatki 13:00–14:00), bez sesji między nimi. */
function seed(): Seeded {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-cofnij-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  const rel = paths.day(tomorrow)
  mkdirSync(dirname(join(dataDir, rel)), { recursive: true })
  writeFileSync(
    join(dataDir, rel),
    JSON.stringify({ schema: 1, date: tomorrow, dayType: 'zwykly', wakeMin: 4 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: [block('raport', 'Raport', 600, 60), block('notatki', 'Notatki', 780, 60)] }, null, 2)
  )
  return { dataDir, tomorrowFile: join(dataDir, rel) }
}

const saved = (file: string, id: string) => (JSON.parse(readFileSync(file, 'utf8')) as { blocks: Array<{ id: string; startMin: number; durationMin: number }> }).blocks.find((b) => b.id === id)!

async function tomorrowOpen(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
  await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('day-next').click()
  await expect(page.getByTestId('day-title')).not.toContainText('Dziś')
  await expect(page.getByTestId('block-raport')).toBeVisible({ timeout: 15_000 })
}

/** Przeciągnięcie bloku o `dy` px (1,1 px na minutę) chwytem za jego górną część. */
async function drag(page: Page, id: string, dy: number): Promise<void> {
  const tile = page.getByTestId(`block-${id}`)
  await tile.scrollIntoViewIfNeeded()
  const box = (await tile.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 14)
  await page.mouse.down()
  await page.mouse.move(box.x + 40, box.y + 14 + dy / 2, { steps: 4 })
  await page.mouse.move(box.x + 40, box.y + 14 + dy, { steps: 4 })
  await page.mouse.up()
}

const toasts = (page: Page) => page.locator('[data-toast] [role="status"], [data-toast] [role="alert"]')

test('przeniesienie bloku na wolne miejsce (D975): dymek „Przeniesiono „Raport” na HH:MM · Cofnij”; klik „Cofnij” wraca, Ctrl+Z cofa ten sam krok raz', async () => {
  const { dataDir, tomorrowFile } = seed()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await tomorrowOpen(page)
      // 10:00 → about 11:00 (1 h = 66 px): free place, nothing under it.
      await drag(page, 'raport', 66)
      await expect.poll(() => saved(tomorrowFile, 'raport').startMin).not.toBe(600)
      const to = saved(tomorrowFile, 'raport').startMin
      const said = page.locator('[data-toast] [role="status"]').filter({ hasText: 'Przeniesiono' })
      await expect(said).toHaveCount(1)
      await expect(said).toContainText(`Przeniesiono „Raport” na ${logicalClock(to)}`)
      await expect(said.getByTestId('toast-action')).toHaveText('Cofnij')
      // No line over the axis – the message is all there is.
      await expect(page.getByTestId('group-line-today')).toHaveCount(0)
      await said.getByTestId('toast-action').click()
      await expect.poll(() => saved(tomorrowFile, 'raport').startMin).toBe(600)
      await expect(said).toHaveCount(0)
      // Ctrl+Z: the same step is gone from the stack once (the click above took it) – a second drag, then Ctrl+Z, takes just that one back.
      await drag(page, 'raport', 66)
      await expect.poll(() => saved(tomorrowFile, 'raport').startMin).not.toBe(600)
      await page.mouse.move(5, 5)
      await page.keyboard.press('Control+z')
      await expect.poll(() => saved(tomorrowFile, 'raport').startMin).toBe(600)
      await page.keyboard.press('Control+z')
      await expect.poll(() => saved(tomorrowFile, 'raport').startMin).toBe(600)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('zmiana długości krawędzią (D975): dymek „Zmieniono długość „Raport”: 10:00–11:30 · Cofnij”; drugi dymek „Cofnij” zastępuje pierwszy (D976)', async () => {
  const { dataDir, tomorrowFile } = seed()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await tomorrowOpen(page)
      const tile = page.getByTestId('block-raport')
      await openBlock(tile)
      await expect(page.getByTestId('block-raport-edge-end')).toBeVisible()
      await tile.scrollIntoViewIfNeeded()
      const r = (await tile.boundingBox())!
      await page.mouse.move(r.x + 40, r.y + r.height - 3)
      await page.mouse.down()
      await page.mouse.move(r.x + 40, r.y + r.height - 3 + 16, { steps: 3 })
      await page.mouse.move(r.x + 40, r.y + r.height - 3 + 33, { steps: 3 })
      await page.mouse.up()
      await expect.poll(() => saved(tomorrowFile, 'raport').durationMin).toBeGreaterThan(60)
      const len = saved(tomorrowFile, 'raport').durationMin
      const first = page.locator('[data-toast] [role="status"]').filter({ hasText: 'Zmieniono długość' })
      await expect(first).toHaveCount(1)
      await expect(first).toContainText(`Zmieniono długość „Raport”: ${logicalClock(600)}–${logicalClock(600 + len)}`)
      // One „Cofnij” at a time: a second change takes the place of the message standing.
      await drag(page, 'notatki', -66)
      await expect(page.locator('[data-toast] [role="status"]').filter({ hasText: 'Przeniesiono „Notatki”' })).toHaveCount(1)
      await expect(first).toHaveCount(0)
      await expect(page.locator('[data-toast]').getByTestId('toast-action')).toHaveCount(1)
      // The first change stays on the stack: Ctrl+Z twice takes both back.
      await page.mouse.move(5, 5)
      await page.keyboard.press('Control+z')
      await expect.poll(() => saved(tomorrowFile, 'notatki').startMin).toBe(780)
      // The file is written before the first step ends; Ctrl+Z pressed while a step runs is taken and does nothing (T2825) – press again
      // until the length is back (the stack holds nothing more, so a press too many takes nothing; T5327).
      await expect.poll(async () => {
        if (saved(tomorrowFile, 'raport').durationMin !== 60) await page.keyboard.press('Control+z')
        return saved(tomorrowFile, 'raport').durationMin
      }, { intervals: [300, 500, 1000] }).toBe(60)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('przeniesienie na inny blok (D708, D975): sama linia nad osią z „Cofnij”, bez drugiego dymka', async () => {
  const { dataDir, tomorrowFile } = seed()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await tomorrowOpen(page)
      // 10:00 → 13:00 (3 h = 198 px) lies on „Notatki” – the drop on its upper left part is no drop onto it (that is a parallel block), so go by a quarter lower.
      await drag(page, 'raport', 3 * 66 + 22)
      await expect.poll(() => saved(tomorrowFile, 'raport').startMin).toBeGreaterThan(600)
      await expect(page.getByTestId('group-line-today')).toBeVisible()
      await expect(page.getByTestId('group-line-today-undo')).toBeVisible()
      await expect(toasts(page).filter({ hasText: 'Przeniesiono „Raport”' })).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('odrzucona wartość pola (D959): komunikat tylko pod polem, bez czerwonego dymka w rogu okna', async () => {
  const { dataDir } = seed()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await tomorrowOpen(page)
      await openBlock(page.getByTestId('block-raport'))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const start = page.getByTestId('block-start')
      await start.fill('27:99')
      await start.press('Enter')
      await expect(page.getByTestId('block-start-error')).toBeVisible()
      await expect(page.getByTestId('block-start-error')).toHaveAttribute('role', 'alert')
      // No red message in the corner – the one under the field is the only one.
      // (A short wait: the old corner's message stood 6 s, so a long one would see it go.)
      await expect(page.locator('[data-toast] > *')).toHaveCount(0, { timeout: 1000 })
      // D981: the field going away is no way to say it – „po bloku” takes „Początek” away while the panel stands: nothing is said.
      await page.getByRole('radio', { name: 'po bloku' }).click()
      await expect(page.getByTestId('block-start')).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.locator('[data-toast] > *')).toHaveCount(0, { timeout: 1000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('odrzucona wartość pola panelu „Dziś” (D981): odmowa w zatwierdzeniu przez „Zamknij” – jeden czerwony dymek z czasem; powód, który już stał, i klik poza szkicem (panel zostaje) – bez dymka', async () => {
  const { dataDir } = seed()
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await tomorrowOpen(page)
      const said = page.locator('[data-toast] [role="alert"]')
      // The reason stood under the field already (Enter, the person read it): „Zamknij” says nothing more.
      await openBlock(page.getByTestId('block-raport'))
      const start = page.getByTestId('block-start')
      await start.fill('27:99')
      await start.press('Enter')
      await expect(page.getByTestId('block-start-error')).toBeVisible()
      const reason = ((await page.getByTestId('block-start-error').textContent()) ?? '').trim()
      expect(reason).not.toBe('')
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toBeHidden()
      await expect(said).toHaveCount(0, { timeout: 1000 })
      // The field refuses in the very commit of „Zamknij” (the press blurs it): the reason is said once, with a time.
      await openBlock(page.getByTestId('block-raport'))
      await page.getByTestId('block-start').fill('27:99')
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toBeHidden()
      await expect(said).toHaveCount(1)
      await expect(said.first()).toContainText(reason)
      await expect(said).toHaveCount(0, { timeout: 15_000 })
      // A draft left with a click away is saved and its panel stays as the block's panel – the field with its words under it: no red message.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await page.getByTestId('block-start').fill('27:99')
      await page.getByTestId('day-title').click()
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await expect(page.getByTestId('block-start-error')).toBeVisible()
      await expect(said).toHaveCount(0, { timeout: 1000 })
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
