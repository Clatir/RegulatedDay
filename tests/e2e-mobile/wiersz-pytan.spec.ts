// D1126: telefon – pod zwiniętą linią „Teraz” stoi jeden wiersz: po „Skończyłem” – „Skończono: … · Cofnij”, potem „Jak poszło: …?” z odpowiedziami jak na pasku, po
// odpowiedzi „…: jak zwykle · Cofnij” i po 10 s nic. Rutyna: „✓ Wszystkie” w wierszu, „Kroki ▸” rozwija pasek. Przy 320, 360, 390 i 430 px oraz przy tekście 130 %
// nic nie jest ucięte, a każdy przycisk ma pole dotyku 44 px; zaraz po pojawieniu się wiersza dotknięcie nie trafia w oś, która właśnie zjechała.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { newTask } from '../../src/shared/model/requests'
import { placeLogical } from '../../src/shared/time/day'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'
const SHOTS = 'test-results/mobile-wiersz-pytan'
/** Longer than the 10 s of a result. */
const RESULT = { timeout: 25_000 }

/** „Spotkanie” 13:00–13:30 begun on a computer, „Obiad” after it and work left at 15:00 (no „Koniec pracy?”); now 13:27 (before „Dalej?” asks). `routine` – „Spotkanie” is a routine of three steps, `task` – a block of a task. */
async function meeting(page: Page, o: { width: number; density?: 'dense' | 'normal'; text?: string; routine?: boolean; task?: boolean }) {
  if (o.text) await page.addInitScript((v) => localStorage.setItem('rd.phone.textSize', v), o.text)
  const { srv, today } = await openPhone(page, { hour: 13 + 27 / 60, seed: 'empty', viewport: { width: o.width, height: 780 }, ...(o.density ? { density: o.density } : {}) })
  const put = (rel: string, value: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(value, null, 2))
  const day = JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as object
  const block = (id: string, categoryId: string, name: string, startMin: number, more: object = {}) => ({ id, categoryId, name, startMin, durationMin: 30, fixed: false, origin: 'user', ...more })
  put(paths.day(today), { ...day, blocks: [block('sp', o.routine ? 'rutyny' : 'inne', o.routine ? 'Porządki po pracy' : 'Spotkanie', 13 * 60, o.routine ? { routine: 'r1' } : o.task ? { task: 'tk' } : {}), block('ob', 'posilek', 'Obiad', 13 * 60 + 30), block('an', 'analiza', 'Analiza', 15 * 60)] })
  if (o.routine) put(paths.record('routine', 'r1'), { schema: 1, id: 'r1', name: 'Porządki po pracy', normal: [{ id: 's1', name: 'kuchnia', min: 10 }, { id: 's2', name: 'zmywarka', min: 5 }, { id: 's3', name: 'pranie', min: 5 }], worse: [] })
  if (o.task) put(paths.record('request', 'tk'), { ...newTask('tk', Date.now(), today, { title: 'Napisać raport o sprzedaży', list: 'today', doDate: today })!, state: 'planned', day: today, block: 'sp', listDay: today })
  const at = placeLogical(today, 13 * 60)
  srv.drive.put(`${FOLDER}/${paths.log(today, 'seed')}`, `${JSON.stringify({ id: 'seed-0', c: 'seed', n: 0, l: at, t: at, day: today, dom: 'timer', v: 31, k: 'block.start', block: 'sp', at, bg: false, how: 'click', confirmUntil: null, planned: { categoryId: o.routine ? 'rutyny' : 'inne', variantId: null, durationMin: 30, fixed: false, costs: null } })}\n`)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await go(page, 'today')
  await foldMorning(page)
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Skończyłem')
  return { srv, today }
}

const row = (page: Page) => page.getByTestId('bar-phone-row')

