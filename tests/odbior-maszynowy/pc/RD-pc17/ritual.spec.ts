// RD-pc17: 1.66.0-RD.1, RD.2, RD.3 – the evening ritual's short card, „Jak minął dzień?” closing the day, the unfolded groups.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { logOf, pause, setRitualFrom, shot } from './helpers'

/** Starts block `id` from its panel and ends it („Skończyłem”), then „Kończę pracę na dziś” from „⋯” of the window's bar. */
async function workAndEnd(page: Page, id: string): Promise<void> {
  await openBlock(page.getByTestId(`block-${id}`))
  await page.getByTestId('block-timer-start').click()
  await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
  // A rated block needs minutes > 0 (feltItems): a minute and a bit of real time.
  await pause(62_000)
  const finish = page.getByTestId('block-finish')
  await expect(finish).toBeVisible({ timeout: 15_000 })
  await finish.click()
  await page.keyboard.press('Escape')
  const main = page.getByTestId('bar-main')
  await main.getByTestId('bar-group-more').click()
  await main.getByTestId('bar-end-work').click()
}

test('1.66.0-RD.1 RD.2 RD.3: krótka karta rytuału, „Jak minął dzień?” zamyka dzień z „Cofnij”, grupy po rozwinięciu', async () => {
  const at = runDayAt(21 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc17-ritual-'))
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'z1', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: 17 * 60, durationMin: 30, fixed: false, origin: 'user', name: 'Zakupy' },
      { id: 'z2', categoryId: 'sprawy', variantId: 'przy-komputerze', startMin: 17 * 60 + 30, durationMin: 30, fixed: false, origin: 'user', name: 'Porządki' },
      { id: 'a', categoryId: 'inne', startMin: 20 * 60 + 45, durationMin: 30, fixed: false, origin: 'user', name: 'Pisanie' }
    ],
    { at }
  )
  setRitualFrom(dataDir, today)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('block-a')).toBeVisible({ timeout: 30_000 })
      await workAndEnd(page, 'a')
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'work.end').length, { timeout: 15_000 }).toBe(1)

      // RD.1: the short card.
      const card = page.getByTestId('ritual')
      await expect(card).toBeVisible({ timeout: 15_000 })
      await card.scrollIntoViewIfNeeded()
      await expect(card).toHaveAttribute('data-unfolded', 'off')
      await expect(card.getByTestId('ritual-summary')).toHaveText(/^Po zamknięciu: /)
      await expect(card.getByTestId('ritual-day')).toContainText('Jak minął dzień?')
      await expect(card.getByTestId('ritual-day').locator('button')).toHaveCount(3)
      for (const [k, word, digit] of [['lighter', 'Lżej', '1'], ['usual', 'Jak zwykle', '2'], ['heavier', 'Ciężej', '3']] as const)
        await expect(card.getByTestId(`ritual-feel-day-${k}`)).toHaveText(`${word}${digit}`)
      // D1097: „Zakupy” and „Porządki” passed without a start – named as such, and the main button takes them by their plan. Waited for: until the card has
      // read the end of work confirmed a moment ago, its row still waits beside them („ · 1 pozostałe wydarzenie …”).
      await expect(card.getByTestId('ritual-rest')).toHaveText('2 bloki bez zapisu', { timeout: 15_000 })
      const rest = await card.getByTestId('ritual-rest').innerText()
      console.log('RD.1 linia reszty:', rest, '| podsumowanie:', await card.getByTestId('ritual-summary').innerText())
      await expect(card.getByTestId('ritual-unfold')).toHaveText('Pokaż ▸')
      await expect(card.getByTestId('ritual-tomorrow')).toHaveText('Otwórz jutro')
      await expect(card.getByTestId('ritual-close')).toHaveText(/^Zamknij dzień · 2 według planu/)
      await expect(card.getByTestId('ritual-close-without')).toHaveText('Zamknij bez nich')
      // Not every row at once: the groups other than „Wpływa na wynik dnia” are not shown folded.
      for (const g of ['time', 'parked', 'person']) await expect(card.getByTestId(`ritual-group-${g}`)).toHaveCount(0)
      const importantRows = await card.getByTestId('ritual-group-important').locator('[data-ritual-row]').count()
      await card.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc17/1.66.0-RD.1-01-krotka-karta.png' })

      // RD.3: unfolded – the rows in their groups; the count of „pozostałych” matches.
      await card.getByTestId('ritual-unfold').click()
      await expect(card).toHaveAttribute('data-unfolded', 'on')
      const n = Number(rest.match(/^(\d+) blok/)?.[1] ?? 0)
      const allRows = await card.locator('[data-ritual-row]').count()
      console.log('RD.3 wiersze po rozwinięciu:', allRows, 'ważne:', importantRows, 'N:', n)
      const rowInfo = await card.locator('[data-ritual-row]').evaluateAll((els) => els.map((e) => ({ text: (e as HTMLElement).innerText.replace(/\s+/g, ' '), waiting: !!e.querySelector('span.text-fg') })))
      console.log('RD.3 wiersze:', JSON.stringify(rowInfo))
      // „Pozostałe” = the rows still waiting for a choice that the short card did not show (rows already answered are not counted).
      expect(rowInfo.filter((r) => r.waiting).length - importantRows).toBe(n)
      const titles = await card.locator('[data-testid^="ritual-group-"]').filter({ has: page.locator('ul') }).evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')}: ${e.querySelector('span')?.textContent}`))
      console.log('RD.3 grupy:', titles)
      await expect(card.getByTestId('ritual-group-parked')).toContainText('Zaparkowane i niezrobione')
      await expect(card.getByTestId('ritual-all-happened-parked')).toHaveText('Wszystkie odbyły się wg planu (2)')
      // The rows in each group by the hour.
      const hours = await card.getByTestId('ritual-group-parked').locator('[data-ritual-row] .num').allInnerTexts()
      expect([...hours].sort()).toEqual(hours)
      // Arrows go over the rows of the unfolded card.
      await card.focus()
      await page.keyboard.press('ArrowDown')
      const first = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.row ?? null)
      await page.keyboard.press('ArrowDown')
      const second = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.row ?? null)
      console.log('RD.3 strzałki:', first, '→', second)
      expect(first).not.toBeNull()
      expect(second).not.toBeNull()
      expect(second).not.toBe(first)
      await card.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc17/1.66.0-RD.3-01-rozwinieta.png' })
      await card.getByTestId('ritual-fold').click()
      await expect(card).toHaveAttribute('data-unfolded', 'off')

      // RD.2: key 3 with the focus in the card – the answer closes the day at once.
      const closedToast = () => page.locator('[role="status"], [data-testid^="toast"], div').filter({ hasText: /^Zamknięto .*Cofnij$/ }).last()
      await card.focus()
      await page.keyboard.press('3')
      await expect(card.getByTestId('ritual-left')).toHaveText(/^dzień zamknięty o \d\d:\d\d$/, { timeout: 15_000 })
      await expect(card.getByTestId('ritual-day-hint')).toHaveText('dzień zamknięty – odpowiedź można zmienić')
      await expect(card.getByTestId('ritual-close')).toHaveCount(0)
      const toast = page.getByTestId('toast').filter({ hasText: /^Zamknięto / }).last()
      await expect(toast).toBeVisible()
      console.log('RD.2 dymek:', await toast.innerText())
      expect(logOf(dataDir, today).filter((e) => e.k === 'day.felt').map((e) => e.feel)).toEqual(['heavier'])
      await page.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc17/1.66.0-RD.2-01-zamkniety-klawisz-3.png' })
      // „Cofnij” of the toast opens the day again.
      await page.getByTestId('toast').filter({ hasText: /^Zamknięto / }).last().getByTestId('toast-action').click()
      await expect(card.getByTestId('ritual-close')).toBeVisible({ timeout: 15_000 })
      await expect(card.getByTestId('ritual-left')).not.toContainText('zamknięty')
      await page.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc17/1.66.0-RD.2-02-po-cofnij.png' })

      // A click on „Ciężej” – one click closes; „Cofnij” again.
      await pause(1500)
      await card.getByTestId('ritual-feel-day-heavier').click()
      await expect(card.getByTestId('ritual-left')).toHaveText(/^dzień zamknięty o /, { timeout: 15_000 })
      await page.getByTestId('toast').filter({ hasText: /^Zamknięto / }).last().getByTestId('toast-action').click()
      await expect(card.getByTestId('ritual-close')).toBeVisible({ timeout: 15_000 })

      // „Zamknij dzień” with rows not chosen: closes at once, no „Wróć”, no „N wierszy bez wyboru”.
      await expect(card.getByTestId('ritual-left')).toHaveText(/do wyboru/)
      await pause(1500)
      await card.getByTestId('ritual-close').click()
      await expect(card.getByTestId('ritual-left')).toHaveText(/^dzień zamknięty o /, { timeout: 15_000 })
      await expect(page.getByRole('button', { name: 'Wróć' })).toHaveCount(0)
      await expect(page.getByText(/wiersz\S* bez wyboru/)).toHaveCount(0)
      await page.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc17/1.66.0-RD.2-03-zamknij-dzien.png' })

      // On the closed day an answer only changes the answer – nothing closes again, no error.
      const closes = () => logOf(dataDir, today).filter((e) => /close/i.test(e.k)).length
      const before = closes()
      const kinds = logOf(dataDir, today).map((e) => e.k)
      console.log('RD.2 zdarzenia przed zmianą odpowiedzi:', kinds.slice(-6))
      await pause(1500)
      await card.getByTestId('ritual-feel-day-usual').click()
      await expect.poll(() => logOf(dataDir, today).filter((e) => e.k === 'day.felt').map((e) => e.feel).at(-1), { timeout: 15_000 }).toBe('usual')
      await expect(card.getByTestId('ritual-feel-day-usual')).toHaveAttribute('aria-pressed', 'true')
      await pause(1000)
      expect(closes()).toBe(before)
      await expect(card.getByTestId('ritual-left')).toHaveText(/^dzień zamknięty o /)
      await page.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc17/1.66.0-RD.2-04-zmiana-odpowiedzi.png' })
      void closedToast
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
