// RD-pc18: 1.64.0-SS.10 on the phone – the tile's note „zacznie się sam o …” (a tap = „Nie zaczynaj”, „Cofnij” in the toast) and the block sheet's
// „Zaczyna i kończy się sam” saved to the folder (D1083: one field for both).
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { logicalClock } from '../../../../src/shared/format'
import { startPhoneServer, seedDrive } from '../../../e2e-mobile/server'
import { pinClock, runDayAt, TEST_MINUTE } from '../../../e2e-mobile/clock'

const FOLDER = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const SHOTS = 'test-results/odbior-maszynowy/RD-pc18'

test('1.64.0-SS.10 – telefon: dopisek „zacznie się sam”, „Nie zaczynaj” z „Cofnij”, pole „Zaczyna i kończy się sam” w oknie bloku', async ({ page }) => {
  const srv = await startPhoneServer()
  try {
    const now = runDayAt()
    const at = TEST_MINUTE + 5
    const { today } = seedDrive(srv.drive, FOLDER, {
      today: [
        { id: 'z', categoryId: 'posilek', name: 'Kolacja', startMin: at, durationMin: 180, fixed: false, origin: 'user', autoStart: true },
        { id: 'p', categoryId: 'inne', name: 'Porządki', startMin: TEST_MINUTE + 200, durationMin: 120, fixed: false, origin: 'user' }
      ]
    }, { id: 'pc-dom', name: 'PC-DOM', appVersion: '1.69.2' }, now)
    await pinClock(page, now)
    await page.addInitScript((cfg) => {
      ;(window as unknown as { __RD_PHONE_TEST__: unknown }).__RD_PHONE_TEST__ = cfg
    }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.69.2', clientId: CLIENT })
    const errs: string[] = []
    page.on('pageerror', (e) => errs.push(String(e)))
    await page.goto(`${srv.url}/index.html`)
    await page.getByTestId('phone-signin').click()
    await page.getByTestId('phone-folder-connect').click()
    await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 30_000 })
    const toggle = page.getByTestId('morning-toggle')
    if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click()

    const tile = page.getByTestId('block-z')
    await tile.scrollIntoViewIfNeeded()
    const note = page.getByTestId('block-z-self-start')
    await expect(note).toHaveText(`zacznie się sam o ${logicalClock(at)}`)
    const logs = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('log/')).map((f) => srv.drive.read(`${FOLDER}/${f}`) ?? '').join('\n')
    // The phone's bar line (if any) – the same words as the computer's.
    console.log('phone header:', (await page.getByTestId('phone-header').innerText().catch(() => '')).replace(/\s+/g, ' '))
    await page.screenshot({ path: `${SHOTS}/1.64.0-SS.10-01-tel-dopisek.png` })
    // The line of the start by itself, as the computer's bar: in the row under the bar's line (D1126) or in the sheet „Teraz” (D1127).
    await page.getByTestId('bar-phone-open').click()
    const barLine = page.locator(`[data-testid="bar-line-autoStart:${today}:z"]`)
    await expect(barLine).toContainText(`Kolacja – zacznie się sam o`)
    await expect(barLine.getByRole('button', { name: 'Nie zaczynaj' })).toBeVisible()
    console.log('phone bar line:', (await barLine.innerText()).replace(/\s+/g, ' '))
    await page.screenshot({ path: `${SHOTS}/1.64.0-SS.10-01b-tel-pasek-rozwiniety.png` })
    await page.getByTestId('sheet-close').click()
    await expect(page.getByTestId('phone-now')).toHaveCount(0)

    // A tap on the note = „Nie zaczynaj”: no sheet, the note says it, the toast has „Cofnij”; the mark goes to the folder.
    await note.click()
    await expect(note).toHaveText(`nie zacznie się sam o ${logicalClock(at)}`)
    await expect(page.getByTestId('phone-block-sheet')).toHaveCount(0)
    const toast = page.locator('[data-toast] [role="status"]').filter({ hasText: 'Kolacja – nie zacznie się sam' })
    await expect(toast).toHaveCount(1)
    await expect.poll(logs, { timeout: 40_000 }).toContain(`autoStart:${today}:z`)
    await page.screenshot({ path: `${SHOTS}/1.64.0-SS.10-02-tel-nie-zaczynaj.png` })
    await toast.getByTestId('toast-action').click()
    await expect(note).toHaveText(`zacznie się sam o ${logicalClock(at)}`)
    await page.screenshot({ path: `${SHOTS}/1.64.0-SS.10-03-tel-cofnij.png` })

    // The sheet of another block: „Zaczyna i kończy się sam” – „tak” saved into today's day file in the folder.
    const pt = page.getByTestId('block-p')
    await pt.scrollIntoViewIfNeeded()
    const box = (await pt.boundingBox())!
    await pt.click({ position: { x: 10, y: Math.round(box.height / 2) } })
    const sheet = page.getByTestId('phone-block-sheet')
    await expect(sheet).toBeVisible()
    const field = sheet.getByRole('radiogroup', { name: /Zaczyna i kończy się sam/ })
    console.log('sheet field count', await field.count(), 'sheet text has field:', /Zaczyna i kończy się sam/.test(await sheet.innerText()))
    await sheet.getByText('Zaczyna i kończy się sam').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${SHOTS}/1.64.0-SS.10-04-tel-pole-sam.png` })
    const yes = (await field.count()) ? field.getByRole('radio', { name: 'tak' }) : sheet.getByRole('radio', { name: 'tak' }).first()
    await yes.click()
    const dayJson = () => JSON.parse(srv.drive.read(`${FOLDER}/${paths.day(today)}`) ?? '{}') as { blocks?: Array<{ id: string; autoStart?: boolean | null }> }
    await expect.poll(() => dayJson().blocks?.find((b) => b.id === 'p')?.autoStart, { timeout: 40_000 }).toBe(true)
    await page.screenshot({ path: `${SHOTS}/1.64.0-SS.10-05-tel-pole-zapisane.png` })
    expect(errs).toEqual([])
  } finally {
    await srv.close()
  }
})
