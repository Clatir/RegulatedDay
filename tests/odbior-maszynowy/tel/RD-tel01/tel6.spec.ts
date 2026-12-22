// RD-tel01 TEL-6.3: attachments of a computer's block – image, PDF, text in the app's overlay; offline message; back to the block.
import { expect, test } from '@playwright/test'
import { prepare, connect, closeAll, shot, FOLDER, foldMorning } from './helpers'
import { attachmentJson } from '../../../../src/shared/model/attachment'
import { paths } from '../../../../src/shared/data/paths'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { runDayAt } from './helpers'
import { deflateSync } from 'node:zlib'

test.use({ deviceScaleFactor: 1 })
test.afterEach(closeAll)

const PDF = ['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj', '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 300]>>endobj', 'trailer<</Root 1 0 R>>', '%%EOF'].join('\n') + '\n'

function png(w: number, h: number): Uint8Array {
  const crc = (buf: Buffer) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)) } return ~c >>> 0 }
  const chunk = (t: string, d: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const rows = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; rows[o] = 40; rows[o + 1] = 120 + (x % 100); rows[o + 2] = 80 }
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
}

test('TEL-6.3 załączniki: obraz, PDF i tekst w nakładce, powrót do bloku, bez sieci – komunikat, bez „Dodaj plik” i „Pokaż w folderze”', async ({ page }) => {
  const MIN = 9 * 60
  const today = logicalDayOf(runDayAt(MIN))
  const { srv } = await prepare(page, { minute: MIN })
  const put = (rel: string, v: unknown) => srv.drive.put(`${FOLDER}/${rel}`, JSON.stringify(v))
  const add = (id: string, name: string, ext: string, data: string | Uint8Array, at: number) => {
    put(`attachments/${id}.json`, attachmentJson({ id, kind: 'file', name, file: { fileName: name, size: typeof data === 'string' ? data.length : data.length, ext }, link: null, owner: { scope: 'day', date: today, blockId: 'pcblock' }, addedAt: Date.now() + at, removedAt: null } as never))
    srv.drive.put(`${FOLDER}/${paths.attachmentDir(id)}/${name}`, data)
  }
  add('a1', 'zdjecie.png', 'png', png(300, 200), 0)
  add('a2', 'skan.pdf', 'pdf', PDF, 1000)
  add('a3', 'notatka.txt', 'txt', 'Notatka z komputera', 2000)
  add('a4', 'drugi.txt', 'txt', 'Drugi plik tekstowy', 3000)
  await connect(page, srv)
  await foldMorning(page)
  const tile = page.getByTestId('block-pcblock')
  await tile.scrollIntoViewIfNeeded()
  const b = (await tile.boundingBox())!
  await tile.click({ position: { x: 10, y: Math.round(b.height / 2) } })
  const panel = page.getByTestId('phone-block-panel')
  await expect(panel.getByTestId('attachment')).toHaveCount(4)
  await expect(panel.getByTestId('attach-pick')).toHaveCount(0)
  await expect(panel.getByTestId('attachment-show')).toHaveCount(0)
  await panel.getByTestId('attachment').first().scrollIntoViewIfNeeded()
  await shot(page, 'TEL-6.3-lista-zalacznikow')
  const openOne = async (name: string) => { await panel.getByTestId('attachment').filter({ hasText: name }).getByTestId('attachment-open').click(); await expect(page.getByTestId('file-preview')).toBeVisible() }
  await openOne('zdjecie.png')
  await expect(page.getByTestId('file-preview-image')).toBeVisible()
  await expect.poll(() => page.getByTestId('file-preview-image').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(300)
  await shot(page, 'TEL-6.3-obraz')
  await page.getByTestId('file-preview-close').click()
  await expect(page.getByTestId('file-preview')).toHaveCount(0)
  await expect(panel).toBeVisible()
  await openOne('skan.pdf')
  await expect(page.getByTestId('pdf-canvas')).toBeVisible()
  await shot(page, 'TEL-6.3-pdf')
  await page.getByTestId('file-preview-close').click()
  await expect(panel).toBeVisible()
  await openOne('notatka.txt')
  await expect(page.getByTestId('file-preview-text')).toHaveText('Notatka z komputera')
  await page.getByTestId('file-preview-close').click()
  await expect(panel).toBeVisible()
  // Offline: a file not fetched yet.
  srv.drive.offline = true
  await panel.getByTestId('attachment').filter({ hasText: 'drugi.txt' }).getByTestId('attachment-open').click()
  await page.waitForTimeout(4000)
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const err = page.getByTestId('file-preview-error')
  console.log('OFFLINE', (await err.count()) ? await err.innerText() : '(no preview error) ' + body.slice(0, 400))
  await shot(page, 'TEL-6.3-bez-sieci')
  expect(body).toMatch(/sieci|połączeni|internet/i)
  // An already fetched one opens offline.
  if (await page.getByTestId('file-preview-close').count()) await page.getByTestId('file-preview-close').click()
  await openOne('notatka.txt')
  await expect(page.getByTestId('file-preview-text')).toHaveText('Notatka z komputera')
})
