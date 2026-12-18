/**
 * Przyklejone pasy B+ nad osią „Dziś” komputera (T5717) po przeglądzie 6a:
 * - T5852: oś jest jedną warstwą pod pasami – etykieta kosztu (z-20) i uchwyt krawędzi (z-30) kafla schowanego pod pasami nie wychodzą nad nie
 *   (nie widać ich i nie łapią wskaźnika – klik w pas nie zaczyna zmiany długości niewidocznego bloku);
 * - T5850: fokus klawiatury (D1011, ↑ / ↓) na kaflu pod pasami przewija dzień tak, że kafel stoi pod nimi (`scroll-margin-top` kafla = wysokość pasów).
 * Bloki zasiane od teraz (niezaczęte, ruchome – mają krawędzie); zegar aplikacji stoi na 15:00 dnia logicznego (ZT1) – pod blokami zawsze jest dzień
 * do przewinięcia, test nie zależy od godziny biegu.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { paths } from '../../src/shared/data/paths'
import { logicalDayOf, logicalMinuteOf } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { runDayAt } from '../helpers/testClock'
import { launch, withMainLog } from './app'

const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

/**
 * The room the day needs under the start of b1 (minutes of the axis, 1.1 px a minute): the deepest places asked for – the label of the cost 20 px over the
 * bottom of the bands, b1's bottom 10 px over it (b1's top about 65 px under the top of the view, the view 631 px high at 1280×800) – leave about 570 px
 * of the day under it; 540 min (594 px) with some to spare.
 */
const ROOM_UNDER_B1_MIN = 540
/** The end of the axis with the bedtime 03:59 (the bedtime + 30 min). */
const AXIS_END_MIN = 27 * 60 + 59 + 30

/** Dziś (dzień chwili `now` – zegara aplikacji): dwa bloki po 60 min od najbliższych pełnych 5 min za 20 min (przerwa 15 min). */
function seed(dir: string, now: number): void {
  const today = logicalDayOf(now)
  const from = Math.ceil((logicalMinuteOf(today, now) + 20) / 5) * 5
  // The app's clock stands at 15:00 – b1 at 15:20 leaves the day under it to scroll under the bands (a guard against a clock moved later).
  if (from + ROOM_UNDER_B1_MIN > AXIS_END_MIN) throw new Error(`b1 o ${from} min – pod nim za mało dnia do przewinięcia pod pasy`)
  // The bedtime 03:59 lengthens the axis to 04:29 – the room to scroll b1 under the bands at any hour of the day. The bedtime is also never later than
  // tomorrow's wake less the sleep (8 h): tomorrow's own wake 12:00 (else its type's – 06:00 on a working day, the axis ended at 22:30 and from the
  // afternoon on b1 could not get under the bands).
  write(dir, paths.day(addDays(today, 1)), { schema: 1, date: addDays(today, 1), wakeMin: 12 * 60 })
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const records = firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, now, 'seed')
  for (const r of records) write(dir, r.rel, r.value)
  const b = (id: string, start: number, cat: string, name: string) => ({ id, categoryId: cat, startMin: start, durationMin: 60, fixed: false, name })
  write(dir, paths.day(today), {
    schema: 1,
    date: today,
    dayType: 'zwykly',
    wakeMin: 4 * 60,
    sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])),
    blocks: [b('b1', from, 'analiza', 'Raport tygodniowy'), b('b2', from + 75, 'nauka', 'Kurs angielskiego')]
  })
}

async function start(): Promise<{ app: Awaited<ReturnType<typeof launch>>['app']; page: Page; userData: string }> {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-pasy-'))
  const now = runDayAt()
  seed(dataDir, now)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dataDir, RD_WORK_AREA: '1280x800' }, now })
  return { app, page, userData }
}

