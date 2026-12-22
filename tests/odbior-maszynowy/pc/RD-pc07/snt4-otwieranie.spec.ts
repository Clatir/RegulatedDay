// RD-pc07: SNT4.3 (opening – file, program shown in folder, link, „Otwórz wszystko”), SNT4.5 (file not arrived yet), SNT5.6 (navigation blocked).
// The shell of the main process is replaced by recorders: we see WHICH call each click makes (openPath / showItemInFolder / openExternal).
import { copyFileSync, mkdtempSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { NOW, SHOTS, TODAY, attachmentRecords, seedFolder, shot } from './helpers'

function png(): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(8, 0)
  ihdr.writeUInt32BE(8, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const rows = Buffer.alloc(8 * 25, 0x7f)
  for (let y = 0; y < 8; y++) rows[y * 25] = 0
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

async function recordShell(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __calls: Array<[string, string]> }
    g.__calls = []
    shell.openPath = async (p: string) => {
      g.__calls.push(['openPath', p])
      return ''
    }
    shell.showItemInFolder = (p: string) => {
      g.__calls.push(['showItemInFolder', p])
    }
    shell.openExternal = async (u: string) => {
      g.__calls.push(['openExternal', u])
    }
  })
}
const calls = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __calls: Array<[string, string]> }).__calls.slice())
const resetCalls = (app: ElectronApplication) => app.evaluate(() => void ((globalThis as unknown as { __calls: unknown[] }).__calls.length = 0))

