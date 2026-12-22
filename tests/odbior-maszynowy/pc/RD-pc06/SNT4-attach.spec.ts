// RD-pc06 · SNT4.1–SNT4.2 (D410): links of a block – „Dodaj link” with a domain, `javascript:` and `file:` refused, a renamed name kept,
// Ctrl V (webContents.paste) outside a field adds a link to the open block, Ctrl V in the note pastes plain text; a drop next to the panel
// does nothing and the window does not navigate; a block still moves on the axis after it.
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { dayFileFrom } from '../../../../src/shared/model/plan'
import { launch, openBlock, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { shot } from './helpers'

type Json = Record<string, unknown>
const recs = (dir: string): Json[] => {
  try {
    return readdirSync(join(dir, 'attachments')).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(join(dir, 'attachments', n), 'utf8')) as Json)
  } catch {
    return []
  }
}
const live = (dir: string) => recs(dir).filter((r) => r.removedAt == null)

test('SNT4.2 linki: „Dodaj link” z domeną, javascript: i file: odrzucone, zmiana nazwy, Ctrl V poza polem dodaje link, Ctrl V w notatce wkleja tekst', async () => {
  test.setTimeout(300_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-snt4-'))
  const { today } = seedAwake(dir, [
    { id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false },
    { id: 'w2', categoryId: 'inne', startMin: 13 * 60, durationMin: 60, fixed: false }
  ])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  const paste = (text: string) =>
    app.evaluate(async ({ BrowserWindow, clipboard }, t) => {
      clipboard.writeText(t)
      for (const w of BrowserWindow.getAllWindows()) {
        const main = await w.webContents.executeJavaScript('!!document.querySelector(\'[data-testid="today"]\')').catch(() => false)
        if (main) {
          w.focus()
          w.webContents.focus()
          w.webContents.paste()
          return true
        }
      }
      return false
    }, text)
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-w1'))
      await expect(page.getByTestId('attachments')).toBeVisible()
      const rows = page.getByTestId('attachment')
      // „Dodaj link”: the address typed without a scheme – added at once with the domain.
      await page.getByTestId('attach-link-add').click()
      await page.getByTestId('attach-link-input').fill('github.com/Clatir/RegulatedDay')
      await page.getByTestId('attach-link-input').press('Enter')
      await expect(rows).toHaveCount(1, { timeout: 15_000 })
      await expect(rows.first().getByTestId('attachment-name')).toContainText('github.com')
      console.log('SNT4.2 link:', JSON.stringify(await rows.first().innerText()), JSON.stringify(live(dir).map((r) => r.link)))
      await shot(page, 'SNT4.2-1-link-domena')
      // `javascript:` and `file:` – a message, nothing added.
      for (const bad of ['javascript:alert(1)', 'file:///C:/Windows/notepad.exe']) {
        await page.getByTestId('attach-link-add').click()
        await page.getByTestId('attach-link-input').fill(bad)
        await page.getByTestId('attach-link-input').press('Enter')
        const t = page.locator('[data-toast] [role="alert"], [data-toast] [role="status"]').last()
        await expect(t).toBeVisible({ timeout: 10_000 })
        console.log(`SNT4.2 ${bad}:`, JSON.stringify(await t.innerText()))
        if (bad.startsWith('javascript')) await shot(page, 'SNT4.2-2-javascript-odmowa')
        await page.waitForTimeout(500)
        expect(live(dir)).toHaveLength(1)
        await page.keyboard.press('Escape')
      }
      await expect(rows).toHaveCount(1)
      // Rename: the name stays.
      await rows.first().getByTestId('attachment-rename').click()
      await page.getByTestId('attachment-rename-input').fill('Repozytorium RD')
      await page.getByTestId('attachment-rename-input').press('Enter')
      await expect(rows.first().getByTestId('attachment-name')).toHaveText('Repozytorium RD')
      await expect.poll(() => live(dir)[0]?.name).toBe('Repozytorium RD')
      // Ctrl V outside a field – the tile of another block clicked, its panel open.
      await openBlock(page.getByTestId('block-w2'))
      await expect(page.getByTestId('attachments')).toBeVisible()
      await page.getByTestId('block-w2').click({ position: { x: 4, y: 4 } }).catch(() => undefined)
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
      console.log('SNT4.2 paste do okna:', await paste('https://example.com/artykul'))
      await expect.poll(() => live(dir).length, { timeout: 15_000 }).toBe(2)
      const pasted = live(dir).find((r) => JSON.stringify(r).includes('example.com'))!
      console.log('SNT4.2 Ctrl V – rekord:', JSON.stringify(pasted.owner), JSON.stringify(pasted.link))
      expect(JSON.stringify(pasted.owner)).toContain('w2')
      await expect(page.getByTestId('block-w2').getByTestId('attach-badge')).toHaveText('📎1')
      await shot(page, 'SNT4.2-3-ctrlv-kafelek')
      // Ctrl V in the note field: plain text, no link.
      const note = page.getByTestId('note-editor').locator('[contenteditable="true"]').first()
      await note.click()
      await paste('https://example.org/notatka')
      await expect(note).toContainText('https://example.org/notatka')
      await page.waitForTimeout(800)
      expect(live(dir)).toHaveLength(2)
      await page.getByTestId('block-editor-close').click()
      await expect.poll(() => {
        const raw = JSON.parse(readFileSync(join(dir, paths.day(today)), 'utf8'))
        return dayFileFrom(raw, today).blocks.find((b) => b.id === 'w2')?.note ?? ''
      }, { timeout: 15_000 }).toContain('example.org/notatka')
      await shot(page, 'SNT4.2-4-notatka-tekst')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT4.1 upuszczenie pliku obok panelu nic nie robi, okno nie przechodzi na plik; przeciąganie bloku po osi działa', async () => {
  test.setTimeout(300_000)
  const dir = mkdtempSync(join(tmpdir(), 'rd-pc06-snt41-'))
  const { today } = seedAwake(dir, [{ id: 'w1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await openBlock(page.getByTestId('block-w1'))
      await expect(page.getByTestId('attachments')).toBeVisible()
      const url = page.url()
      // A file dropped on an empty place of the window (the day header), not on the panel nor a tile.
      await page.evaluate(() => {
        const target = document.querySelector('[data-testid="day-head"]') ?? document.body
        const dt = new DataTransfer()
        dt.items.add(new File([new Uint8Array(64)], 'raport.pdf', { type: 'application/pdf' }))
        for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }))
      })
      await page.waitForTimeout(1500)
      expect(page.url()).toBe(url)
      expect(live(dir)).toHaveLength(0)
      await expect(page.getByTestId('attachment')).toHaveCount(0)
      await page.getByTestId('block-editor-close').click()
      // The block still moves on the axis (D410: the drag of blocks as before).
      const tile = page.getByTestId('block-w1')
      await tile.scrollIntoViewIfNeeded()
      const b = (await tile.boundingBox())!
      const ppm = Number(await page.getByTestId('timeline-axis').getAttribute('data-ppm'))
      await page.mouse.move(b.x + 40, b.y + 14)
      await page.mouse.down()
      await page.mouse.move(b.x + 40, b.y + 30, { steps: 4 })
      await page.mouse.move(b.x + 40, b.y + 14 + 60 * ppm, { steps: 8 })
      await page.mouse.up()
      await expect.poll(() => {
        const raw = JSON.parse(readFileSync(join(dir, paths.day(today)), 'utf8'))
        return dayFileFrom(raw, today).blocks.find((x) => x.id === 'w1')?.startMin
      }, { timeout: 15_000 }).toBe(11 * 60)
      await shot(page, 'SNT4.1-1-blok-przesuniety-po-upuszczeniu-obok')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
