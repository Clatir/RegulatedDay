/**
 * RD-pc16 – 1.67.0-MK.1 (the check-in card: one row, „Zapisz” = eight „nie”, „Coś jest inaczej ▸”, the short night) and 1.67.0-MK.3 („Zatwierdź”
 * says what stays as it is and writes it with „Cofnij”) in the built app.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { newTask } from '../../../../src/shared/model/requests'
import { RULES_VERSION } from '../../../../src/shared/model/events'
import { addDays } from '../../../../src/shared/time/zone'
import { placeLogical } from '../../../../src/shared/time/day'
import { runDayAt } from '../../../helpers/testClock'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { blocksOf, events, hm, rawDay, shot, tmp } from './helpers'

const LATE = { id: 'late', categoryId: 'inne', startMin: 27 * 60, durationMin: 30, fixed: false, origin: 'user' as const, name: 'Późny' }

/** Up to the check-in step: „Strona B tygodnia” and the goals out of the way. */
async function toCheckin(page: Page) {
  await expect(page.getByTestId('morning-plan')).toBeVisible({ timeout: 60_000 })
  if (await page.getByTestId('side-b').isVisible()) await page.getByTestId('side-b-done').click()
  if (await page.getByTestId('goals-skip').isVisible()) await page.getByTestId('goals-skip').click()
}

