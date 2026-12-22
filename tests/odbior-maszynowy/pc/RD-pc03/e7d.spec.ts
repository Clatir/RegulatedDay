import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { placeLogical, logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { plDate } from '../../../../src/shared/format'
import { launch, withMainLog } from '../../../e2e/app'
import { seed, shot, tmp } from './helpers'

const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay()
const today0 = logicalDayOf(Date.now())
const monday = addDays(today0, -((weekday(today0) + 6) % 7))
const at15 = (d: string) => placeLogical(d, 15 * 60)

async function toCheckin(page: Page): Promise<void> {
  if (await page.getByTestId('goals-skip').isVisible().catch(() => false)) await page.getByTestId('goals-skip').click()
}

test('E7d.1 „Strona B tygodnia” w poniedziałek: pierwsza w planie porannym, minione pn–nd, „ten tydzień”/„poprzedni”, „wstępna”, „brak pomiaru” zamiast 0, bez kolorów oceny; „Dalej” – nie wraca (też drugi komputer); wtorek – brak', async () => {
  const at = at15(monday)
  const dataDir = tmp('rd-pc03-e7d1-')
  seed(dataDir, at, { sessions: false })
  const prevMon = addDays(monday, -7)
  let l = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(l.userData, async () => {
      await expect(l.page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
      const sb = l.page.getByTestId('side-b')
      await expect(sb).toContainText('Strona B tygodnia', { timeout: 30_000 })
      await expect(sb).toContainText(`${plDate(prevMon)}–${plDate(addDays(prevMon, 6))}`)
      await expect(sb).toContainText('ten tydzień')
      await expect(sb).toContainText('poprzedni')
      await expect(sb).toContainText('wstępna')
      await expect(sb).toContainText('brak pomiaru')
      for (const label of ['„Odcinam się”', 'Sygnały przeciążenia', 'Dotrzymane granice', 'Projekty', 'Przesunięcia pory snu', 'Komputer po końcu pracy', 'Komputer po porze snu', 'Regeneracja', 'według osób']) await expect(sb).toContainText(label)
      // First in the morning plan: nothing of the questions (goals, check-in) before it.
      const sbBox = (await sb.boundingBox())!
      for (const id of ['goals-skip', 'checkin-unfold']) {
        const other = l.page.getByTestId(id)
        if (await other.count()) expect((await other.boundingBox())?.y ?? Infinity).toBeGreaterThan(sbBox.y)
      }
      // No colours of a grade in the table: cells only plain or muted.
      const coloured = await sb.locator('td').evaluateAll((tds) => tds.filter((td) => /rose|danger|warn|green|sea|accent|lamp/.test(td.className)).length)
      expect(coloured).toBe(0)
      await expect(sb).not.toContainText(/^\s*0\s*$/m)
      await shot(l.page, 'E7d.1-1-strona-b')
      await l.page.getByTestId('side-b-done').click()
      await expect(sb).toHaveCount(0)
      await toCheckin(l.page)
      await expect(l.page.getByTestId('checkin-unfold')).toBeVisible()
      await shot(l.page, 'E7d.1-2-po-dalej')
      const dayFile = join(dataDir, 'days', monday.slice(0, 4), `${monday}.json`)
      await expect.poll(() => (JSON.parse(readFileSync(dayFile, 'utf8')) as { asked?: { sideB?: string } }).asked?.sideB ?? null, { timeout: 15_000 }).toBe('seen')
    })
  } finally {
    await l.app.close()
  }
  // Another computer (its own app data) on the same folder the same Monday: not again.
  l = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await expect(l.page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
    await l.page.waitForTimeout(3000)
    await expect(l.page.getByTestId('side-b')).toHaveCount(0)
  } finally {
    await l.app.close()
  }
  // Tuesday: none.
  const tue = addDays(monday, 1)
  const dataDir2 = tmp('rd-pc03-e7d1b-')
  seed(dataDir2, at15(tue), { sessions: false })
  l = await launch({ env: { RD_DATA_DIR: dataDir2 }, now: at15(tue) })
  try {
    await expect(l.page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
    await l.page.waitForTimeout(3000)
    await expect(l.page.getByTestId('side-b')).toHaveCount(0)
    await shot(l.page, 'E7d.1-3-wtorek')
  } finally {
    await l.app.close()
  }
})

function seedRitualDays(dataDir: string, at: number, from: number, n: number): void {
  const today = logicalDayOf(at)
  const rdFile = join(dataDir, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), ritualFrom: addDays(today, -30), gameFrom: addDays(today, -30) }, null, 2))
  const lines = Array.from({ length: n }, (_, i) => JSON.stringify({ day: addDays(today, from + i), at, v: 2, how: 'ready', know: { seed: 10 }, missing: [], grade: { boundary: 'kept', closed: 'ritual', dayType: 'zwykly' } }))
  for (const y of new Set(lines.map((x) => (JSON.parse(x) as { day: string }).day.slice(0, 4)))) {
    mkdirSync(join(dataDir, 'grades', y), { recursive: true })
    writeFileSync(join(dataDir, 'grades', y, 'seed.jsonl'), `${lines.filter((x) => x.includes(`"day":"${y}`)).join('\n')}\n`)
  }
}

