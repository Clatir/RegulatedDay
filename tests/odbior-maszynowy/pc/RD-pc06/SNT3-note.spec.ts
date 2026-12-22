// RD-pc06 · SNT3.1–SNT3.3: the note of a block (D388) – every button of its toolbar and the Markdown typed at a line's start, saved on
// leaving, the same after opening again (also in „Szablony”); an old note opened and saved with one word more stays to the character;
// a link http opens the browser (shell.openExternal stubbed), ftp is refused; „Powiększ” keeps Tab inside; the counter and the limit;
// the warning about an older computer present in the folder.
import { expect, test, type Page } from '@playwright/test'
import { launch, logicalToday, withMainLog } from '../../../e2e/app'
import { blocksOf, seedFolder, shot, write } from './helpers'

const noteIn = (dir: string, date: string, id = 'n1') => blocksOf(dir, date).find((b) => b.id === id)?.note as string | undefined

async function toEnd(page: Page) {
  const note = page.getByTestId('block-note')
  await note.focus()
  await page.keyboard.press('Control+End')
  await expect
    .poll(() => note.evaluate((el) => { const e = (el as unknown as { editor: { state: { selection: { from: number }; doc: { content: { size: number } } } } }).editor; return e.state.selection.from === e.state.doc.content.size - 1 }))
    .toBe(true)
}

const tool = (page: Page, title: string) => page.getByTestId('note-editor').locator(`button[title="${title}"]`)

