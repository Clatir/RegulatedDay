// D1095, D1098, D1100: telefon – te same linie kliknięć co na komputerze, w wierszu pod linią, po kliknięciu w arkuszu „Teraz” (D1127): „Przedłuż +15” działa od razu („Przedłużono do HH:MM ·
// +15 · +30 · Cofnij”), sygnał ma „Mniej pytań” obok „Cofnij”, „Skończyłem” bloku zadania odhacza zadanie („zadanie zrobione · Wraca na listę · Cofnij”) – zapis
// dochodzi do folderu na OneDrive, a „Cofnij” oddaje blok i zadanie. Linie mieszczą się w szerokości ekranu 360 px.
import { expect, test } from './page-errors'
import { paths } from '../../src/shared/data/paths'
import { newTask } from '../../src/shared/model/requests'
import { closePhones, openPhone } from './przegladPhone'

test.afterEach(closePhones)

const FOLDER = 'Dokumenty/Regulated Day'

test('arkusz „Teraz”: „Przedłuż +15”, „Mniej pytań” po sygnale i „Skończyłem” z zadaniem – linie z „Cofnij”', async ({ page }) => {
  const { srv, today } = await openPhone(page, { hour: 14, viewport: { width: 360, height: 780 }, extraToday: [{ id: 'k', categoryId: 'inne', startMin: 14 * 60, durationMin: 60, fixed: false, origin: 'user', task: 'tk' }] })
  const rec = `${FOLDER}/${paths.record('request', 'tk')}`
  const task = () => JSON.parse(srv.drive.read(rec)!) as { state: string; block: string | null }
  srv.drive.put(rec, JSON.stringify({ ...newTask('tk', Date.now(), today, { title: 'Napisać raport', list: 'today', doDate: today })!, state: 'planned', day: today, block: 'k', listDay: today }))
  const sheet = page.getByTestId('phone-now')
  const row = page.getByTestId('bar-phone-row')
  const line = (kind: string) => row.locator(`[data-testid^="bar-line-clickUndo:${kind}:"]`)
  /** Two taps: the line, the button of the sheet – and it is gone. */
  const choose = async (id: string) => {
    await page.getByTestId('bar-phone-open').click()
    await sheet.getByTestId(id).click()
    await expect(sheet).toHaveCount(0)
  }
  /** Nothing of the line sticks out of the screen. */
  const within = async (kind: string) => {
    const right = await line(kind).evaluate((el) => Math.max(...[...el.querySelectorAll('button'), el].map((x) => x.getBoundingClientRect().right)))
    expect(right).toBeLessThanOrEqual(360)
  }
  await page.getByTestId('block-k').click()
  await expect(page.getByTestId('block-editor')).toContainText('Napisać raport', { timeout: 60_000 })
  await page.getByTestId('block-timer-start').click()
  await expect(page.getByTestId('block-finish')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('block-editor')).toHaveCount(0)

  await choose('bar-extend')
  await expect(line('extend')).toContainText('Przedłużono do')
  await expect(line('extend').getByRole('button')).toHaveText(['+15', '+30', 'Cofnij'])
  await within('extend')
  await row.getByTestId('bar-act-clickUndo-undo').click()
  await expect(line('extend')).toHaveCount(0)

  await choose('bar-signal-glasses')
  await expect(line('signal').getByRole('button')).toHaveText(['Cofnij', 'Mniej pytań'])
  await within('signal')

  await choose('bar-finished')
  await expect(line('finished')).toContainText('Skończono: Napisać raport · zadanie zrobione')
  await expect(line('finished').getByRole('button')).toHaveText(['Wraca na listę', 'Cofnij'])
  await within('finished')
  await row.getByTestId('bar-act-clickUndo-undo').click()
  await expect(page.getByTestId('bar-phone-main')).toHaveText('Skończyłem')
  await expect(line('finished')).toHaveCount(0)
  await choose('bar-finished')
  await expect.poll(() => task().state, { timeout: 30_000 }).toBe('done')
})