/** Every button of the row: inside the row and the screen, its words whole, 44 px to touch (its reach too) – and no other button in that area. */
async function whole(page: Page): Promise<void> {
  // The row has just come: the finger is held off for a moment.
  await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', 'on')
  const found = await row(page).evaluate((el) => {
    const width = document.documentElement.clientWidth
    const words = [...el.querySelectorAll<HTMLElement>('span, button')]
    const cut = words.filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent)
    const out = [el, ...words].filter((x) => x.getBoundingClientRect().left < -0.5 || x.getBoundingClientRect().right > width + 0.5).map((x) => x.textContent)
    const missed = [...el.querySelectorAll<HTMLElement>('button')].flatMap((b) => {
      const c = b.getBoundingClientRect()
      const close = b.textContent === '×'
      const [x, y] = [c.x + c.width / 2, close ? c.y + 22 : c.y + c.height / 2]
      return [[0, 0], [0, -21], [0, 21], [-21, 0], [21, 0]].filter(([dx, dy]) => document.elementFromPoint(x + dx!, y + dy!)?.closest('button') !== b).map((d) => `${b.textContent} ${d.join()}`)
    })
    const head = el.closest('header')!
    return { cut, out, missed, wide: head.scrollWidth - head.clientWidth }
  })
  expect(found).toEqual({ cut: [], out: [], missed: [], wide: 0 })
}
const texts = (l: Locator) => l.getByRole('button').allTextContents()

