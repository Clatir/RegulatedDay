// Machine acceptance RD-pc01: E3.10 – a change that met a change from another computer (the other computer simulated by a write
// to the record's file in the data folder while the field is being edited – what OneDrive's sync brings).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { runDayAt } from '../../../helpers/testClock'
import { readJson, shot } from './helpers'

for (const choice of ['mine', 'theirs'] as const) {
  test(`E3.10 konflikt noty prośby: pasek „Jedna Twoja zmiana spotkała się ze zmianą z innego komputera” → ${choice === 'mine' ? '„Zostaw moje”' : '„Przyjmij z innego komputera”'}`, async () => {
    const at = runDayAt(15 * 60)
    const dir = mkdtempSync(join(tmpdir(), 'rd-pc01-e310-'))
    seedAwake(dir, [], { at })
    mkdirSync(join(dir, 'requests'), { recursive: true })
    const rel = join(dir, 'requests', 'r1.json')
    const rec = { schema: 1, id: 'r1', person: null, estimateMin: 20, note: 'zakupy', createdAt: at, state: 'queued', day: null, block: null }
    writeFileSync(rel, JSON.stringify(rec))
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dir }, now: at })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 860 }).catch(() => undefined)
        await page.getByTestId('nav-requests').click()
        const note = page.getByTestId('request-note').first()
        await expect(note).toHaveValue('zakupy', { timeout: 30_000 })
        await note.fill('moja nota')
        await note.press('Enter')
        await expect.poll(() => readJson<{ note: string }>(rel).note).toBe('moja nota')
        // Then the sync resumes: the laptop's version (changed from the same „zakupy” while its sync was paused) comes as OneDrive's
        // conflict copy beside the file („r1-LAPTOP.json”).
        const copy = join(dir, 'requests', 'r1-LAPTOP.json')
        writeFileSync(copy, JSON.stringify({ ...rec, note: 'nota z laptopa' }))
        const banner = page.getByText(/Jedna Twoja zmiana spotkała się ze zmianą z innego komputera/)
        await expect(banner).toBeVisible({ timeout: 90_000 })
        await shot(page, `E3.10-01-pytanie-${choice}`)
        await page.getByRole('button', { name: 'Pokaż', exact: true }).first().click()
        const q = page.getByTestId('questions')
        await expect(q).toBeVisible()
        test.info().annotations.push({ type: 'question', description: (await q.textContent()) ?? '' })
        await shot(page, `E3.10-02-pokaz-${choice}`)
        await q.getByRole('button', { name: choice === 'mine' ? 'Zostaw moje' : 'Przyjmij z innego komputera' }).first().click()
        const want = choice === 'mine' ? 'moja nota' : 'nota z laptopa'
        await expect.poll(() => readJson<{ note: string }>(rel).note, { timeout: 20_000 }).toBe(want)
        await expect(q).toHaveCount(0)
        await expect(banner).toHaveCount(0, { timeout: 20_000 })
        // No conflict copy left in the folder.
        await expect.poll(() => existsSync(copy), { timeout: 30_000 }).toBe(false)
        await expect(page.getByTestId('request-note').first()).toHaveValue(want)
        await shot(page, `E3.10-03-po-wyborze-${choice}`)
      })
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
}
