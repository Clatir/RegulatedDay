// RD-pc05 · E12.1: „Statystyki” with 15 frozen days over three weeks (one with its log missing, a week with a broken boundary): the note
// „dni zamrożone: N”, four sections, the periods switched, the labels of the boundaries' chart not overlapping, today never counted.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { DEFAULT_GENERAL, rdFrom } from '../../../../src/shared/model/rd'
import { defaultTemplates, firstComputerRecords } from '../../../../src/shared/model/defaults'
import { placeLogical } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { DEFAULT_SETTINGS } from '../../../../src/shared/model/settings'
import { launch, logicalToday, withMainLog } from '../../../e2e/app'
import { shot } from './shot'

function seed(dir: string, days: string[], missing: string[], broken: string[]): void {
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [{ id: 'mama', name: 'Mama', archived: false }, { id: 'tata', name: 'Tata', archived: false }], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
  const grades: string[] = []
  days.forEach((day, i) => {
    const lines: string[] = []
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra }))
    ev('presence.first', 'meta', placeLogical(day, 7 * 60))
    const a = i % 3 === 0 ? [2, 2] : [1, 1]
    ev('energy.checkin', 'energy', placeLogical(day, (8 + (i % 4) * 3) * 60), { answers: { head: a, emotions: [1, 1], senses: [1, 1], body: [1, 1] } })
    ev('request.start', 'timer', placeLogical(day, 12 * 60), { request: `r-${day}`, mode: 'now', person: i % 2 ? 'mama' : 'tata', estimateMin: null, hardEndAt: null })
    ev('request.end', 'timer', placeLogical(day, 12 * 60 + 20 + i), { request: `r-${day}` })
    ev('cost.felt', 'energy', placeLogical(day, 21 * 60), { category: i % 2 ? 'analiza' : 'nauka', feel: 'heavier' })
    grades.push(JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { seed: n - 1 }, missing: [], grade: { boundary: broken.includes(day) ? 'broken' : 'kept', free: false, closed: 'ritual', dayType: 'zwykly' } }))
    if (missing.includes(day)) return
    mkdirSync(join(dir, 'log', day.slice(0, 4), day), { recursive: true })
    writeFileSync(join(dir, 'log', day.slice(0, 4), day, 'seed.jsonl'), lines.join('\n') + '\n')
  })
  const years = [...new Set(days.map((d) => d.slice(0, 4)))]
  for (const y of years) {
    mkdirSync(join(dir, 'grades', y), { recursive: true })
    writeFileSync(join(dir, 'grades', y, 'seed.jsonl'), grades.filter((g) => g.includes(`"day":"${y}`)).join('\n') + '\n')
  }
}

test('E12.1 Statystyki: nota dni zamrożonych, cztery sekcje, okresy, wykres granic bez nachodzących podpisów', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc05-e121-'))
  const today = logicalToday()
  const days = Array.from({ length: 15 }, (_, i) => addDays(today, -15 + i))
  seed(dataDir, days, [days[5]!], [days[3]!, days[9]!])
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('nav-stats')).toBeVisible({ timeout: 60_000 })
      await page.keyboard.press('Control+Digit4')
      await expect(page.getByTestId('stats-days')).toContainText(/dni zamrożone: \d+/, { timeout: 30_000 })
      console.log('nota:', await page.getByTestId('stats-days').textContent())
      for (const s of ['stats-energy', 'stats-accuracy', 'stats-requests', 'stats-boundaries']) await expect(page.getByTestId(s)).toBeVisible()
      await shot(page, 'E12.1-01-statystyki-gora')
      for (const s of ['stats-accuracy', 'stats-requests', 'stats-boundaries']) {
        await page.getByTestId(s).scrollIntoViewIfNeeded()
        await shot(page, `E12.1-02-${s}`)
      }
      // The boundaries' chart: its text labels never overlap each other.
      const overlaps = await page.getByTestId('stats-boundaries').evaluate((el) => {
        const boxes = [...el.querySelectorAll('svg text')].map((t) => t.getBoundingClientRect()).filter((r) => r.width > 0)
        let n = 0
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i]!
            const b = boxes[j]!
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n++
          }
        return { labels: boxes.length, n }
      })
      console.log('podpisy wykresu granic:', JSON.stringify(overlaps))
      expect(overlaps.n).toBe(0)
      const text = (await page.getByTestId('main-window').textContent().catch(() => null)) ?? (await page.locator('main').textContent()) ?? ''
      console.log('tekst sekcji (fragment):', text.slice(0, 1500))
      for (const word of ['źle', 'słabo', 'porażk', 'musisz', 'powinieneś', 'brawo', 'świetnie']) expect(text.toLowerCase()).not.toContain(word)
      // The periods.
      for (const p of ['3 miesiące', 'Od początku', '4 tygodnie']) {
        await page.getByTestId('stats-period').getByRole('radio', { name: p }).click()
        await expect(page.getByTestId('stats-days')).toContainText(/dni zamrożone: \d+/)
        console.log(p, '→', await page.getByTestId('stats-days').textContent())
      }
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
