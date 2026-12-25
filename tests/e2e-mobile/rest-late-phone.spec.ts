// D1115: telefon – „Spotkanie” zaczęte 20 min później nachodzi na „Obiad”: w wierszu pod zwiniętą linią „Teraz” stoi „Nachodzi na „Obiad” · Przesuń resztę o 20 min”
// (ta sama liczba co w „Dziś”), bez „trwa dłużej niż plan”. Dotknięcie przesuwa resztę dnia, wiersz mówi, co zrobiło, z „Cofnij”, a ono oddaje plan w całości. Rozwinięty
// pasek ma tę samą linię. Przy 320 i 390 px, też z tekstem 130 %, nic nie jest ucięte, a przycisk ma pole dotyku 44 px.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { placeLogical } from '../../src/shared/time/day'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'
import { press } from './touch'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'
const SHOTS = 'test-results/mobile-rest-late'

async function late(page: Page, o: { width: number; text?: string; next?: string }) {
  if (o.text) await page.addInitScript((v) => localStorage.setItem('rd.phone.textSize', v), o.text)
  const { srv, today } = await openPhone(page, { hour: 13 + 24 / 60, seed: 'empty', viewport: { width: o.width, height: 780 } })
  const put = (rel: string, value: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(value, null, 2))
  const day = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as object
  const block = (id: string, categoryId: string, name: string, startMin: number, more: object = {}) => ({ id, categoryId, name, startMin, durationMin: 30, fixed: false, origin: 'user', ...more })
  put(paths.day(today), { ...day, blocks: [block('sp', 'inne', 'Spotkanie', 13 * 60), block('ob', 'posilek', o.next ?? 'Obiad', 13 * 60 + 30), block('an', 'analiza', 'Analiza', 15 * 60, { fixed: true })] })
  const at = placeLogical(today, 13 * 60 + 20)
  srv.drive.put(`${FOLDER}/${paths.log(today, 'seed')}`, `${JSON.stringify({ id: 'seed-0', c: 'seed', n: 0, l: at, t: at, day: today, dom: 'timer', v: 31, k: 'block.start', block: 'sp', at, bg: false, how: 'click', confirmUntil: null, planned: { categoryId: 'inne', variantId: null, durationMin: 30, fixed: false, costs: null } })}\n`)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await foldMorning(page)
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Skończyłem')
  // At 320 px with the text of 130 % the bottom menu is wider than the screen (its six 44 px places): the way to „Więcej” leaves the page moved aside – as it was before.
  await page.evaluate(() => window.scrollTo(0, window.scrollY))
  const starts = () => Object.fromEntries((JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as { blocks: Array<{ id: string; startMin: number }> }).blocks.map((b) => [b.id, b.startMin]))
  return { starts }
}

const row = (page: Page) => page.getByTestId('bar-phone-row')

/** Nothing of the row is cut nor beside the screen, its buttons take a finger in 44 px. */
async function whole(page: Page): Promise<void> {
  await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', 'on')
  const found = await row(page).evaluate((el) => {
    const width = document.documentElement.clientWidth
    const words = [...el.querySelectorAll<HTMLElement>('span, button')]
    const cut = words.filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent)
    const out = [el, ...words].filter((x) => x.getBoundingClientRect().left < -0.5 || x.getBoundingClientRect().right > width + 0.5).map((x) => x.textContent)
    const missed = [...el.querySelectorAll<HTMLElement>('button')].flatMap((b) => {
      const c = b.getBoundingClientRect()
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
      return [[0, 0], [0, -21], [0, 21], [-21, 0], [21, 0]].filter(([dx, dy]) => document.elementFromPoint(x + dx!, y + dy!)?.closest('button') !== b).map((d) => `${b.textContent} ${d.join()}`)
    })
    return { cut, out, missed }
  })
  expect(found).toEqual({ cut: [], out: [], missed: [] })
}

for (const o of [{ width: 390 }, { width: 320 }, { width: 390, text: '1.3' }, { width: 320, text: '1.3', next: 'Obiad z rodziną u babci na drugim końcu miasta' }]) {
  const name = `${o.width} px${o.text ? ', tekst 130 %' : ''}`
  test(`${name}: „Nachodzi na … · Przesuń resztę o 20 min” w wierszu → „Przesunięto … · Cofnij” → znów pytanie`, async ({ page }) => {
    const { starts } = await late(page, o)
    const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${o.width}${o.text ? '-130' : ''}-${n}.png` })
    const asked = `Nachodzi na „${o.next ?? 'Obiad'}”`
    await expect(row(page)).toContainText(asked)
    await expect(row(page).getByRole('button')).toHaveText('Przesuń resztę o 20 min')
    await expect(page.getByText('trwa dłużej niż plan')).toHaveCount(0)
    // One number: the line of „Dziś” over the axis.
    await expect(page.getByTestId('overrun-line-act')).toContainText('20 min')
    await whole(page)
    await shot('1-nachodzi')
    const before = starts()
    await press(row(page).getByRole('button'))
    await expect(row(page)).toContainText('Przesunięto 2 bloki')
    await expect(row(page).getByRole('button')).toHaveText('Cofnij')
    await expect(page.getByTestId('overrun-line-act')).toHaveCount(0)
    await whole(page)
    await shot('2-przesunieto')
    await expect.poll(starts, { timeout: 30_000 }).toEqual({ ...before, ob: before.ob! + 20, an: before.an! + 20 })
    await press(row(page).getByRole('button', { name: 'Cofnij' }))
    await expect(row(page)).toContainText(asked)
    await expect.poll(starts, { timeout: 30_000 }).toEqual(before)
    // The sheet „Teraz” (D1127) does not say it again: the row under the line keeps it.
    await page.getByTestId('bar-phone-open').click()
    await expect(page.getByTestId('phone-now')).toBeVisible()
    await expect(page.getByTestId('phone-now').getByTestId('bar-line-overlap:ob')).toHaveCount(0)
    await expect(row(page).getByTestId('bar-line-overlap:ob').getByRole('button')).toHaveText('Przesuń resztę o 20 min')
    await shot('3-rozwiniety')
  })
}
