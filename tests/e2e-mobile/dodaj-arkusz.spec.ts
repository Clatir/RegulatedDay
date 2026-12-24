// D1125 on the phone: the sheet „Dodaj” of the menu – under the field „Dziś · Jutro · 15 min · 30 min · Ważne” (a button writes the word of the
// title), „Do Skrzynki” and „Na oś · HH:MM” (the free place counted again at the save), with an empty field „Prośba teraz” and „+ Blok”. Every
// button at least 44 to a finger, nothing wider than the screen at 390 and 320 px and at the text size 130 %, the saves over the keyboard.
// Run after `npm run build:mobile:e2e`. `RD_SHOTS=<folder>` saves the states.
import type { Locator, Page } from '@playwright/test'
import { paths } from '../../src/shared/data/paths'
import { shiftDate } from '../../src/shared/shiftDate'
import { runDayAt, TEST_MINUTE } from '../helpers/testClock'
import { pinClock } from './clock'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = process.env.RD_SHOTS

let srv: PhoneServer
let today: string

/** 15:00 of the day; `busy` – a block from 15:00 to 16:00 (the nearest free place is then 16:00), else the day is free. */
async function open(page: Page, busy = false): Promise<void> {
  // The keyboard of the test (as `belka-klawiatura.spec.ts`): the visual viewport shorter by the given height.
  await page.addInitScript(() => {
    let kb = 0
    const vv = window.visualViewport!
    Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight - kb })
    ;(window as unknown as { __setKb(px: number): void }).__setKb = (px: number) => {
      kb = px
      vv.dispatchEvent(new Event('resize'))
    }
  })
  srv = await startPhoneServer()
  const now = runDayAt(TEST_MINUTE)
  const taken = { id: 'busy', categoryId: 'work.analysis', startMin: 15 * 60, durationMin: 60, pinned: false, anchor: null, origin: 'user', name: 'Zajęte' }
  today = seedDrive(srv.drive, FOLDER, { today: busy ? [taken] : [] }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.71.0' }, now).today
  const rd = JSON.parse(srv.drive.read(`${FOLDER}/rd.json`)!) as Record<string, unknown>
  srv.drive.put(`${FOLDER}/rd.json`, JSON.stringify({ ...rd, people: [{ id: 'ola', name: 'Ola', archived: false }, { id: 'marek', name: 'Marek', archived: false }, { id: 'ania', name: 'Ciocia Ania', archived: false }] }))
  await pinClock(page, now)
  await page.addInitScript((cfg) => void ((window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg), { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.71.0', clientId: CLIENT })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('day-add')).toBeVisible()
}

test.afterEach(async () => {
  await srv?.close()
})

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/dodaj-${name}.png` })
}

const setKeyboard = (page: Page, px: number) => page.evaluate((h) => (window as unknown as { __setKb(px: number): void }).__setKb(h), px)

/** Every one takes a finger 44 high (in „Gęsta” it looks 30 and reaches out, D898), lies within the screen's width and cuts no word. */
async function fits(page: Page, all: Locator): Promise<void> {
  const width = await page.evaluate(() => window.innerWidth)
  for (const el of await all.all()) {
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const found = await el.evaluate((e) => {
      const r = e.getBoundingClientRect()
      const x = r.left + r.width / 2
      const mid = r.top + r.height / 2
      // The words as drawn (not the scroll size: „Gęsta” reaches a narrow button out with a pseudo-element).
      const words = document.createRange()
      words.selectNodeContents(e)
      const w = words.getBoundingClientRect()
      return { left: r.left, right: r.right, reach: [-21, 0, 21].map((dy) => e.contains(document.elementFromPoint(x, mid + dy))), cut: w.left < r.left - 0.5 || w.right > r.right + 0.5 }
    })
    expect(found.left).toBeGreaterThanOrEqual(0)
    expect(found.right).toBeLessThanOrEqual(width + 0.5)
    expect({ reach: found.reach, cut: found.cut }, await el.textContent() ?? '').toEqual({ reach: [true, true, true], cut: false })
  }
}

/** However far the sheet is scrolled, no row of it shows in the strip between the saves and the sheet's bottom edge. */
async function nothingUnderSaves(quick: Locator): Promise<void> {
  const seen = await quick.getByRole('dialog').evaluate((dialog) => {
    const save = dialog.querySelector('[data-testid="quick-save"]')!
    let box = save.parentElement!
    while (getComputedStyle(box).overflowY !== 'auto') box = box.parentElement!
    const found = new Set<string>()
    for (let top = 0; top <= box.scrollHeight - box.clientHeight; top += 4) {
      box.scrollTop = top
      const from = save.getBoundingClientRect().bottom + 1
      for (let y = from; y < dialog.getBoundingClientRect().bottom - 1; y += 2)
        for (let x = 6; x < window.innerWidth; x += 12) {
          const row = document.elementFromPoint(x, y)?.closest('[data-testid]')
          if (row && row.closest('[data-testid="quick"]') && row.getAttribute('data-testid') !== 'quick') found.add(row.getAttribute('data-testid')!)
        }
    }
    box.scrollTop = 0
    return { room: box.scrollHeight - box.clientHeight, found: [...found] }
  })
  // A row can come out below only when more is scrolled than the saves are high.
  expect(seen.room).toBeGreaterThan(60)
  expect(seen.found).toEqual([])
}

type Sprawa = { id: string; kind?: string; title?: string; priority?: string | null; estimateMin?: number; doDate?: string | null; day?: string | null; block?: string | null }
const sprawy = () => srv.drive.files(`${FOLDER}/requests`).map((name) => JSON.parse(srv.drive.read(`${FOLDER}/requests/${name}`)!) as Sprawa)
const dayBlocks = () => (JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`)!) as { blocks?: Array<{ id: string; startMin?: number; durationMin?: number; task?: string }> }).blocks ?? []
const tomorrow = () => new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