test('E7d.2 kalibracja: w okresie „Okres kalibracji trwa: N dni z 14”; po okresie karta rano, po trzecim „Nie teraz” nie wraca, przegląd czeka w Ustawieniach', async () => {
  // In the period: 5 days closed by the ritual, the last yesterday.
  const tue = addDays(monday, 1)
  const at = at15(tue)
  const d1 = tmp('rd-pc03-e7d2a-')
  seed(d1, at, { sessions: false })
  seedRitualDays(d1, at, -5, 5)
  let l = await launch({ env: { RD_DATA_DIR: d1 }, now: at })
  try {
    await expect(l.page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
    await l.page.getByTestId('nav-settings').click()
    await expect(l.page.getByTestId('calibration-state')).toContainText(/Okres kalibracji trwa: 5 dni z 14/, { timeout: 30_000 })
    await l.page.getByTestId('calibration-state').scrollIntoViewIfNeeded()
    await shot(l.page, 'E7d.2-1-w-okresie')
  } finally {
    await l.app.close()
  }
  // After the period, deferred twice: the third „Nie teraz” – the morning stops asking; the settings keep it.
  const d2 = tmp('rd-pc03-e7d2b-')
  seed(d2, at, { sessions: false })
  seedRitualDays(d2, at, -20, 14)
  const rdFile = join(d2, 'rd.json')
  writeFileSync(rdFile, JSON.stringify({ ...JSON.parse(readFileSync(rdFile, 'utf8')), calibrationReview: { deferrals: 2, reviewed: null, applied: [] } }, null, 2))
  const review = () => (JSON.parse(readFileSync(rdFile, 'utf8')) as { calibrationReview?: { deferrals: number } }).calibrationReview
  l = await launch({ env: { RD_DATA_DIR: d2 }, now: at })
  try {
    await expect(l.page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
    await toCheckin(l.page)
    await l.page.getByTestId('checkin-unfold').click()
    await l.page.getByTestId('checkin-skip').click()
    await expect(l.page.getByTestId('calibration-card')).toBeVisible({ timeout: 30_000 })
    await expect(l.page.getByTestId('calibration-card')).toContainText('Nie teraz')
    await shot(l.page, 'E7d.2-2-karta-rano')
    await l.page.getByTestId('calibration-later').click()
    await expect(l.page.getByTestId('calibration-card')).toHaveCount(0)
    await expect.poll(() => review()?.deferrals, { timeout: 15_000 }).toBe(3)
  } finally {
    await l.app.close()
  }
  // The next day: no card in the morning, the review waits in the settings.
  const wed = addDays(tue, 1)
  l = await launch({ env: { RD_DATA_DIR: d2 }, now: at15(wed) })
  try {
    await expect(l.page.getByTestId('morning-plan')).toBeVisible({ timeout: 30_000 })
    await toCheckin(l.page)
    if (await l.page.getByTestId('checkin-unfold').isVisible().catch(() => false)) {
      await l.page.getByTestId('checkin-unfold').click()
      await l.page.getByTestId('checkin-skip').click()
    }
    await l.page.waitForTimeout(4000)
    await expect(l.page.getByTestId('calibration-card')).toHaveCount(0)
    await l.page.getByTestId('nav-settings').click()
    await expect(l.page.getByTestId('calibration-state')).toContainText(/odłożony 3 razy|przegląd jest gotowy/)
    await l.page.getByTestId('calibration-state').scrollIntoViewIfNeeded()
    await shot(l.page, 'E7d.2-3-po-trzecim')
  } finally {
    await l.app.close()
  }
})