test('SNT3.1 notatka: każdy przycisk paska, Ctrl B / Ctrl I, „# ” „- ” „1. ” „> ” – od razu sformatowane, zapis przy wyjściu, po ponownym otwarciu to samo; pole wyboru zapisane od razu; Esc; Szablony', async () => {
  const today = logicalToday()
  const dir = seedFolder('snt31', { [today]: { blocks: [{ id: 'n1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false }] } })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const note = page.getByTestId('block-note')
      const open = async () => {
        await page.getByTestId('block-n1').scrollIntoViewIfNeeded()
        await page.getByTestId('block-n1').click()
        await expect(page.getByTestId('block-editor')).toBeVisible()
      }
      await open()
      await note.click()
      const k = page.keyboard
      // Buttons of the toolbar.
      await tool(page, 'Nagłówek 1').click(); await k.type('Tytul H1'); await k.press('Enter')
      await expect(note.locator('h1')).toHaveText('Tytul H1')
      await tool(page, 'Nagłówek 2').click(); await k.type('Tytul H2'); await k.press('Enter')
      await tool(page, 'Nagłówek 3').click(); await k.type('Tytul H3'); await k.press('Enter')
      await tool(page, 'Pogrubienie (Ctrl+B)').click(); await k.type('gruby'); await tool(page, 'Pogrubienie (Ctrl+B)').click()
      await k.type(' ')
      await tool(page, 'Kursywa (Ctrl+I)').click(); await k.type('pochyly'); await tool(page, 'Kursywa (Ctrl+I)').click()
      await k.type(' ')
      await tool(page, 'Przekreślenie').click(); await k.type('skreslony'); await tool(page, 'Przekreślenie').click()
      await k.press('Enter')
      // Shortcuts.
      await k.press('Control+b'); await k.type('ctrlb'); await k.press('Control+b'); await k.type(' ')
      await k.press('Control+i'); await k.type('ctrli'); await k.press('Control+i'); await k.press('Enter')
      await expect(note.locator('strong', { hasText: 'gruby' })).toBeVisible()
      await expect(note.locator('em', { hasText: 'pochyly' })).toBeVisible()
      await expect(note.locator('s', { hasText: 'skreslony' })).toBeVisible()
      await expect(note.locator('strong', { hasText: 'ctrlb' })).toBeVisible()
      await expect(note.locator('em', { hasText: 'ctrli' })).toBeVisible()
      await tool(page, 'Lista punktowana').click(); await k.type('punkt przycisk'); await k.press('Enter'); await k.press('Enter')
      await tool(page, 'Lista numerowana').click(); await k.type('numer przycisk'); await k.press('Enter'); await k.press('Enter')
      await tool(page, 'Pola wyboru').click(); await k.type('zadanie A'); await k.press('Enter'); await k.type('zadanie B'); await k.press('Enter'); await k.press('Enter')
      await tool(page, 'Cytat').click(); await k.type('cytat przycisk'); await k.press('Enter'); await k.press('Enter')
      // Markdown at a line's start.
      await k.type('# naglowek md'); await k.press('Enter')
      await k.type('- punkt md'); await k.press('Enter'); await k.press('Enter')
      await k.type('1. numer md'); await k.press('Enter'); await k.press('Enter')
      await k.type('> cytat md'); await k.press('Enter'); await k.press('Enter')
      await tool(page, 'Blok kodu').click(); await k.type('kod()')
      // Live formatting (before saving).
      await expect(note.locator('h1')).toHaveCount(2)
      await expect(note.locator('h2')).toHaveText('Tytul H2')
      await expect(note.locator('h3')).toHaveText('Tytul H3')
      await expect(note.locator('ul:not([data-type="taskList"]) > li')).toHaveCount(2)
      await expect(note.locator('ol > li')).toHaveCount(2)
      await expect(note.locator('input[type="checkbox"]')).toHaveCount(2)
      await expect(note.locator('blockquote')).toHaveCount(2)
      await expect(note.locator('pre')).toHaveText('kod()')
      // Not saved while typing.
      expect(noteIn(dir, today) ?? '').toBe('')
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.1-1-formatowanie-na-zywo')
      // A click outside the note saves.
      await page.getByTestId('block-duration').click()
      await expect.poll(() => noteIn(dir, today) ?? '', { timeout: 15_000 }).toContain('# Tytul H1')
      const md = noteIn(dir, today)!
      for (const s of ['## Tytul H2', '### Tytul H3', '**gruby**', '*pochyly*', '~~skreslony~~', '**ctrlb**', '*ctrli*', '- punkt przycisk', '1. numer przycisk', '- [ ] zadanie A', '> cytat przycisk', '# naglowek md', '- punkt md', '1. numer md', '> cytat md', '```', 'kod()']) expect(md).toContain(s)
      expect(md).not.toMatch(/&#/)
      // Opened again – the same.
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toBeHidden()
      await open()
      await expect(note.locator('h1')).toHaveCount(2)
      await expect(note.locator('h2')).toHaveText('Tytul H2')
      await expect(note.locator('h3')).toHaveText('Tytul H3')
      await expect(note.locator('strong', { hasText: 'gruby' })).toBeVisible()
      await expect(note.locator('em', { hasText: 'pochyly' })).toBeVisible()
      await expect(note.locator('s', { hasText: 'skreslony' })).toBeVisible()
      await expect(note.locator('ol > li')).toHaveCount(2)
      await expect(note.locator('input[type="checkbox"]')).toHaveCount(2)
      await expect(note.locator('blockquote')).toHaveCount(2)
      await expect(note.locator('pre')).toHaveText('kod()')
      const text = await note.innerText()
      expect(text).not.toMatch(/\*\*|^#|&#/m)
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.1-2-po-ponownym-otwarciu')
      // A tick saves at once, nothing else changes (no counting – the note only).
      await note.locator('input[type="checkbox"]').first().click()
      await expect.poll(() => noteIn(dir, today), { timeout: 15_000 }).toContain('- [x] zadanie A')
      const b = blocksOf(dir, today).find((x) => x.id === 'n1')!
      expect(b.durationMin).toBe(60)
      expect(b.startMin).toBe(600)
      // Esc brings back the last saved text.
      await toEnd(page)
      await k.type(' NIEZAPISANE')
      await k.press('Escape')
      await expect(note).not.toContainText('NIEZAPISANE')
      expect(noteIn(dir, today)).not.toContain('NIEZAPISANE')
      await k.press('Escape')
      await expect(page.getByTestId('block-editor')).toBeHidden()

      // The same in „Szablony”.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      const tl = page.getByTestId('template-timeline')
      const tile = tl.locator('button[data-testid^="block-"]').first()
      await tile.scrollIntoViewIfNeeded()
      const box = (await tile.boundingBox())!
      await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await toEnd(page)
      await k.press('Enter')
      await k.type('## szablon md'); await k.press('Enter')
      await tool(page, 'Pogrubienie (Ctrl+B)').click(); await k.type('tpl gruby'); await tool(page, 'Pogrubienie (Ctrl+B)').click()
      await k.press('Enter')
      await k.type('- [ ] '); await k.type('zadanie tpl')
      await expect(note.locator('h2')).toHaveText('szablon md')
      await page.getByTestId('block-duration').click()
      await page.waitForTimeout(1500)
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toBeHidden()
      await tile.click({ position: { x: 10, y: Math.round(box.height / 2) } })
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(note.locator('h2')).toHaveText('szablon md')
      await expect(note.locator('strong', { hasText: 'tpl gruby' })).toBeVisible()
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.1-3-szablon-po-ponownym-otwarciu')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

const OLD = 'Pierwsza linia\nDruga linia\n\nPo pustej: C:\\Users\\Szymon\\Dokumenty\\plik.txt\nAdres https://example.com/a_b_c\n*gwiazdki* i _podkreslniki_ 2*3*4 snake_case_name'

test('SNT3.2 stara notatka: samo otwarcie nic nie zapisuje; po dopisaniu słowa reszta co do znaku; kafelek osi i Historia – zwykły tekst', async () => {
  const today = logicalToday()
  const dir = seedFolder('snt32', { [today]: { blocks: [{ id: 'n1', categoryId: 'inne', startMin: 10 * 60, durationMin: 90, fixed: false, note: OLD }] } })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      const note = page.getByTestId('block-note')
      const { readFileSync } = await import('node:fs')
      const { join } = await import('node:path')
      const file = join(dir, `days/${today.slice(0, 4)}/${today}.json`)
      const before = readFileSync(file, 'utf8')
      await page.getByTestId('block-n1').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(note).toContainText('C:\\Users\\Szymon\\Dokumenty\\plik.txt')
      // Observation: which fragments the editor shows as italic (paired *x* / _x_ of an old note).
      console.log('SNT3.2 em:', JSON.stringify(await note.locator('em').allInnerTexts()))
      console.log('SNT3.2 innerText:', JSON.stringify(await note.innerText()))
      await expect(note.locator('pre, code')).toHaveCount(0)
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.2-1-stara-notatka-otwarta')
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toBeHidden()
      await page.waitForTimeout(1500)
      expect(readFileSync(file, 'utf8')).toBe(before)
      // One word at the end.
      await page.getByTestId('block-n1').click()
      await toEnd(page)
      await page.keyboard.type(' dopisek')
      await page.getByTestId('block-duration').click()
      await expect.poll(() => noteIn(dir, today), { timeout: 15_000 }).toContain('dopisek')
      console.log('SNT3.2 zapisane:', JSON.stringify(noteIn(dir, today)))
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.2-2-po-dopisaniu-kursywa')
      expect.soft(noteIn(dir, today), 'reszta notatki co do znaku').toBe(OLD + ' dopisek')
      await page.getByTestId('block-editor-close').click()
      // The tile of the axis: plain text, no marks.
      const tileText = await page.getByTestId('block-n1').innerText()
      expect(tileText).not.toMatch(/\\\\|\\\*|\\_|&#/)
      await shot(page, 'SNT3.2-3-kafelek-osi')
      // History: the version of the day as plain text.
      await page.getByTestId('nav-history').click()
      await expect(page.getByTestId('page-history')).toBeVisible()
      await page.getByText('Plan dnia', { exact: false }).first().click()
      await page.waitForTimeout(1500)
      await shot(page, 'SNT3.2-4-historia')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SNT3.3 link http otwiera przeglądarkę, ftp odrzucony; „Powiększ” – Tab w nakładce, Esc wraca; licznik od 9000, limit 10 000; ostrzeżenie o starszym komputerze', async () => {
  const today = logicalToday()
  const dir = seedFolder('snt33', { [today]: { blocks: [{ id: 'n1', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, note: 'start' }] } })
  // A second computer of version 1.8.0 present in the folder.
  write(dir, '.presence/laptopstary.json', { format: 1, computer: 'laptopstary', name: 'Laptop', windowsId: null, appVersion: '1.8.0', rulesVersion: 1, versions: [], installing: null, lastPresence: Date.now() - 3600_000, lastUse: null, lastOutsideInput: null, state: 'closed', locked: false, power: null, seenLeader: null, settled: true, lastEvents: {}, writtenAt: Date.now() - 3600_000 })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await app.evaluate(({ shell }) => {
        const g = globalThis as unknown as { opened: string[] }
        g.opened = []
        shell.openExternal = async (u: string) => { g.opened.push(u) }
      })
      const opened = () => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened)
      const note = page.getByTestId('block-note')
      await page.getByTestId('block-n1').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await toEnd(page)
      await page.keyboard.type(' https://example.com/strona ')
      const a = note.locator('a[href^="https://example.com"]')
      await expect(a).toHaveCount(1)
      await a.click()
      await expect.poll(opened).toEqual(['https://example.com/strona'])
      await expect(page.getByTestId('page-today')).toBeVisible()
      // „Link” with ftp – refused with a message, stays text.
      await toEnd(page)
      await page.keyboard.type(' ftp-adres')
      await page.keyboard.press('Shift+Control+ArrowLeft')
      await tool(page, 'Link (http lub https)').click()
      await page.getByTestId('note-link-input').fill('ftp://serwer/plik')
      await page.getByTestId('note-link-input').press('Enter')
      await expect(page.getByText('Link musi zaczynać się od http:// albo https://.')).toBeVisible()
      await expect(note.locator('a[href^="ftp"]')).toHaveCount(0)
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.3-1-ftp-odrzucony')
      await page.keyboard.press('Escape').catch(() => undefined)
      // „Powiększ”: whole window, Tab stays inside, Esc back with the text.
      await page.getByTestId('note-expand').click()
      const ed = page.getByTestId('note-editor')
      await expect(ed).toHaveAttribute('role', 'dialog')
      const vb = await ed.boundingBox()
      expect(vb!.width).toBeGreaterThan(1200)
      await page.keyboard.type(' POWIEKSZONE')
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab')
        expect(await ed.evaluate((el) => el.contains(document.activeElement))).toBe(true)
      }
      await shot(page, 'SNT3.3-2-powieksz')
      await page.keyboard.press('Escape')
      await expect(ed).not.toHaveAttribute('role', 'dialog')
      await expect(note).toContainText('POWIEKSZONE')
      // Long text: the warning about the older computer over 2000; the counter from 9000; nothing over 10 000.
      await toEnd(page)
      await note.evaluate((el, t) => {
        const dt = new DataTransfer()
        dt.setData('text/plain', t)
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
      }, ' ' + 'a'.repeat(2500))
      await expect(page.getByTestId('note-warning')).toContainText('Notatka ma ponad 2000 znaków – na komputerze Laptop ze starszą wersją aplikacji zostanie obcięta.')
      await expect(page.getByTestId('note-counter')).toHaveCount(0)
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.3-3-ostrzezenie-starszy-komputer')
      await note.evaluate((el, t) => {
        const dt = new DataTransfer()
        dt.setData('text/plain', t)
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
      }, 'b'.repeat(6600))
      await expect(page.getByTestId('note-counter')).toContainText('z 10 000')
      const before = await note.innerText()
      await note.evaluate((el, t) => {
        const dt = new DataTransfer()
        dt.setData('text/plain', t)
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
      }, 'c'.repeat(3000))
      const after = await note.innerText()
      expect(after.length).toBeLessThanOrEqual(10_000 + 50)
      expect(after.includes('ccc')).toBe(false)
      expect(before.length).toBeGreaterThan(9000)
      await note.scrollIntoViewIfNeeded()
      await shot(page, 'SNT3.3-4-licznik-limit')
      await page.getByTestId('block-duration').click()
      await expect.poll(() => (noteIn(dir, today) ?? '').length, { timeout: 15_000 }).toBeGreaterThan(9000)
      expect((noteIn(dir, today) ?? '').length).toBeLessThanOrEqual(10_000)
    })
    expect(errors.filter((e) => !e.includes('rd-dymek'))).toEqual([])
  } finally {
    await app.close()
  }
})
