/**
 * The bar after the intuitiveness review (packet D, 1.58.0) in the app: a block of work begun from its panel (any hour – the block at 02:00
 * of the night after, the day without the night's quiet), then
 * - D960: the row of the main window's bar and of the desktop bar has no „Koniec pracy” – „⋯” has „Kończę pracę na dziś”, and a click there
 *   writes the day's `work.end`;
 * - D984: „Odcinam się” in „⋯” has its grey line, „Wypite” one way only (D987: the row's drop, else „⋯”); a click unfolding from „⋯” gets „‹ Wstecz” back to it;
 * - D961: „+ Do Skrzynki” in both bars;
 * - D982: the desktop bar's „×” says what it does in the bar itself (no `title` – D229), the grip stands without a hover;
 * - D983: „Pauza” – the header „Pauza: <nazwa> · N min”, one „Wznów”;
 * - D1070: the four signals at the very top of „⋯” (a click writes one and folds „⋯”), „Ocena puli ▸” with only the pools' assessment.
 */
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator } from '@playwright/test'
import { logicalMinuteOf } from '../../src/shared/time/day'
import { launch, logicalToday, viewPage, withMainLog } from './app'
import { seedAwake } from './seedAwake'

/** The test ids of the buttons of the bar's row, as they stand. */
const rowOf = (bar: Locator) => bar.getByTestId('bar-buttons').evaluate((el) => [...el.querySelectorAll('button')].map((b) => b.getAttribute('data-testid')))

test('pasek po przeglądzie (D960, D961, D982–D984): bez „Koniec pracy” w wierszu, „Kończę pracę na dziś” w „⋯”, „+ Do Skrzynki”, podpowiedź „×”, nagłówek pauzy', async () => {
  // The block is today's only until 04:00 (the logical day's end): not in its last 20 min.
  test.skip(logicalMinuteOf(logicalToday(), Date.now()) > 28 * 60 - 20, 'doba logiczna kończy się o 04:00 – blok byłby z dnia minionego')
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-bar-menu-'))
  const { today } = seedAwake(dataDir, [{ id: 'k', categoryId: 'inne', startMin: 26 * 60, durationMin: 60, fixed: false, origin: 'user' }])
  /** The day's `work.end` events (every computer's log of today). */
  const workEnds = () => {
    const dir = join(dataDir, 'log', today.slice(0, 4), today)
    let names: string[] = []
    try {
      names = readdirSync(dir).filter((n) => n.endsWith('.jsonl'))
    } catch {
      return 0
    }
    return names.flatMap((n) => readFileSync(join(dir, n), 'utf8').split('\n')).filter((l) => l.includes('"work.end"')).length
  }
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-k')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-k').click()
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('block-timer-start')).toHaveCount(0, { timeout: 15_000 })
      const main = page.getByTestId('bar-main')
      const desktop = await viewPage(app, 'bar')
      await expect(main.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })
      await expect(desktop.getByTestId('bar-pause')).toBeVisible({ timeout: 15_000 })

      // D960, D961: the rows – no „Koniec pracy”, „+ Do Skrzynki”.
      for (const bar of [main, desktop.locator('body')]) {
        const row = await rowOf(bar)
        expect(row).not.toContain('bar-end-work')
        expect(row).toContain('bar-group-more')
        await expect(bar.getByTestId('bar-quick')).toHaveText('+ Do Skrzynki')
        await expect(bar.getByText('Koniec pracy', { exact: true })).toHaveCount(0)
      }

      // D982: the grip is there without a hover; „×” hovered – its words in the bar (no title).
      await expect(desktop.getByTestId('bar-drag')).toBeVisible()
      await desktop.getByTestId('bar-close').hover()
      await expect(desktop.getByTestId('bar-hint')).toHaveText('Schowaj pasek pulpitu (z Shift – zakończ aplikację)')
      expect(await desktop.locator('[title]').count()).toBe(0)
      await desktop.mouse.move(1, 1)

      // D984: „⋯” – „Odcinam się” with its grey line („Wypite” one way, below); „Prośba ▸” unfolded from it has „‹ Wstecz” back.
      await main.getByTestId('bar-group-more').click()
      await expect(main.getByTestId('bar-more-actions')).toBeVisible()
      await expect(main.getByTestId('bar-cut-off-hint')).toContainText('Pasek znika, bez pytań, powiadomień i dźwięków')
      // D987: „Wypite” one way – the row's drop while water is due, else in „⋯”; never both.
      await expect(main.locator('[data-testid="bar-drop"]:visible, [data-testid="bar-water"]:visible')).toHaveCount(1)
      await main.getByTestId('bar-group-request').click()
      await expect(main.getByTestId('bar-more-actions')).toHaveCount(0)
      await main.getByTestId('bar-more-back').click()
      await expect(main.getByTestId('bar-more-actions')).toBeVisible()
      // D1070: the signals first in „⋯”; „Ocena puli ▸” – only the pools' assessment, „‹ Wstecz” back to „⋯”.
      expect(await main.getByTestId('bar-more-actions').evaluate((el) => el.firstElementChild?.getAttribute('data-testid'))).toBe('bar-signals')
      await expect(main.getByTestId('bar-signals').locator('[data-testid^="bar-signal-"]')).toHaveText(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania'])
      await expect(main.getByTestId('bar-group-signals')).toHaveCount(0)
      await main.getByTestId('bar-group-assess').click()
      await expect(main.getByTestId('bar-assess')).toBeVisible()
      await expect(main.getByTestId('bar-signal-glasses')).toHaveCount(0)
      await main.getByTestId('bar-more-back').click()
      await expect(main.getByTestId('bar-more-actions')).toBeVisible()

      // D983: „Pauza” – the header says the pause, „Wznów” once („⋯” folded first).
      await main.getByTestId('bar-group-more').click()
      await expect(main.getByTestId('bar-more-actions')).toHaveCount(0)
      await main.getByTestId('bar-pause').click()
      await expect(main.getByTestId('bar-block')).toHaveText(/^Pauza: Inne obowiązki · \d+ min$/, { timeout: 15_000 })
      await expect(desktop.getByTestId('bar-block')).toHaveText(/^Pauza: Inne obowiązki · \d+ min$/, { timeout: 15_000 })
      await expect(main.getByRole('button', { name: /^Wznów/ })).toHaveCount(1)
      await main.getByRole('button', { name: /^Wznów/ }).click()
      await expect(main.getByTestId('bar-block')).toContainText('Inne obowiązki', { timeout: 15_000 })
      await expect(main.getByTestId('bar-block')).not.toContainText('Pauza')

      // D1070: a signal in two clicks on the desktop bar – „⋯”, the signal; „⋯” folds, the line „Sygnał: okulary · Cofnij”.
      await desktop.getByTestId('bar-group-more').click()
      await desktop.getByTestId('bar-signal-glasses').click()
      await expect(desktop.getByTestId('bar-more-actions')).toHaveCount(0)
      await expect(desktop.locator('[data-testid^="bar-line-clickUndo:signal:"]')).toContainText('Sygnał: okulary', { timeout: 15_000 })

      // D960: „Kończę pracę na dziś” in „⋯” of the desktop bar writes the day's end of work.
      expect(workEnds()).toBe(0)
      await desktop.getByTestId('bar-group-more').click()
      await expect(desktop.getByTestId('bar-end-work')).toHaveText('Kończę pracę na dziś')
      await desktop.getByTestId('bar-end-work').click()
      await expect.poll(workEnds, { timeout: 15_000 }).toBe(1)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
