// D1005 (odbiór maszynowy TEL-8.6): „Rozmiar tekstu” 130 % na iPhonie 13 (układ 300 px) – „Sprawy” bez przewijania w bok, żaden przycisk poza
// ekranem ani z ucinanym słowem. Wiersze pola i przycisku w sekcji „Osoby” (nowa osoba – „Dodaj”, osoba – „Archiwizuj”) miały pole o stałej
// szerokości 220 px: przycisk ściskał się do 32 px, „Dodaj” wychodziło za krawędź ekranu.
// Run after `npm run build:mobile:e2e`.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { closePhones, foldMorning, go, openPhone } from './przegladPhone'

test.afterEach(closePhones)

/** Horizontal overflow of the page and of every scroller in it (px beyond its client width). */
const sideOverflow = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    const root = document.scrollingElement!
    if (root.scrollWidth > root.clientWidth + 1) out.push(`page +${root.scrollWidth - root.clientWidth}`)
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      if (!/(auto|scroll)/.test(getComputedStyle(el).overflowX)) continue
      // A scroller sideways on purpose (week columns, wide tables): `data-hscroll`.
      if (el.closest('[data-hscroll]')) continue
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.dataset.testid ?? el.tagName} +${el.scrollWidth - el.clientWidth}`)
    }
    return out
  })

/**
 * Visible buttons of `root` that leave the screen sideways, and with `words` also those whose words are wider than the button (the whole
 * page has lines cut on purpose with an ellipsis – `case-meta-text` – and glyphs wider than their small button, „…”).
 */
const cutButtons = (page: Page, root: string, words: boolean) =>
  page.getByTestId(root).evaluate((box, words) => {
    const w = document.documentElement.clientWidth
    const out: string[] = []
    for (const el of Array.from(box.querySelectorAll<HTMLElement>('button'))) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden') continue
      const name = `${el.dataset.testid ?? ''} „${(el.textContent ?? '').trim().slice(0, 24)}”`
      if (r.left < -1 || r.right > w + 1) out.push(`${name} poza ekranem [${Math.round(r.left)}..${Math.round(r.right)} / ${w}]`)
      if (words && el.scrollWidth > el.clientWidth + 1) out.push(`${name} ucięty (${el.scrollWidth} > ${el.clientWidth})`)
    }
    return out
  }, words)

test('„Sprawy” przy rozmiarze tekstu 130 %: „Osoby” – pole ustępuje, „Dodaj” i „Archiwizuj” całe; bez przewijania w bok', async ({ page }) => {
  await openPhone(page, { hour: 10.5 })
  await foldMorning(page)
  await go(page, 'more')
  await page.getByTestId('phone-more-phone').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '130 %' }).click()
  await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(300)
  await go(page, 'requests')
  // One person, so the row of a person („Archiwizuj”) is measured too.
  await page.getByTestId('people-new').scrollIntoViewIfNeeded()
  await page.getByTestId('people-new').fill('Ania')
  await page.getByTestId('people').getByRole('button', { name: 'Dodaj' }).click()
  await expect(page.getByTestId('people').getByRole('textbox', { name: 'Osoba' })).toHaveValue('Ania')
  await page.getByTestId('people-new').fill('Bartek')
  await page.getByTestId('people-new').scrollIntoViewIfNeeded()
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  expect(await cutButtons(page, 'people', true), '„Osoby”: przyciski').toEqual([])
  expect(await cutButtons(page, 'requests', false), '„Sprawy”: przyciski poza ekranem').toEqual([])
  expect(await sideOverflow(page), '„Sprawy”: przewijanie w bok').toEqual([])
})