/** The day scrolled by `dy` px (the page's own scroll – no wheel, no mouse over it). */
const scrollBy = (page: Page, dy: number) => page.getByTestId('day-scroll').evaluate((el, d) => void (el.scrollTop += d), dy)
const box = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!
/** What the screen has at (x, y): inside the bands B+ or not, and the test id nearest to it. */
const hit = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => {
    const el = document.elementFromPoint(px!, py!)
    return { bands: el?.closest('[data-testid="energy-bands"]') != null, id: el?.closest<HTMLElement>('[data-testid]')?.dataset.testid ?? null }
  }, [x, y])

/** Puts the point `y` of the screen (an element's middle) `under` px over the bottom of the stuck bands; returns the bands' box. */
async function underBands(page: Page, y: () => Promise<number>, under: number) {
  // First the tile at the top of the day – the bands are stuck there for sure; then the rest of the way.
  const view = await box(page, 'day-scroll')
  await scrollBy(page, (await y()) - view.y)
  const bands = await box(page, 'energy-bands')
  expect(Math.abs(bands.y - view.y)).toBeLessThan(2)
  await scrollBy(page, (await y()) - (bands.y + bands.height - under))
  return bands
}

test('T5852: etykieta kosztu i uchwyt krawędzi kafla schowanego pod pasami B+ nie wychodzą nad pasy', async () => {
  const { app, page, userData } = await start()
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('energy-bands')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('block-b1-edge-top')).toBeAttached({ timeout: 30_000 })
      // Uchwyt górnej krawędzi 30 px nad dolną krawędzią przyklejonych pasów.
      const edge = async () => {
        const e = await box(page, 'block-b1-edge-top')
        return e.y + e.height / 2
      }
      await underBands(page, edge, 30)
      const e = await box(page, 'block-b1-edge-top')
      expect(await hit(page, e.x + e.width / 2, e.y + e.height / 2)).toMatchObject({ bands: true })
      // Etykieta kosztu w rogu kafla 20 px nad dolną krawędzią pasów.
      const cost = page.getByTestId('block-b1-cost')
      await expect(cost).toBeVisible()
      const costY = async () => {
        const c = (await cost.boundingBox())!
        return c.y + c.height / 2
      }
      await underBands(page, costY, 20)
      const c = (await cost.boundingBox())!
      expect(await hit(page, c.x + c.width / 2, c.y + c.height / 2)).toMatchObject({ bands: true })
    })
  } finally {
    await app.close()
  }
})

test('T5850: ↑ na kaflu niesie fokus na kafel schowany pod pasami B+ – dzień przewija się tak, że kafel stoi pod pasami', async () => {
  const { app, page, userData } = await start()
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('energy-bands')).toBeVisible({ timeout: 30_000 })
      const b1 = page.getByTestId('block-b1')
      const b2 = page.getByTestId('block-b2')
      await expect(b2).toBeVisible({ timeout: 30_000 })
      await b2.focus()
      // b1 cały pod pasami (jego dół 10 px nad ich dolną krawędzią), b2 widoczny pod nimi.
      const bottom = async () => {
        const r = (await b1.boundingBox())!
        return r.y + r.height
      }
      const bands = await underBands(page, bottom, 10)
      expect(await hit(page, (await box(page, 'block-b1')).x + 20, (await box(page, 'block-b1')).y + 20)).toMatchObject({ bands: true })
      await page.keyboard.press('ArrowUp')
      await expect(b1).toBeFocused()
      await expect(b1).toHaveAttribute('data-selected', 'true')
      // Kafel z fokusem stoi pod pasami – cały widoczny, nic go nie zasłania.
      await expect.poll(async () => (await b1.boundingBox())!.y).toBeGreaterThanOrEqual(bands.y + bands.height - 1)
      const r = (await b1.boundingBox())!
      expect(await hit(page, r.x + 20, r.y + r.height / 2)).toMatchObject({ bands: false, id: expect.stringMatching(/^block-b1/) })
    })
  } finally {
    await app.close()
  }
})
