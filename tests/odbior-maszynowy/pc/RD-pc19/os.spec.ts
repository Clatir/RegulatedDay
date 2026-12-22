// RD-pc19: 1.55.0-OS.1, OS.2, OS.3, OS.5 – „+ Blok HH:MM” from the column of hours, the block beside, its ride with the first block, the block's menu.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { pause, ppmOf, rawBlocks, shot, showMin, yOf } from './helpers'

/** A click of the column of hours at minute `min` – the offer „+ Blok” shows. */
async function offerAt(page: Page, min: number, label: string): Promise<void> {
  const hours = page.getByTestId('timeline-hours')
  const offer = page.getByTestId('axis-offer')
  await expect(async () => {
    await showMin(page, min)
    const box = (await hours.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, (await yOf(page, min)) + 2)
    await expect(offer).toHaveText(label, { timeout: 1000 })
  }).toPass({ timeout: 20_000 })
}

async function drag(page: Page, from: { x: number; y: number }, dy: number): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y + Math.sign(dy) * 30, { steps: 4 })
  await page.mouse.move(from.x, from.y + dy, { steps: 8 })
  await page.mouse.up()
}

test('1.55.0-OS.1 OS.2 OS.3 OS.5: „+ Blok 09:15”, blok obok, jazda z grupą, menu bloku', async () => {
  const at = runDayAt(7 * 60)
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-os-'))
  const { today } = seedAwake(
    dataDir,
    [
      { id: 'p', categoryId: 'inne', startMin: 5 * 60, durationMin: 30, fixed: true, origin: 'user', name: 'Rano' },
      { id: 'x', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'X' }
    ],
    { at }
  )
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('block-x')).toBeVisible({ timeout: 30_000 })
      const offer = page.getByTestId('axis-offer')
      const draft = page.getByTestId('draft-tile')

      // OS.1: a bare click of an empty place of the axis – nothing.
      await showMin(page, 13 * 60)
      const axis = (await page.getByTestId('timeline-axis').boundingBox())!
      await page.mouse.click(axis.x + axis.width / 2, await yOf(page, 13 * 60))
      await pause(500)
      await expect(offer).toHaveCount(0)
      await expect(draft).toHaveCount(0)

      // OS.1: the column of hours at 13:00 (free) – „+ Blok 13:00”; a click beside hides it.
      await offerAt(page, 13 * 60, '+ Blok 13:00')
      await shot(page, '1.55.0-OS.1-01-plus-blok-13-00')
      await page.mouse.click(axis.x + axis.width / 2, await yOf(page, 15 * 60))
      await expect(offer).toHaveCount(0)
      await expect(draft).toHaveCount(0)
      // A scroll hides it too.
      await offerAt(page, 13 * 60 + 30, '+ Blok 13:30')
      await page.mouse.move(axis.x + axis.width / 2, await yOf(page, 14 * 60))
      await page.mouse.wheel(0, 120)
      await expect(offer).toHaveCount(0)
      // The quarter: 13:40 → „+ Blok 13:30” or 13:45 (every 15 min).
      await offerAt(page, 13 * 60 + 15, '+ Blok 13:15')
      // A click opens the draft at 13:15, a name typed and a click beside – saved by itself.
      await offer.click()
      await expect(draft).toHaveAttribute('data-start', String(13 * 60 + 15))
      await page.getByTestId('block-name').fill('Nowy o 13:15')
      await shot(page, '1.55.0-OS.1-02-szkic-13-15')
      await page.mouse.click(axis.x + axis.width / 2, await yOf(page, 17 * 60))
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.name === 'Nowy o 13:15')?.startMin ?? null, { timeout: 15_000 }).toBe(13 * 60 + 15)
      await page.keyboard.press('Escape')

      // OS.2: the column of hours at 9:15 inside „X” 9:00–10:00 – the new block from 9:15 beside „X”, 30 min.
      await offerAt(page, 9 * 60 + 15, '+ Blok 09:15')
      await shot(page, '1.55.0-OS.2-01-plus-blok-09-15-zajeta')
      await offer.click()
      await expect(draft).toHaveAttribute('data-start', String(9 * 60 + 15))
      await page.getByTestId('block-name').fill('Obok')
      const dur = page.getByTestId('block-duration')
      await dur.fill('30')
      await dur.press('Enter')
      await page.getByTestId('block-editor-close').click()
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.name === 'Obok')?.durationMin ?? null, { timeout: 15_000 }).toBe(30)
      const made = rawBlocks(dataDir, today).find((b) => b.name === 'Obok')!
      console.log('OS.2 plik:', JSON.stringify(made))
      expect([made.startMin, made.durationMin, made.alongside, made.besideOf, made.besideMin]).toEqual([555, 30, 'x', 'x', 15])
      const tile = page.getByTestId(`block-${made.id}`)
      await expect(tile).toHaveAttribute('data-lane', /\/2$/)
      await expect(page.getByTestId('block-x')).toHaveAttribute('data-lane', /\/2$/)
      await expect(tile).toContainText('09:15')
      await page.getByTestId('block-x').scrollIntoViewIfNeeded()
      await shot(page, '1.55.0-OS.2-02-blok-obok-09-15')

      // OS.3: „X” dragged to 11:00 – the block beside should go with it to 11:15 (D965).
      const ppm = await ppmOf(page)
      await page.getByTestId('block-x').scrollIntoViewIfNeeded()
      const xBox = (await page.getByTestId('block-x').boundingBox())!
      await drag(page, { x: xBox.x + Math.min(30, xBox.width * 0.3), y: xBox.y + 10 }, 120 * ppm)
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.id === 'x')?.startMin, { timeout: 15_000 }).toBe(11 * 60)
      await pause(1500)
      console.log('OS.3 po X→11:00 (przeciągnięcie):', JSON.stringify(rawBlocks(dataDir, today).filter((b) => b.id === 'x' || b.id === made.id)))
      console.log('OS.3 kafel obok:', await tile.innerText())
      await shot(page, '1.55.0-OS.3-01-x-przeciagniety-na-11')
      const dragRide = (await tile.innerText()).includes('11:15')
      console.log('OS.3 RESULT drag ride:', dragRide)
      // „Cofnij” of the toast – back to the group.
      await page.getByTestId('toast-action').filter({ hasText: 'Cofnij' }).last().click()
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.id === 'x')?.startMin, { timeout: 15_000 }).toBe(9 * 60)
      await pause(800)
      console.log('OS.3 po Cofnij:', JSON.stringify(rawBlocks(dataDir, today).filter((b) => b.id === 'x' || b.id === made.id)))
      await expect(tile).toContainText('09:15')
      await expect(tile).toHaveAttribute('data-lane', /\/2$/)
      // „Przesuń o… → Później o… → 60 min” on „X” alone.
      await page.getByTestId('block-x').scrollIntoViewIfNeeded()
      await page.getByTestId('block-x').click({ button: 'right', position: { x: 10, y: 20 } })
      await page.getByTestId('block-menu-shift').click()
      await page.getByTestId('block-menu-later').click()
      await page.getByTestId('block-menu-later-60').click()
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.id === 'x')?.startMin, { timeout: 15_000 }).toBe(10 * 60)
      await pause(1500)
      console.log('OS.3 po „Przesuń o 60” X:', JSON.stringify(rawBlocks(dataDir, today).filter((b) => b.id === 'x' || b.id === made.id)))
      console.log('OS.3 kafel obok po menu:', await tile.innerText(), '| linia:', await page.getByTestId('group-line-today').innerText().catch(() => '-'))
      const menuRide = (await tile.innerText()).includes('10:15')
      console.log('OS.3 RESULT menu ride:', menuRide)
      await shot(page, '1.55.0-OS.3-02-x-przesun-o-60')
      await page.getByTestId('group-line-today-undo').click().catch(() => undefined)
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.id === 'x')?.startMin, { timeout: 15_000 }).toBe(9 * 60)
      await pause(800)
      // Both selected (Ctrl+click) and „X” dragged to 11:00.
      await page.getByTestId('block-x').scrollIntoViewIfNeeded()
      await page.getByTestId('block-x').click({ modifiers: ['Control'], position: { x: 10, y: 20 } })
      await tile.click({ modifiers: ['Control'], position: { x: 6, y: 6 } })
      const xBox2 = (await page.getByTestId('block-x').boundingBox())!
      await drag(page, { x: xBox2.x + Math.min(30, xBox2.width * 0.3), y: xBox2.y + 30 }, 120 * ppm)
      await pause(1500)
      console.log('OS.3 po zaznaczeniu obu i przeciągnięciu:', JSON.stringify(rawBlocks(dataDir, today).filter((b) => b.id === 'x' || b.id === made.id)))
      console.log('OS.3 kafel obok po zaznaczonych:', await tile.innerText())
      const selRide = (await tile.innerText()).includes('11:15')
      console.log('OS.3 RESULT selected-drag ride:', selRide)
      await shot(page, '1.55.0-OS.3-03-oba-zaznaczone-przeciagniete')
      await page.keyboard.press('Escape')
      // Put „X” at 11:00 and the beside block in the group at 11:15 for the next step (whatever way worked).
      if (!(await tile.innerText()).includes('11:15')) {
        test.info().annotations.push({ type: 'OS.3', description: 'blok obok nie pojechał z X' })
      }
      // The beside block alone dragged to 13:00 – it leaves the group; „X” stays at 11:00.
      await pause(800)
      await tile.scrollIntoViewIfNeeded()
      const tBox = (await tile.boundingBox())!
      const curStart = rawBlocks(dataDir, today).find((b) => b.id === made.id)!.startMin
      const xStartBefore = rawBlocks(dataDir, today).find((b) => b.id === 'x')!.startMin
      const shownStart = (await tile.innerText()).match(/(\d\d):(\d\d)/)!
      const shownMin = Number(shownStart[1]) * 60 + Number(shownStart[2])
      console.log('OS.3 przed przeciągnięciem obok:', curStart, shownMin, xStartBefore)
      await drag(page, { x: tBox.x + Math.min(12, tBox.width * 0.25), y: tBox.y + 8 }, (13 * 60 - shownMin) * ppm)
      await expect.poll(() => rawBlocks(dataDir, today).find((b) => b.id === made.id)?.startMin, { timeout: 15_000 }).toBe(13 * 60)
      const after = rawBlocks(dataDir, today)
      console.log('OS.3 po przeciągnięciu obok→13:00:', JSON.stringify(after.filter((b) => b.id === 'x' || b.id === made.id)))
      expect(after.find((b) => b.id === 'x')!.startMin).toBe(xStartBefore)
      expect(after.find((b) => b.id === made.id)!.alongside ?? null).toBeNull()
      // (lanes: it overlaps „Nowy o 13:15” – an overlap, not a group)
      await shot(page, '1.55.0-OS.3-04-obok-sam-13-00')
      expect.soft(dragRide, 'OS.3: blok obok jedzie z przeciągniętym X').toBe(true)

      // OS.5: the block's menu on „X” (to come).
      await page.getByTestId('block-x').scrollIntoViewIfNeeded()
      await page.getByTestId('block-x').click({ button: 'right', position: { x: 10, y: 20 } })
      const menu = page.getByTestId('block-menu')
      await expect(menu).toBeVisible()
      const entries = await menu.locator('[role="menuitem"], [role="separator"], [role="menuitemcheckbox"]').evaluateAll((els) =>
        els.map((e) => (e.getAttribute('role') === 'separator' ? '—' : ((e.querySelector('span.flex-1')?.textContent ?? (e as HTMLElement).innerText) || '').trim()))
      )
      console.log('OS.5 menu X:', JSON.stringify(entries))
      const labels = entries.filter((e) => e !== '—')
      expect(labels[0]).toMatch(/^Start/)
      expect(labels[1]).toMatch(/^Dodaj blok równolegle/)
      expect(entries.slice(-2)).toEqual(['—', expect.stringMatching(/^Usuń/)])
      await expect(page.getByTestId('block-menu-cancel-note')).toHaveText('Blok zniknie z planu dnia – nie odbędzie się')
      const menuText = await menu.innerText()
      console.log('OS.5 tekst menu:', menuText.replace(/\n/g, ' | '))
      expect(menuText).toContain('Blok czeka w „Zaparkowanych”')
      // The colour of „Usuń” – the warning colour.
      const delColour = await menu.locator('[role="menuitem"]').last().evaluate((e) => getComputedStyle(e.querySelector('span.flex-1') ?? e).color)
      const startColour = await menu.locator('[role="menuitem"]').first().evaluate((e) => getComputedStyle(e.querySelector('span.flex-1') ?? e).color)
      console.log('OS.5 kolor Usuń:', delColour, 'Start:', startColour)
      expect(delColour).not.toBe(startColour)
      await menu.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc19/1.55.0-OS.5-01-menu-bloku.png' })
      // Every disabled entry has its reason under it.
      const disabled = await menu.locator('[aria-disabled="true"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\n/g, ' / ')))
      console.log('OS.5 wyszarzone (X):', JSON.stringify(disabled))
      for (const d of disabled) expect(d.split(' / ').length).toBeGreaterThan(1)
      // „Dodaj blok równolegle” – the draft from the block's start beside it.
      await page.getByTestId('block-menu-parallel').click()
      await expect(draft).toHaveAttribute('data-start', String(xStartBefore))
      await page.keyboard.press('Escape')
      await expect(draft).toHaveCount(0)

      // The past block: „Dodaj blok równolegle” greyed with its line.
      await showMin(page, 5 * 60 + 15)
      await page.getByTestId('block-p').click({ button: 'right', position: { x: 10, y: 10 } })
      await expect(menu).toBeVisible()
      const par = page.getByTestId('block-menu-parallel')
      await expect(par).toHaveAttribute('aria-disabled', 'true')
      await expect(par).toContainText('Obok tego bloku nic już nie stanie – minął albo jest zdjęty z planu')
      const disabledPast = await menu.locator('[aria-disabled="true"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\n/g, ' / ')))
      console.log('OS.5 wyszarzone (miniony):', JSON.stringify(disabledPast))
      for (const d of disabledPast) expect(d.split(' / ').length).toBeGreaterThan(1)
      await menu.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc19/1.55.0-OS.5-02-menu-minionego.png' })
      await page.keyboard.press('Escape')

      // „Tydzień”: no „Dodaj blok równolegle”.
      await page.getByTestId('nav-week').click()
      const wk = page.getByTestId(`week-block-${today}-x`)
      await expect(wk).toBeVisible({ timeout: 15_000 })
      await wk.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await wk.click({ button: 'right', position: { x: 6, y: 6 } })
      await expect(menu).toBeVisible()
      await expect(menu).not.toContainText('Dodaj blok równolegle')
      await expect(page.getByTestId('block-menu-parallel')).toHaveCount(0)
      await menu.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc19/1.55.0-OS.5-03-menu-tydzien.png' })
      await page.keyboard.press('Escape')

      // „Szablony”: no „Dodaj blok równolegle”.
      await page.getByTestId('nav-templates').click()
      await page.getByText('Dzień zwykły', { exact: true }).first().click()
      const tplBlock = page.getByTestId('template-timeline').locator('[data-tile-id]').first()
      await expect(tplBlock).toBeVisible({ timeout: 15_000 })
      await tplBlock.scrollIntoViewIfNeeded()
      await tplBlock.click({ button: 'right', position: { x: 6, y: 6 } })
      await expect(menu).toBeVisible()
      await expect(menu).not.toContainText('Dodaj blok równolegle')
      await menu.screenshot({ path: 'test-results/odbior-maszynowy/RD-pc19/1.55.0-OS.5-04-menu-szablony.png' })
      await page.keyboard.press('Escape')
    })
    console.log('errors:', errors)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