const openSheet = async (page: Page) => {
  await page.getByTestId('phone-nav-quick').click()
  const quick = page.getByTestId('phone-quick-sheet')
  await expect(quick).toBeVisible()
  await expect(quick.getByRole('heading', { name: 'Dodaj' })).toBeVisible()
  return quick
}

test('arkusz „Dodaj”: przyciski piszą słowa tytułu, „Ważne” i „Do Skrzynki”; klawiatura – zapisy nad nią, pole nie skacze', async ({ page }) => {
  await open(page, true)
  const quick = await openSheet(page)
  await shot(page, 'pusty-390')
  const title = quick.getByTestId('quick-title')
  await title.focus()
  await setKeyboard(page, 336)
  const vh = page.viewportSize()!.height
  await expect.poll(async () => (await quick.getByRole('dialog').boundingBox())!.y + (await quick.getByRole('dialog').boundingBox())!.height).toBeLessThanOrEqual(vh - 336)
  const before = (await title.boundingBox())!.y
  await title.pressSequentially('Kupić baterie')
  // The first letter brought the buttons; the field stayed where it was.
  expect((await title.boundingBox())!.y).toBe(before)
  await quick.getByTestId('quick-chip-tomorrow').click()
  await quick.getByTestId('quick-chip-15').click()
  await quick.getByTestId('quick-chip-important').click()
  await expect(title).toHaveValue('Kupić baterie @jutro 15m')
  // The cursor stayed in the title, before the words: what is typed next is the title, and the words stay words.
  await title.pressSequentially(' AA')
  await expect(title).toHaveValue('Kupić baterie AA @jutro 15m')
  for (let i = 0; i < 3; i++) await title.press('Backspace')
  await expect(title).toHaveValue('Kupić baterie @jutro 15m')
  // Today the place after the block taken; „Jutro” – the first free place of tomorrow.
  await expect(quick.getByTestId('quick-axis')).toHaveText(/^Na oś · \d\d:\d\d$/)
  await quick.getByTestId('quick-chip-today').click()
  await expect(quick.getByTestId('quick-axis')).toHaveText('Na oś · 16:00')
  await quick.getByTestId('quick-chip-tomorrow').click()
  await expect(title).toBeFocused()
  await expect(quick.getByTestId('quick-preview')).toHaveText('Wykonać: jutro · 15 min · ważne')
  for (const id of ['quick-chip-tomorrow', 'quick-chip-15', 'quick-chip-important']) await expect(quick.getByTestId(id)).toHaveAttribute('aria-pressed', 'true')
  expect((await title.boundingBox())!.y).toBe(before)
  for (const id of ['quick-save', 'quick-axis']) {
    const b = (await quick.getByTestId(id).boundingBox())!
    expect(b.height).toBeGreaterThanOrEqual(44)
    expect(b.y + b.height).toBeLessThanOrEqual(vh - 336)
  }
  await fits(page, quick.locator('[data-testid="quick-chips"] button, [data-testid="quick-save"], [data-testid="quick-axis"]'))
  await shot(page, 'wpisane-klawiatura-390')
  await setKeyboard(page, 0)
  await quick.getByTestId('quick-save').click()
  await expect(quick).toHaveCount(0)
  await expect.poll(() => sprawy().map((s) => [s.title, s.priority, s.estimateMin, s.doDate, s.block]), { timeout: 30_000 }).toEqual([['Kupić baterie', 'p2', 15, tomorrow(), null]])
})

