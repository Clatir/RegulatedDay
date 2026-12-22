// RD-tel01 TEL-1.x: connecting screens (step 1 / step 2), folder list, first copy, offline restart.
import { expect, test } from '@playwright/test'
import { prepare, closeAll, shot, FOLDER } from './helpers'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

test('TEL-1.1/1.2/1.3 kroki łączenia, lista folderów, pierwsza kopia, start bez sieci', async ({ page }) => {
  const { srv } = await prepare(page)
  // A second data folder (copy of rd.json) – the phone must show a list.
  srv.drive.put('Kopie/Regulated Day stary/rd.json', srv.drive.read(`${FOLDER}/rd.json`)!)
  await page.goto(`${srv.url}/index.html`)
  await expect(page.getByText('Krok 1 z 2')).toBeVisible()
  await expect(page.getByText('Konto Microsoft z OneDrive')).toBeVisible()
  await expect(page.getByText(/rejestracji w Azure/)).toHaveCount(0)
  await expect(page.getByTestId('phone-signin')).toBeVisible()
  await shot(page, 'TEL-1.1-krok1')
  await page.getByTestId('phone-signin').click()
  await expect(page.getByText('Krok 2 z 2')).toBeVisible()
  await expect(page.getByText('Folder danych na OneDrive')).toBeVisible()
  await expect(page.getByTestId('phone-folder-1')).toBeVisible()
  await expect(page.getByText('Znalazłem kilka folderów z danymi – wybierz ten z komputera:')).toBeVisible()
  await expect(page.getByText(/Konto:/)).toBeVisible()
  await expect(page.getByTestId('phone-folder-0-devices')).toContainText('PC-DOM')
  await shot(page, 'TEL-1.2-krok2-lista')
  const acct = (await page.getByText(/Konto:/).textContent())!
  console.log('ACCOUNT', acct)
  // Choose the folder of the computer.
  const cards = await page.locator('[data-testid^="phone-folder-"][data-testid$="-devices"]').allTextContents()
  console.log('CARDS', JSON.stringify(cards))
  const idx = (await page.getByTestId('phone-folder-0').textContent())!.includes('Dokumenty/Regulated Day') ? 0 : 1
  await page.getByTestId(`phone-folder-${idx}`).click()
  // First copy with progress: hold OneDrive to see the screen.
  const release = srv.hold()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-first-sync')).toBeVisible()
  await shot(page, 'TEL-1.3-pierwsza-kopia')
  release()
  await expect(page.getByTestId('page-today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
  await expect(page.getByTestId('block-pc2')).toContainText('Analiza danych')
  await shot(page, 'TEL-1.3-dzis')
  // Account remembered and Dziś without network after reopening.
  srv.drive.offline = true
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-pcblock')).toContainText('Raport z komputera')
  await expect(page.getByTestId('phone-signin')).toHaveCount(0)
  await page.waitForTimeout(1500)
  await shot(page, 'TEL-1.3-bez-sieci')
})
