// RD-pc19: the felt cost – the bar's „Jak poszło: <nazwa>?” (1.52.0-ZD.5, 1.53.0-DJ.4), the block's panel (ZD.6, DJ.5), the ritual's card
// (ZD.1, ZD.2, ZD.4, DJ.1, DJ.2, DJ.3) on one evening with four blocks that ran.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { logOf, pause, rawLog, setRitualFrom, shot, SHOTS } from './helpers'

const barText = async (page: Page) => (await page.getByTestId('bar-main').innerText()).replace(/\n/g, ' | ')

/** Starts block `id` from its panel, ~62 s of real time, „Skończyłem”. */
async function run(page: Page, id: string): Promise<void> {
  await openBlock(page.getByTestId(`block-${id}`))
  await page.getByTestId('block-timer-start').click()
  await pause(2500)
  // Past the day's boundary a start asks for a second click (the cost of the boundary) – the user's confirmation.
  if ((await page.getByTestId('block-timer-start').count()) > 0) {
    // Past the day's maximum a start asks „Potwierdź” in a toast (the cost of the boundary) – the user's confirmation.
    const confirm = page.getByTestId('toast-action').filter({ hasText: 'Potwierdź' }).last()
    console.log('start – potwierdzenie:', await page.getByTestId('toast').allInnerTexts())
    await confirm.click()
  }
  await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
  await page.keyboard.press('Escape')
  await pause(62_000)
  await page.getByTestId('bar-main').getByRole('button', { name: /^Skończyłem/ }).first().click()
  await pause(1200)
}

