// D1069, D1108: telefon – lista planu porannego zaczyna się wierszem „Jak się czujesz? · jak zwykle · krótko spałem · pytania ▸”; zwinięty pasek „Teraz” w oknie
// przypomnienia (pobudka 04:00, przypomnienie 04:30, linia do 07:30) mówi „Jak się czujesz?” z „jak zwykle” – dotknięcie zapisuje check-in ośmiu „nie”
// do folderu na OneDrive, bez otwierania pytań; karta traci check-in, a pod linią stoi „Check-in: jak zwykle” z „Cofnij” (D1126). „pytania ▸” – karta z pytaniami.
import { expect, test } from './page-errors'
import { USUAL_ANSWERS } from '../../src/shared/engine/checkin'
import { closePhones, openPhone } from './przegladPhone'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'

test('zwinięty pasek: „Jak się czujesz? · jak zwykle” zapisuje check-in; karta bez check-inu (D1069)', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 5, seed: 'empty' })
  // The card: the row first (D1108), „jak zwykle” chosen.
  await expect(page.getByTestId('checkin-usual')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('checkin-0')).toHaveCount(0)
  await expect(page.getByTestId('bar-phone-text')).toHaveText('Jak się czujesz?')
  await expect(page.getByTestId('bar-phone-main')).toHaveText('jak zwykle')
  /** The check-ins in the day's logs on OneDrive. */
  const checkins = () =>
    srv.drive
      .files(FOLDER)
      .filter((f) => f.startsWith(`log/${today.slice(0, 4)}/${today}/`) && f.endsWith('.jsonl'))
      .flatMap((f) =>
        srv.drive
          .read(`${FOLDER}/${f}`)!
          .split('\n')
          .filter((l) => l.trim())
          .map((l) => JSON.parse(l) as { k: string; answers?: unknown })
          .filter((e) => e.k === 'energy.checkin')
          .map((e) => e.answers)
      )
  await page.getByTestId('bar-phone-main').click()
  // Its result under the line, as after any answer (D1126).
  await expect(page.getByTestId('bar-phone-row')).toContainText('Check-in: jak zwykle')
  await expect(page.getByTestId('bar-phone-row').getByRole('button')).toHaveText(['Cofnij'])
  await expect(page.getByTestId('checkin')).toHaveCount(0)
  await expect.poll(checkins, { timeout: 30_000 }).toEqual([USUAL_ANSWERS])
})

test('„pytania ▸” rozwiniętego paska: lista planu porannego z ośmioma pytaniami w miejscu (D1069, D1108)', async ({ page }) => {
  await openPhone(page, { hour: 5, seed: 'empty' })
  await expect(page.getByTestId('checkin-usual')).toBeVisible()
  await page.getByTestId('bar-phone-open').click()
  await page.getByTestId('bar-act-remind-questions').click()
  await expect(page.getByTestId('checkin-0')).toBeVisible()
  await expect(page.getByTestId('checkin-skip')).toBeVisible()
  await expect(page.getByTestId('checkin-unfold')).toHaveAttribute('aria-pressed', 'true')
})