test('arkusz „Dodaj”: po spacji klawiatury dalej pisze się nowe słowo; godzina nocy zostaje przy zmianie dnia; miniona godzina wyłącza „Na oś”', async ({ page }) => {
  await open(page)
  const quick = await openSheet(page)
  const title = quick.getByTestId('quick-title')
  // The iPhone's keyboard writes a space after a word taken from its bar.
  await title.pressSequentially('Kupić ')
  await quick.getByTestId('quick-chip-tomorrow').click()
  await title.pressSequentially('baterie')
  await expect(title).toHaveValue('Kupić baterie @jutro')
  await title.fill('Zadzwonić @jutro 09:00')
  await expect(quick.getByTestId('quick-axis')).toBeEnabled()
  await quick.getByTestId('quick-chip-today').click()
  await expect(title).toHaveValue('Zadzwonić @dziś 09:00')
  await expect(quick.getByTestId('quick-axis')).toBeDisabled()
  await expect(quick.getByTestId('quick-preview')).toHaveText('Wykonać: dziś 09:00 · nie stanie na osi: ta godzina już minęła')
  await shot(page, 'miniona-390')
  await title.fill('Zadzwonić @jutro 01:00')
  await quick.getByTestId('quick-chip-today').click()
  await expect(title).toHaveValue('Zadzwonić @dziś 01:00')
  await expect(quick.getByTestId('quick-axis')).toHaveText('Na oś · 01:00 +1')
  await quick.getByTestId('quick-axis').click()
  await expect(quick).toHaveCount(0)
  await expect.poll(() => sprawy().map((s) => [s.title, s.doDate]), { timeout: 30_000 }).toEqual([['Zadzwonić', today]])
  await expect.poll(() => dayBlocks().filter((b) => b.task).map((b) => b.startMin), { timeout: 30_000 }).toEqual([25 * 60])
})

test('arkusz „Dodaj”: „Na oś · HH:MM” – wolne miejsce liczone od nowa przy zapisie; dymek z „Cofnij” zdejmuje sprawę i blok', async ({ page }) => {
  await open(page)
  const quick = await openSheet(page)
  await quick.getByTestId('quick-title').fill('Zadzwonić do banku')
  await expect(quick.getByTestId('quick-axis')).toHaveText('Na oś · 15:15')
  await shot(page, 'na-os-390')
  // An hour and a half goes by with the sheet open – the label has not counted again yet, the save does (16:31: the next quarter is 16:45).
  await page.evaluate(() => void delete (Date as { rdShift?: number }).rdShift)
  await page.evaluate(shiftDate, 91 * 60_000)
  await quick.getByTestId('quick-axis').click()
  await expect(quick).toHaveCount(0)
  const said = page.locator('[data-toast]').filter({ hasText: 'Dodano na oś: Zadzwonić do banku – dziś 16:45' })
  await expect(said).toBeVisible()
  await shot(page, 'na-os-dymek-390')
  await expect.poll(() => dayBlocks().filter((b) => b.task).map((b) => [b.startMin, b.durationMin]), { timeout: 30_000 }).toEqual([[16 * 60 + 45, 30]])
  await expect.poll(() => sprawy().map((s) => [s.title, s.day]), { timeout: 30_000 }).toEqual([['Zadzwonić do banku', today]])
  await said.getByRole('button', { name: 'Cofnij' }).click()
  await expect.poll(() => sprawy().length, { timeout: 30_000 }).toBe(0)
  await expect.poll(() => dayBlocks(), { timeout: 30_000 }).toEqual([])
})