test('1.52.0-ZD.5 ZD.6 ZD.1 ZD.2 ZD.4, 1.53.0-DJ.1 DJ.2 DJ.3 DJ.4 DJ.5: pasek, panel bloku i karta rytuału', async () => {
  test.setTimeout(900_000)
  const at = runDayAt(20 * 60 + 50)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-felt-'))
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'a', categoryId: 'inne', startMin: 21 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Pisanie' },
      { id: 'b', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: 21 * 60 + 30, durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' },
      { id: 'c', categoryId: 'inne', startMin: 22 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Czytanie' },
      { id: 'd', categoryId: 'inne', startMin: 22 * 60 + 30, durationMin: 30, fixed: false, origin: 'user', name: 'Notatki' },
      { id: 'e', categoryId: 'inne', startMin: 26 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Późny' }
    ],
    { at, maxMin: 27 * 60 }
  )
  setRitualFrom(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  const soft: string[] = []
  const check = (ok: boolean, what: string) => {
    console.log(`${ok ? 'OK ' : 'ZLE'} ${what}`)
    if (!ok) soft.push(what)
  }
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      const main = page.getByTestId('bar-main')

      // ZD.5 / DJ.4: „Skończyłem” – „Jak poszło: Pisanie?” with „jak zwykle” chosen (the default).
      await run(page, 'a')
      await expect(main).toContainText('Jak poszło: Pisanie?', { timeout: 15_000 })
      console.log('ZD.5 pasek po końcu a:', await barText(page))
      const usual = page.getByTestId('bar-act-felt-usual')
      check((await usual.getAttribute('data-chosen')) === 'default', 'DJ.4: „jak zwykle” wyróżnione domyślnie')
      check((await page.getByTestId('bar-act-felt-skip').getAttribute('aria-label')) === 'Pomiń', 'ZD.5: „×” = Pomiń')
      await usual.hover()
      await pause(300)
      const usualBgHover = await usual.evaluate((e) => getComputedStyle(e).backgroundColor)
      const lighterBg = await page.getByTestId('bar-act-felt-lighter').evaluate((e) => getComputedStyle(e).backgroundColor)
      console.log('DJ.4 tło wyróżnionego (pod kursorem):', usualBgHover, 'zwykłego:', lighterBg)
      check(usualBgHover !== lighterBg, 'DJ.4: najechanie nie zdejmuje wyglądu wyróżnionego')
      await main.screenshot({ path: join(SHOTS, '1.53.0-DJ.4-01-pasek-jak-poszlo-domyslnie.png') })
      // „lżej” → „Pisanie: lżej · Zmień”; „Zmień” – the question again with „lżej” chosen.
      await page.getByTestId('bar-act-felt-lighter').click()
      await expect(main).toContainText('Pisanie: lżej', { timeout: 10_000 })
      console.log('ZD.5 pasek po „lżej”:', await barText(page))
      await main.screenshot({ path: join(SHOTS, '1.52.0-ZD.5-01-pasek-po-odpowiedzi.png') })
      await main.getByRole('button', { name: 'Zmień' }).click()
      await expect(main).toContainText('Jak poszło: Pisanie?', { timeout: 10_000 })
      check((await page.getByTestId('bar-act-felt-lighter').getAttribute('data-chosen')) === 'own', 'DJ.4: po „Zmień” wyróżnione „lżej”')
      await main.screenshot({ path: join(SHOTS, '1.53.0-DJ.4-02-po-zmien-lzej.png') })
      await page.getByTestId('bar-act-felt-lighter').click()
      await expect(main).toContainText('Pisanie: lżej', { timeout: 10_000 })
      // After ~10 s – nothing.
      await pause(11_500)
      console.log('ZD.5 pasek 11,5 s po odpowiedzi:', await barText(page))
      check(!(await main.innerText()).includes('Pisanie: lżej') && !(await main.innerText()).includes('Jak poszło: Pisanie'), 'ZD.5: po 10 s linia znika i nie wraca')

      // „×” – „Bez oceny – zapytam w rytuale. · Oceń jednak”.
      await run(page, 'b')
      await expect(main).toContainText('Jak poszło: Zakupy?', { timeout: 15_000 })
      await page.getByTestId('bar-act-felt-skip').click()
      await expect(main).toContainText('Bez oceny – zapytam w rytuale.', { timeout: 10_000 })
      check((await main.innerText()).includes('Oceń jednak'), 'ZD.5: „Oceń jednak” po „×”')
      await main.screenshot({ path: join(SHOTS, '1.52.0-ZD.5-02-pasek-po-pomin.png') })
      await pause(11_500)
      check(!(await main.innerText()).includes('Bez oceny') && !(await main.innerText()).includes('Jak poszło: Zakupy'), 'ZD.5: po „×” linia znika po 10 s')

      // Two ends in a row without an answer – only the last is asked.
      await run(page, 'c')
      await expect(main).toContainText('Jak poszło: Czytanie?', { timeout: 15_000 })
      await run(page, 'd')
      await expect(main).toContainText('Jak poszło: Notatki?', { timeout: 15_000 })
      const asks = ((await main.innerText()).match(/Jak poszło:/g) ?? []).length
      console.log('ZD.5 dwa końce pod rząd – pasek:', await barText(page))
      check(asks === 1 && !(await main.innerText()).includes('Czytanie?'), 'ZD.5: przy dwóch końcach pod rząd jedna linia o ostatni blok')
      await main.screenshot({ path: join(SHOTS, '1.52.0-ZD.5-03-dwa-konce-jedna-linia.png') })

      // ZD.6 / DJ.5: the block's panel.
      await openBlock(page.getByTestId('block-a'))
      const felt = page.getByTestId('block-felt')
      await expect(felt).toBeVisible({ timeout: 10_000 })
      console.log('ZD.6 panel a:', (await felt.innerText()).replace(/\n/g, ' | '))
      check((await felt.innerText()).includes('Jak poszło?'), 'ZD.6: wiersz „Jak poszło?”')
      check(/z paska \d\d:\d\d/.test(await page.getByTestId('block-felt-bar').innerText().catch(() => '')), 'ZD.6: „z paska HH:MM” przy ocenie z paska')
      check((await page.getByTestId('block-felt-lighter').getAttribute('aria-pressed')) === 'true', 'ZD.6: ocena z paska wybrana w panelu')
      await page.screenshot({ path: join(SHOTS, '1.52.0-ZD.6-01-panel-z-paska.png') })
      await page.keyboard.press('Escape')
      await openBlock(page.getByTestId('block-b'))
      await expect(felt).toBeVisible({ timeout: 10_000 })
      console.log('DJ.5 panel b:', (await felt.innerText()).replace(/\n/g, ' | '))
      check((await page.getByTestId('block-felt-usual').getAttribute('aria-pressed')) === 'true', 'DJ.5: domyślna „jak zwykle” wybrana')
      check((await page.getByTestId('block-felt-default').innerText().catch(() => '')) === 'domyślnie', 'DJ.5: dopisek „domyślnie”')
      await page.screenshot({ path: join(SHOTS, '1.53.0-DJ.5-01-panel-domyslnie.png') })
      // A click on „jak zwykle” saves it as yours (the note goes).
      await page.getByTestId('block-felt-usual').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'block.felt' && e.ids.includes('b')).at(-1)?.feel ?? null, { timeout: 10_000 }).toBe('usual')
      await expect(page.getByTestId('block-felt-default')).toHaveCount(0)
      // ZD.6: change, then the chosen again – taken off.
      await page.getByTestId('block-felt-heavier').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'block.felt' && e.ids.includes('b')).at(-1)?.feel ?? null, { timeout: 10_000 }).toBe('heavier')
      await page.getByTestId('block-felt-heavier').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'block.felt' && e.ids.includes('b')).at(-1)?.feel, { timeout: 10_000 }).toBe(null)
      await expect(page.getByTestId('block-felt-default')).toHaveText('domyślnie')
      console.log('ZD.6 po drugim kliknięciu:', (await felt.innerText()).replace(/\n/g, ' | '))
      await page.keyboard.press('Escape')
      // No row in the panel of a block not begun.
      await openBlock(page.getByTestId('block-e'))
      await pause(800)
      check((await page.getByTestId('block-felt').count()) === 0, 'ZD.6: brak wiersza w panelu niezaczętego bloku')
      await page.keyboard.press('Escape')
      // The block in panel: heavier for c (seen later in the ritual).
      await openBlock(page.getByTestId('block-c'))
      await page.getByTestId('block-felt-heavier').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'block.felt' && e.ids.includes('c')).at(-1)?.feel ?? null, { timeout: 10_000 }).toBe('heavier')
      await page.keyboard.press('Escape')
      check(!(await main.innerText()).includes('Jak poszło: Czytanie'), 'ZD.6: pasek o blok oceniony w panelu nie pyta')

      // The end of work – the ritual's card.
      await page.evaluate(() => window.rd.widgetAction('endWork'))
      const card = page.getByTestId('ritual')
      await expect(card).toBeVisible({ timeout: 15_000 })
      await card.scrollIntoViewIfNeeded()
      // DJ.1: „jak zwykle” looks chosen with „domyślnie”.
      check((await page.getByTestId('ritual-feel-day-usual').getAttribute('aria-pressed')) === 'true', 'DJ.1: „Jak zwykle” wybrane bez klikania')
      check((await page.getByTestId('ritual-feel-day-default').innerText().catch(() => '')) === 'domyślnie', 'DJ.1: dopisek „domyślnie” przy dniu')
      console.log('ZD.1 dzień:', (await page.getByTestId('ritual-day').innerText()).replace(/\n/g, ' | '))
      console.log('ZD.4 podpowiedź klawiszy:', (await page.getByTestId('ritual-keys').innerText().catch(() => '-')).replace(/\n/g, ' '))
      await card.screenshot({ path: join(SHOTS, '1.53.0-DJ.1-01-karta-domyslnie.png') })
      // Unfold: every row, then the blocks' list.
      await page.getByTestId('ritual-unfold').click()
      await expect(page.getByTestId('ritual-feel-unfold')).toHaveText('Rozwiń bloki ▸')
      console.log('ZD.1 notka bloków:', await page.getByTestId('ritual-feel-note').innerText())
      await page.getByTestId('ritual-feel-unfold').click()
      const item = (id: string) => page.locator(`[data-testid="ritual-feel-item"][data-item="${id}"]`)
      await expect(item('a')).toBeVisible()
      const rows = await page.getByTestId('ritual-feel-item').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\n/g, ' ')))
      console.log('ZD.2 wiersze:', JSON.stringify(rows))
      check(rows.length === 4, 'ZD.2: każdy blok, który biegł (4)')
      check(/z paska \d\d:\d\d/.test(await item('a').innerText()), 'ZD.2: „z paska HH:MM” przy bloku ocenionym na pasku')
      check((await item('a').getByTestId('ritual-feel-item-lighter').getAttribute('aria-pressed')) === 'true', 'ZD.6: ocena z paska widać w rytuale')
      check((await item('c').getByTestId('ritual-feel-item-heavier').getAttribute('aria-pressed')) === 'true', 'ZD.6: ocena z panelu widać w rytuale')
      check((await item('d').getByTestId('ritual-feel-item-usual').getAttribute('aria-pressed')) === 'true' && (await item('d').getByTestId('ritual-feel-item-default').count()) === 1, 'DJ.1: blok bez oceny – „jak zwykle” z dopiskiem')
      check(/\d\d:\d\d–\d\d:\d\d/.test(rows[0] ?? '') && (rows[1] ?? '').includes('Sprawy'), 'ZD.2: godziny, nazwa i kategoria w wierszu')
      const rated0 = await page.getByTestId('ritual-feel-rated').innerText()
      console.log('ZD.2 licznik:', rated0)
      check(rated0 === '2 z 4 bloków ocenione', 'ZD.2: „K z M bloków ocenione” się zgadza (2 z 4)')
      await card.screenshot({ path: join(SHOTS, '1.52.0-ZD.2-01-rozwiniete-bloki.png') })

      // ZD.2: two boxes (b, d) – „Zaznaczone: 2 →” – „lżej” – only those; again – taken off.
      await item('b').getByTestId('ritual-feel-check').click()
      await item('d').getByTestId('ritual-feel-check').click()
      await expect(page.getByTestId('ritual-feel-selected')).toHaveText('Zaznaczone: 2 →')
      await page.getByTestId('ritual-feel-group-lighter').click()
      await expect(item('b').getByTestId('ritual-feel-item-lighter')).toHaveAttribute('aria-pressed', 'true')
      await expect(item('d').getByTestId('ritual-feel-item-lighter')).toHaveAttribute('aria-pressed', 'true')
      check((await item('c').getByTestId('ritual-feel-item-heavier').getAttribute('aria-pressed')) === 'true', 'ZD.2: hurt nie zmienia niezaznaczonych')
      console.log('ZD.2 licznik po hurcie:', await page.getByTestId('ritual-feel-rated').innerText())
      await card.screenshot({ path: join(SHOTS, '1.52.0-ZD.2-02-hurtem-lzej.png') })
      await page.getByTestId('ritual-feel-group-lighter').click()
      await expect(item('b').getByTestId('ritual-feel-item-default')).toHaveCount(1)
      await expect(item('d').getByTestId('ritual-feel-item-default')).toHaveCount(1)
      check(true, 'ZD.2: drugi klik hurtem zdejmuje ocenę')
      // A category, then „Wszystkie”; Shift+click – the range; Ctrl+A in the list.
      await item('b').getByTestId('ritual-feel-check').click()
      await item('d').getByTestId('ritual-feel-check').click()
      await expect(page.getByTestId('ritual-feel-selected')).toHaveText('Zaznacz bloki →')
      await page.getByTestId('ritual-feel-cat-inne').click()
      const selCat = await page.getByTestId('ritual-feel-selected').innerText()
      await page.getByTestId('ritual-feel-all').click()
      const selAll = await page.getByTestId('ritual-feel-selected').innerText()
      await page.getByTestId('ritual-feel-all').click()
      await item('a').getByTestId('ritual-feel-check').click()
      await item('d').getByTestId('ritual-feel-check').click({ modifiers: ['Shift'] })
      const selRange = await page.getByTestId('ritual-feel-selected').innerText()
      console.log('ZD.2 kategoria / Wszystkie / zakres:', selCat, '|', selAll, '|', selRange)
      check(selCat === 'Zaznaczone: 3 →' && selAll === 'Zaznaczone: 4 →' && selRange === 'Zaznaczone: 4 →', 'ZD.2: kategoria (3), Wszystkie (4), Shift+klik – zakres (4)')
      await page.getByTestId('ritual-feel-all').click()
      await page.getByTestId('ritual-feel-all').click()
      await item('b').focus()
      await page.keyboard.press('Control+a')
      await pause(400)
      const selCtrlA = await page.getByTestId('ritual-feel-selected').innerText()
      const axisSel = await page.locator('[data-testid^="block-"][data-selected="true"]').count()
      console.log('ZD.2 Ctrl+A:', selCtrlA, 'zaznaczone na osi:', axisSel)
      check(selCtrlA === 'Zaznaczone: 4 →' && axisSel === 0, 'ZD.2: Ctrl+A w liście zaznacza wiersze, nie oś „Dziś”')
      await page.keyboard.press('Escape')
      await pause(300)

      // DJ.3: rate two more rows, „Wszystkie domyślnie”, „Cofnij”.
      await item('b').getByTestId('ritual-feel-item-heavier').click()
      await item('d').getByTestId('ritual-feel-item-lighter').click()
      await expect(item('d').getByTestId('ritual-feel-item-lighter')).toHaveAttribute('aria-pressed', 'true')
      await pause(800)
      const allDef = page.getByTestId('ritual-feel-all-usual')
      await expect(allDef).toHaveText('Wszystkie domyślnie')
      await allDef.dblclick()
      const toast = page.getByTestId('toast').filter({ hasText: /wróci\S* do domyślnej oceny/ })
      await expect(toast.first()).toBeVisible({ timeout: 10_000 })
      await pause(600)
      const toasts = await toast.count()
      console.log('DJ.3 dymki:', toasts, await toast.first().innerText())
      check(toasts === 1, 'DJ.3: podwójny klik – jeden dymek')
      check(/^4 bloki wróciły do domyślnej oceny/.test((await toast.first().innerText()).trim()), 'DJ.3: „4 bloki wróciły do domyślnej oceny · Cofnij”')
      const defaults = await page.getByTestId('ritual-feel-item-default').count()
      check(defaults === 4, 'DJ.3: wszystkie wiersze z dopiskiem „domyślnie”')
      check(await allDef.isDisabled(), 'DJ.3: bez własnych ocen przycisk nieaktywny')
      console.log('DJ.3 notka:', await page.getByTestId('ritual-feel-note').innerText())
      check((await page.getByTestId('ritual-feel-note').innerText()) === '4 bloki · domyślnie', 'DJ.3: notka „N bloków · domyślnie”')
      await card.screenshot({ path: join(SHOTS, '1.53.0-DJ.3-01-wszystkie-domyslnie.png') })
      await toast.first().getByTestId('toast-action').click()
      await expect(item('a').getByTestId('ritual-feel-item-lighter')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
      await expect(item('b').getByTestId('ritual-feel-item-heavier')).toHaveAttribute('aria-pressed', 'true')
      await expect(item('c').getByTestId('ritual-feel-item-heavier')).toHaveAttribute('aria-pressed', 'true')
      await expect(item('d').getByTestId('ritual-feel-item-lighter')).toHaveAttribute('aria-pressed', 'true')
      check(true, 'DJ.3: „Cofnij” przywraca oceny')
      await card.screenshot({ path: join(SHOTS, '1.53.0-DJ.3-02-po-cofnij.png') })
      // Take d's own rating off again (for DJ.1 later: one row without a rating).
      await item('d').getByTestId('ritual-feel-item-lighter').click()
      await expect(item('d').getByTestId('ritual-feel-item-default')).toHaveCount(1)

      // ZD.4: the keys – a held „1” rates once (key repeat).
      await item('d').focus()
      const before = rawLog(dataDir, today).filter((e) => e.k === 'block.felt').length
      await page.keyboard.down('1')
      for (let i = 0; i < 4; i++) await page.evaluate(() => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', repeat: true, bubbles: true })))
      await page.keyboard.up('1')
      await pause(1200)
      const after = rawLog(dataDir, today).filter((e) => e.k === 'block.felt').length
      console.log('ZD.4 przytrzymana 1: zapisów', after - before, 'd =', await item('d').innerText())
      check(after - before === 1, 'ZD.4: przytrzymana cyfra ocenia raz')
      await page.keyboard.press('1')
      await pause(800)
      // Arrows go over the rows; Ctrl+1 and Ctrl+K outside the card.
      await card.focus()
      await page.keyboard.press('ArrowDown')
      const r1 = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.row ?? (document.activeElement as HTMLElement | null)?.dataset.item ?? null)
      await page.keyboard.press('ArrowDown')
      const r2 = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.row ?? (document.activeElement as HTMLElement | null)?.dataset.item ?? null)
      console.log('ZD.4 strzałki:', r1, '→', r2)
      check(r1 != null && r2 != null && r1 !== r2, 'ZD.4: ↑ ↓ – wiersze')

      // ZD.1 / DJ.1 / RD.2 (D1063): „Ciężej” closes the day; rows without a rating show „ciężej · domyślnie”; again – taken off.
      await page.getByTestId('ritual-feel-day-heavier').click()
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o', { timeout: 15_000 })
      check((await page.getByTestId('ritual-feel-day-heavier').getAttribute('aria-pressed')) === 'true' && (await page.getByTestId('ritual-feel-day-default').count()) === 0, 'DJ.1: pierwszy klik – Twoja odpowiedź, dopisek znika')
      const noteHeavier = await page.getByTestId('ritual-feel-note').innerText().catch(() => '-')
      console.log('ZD.1 notka po „ciężej”:', noteHeavier)
      check(/^„ciężej” trafi do bloków bez własnej oceny · \d z 4 ocenion/.test(noteHeavier), 'ZD.1: notka „„ciężej” trafi do bloków bez własnej oceny · N z M ocenione”')
      if ((await page.getByTestId('ritual-feel-list').count()) === 0) await page.getByTestId('ritual-feel-unfold').click()
      const dRow = await item('d').innerText().catch(() => '')
      console.log('DJ.1 wiersz d przy dniu „ciężej”:', dRow.replace(/\n/g, ' '))
      check((await item('d').getByTestId('ritual-feel-item-heavier').getAttribute('aria-pressed')) === 'true', 'DJ.1: blok przy dniu „ciężej” pokazuje „ciężej · domyślnie”')
      await card.screenshot({ path: join(SHOTS, '1.52.0-ZD.1-01-ciezej-zamyka-dzien.png') })
      // Closed and open again (re-render the card) – the answer stays.
      await page.getByTestId('nav-week').click()
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('ritual-feel-day-heavier')).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 })
      check(true, 'ZD.1: odpowiedź zostaje po zamknięciu i otwarciu karty')
      await page.getByTestId('ritual-feel-day-heavier').click()
      await expect(page.getByTestId('ritual-feel-day-default')).toHaveText('domyślnie', { timeout: 10_000 })
      check((await page.getByTestId('ritual-feel-day-usual').getAttribute('aria-pressed')) === 'true', 'ZD.1/DJ.1: drugi klik zdejmuje odpowiedź – wraca domyślne')
      check((await page.getByTestId('ritual-left').innerText()).includes('dzień zamknięty o'), 'D1063: dzień zostaje zamknięty po zdjęciu odpowiedzi')
      await page.getByTestId('ritual').screenshot({ path: join(SHOTS, '1.52.0-ZD.1-02-drugi-klik-zdejmuje.png') })
      console.log('log day.felt/ritual.close:', JSON.stringify(rawLog(dataDir, today).filter((e) => ['day.felt', 'ritual.close', 'undo'].includes(e.k)).map((e) => [e.k, e.feel ?? e.how ?? e.target ?? '', e.byDefault ?? ''])))
      // Ctrl+1 and Ctrl+K outside the card.
      await page.getByTestId('nav-week').click()
      await page.keyboard.press('Control+1')
      await pause(800)
      check((await page.getByTestId('today').count()) === 1, 'ZD.4: Ctrl+1 działa poza kartą')
      await page.getByTestId('bar-main').click({ position: { x: 5, y: 5 } }).catch(() => undefined)
      await page.keyboard.press('Control+k')
      await pause(800)
      const search = await page.locator('[role="dialog"], [data-testid="palette"], [data-testid="search"]').count()
      console.log('ZD.4 Ctrl+K – okien dialogowych:', search)
      check(search > 0, 'ZD.4: Ctrl+K działa')
      await shot(page, '1.52.0-ZD.4-01-ctrl-k')
      await page.keyboard.press('Escape')
    })
    console.log('ZLE:', JSON.stringify(soft))
    console.log('errors:', errors)
    expect(soft).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
