// RD-pc19: 1.53.0-DJ.6, 1.52.0-ZD.8 – „Statystyki” (odczuwany koszt): answers „klikiem · domyślnie”, the note, a day from before 1.52.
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
import { shot } from './helpers'

type Kind = 'clicked' | 'default' | 'old'
function seed(dir: string, days: Array<[string, Kind]>): void {
  const records = firstComputerRecords(
    { settings: DEFAULT_SETTINGS, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [{ id: 'mama', name: 'Mama', archived: false }], templates: defaultTemplates(), lectures: [], days: {} },
    Date.now(),
    'seed'
  )
  for (const r of records) {
    mkdirSync(dirname(join(dir, r.rel)), { recursive: true })
    writeFileSync(join(dir, r.rel), JSON.stringify(r.value, null, 2))
  }
  const grades: string[] = []
  for (const [day, kind] of days) {
    const lines: string[] = []
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra }))
    const at = (m: number) => placeLogical(day, m)
    ev('presence.first', 'meta', at(7 * 60))
    ev('energy.checkin', 'energy', at(8 * 60), { answers: { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] } })
    if (kind === 'old') ev('cost.felt', 'energy', at(21 * 60), { category: 'analiza', feel: 'heavier' })
    else {
      ev('block.start', 'timer', at(9 * 60), { block: 'a', bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 60, fixed: false }, confirmUntil: null, how: 'click' })
      ev('block.end', 'timer', at(10 * 60), { block: 'a', done: true, rule: null })
      // As „Zamknij dzień” writes it (D929): the default line beside the close – counted only where no block got a click.
      if (kind === 'clicked') ev('block.felt', 'energy', at(21 * 60), { ids: ['a'], feel: 'heavier', src: 'ritual' })
      ev('day.felt', 'energy', at(21 * 60 + 1), { feel: 'usual', byDefault: true })
      ev('ritual.close', 'timer', at(21 * 60 + 1), { how: 'ritual', felt: true })
    }
    grades.push(JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { seed: n - 1 }, missing: [], grade: { boundary: 'kept', free: false, closed: 'ritual', dayType: 'zwykly' } }))
    mkdirSync(join(dir, 'log', day.slice(0, 4), day), { recursive: true })
    writeFileSync(join(dir, 'log', day.slice(0, 4), day, 'seed.jsonl'), lines.join('\n') + '\n')
  }
  const years = [...new Set(days.map(([d]) => d.slice(0, 4)))]
  for (const y of years) {
    mkdirSync(join(dir, 'grades', y), { recursive: true })
    writeFileSync(join(dir, 'grades', y, 'seed.jsonl'), grades.filter((g) => (JSON.parse(g) as { day: string }).day.startsWith(y)).join('\n') + '\n')
  }
}

test('1.53.0-DJ.6 1.52.0-ZD.8: Statystyki – „Odpowiedzi” klikiem · domyślnie, nota, dzień sprzed 1.52', async () => {
  const today = logicalToday()
  const run = async (days: Array<[string, Kind]>, name: string) => {
    const dataDir = mkdtempSync(join(tmpdir(), 'rd-pc19-stats-'))
    seed(dataDir, days)
    const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
    try {
      await withMainLog(userData, async () => {
        await page.setViewportSize({ width: 1280, height: 1000 }).catch(() => undefined)
        await expect(page.getByTestId('nav-stats')).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('nav-stats').click()
        await expect(page.getByTestId('stats-days')).toContainText(`dni zamrożone: ${days.length}`, { timeout: 30_000 })
        const table = page.getByTestId('stats-felt-table')
        await table.scrollIntoViewIfNeeded()
        console.log(`${name} tabela:`, (await table.innerText()).replace(/\n/g, ' | ').replace(/\t/g, ' '))
        const note = page.getByTestId('stats-felt-default')
        console.log(`${name} nota:`, (await note.count()) ? await note.innerText() : '(brak)')
        await page.evaluate(() => document.querySelector('[data-testid="stats-felt-table"]')?.scrollIntoView({ block: 'center' }))
        await shot(page, name)
      })
      expect(errors).toEqual([])
      return { table: await Promise.resolve(), dataDir }
    } finally {
      await app.close()
    }
  }
  // 3 days with a click („ciężej” of the block), 2 with only the default „jak zwykle” of „Zamknij dzień”.
  const d = (k: number) => addDays(today, -k)
  await run([[d(5), 'clicked'], [d(4), 'clicked'], [d(3), 'clicked'], [d(2), 'default'], [d(1), 'default']], '1.53.0-DJ.6-01-statystyki-klikiem-domyslnie')
  // 2 clicks + 2 defaults: too few clicks for „Udział”.
  await run([[d(4), 'clicked'], [d(3), 'clicked'], [d(2), 'default'], [d(1), 'default']], '1.53.0-DJ.6-02-za-malo-klikiem')
  // Days from before 1.52 (the category's answer, „cost.felt”) beside a day of block ratings.
  await run([[d(4), 'old'], [d(3), 'old'], [d(2), 'old'], [d(1), 'clicked']], '1.52.0-ZD.8-01-stare-dni')
})