test('arkusz „Dodaj” z pustym polem: „Prośba teraz” zaczyna prośbę, „+ Blok” otwiera nowy blok w „Dziś”', async ({ page }) => {
  await open(page)
  let quick = await openSheet(page)
  await expect(quick.getByTestId('quick-save')).toHaveCount(0)
  await fits(page, quick.locator('[data-testid="quick-now"] button, [data-testid="quick-block"]'))
  await quick.getByTestId('quick-now-ola').click()
  await expect(quick).toHaveCount(0)
  await expect(page.getByTestId('bar-phone-line')).toContainText('Ola')
  await shot(page, 'prosba-teraz-390')
  // From „Więcej” too: „+ Blok” goes to „Dziś” with the draft open.
  await page.getByTestId('phone-nav-more').click()
  quick = await openSheet(page)
  await quick.getByTestId('quick-block').click()
  await expect(quick).toHaveCount(0)
  await expect(page.getByTestId('block-draft-add')).toBeVisible()
  await shot(page, 'nowy-blok-390')
  await page.getByTestId('block-draft-discard').click()
  // „inna…” – the screen of requests, as on the bar.
  quick = await openSheet(page)
  await quick.getByTestId('quick-now-other').click()
  await expect(quick).toHaveCount(0)
  await expect(page.getByTestId('requests')).toBeVisible()
})

test('„Prośba teraz” z „Więcej”: linii paska tam nie widać, więc mówi o tym dymek z „Cofnij”', async ({ page }) => {
  await open(page)
  await page.getByTestId('phone-nav-more').click()
  const quick = await openSheet(page)
  await quick.getByTestId('quick-now-ola').click()
  await expect(quick).toHaveCount(0)
  const said = page.getByTestId('toast').filter({ hasText: 'Ola' })
  await expect(said).toBeVisible()
  await said.getByRole('button', { name: 'Cofnij' }).click()
  await expect(said).toHaveCount(0)
  await page.getByTestId('phone-nav-today').click()
  await expect(page.getByTestId('bar-phone-line')).toBeVisible()
  await expect(page.getByTestId('bar-phone-line')).not.toContainText('Ola')
})

test('arkusz „Dodaj” 320 px i tekst 130 %: wszystkie przyciski w całości, po 44 pod palcem, zapisy nad klawiaturą', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page)
  let quick = await openSheet(page)
  await fits(page, quick.locator('[data-testid="quick-now"] button, [data-testid="quick-block"]'))
  await shot(page, 'pusty-320')
  await quick.getByTestId('quick-title').focus()
  await setKeyboard(page, 260)
  await quick.getByTestId('quick-title').fill('Kupić baterie @jutro 15:00')
  await fits(page, quick.locator('[data-testid="quick-chips"] button'))
  for (const id of ['quick-save', 'quick-axis']) {
    const b = (await quick.getByTestId(id).boundingBox())!
    expect(b.y + b.height).toBeLessThanOrEqual(568 - 260)
  }
  await fits(page, quick.locator('[data-testid="quick-save"], [data-testid="quick-axis"]'))
  await shot(page, 'wpisane-klawiatura-320')
  // A request with the people's buttons – more rows than fit: they scroll, the saves stay over the keyboard.
  await quick.getByTestId('quick-title').fill('Ciocia Ania: sprawdzić umowę 10m @jutro')
  await expect(quick.getByTestId('quick-people')).toBeAttached()
  const b = (await quick.getByTestId('quick-axis').boundingBox())!
  expect(b.y + b.height).toBeLessThanOrEqual(568 - 260)
  // A higher keyboard (its bar of words): more of the sheet scrolls under the saves.
  await setKeyboard(page, 360)
  await expect.poll(async () => {
    const d = (await quick.getByRole('dialog').boundingBox())!
    return d.y + d.height
  }).toBeLessThanOrEqual(568 - 360)
  const saves = (await quick.getByTestId('quick-save').boundingBox())!
  expect(saves.y + saves.height).toBeLessThanOrEqual(568 - 360)
  await nothingUnderSaves(quick)
  await setKeyboard(page, 260)
  await fits(page, quick.locator('[data-testid="quick-people"] button, [data-testid="quick-axis"]'))
  await shot(page, 'prosba-klawiatura-320')
  await setKeyboard(page, 0)
  await quick.getByTestId('quick-title').fill('')
  await quick.getByTestId('phone-quick-close').click()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await page.getByTestId('phone-nav-today').click()
  quick = await openSheet(page)
  await fits(page, quick.locator('[data-testid="quick-now"] button, [data-testid="quick-block"]'))
  await shot(page, 'pusty-130')
  await quick.getByTestId('quick-title').fill('Kupić baterie @jutro')
  await fits(page, quick.locator('[data-testid="quick-chips"] button, [data-testid="quick-save"], [data-testid="quick-axis"]'))
  await shot(page, 'wpisane-130')
})