for (const o of [{ width: 320 }, { width: 360 }, { width: 390 }, { width: 430 }, { width: 320, text: '1.3' }, { width: 390, text: '1.3' }, { width: 390, density: 'normal' as const }]) {
  const name = `${o.width} px${o.text ? ', tekst 130 %' : ''}${o.density ? ', „Zwykła”' : ''}`
  test(`${name}: „Skończyłem” → „Cofnij” → „Jak poszło?” → „Cofnij” → nic; nic nie ucięte, pola dotyku 44 px`, async ({ page }) => {
    await meeting(page, o)
    const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${o.width}${o.text ? '-130' : ''}${o.density ? '-zwykla' : ''}-${n}.png` })
    await expect(row(page)).toHaveCount(0)
    await page.getByTestId('bar-phone-main').tap()
    await expect(row(page)).toContainText('Skończono: Spotkanie')
    expect(await texts(row(page))).toEqual(['Cofnij'])
    await whole(page)
    await shot('1-skonczono')
    await expect(row(page)).toContainText('Jak poszło: Spotkanie?', RESULT)
    expect(await texts(row(page))).toEqual(['lżej', 'jak zwykle', 'ciężej', '×'])
    await whole(page)
    await shot('2-pytanie')
    // Nothing of the folded bar changed for it: no dot, the line still one row over the question.
    await expect(page.getByTestId('bar-phone-dot')).toHaveCount(0)
    expect((await page.getByTestId('bar-phone-line').boundingBox())!.y).toBeLessThan((await row(page).boundingBox())!.y)
    await row(page).getByRole('button', { name: 'jak zwykle' }).tap()
    await expect(row(page)).toContainText('Spotkanie: jak zwykle')
    expect(await texts(row(page))).toEqual(['Cofnij'])
    await whole(page)
    await shot('3-wynik')
    if (o.width !== 390 || o.text || o.density) return
    // Taken back – the question again; answered – the row stands its 10 s and goes.
    await row(page).getByRole('button', { name: 'Cofnij' }).tap()
    await expect(row(page)).toContainText('Jak poszło: Spotkanie?')
    await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', 'on')
    await row(page).getByRole('button', { name: 'ciężej' }).tap()
    await expect(row(page)).toContainText('Spotkanie: ciężej')
    await expect(row(page)).toHaveCount(0, RESULT)
    await shot('4-zwinieta')
  })
}

test('rutyna: „✓ Wszystkie” i „Kroki ▸” w wierszu – „Kroki ▸” otwiera arkusz „Teraz” na krokach (D1127), po zamknięciu wiersz pyta dalej', async ({ page }) => {
  await meeting(page, { width: 360, routine: true })
  // The bar asks of a routine from the start of its block to 3 h after its end – here with nothing else to ask; the line's button is still „Skończyłem”.
  await expect(row(page)).toContainText('Porządki po pracy')
  expect(await texts(row(page))).toEqual(['✓ Wszystkie', 'Kroki ▸'])
  await whole(page)
  await page.screenshot({ path: `${SHOTS}/rutyna.png` })
  await row(page).getByRole('button', { name: 'Kroki ▸' }).tap()
  await expect(page.getByTestId('phone-now').getByTestId('bar-routine-steps')).toContainText('zmywarka')
  // The line and the row stay over it (D1126).
  await expect(row(page)).toContainText('Porządki po pracy')
  await page.screenshot({ path: `${SHOTS}/rutyna-kroki.png` })
  await page.getByTestId('sheet-close').tap()
  await expect(page.getByTestId('phone-now')).toHaveCount(0)
  await row(page).getByRole('button', { name: '✓ Wszystkie' }).tap()
  await expect(row(page).getByRole('button', { name: 'Cofnij' })).toBeVisible()
  await whole(page)
  await page.screenshot({ path: `${SHOTS}/rutyna-wynik.png` })
})

test('„Skończyłem” bloku zadania na 320 px: „zadanie zrobione · Wraca na listę · Cofnij” pod linią, całe', async ({ page }) => {
  const { srv } = await meeting(page, { width: 320, task: true })
  const state = () => (JSON.parse(srv.drive.read(`${FOLDER}/${paths.record('request', 'tk')}`)!) as { state: string }).state
  await page.getByTestId('bar-phone-main').tap()
  await expect(row(page)).toContainText('zadanie zrobione')
  expect(await texts(row(page))).toEqual(['Wraca na listę', 'Cofnij'])
  await whole(page)
  await page.screenshot({ path: `${SHOTS}/zadanie.png` })
  await expect.poll(state, { timeout: 30_000 }).toBe('done')
})

test('wiersz się pojawia: oś właśnie zjechała, więc przez chwilę dotknięcie w nią nie trafia; potem jak zwykle', async ({ page }) => {
  await meeting(page, { width: 390 })
  // What a finger in the middle of the window's content meets – `MAIN` is the scrolling page alone, nothing on it –, also at the very moment the row comes.
  await page.evaluate(() => {
    const w = window as unknown as { __under: () => string | undefined; __held?: string }
    w.__under = () => {
      const r = document.querySelector('[data-testid="main-window"] main')!.getBoundingClientRect()
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.tagName
    }
    new MutationObserver(() => {
      if (document.documentElement.dataset.rowFresh === 'on') w.__held ??= w.__under()
    }).observe(document.documentElement, { attributes: true })
  })
  const under = () => page.evaluate(() => (window as unknown as { __under: () => string | undefined }).__under())
  expect(await under()).not.toBe('MAIN')
  await page.getByTestId('bar-phone-main').tap()
  await expect(row(page)).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __held?: string }).__held)).toBe('MAIN')
  await expect(page.locator('html')).not.toHaveAttribute('data-row-fresh', 'on')
  expect(await under()).not.toBe('MAIN')
})

test('otwarty arkusz bloku: wiersz pod linią się zmienia, a dotknięcia arkusza dalej trafiają w jego przyciski (T6483)', async ({ page }) => {
  await meeting(page, { width: 390 })
  const guard = (on: boolean) =>
    page.evaluate((v) => {
      if (v) document.documentElement.dataset.rowFresh = 'on'
      else delete document.documentElement.dataset.rowFresh
    }, on)
  // The guard as the row's change sets it, held for as long as the test needs: a sheet over the axis takes taps all the same.
  await page.getByTestId('block-ob').tap()
  const sheet = page.getByTestId('phone-block-sheet')
  await expect(sheet).toBeVisible()
  const hit = () =>
    page.evaluate(() => {
      const b = [...document.querySelectorAll<HTMLElement>('[data-testid="phone-block-sheet"] button')].find((x) => x.getBoundingClientRect().height > 20 && x.textContent)!
      const r = b.getBoundingClientRect()
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b
    })
  expect(await hit()).toBe(true)
  await guard(true)
  expect(await hit()).toBe(true)
  // Beside the sheet everything stays held: what is not the sheet's takes no tap.
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-testid="main-window"] main > *')].filter((x) => !x.matches('[data-testid="phone-block-sheet"]')).map((x) => getComputedStyle(x).pointerEvents))).toContain('none')
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="day-scroll"]')!).pointerEvents)).toBe('none')
  await guard(false)
})