test('1.67.0-MK.1 karta check-inu: jeden wiersz „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸”; „Zapisz” = osiem „nie”; „Coś jest inaczej” rozwija 8 pytań', async () => {
  const at = runDayAt(hm(9))
  for (const variant of ['save', 'unfold'] as const) {
    const dataDir = tmp(`mk1-${variant}`)
    const { today } = seedAwake(dataDir, [LATE], { at })
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
        await toCheckin(page)
        await expect(page.getByTestId('checkin-usual')).toBeVisible({ timeout: 30_000 })
        const row = page.getByTestId('checkin-usual').locator('..')
        console.log(`MK.1 ${variant} wiersz:`, (await row.innerText()).replace(/\n/g, ' | '))
        await expect(page.getByTestId('checkin-usual-save')).toHaveText('Zapisz')
        await expect(page.getByTestId('checkin-unfold')).toContainText('Coś jest inaczej')
        await expect(page.getByTestId('checkin-0')).toHaveCount(0)
        if (variant === 'save') {
          await shot(page, '1.67.0-MK.1-1-jeden-wiersz')
          await page.getByTestId('checkin-usual-save').click()
          await expect.poll(() => events(dataDir, today).filter((e) => e.k === 'energy.checkin').length, { timeout: 15_000 }).toBe(1)
          const ev = events(dataDir, today).find((e) => e.k === 'energy.checkin')!
          console.log('MK.1 zapis wiersza:', JSON.stringify(ev.answers))
          const all = Object.values(ev.answers as Record<string, number[]>).flat()
          expect(all).toHaveLength(8)
          expect(all.every((v) => v === 0)).toBe(true)
          await shot(page, '1.67.0-MK.1-2-po-zapisz')
        } else {
          await page.getByTestId('checkin-unfold').click()
          for (let i = 0; i < 8; i++) await expect(page.getByTestId(`checkin-${i}`)).toBeVisible()
          await expect(page.getByTestId('checkin-8')).toHaveCount(0)
          await shot(page, '1.67.0-MK.1-3-osiem-pytan')
          // The questions' „Zapisz” with eight „nie” – the same answers as the row's.
          await page.getByTestId('checkin-save').click()
          await expect.poll(() => events(dataDir, today).filter((e) => e.k === 'energy.checkin').length, { timeout: 15_000 }).toBe(1)
          const ev = events(dataDir, today).find((e) => e.k === 'energy.checkin')!
          console.log('MK.1 zapis 8× nie:', JSON.stringify(ev.answers))
          expect(Object.values(ev.answers as Record<string, number[]>).flat().every((v) => v === 0)).toBe(true)
        }
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})

test('1.67.0-MK.1 po krótkiej nocy: wiersza „jak zwykle” nie ma, pytania od razu z „tak” przy krótkiej nocy', async () => {
  const at = runDayAt(hm(9))
  const dataDir = tmp('mk1-short')
  const { today } = seedAwake(dataDir, [LATE], { at })
  const yesterday = addDays(today, -1)
  mkdirSync(join(dataDir, 'days', yesterday.slice(0, 4)), { recursive: true })
  writeFileSync(join(dataDir, 'days', yesterday.slice(0, 4), `${yesterday}.json`), JSON.stringify({ schema: 1, date: yesterday, dayType: 'zwykly', blocks: [] }))
  const t = (min: number) => placeLogical(yesterday, min)
  const lines: string[] = []
  let n = 0
  const ev = (k: string, ts: number, extra: Record<string, unknown>) => lines.push(JSON.stringify({ id: `seed-${n}`, c: 'seed', n: n++, t: ts, l: ts, v: RULES_VERSION, day: yesterday, dom: 'meta', k, ...extra }))
  ev('observe.from', t(21 * 60), { at: t(21 * 60), why: 'start' })
  for (let m = 21 * 60 + 5; m < 26 * 60; m += 5) ev('observe.alive', t(m), { at: t(m) })
  for (const kind of ['input', 'use']) ev('gap.open', t(25 * 60 + 42), { gap: `seed-${kind}`, kind, from: t(25 * 60 + 40), lastOutside: t(25 * 60 + 40) })
  ev('observe.to', t(26 * 60), { at: t(26 * 60), why: 'quit' })
  mkdirSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday), { recursive: true })
  writeFileSync(join(dataDir, 'log', yesterday.slice(0, 4), yesterday, 'seed.jsonl'), `${lines.join('\n')}\n`)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await toCheckin(page)
      await expect(page.getByTestId('checkin-short-night')).toBeVisible({ timeout: 30_000 })
      console.log('MK.1 krótka noc:', await page.getByTestId('checkin-short-night').innerText())
      await expect(page.getByTestId('checkin-usual')).toHaveCount(0)
      for (let i = 0; i < 8; i++) await expect(page.getByTestId(`checkin-${i}`)).toBeVisible()
      await expect(page.getByTestId('checkin-1').getByRole('radio', { name: 'tak' })).toHaveAttribute('aria-checked', 'true')
      await shot(page, '1.67.0-MK.1-4-krotka-noc-bez-wiersza')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('1.67.0-MK.3 „Zatwierdź”: opis „Zatwierdź zostawi: …” według kart; jedno kliknięcie odpowiada i zatwierdza bez zmiany planu; „Cofnij” przywraca karty', async () => {
  const at = runDayAt(hm(9))
  const dataDir = tmp('mk3-approve')
  const { today } = seedAwake(dataDir, [LATE, { id: 'b1', categoryId: 'inne', startMin: hm(11), durationMin: 60, fixed: false, origin: 'user', name: 'Praca rano' }], { at })
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
  writeFileSync(join(dataDir, 'requests', 'd1.json'), JSON.stringify(newTask('d1', Date.now(), today, { title: 'Faktura', list: 'inbox', dueDate: today })!))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await toCheckin(page)
      await page.getByTestId('checkin-usual-save').click()
      await expect(page.getByTestId('morning-approve')).toBeVisible({ timeout: 30_000 })
      const keep = page.getByTestId('morning-keep')
      const keepText = (await keep.count()) ? await keep.first().innerText() : `(brak linii) title=${await page.getByTestId('morning-approve').getAttribute('title')}`
      console.log('MK.3 opis:', keepText)
      expect(keepText).toContain('Terminy – pominięte')
      const beforeBlocks = JSON.stringify(blocksOf(dataDir, today))
      const beforeAsked = JSON.stringify(rawDay(dataDir, today)?.asked ?? null)
      await shot(page, '1.67.0-MK.3-1-opis-zatwierdz')
      await page.getByTestId('morning-approve').click()
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony', { timeout: 15_000 })
      await expect(page.getByTestId('morning-approve')).toHaveCount(0)
      expect(JSON.stringify(blocksOf(dataDir, today))).toBe(beforeBlocks)
      const afterAsked = JSON.stringify(rawDay(dataDir, today)?.asked ?? null)
      console.log('MK.3 asked przed/po:', beforeAsked, afterAsked)
      expect(afterAsked).not.toBe(beforeAsked)
      // The task stays in „Skrzynka” (no sprawa on today).
      const task = JSON.parse(readFileSync(join(dataDir, 'requests', 'd1.json'), 'utf8')) as { list: string }
      expect(task.list).toBe('inbox')
      const undo = page.getByRole('button', { name: 'Cofnij' }).last()
      await expect(undo).toBeVisible({ timeout: 10_000 })
      await shot(page, '1.67.0-MK.3-2-po-zatwierdz-cofnij')
      await undo.click()
      await expect(page.getByTestId('morning-approve')).toBeVisible({ timeout: 15_000 })
      await expect.poll(() => JSON.stringify(rawDay(dataDir, today)?.asked ?? null), { timeout: 15_000 }).toBe(beforeAsked)
      await shot(page, '1.67.0-MK.3-3-po-cofnij-karty-wrocily')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