test('SNT4.3 + SNT4.5 + SNT5.6: PDF – openPath, link – openExternal, .exe/.bat – pokazane w folderze z dopiskiem, „Otwórz wszystko (5)”, „Pokaż w folderze”; plik nie dotarł; nawigacja zablokowana', async () => {
  const dir = seedFolder('open', { days: { [TODAY]: { blocks: [{ id: 'w1', categoryId: 'inne', startMin: 15 * 60, durationMin: 60, fixed: false, name: 'Blok Z' }] } } })
  const src = mkdtempSync(join(tmpdir(), 'rd-pc07-src-'))
  const pdf = join(src, 'raport.pdf')
  const exe = join(src, 'setup.exe')
  const bat = join(src, 'skrypt.bat')
  const img = join(src, 'foto.png')
  writeFileSync(pdf, Buffer.alloc(2048, 0x41))
  writeFileSync(exe, Buffer.from('MZ fake'))
  writeFileSync(bat, 'echo hi')
  writeFileSync(img, png())
  let L = await launch({ now: NOW, env: { RD_DATA_DIR: dir, RD_E2E_ATTACH: `${pdf};${exe};${bat};${img}` } })
  try {
    await withMainLog(L.userData, async () => {
      const { app, page } = L
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await recordShell(app)
      const startUrl = page.url()
      await page.getByTestId('block-w1').click({ position: { x: 10, y: 10 } })
      await page.getByTestId('attach-pick').click()
      const rows = page.getByTestId('attachment')
      await expect(rows).toHaveCount(4, { timeout: 30_000 })
      await page.getByTestId('attach-link-add').click()
      await page.getByTestId('attach-link-input').fill('example.org/strona')
      await page.getByTestId('attach-link-input').press('Enter')
      await expect(rows).toHaveCount(5, { timeout: 30_000 })
      await expect(page.getByTestId('attach-open-all')).toHaveText('Otwórz wszystko (5)')
      // Program files carry the note; the others not.
      for (const n of ['setup.exe', 'skrypt.bat']) await expect(rows.filter({ hasText: n }).getByTestId('attachment-note')).toHaveText('Program – kliknięcie pokaże go w folderze.')
      for (const n of ['raport.pdf', 'foto.png']) await expect(rows.filter({ hasText: n }).getByTestId('attachment-note')).toHaveCount(0)
      await page.getByTestId('attachments').scrollIntoViewIfNeeded()
      await shot(page, 'SNT4.3-1-lista-zalacznikow')

      // PDF → openPath (its default program), nothing else.
      await rows.filter({ hasText: 'raport.pdf' }).getByTestId('attachment-open').click()
      await expect.poll(() => calls(app)).toHaveLength(1)
      let c = await calls(app)
      expect(c[0][0]).toBe('openPath')
      expect(c[0][1]).toMatch(/attachments[\\/][^\\/]+[\\/]raport\.pdf$/)
      // Link → openExternal (the browser), never the app's window.
      await resetCalls(app)
      await page.locator('[data-testid="attachment"][data-kind="link"]').getByTestId('attachment-open').click()
      await expect.poll(() => calls(app)).toEqual([['openExternal', 'https://example.org/strona']])
      expect(page.url()).toBe(startUrl)
      // .exe and .bat → shown in the folder, never openPath.
      for (const n of ['setup.exe', 'skrypt.bat']) {
        await resetCalls(app)
        await rows.filter({ hasText: n }).getByTestId('attachment-open').click()
        await expect.poll(() => calls(app)).toHaveLength(1)
        c = await calls(app)
        expect(c[0][0]).toBe('showItemInFolder')
        expect(c[0][1].endsWith(n)).toBe(true)
      }
      await shot(page, 'SNT4.3-2-po-kliknieciu-exe')
      // „Pokaż w folderze” of the PDF.
      await resetCalls(app)
      await rows.filter({ hasText: 'raport.pdf' }).getByTestId('attachment-show').click()
      await expect.poll(() => calls(app)).toHaveLength(1)
      c = await calls(app)
      expect(c[0][0]).toBe('showItemInFolder')
      expect(c[0][1].endsWith('raport.pdf')).toBe(true)
      // „Otwórz wszystko (5)” – every one, by the same rules.
      await resetCalls(app)
      await page.getByTestId('attach-open-all').click()
      await expect.poll(() => calls(app).then((x) => x.length)).toBe(5)
      c = await calls(app)
      const kinds = c.map(([k, p]) => `${k}:${p.split(/[\\/]/).pop()}`).sort()
      expect(kinds).toEqual(['openExternal:strona', 'openPath:foto.png', 'openPath:raport.pdf', 'showItemInFolder:setup.exe', 'showItemInFolder:skrypt.bat'])

      // SNT5.6: the main window refuses to navigate away (a dropped file or link would do this). Playwright's own locators keep
      // waiting for the cancelled navigation, so the page is read through evaluate and the window captured by Electron.
      const mainUrl = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.webContents.getURL())
      for (const target of ['file:///tmp/upuszczony.pdf', 'https://example.org/']) {
        await page.evaluate((t) => {
          window.location.href = t
        }, target)
        await new Promise((r) => setTimeout(r, 2000))
        expect(await mainUrl()).toBe(startUrl)
        expect(await page.evaluate(() => !!document.querySelector('[data-testid="today"]') && !!document.querySelector('[data-testid="attachments"]'))).toBe(true)
      }
      // Buttons still work after the attempts: „Otwórz wszystko” once more reaches the shell.
      await resetCalls(app)
      await page.evaluate(() => (document.querySelector('[data-testid="attach-open-all"]') as HTMLButtonElement).click())
      await expect.poll(() => calls(app).then((x) => x.length)).toBe(5)
      const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Regulated Day Test')!.webContents.capturePage()).toPNG().toString('base64'))
      writeFileSync(join(SHOTS, 'SNT5.6-okno-po-probie-nawigacji.png'), Buffer.from(png, 'base64'))
    })
    expect(L.errors).toEqual([])
  } finally {
    await L.app.close()
  }

  // SNT4.5: the record without its file (as on the second computer before OneDrive brings it).
  const rec = attachmentRecords(dir).find((r) => r.name === 'foto.png' || r.file?.fileName === 'foto.png')!
  expect(rec).toBeTruthy()
  const fileAt = join(dir, 'attachments', rec.id, 'foto.png')
  const away = join(src, 'foto-away.png')
  renameSync(fileAt, away)
  L = await launch({ now: NOW, env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(L.userData, async () => {
      const { page } = L
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('block-w1').click({ position: { x: 10, y: 10 } })
      const row = page.getByTestId('attachment').filter({ hasText: 'foto.png' })
      await expect(row).toHaveCount(1, { timeout: 30_000 })
      await expect(row).toHaveAttribute('data-missing', 'true', { timeout: 30_000 })
      await expect(row.getByTestId('attachment-note')).toHaveText('Plik jeszcze nie dotarł z drugiego komputera (OneDrive).')
      await row.getByTestId('attachment-open').click()
      await expect(page.getByText('Ten plik jeszcze nie dotarł na ten komputer – OneDrive go przenosi. Spróbuj za chwilę.')).toBeVisible({ timeout: 10_000 })
      await page.getByTestId('attachments').scrollIntoViewIfNeeded()
      await shot(page, 'SNT4.5-1-plik-nie-dotarl')
      // The file arrives: the note goes, the thumbnail shows.
      copyFileSync(away, fileAt)
      await expect(row).not.toHaveAttribute('data-missing', 'true', { timeout: 90_000 })
      await expect(row.getByTestId('attachment-note')).toHaveCount(0)
      await expect(row.getByTestId('attachment-thumb')).toBeVisible({ timeout: 30_000 })
      await shot(page, 'SNT4.5-2-plik-dotarl')
      expect(readdirSync(join(dir, 'attachments', rec.id))).toContain('foto.png')
    })
    expect(L.errors).toEqual([])
  } finally {
    await L.app.close()
  }
})
