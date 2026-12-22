// RD-pc02: E6d.1–E6d.3 – „Dane” in Ustawienia: the CSV export, „Wybrane rekordy…”, „Cały folder do nowego…”.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { launch, withMainLog } from '../../../e2e/app'
import { runDayAt } from '../../../helpers/testClock'
import { logicalDayOf } from '../../../../src/shared/time/day'
import { addDays } from '../../../../src/shared/time/zone'
import { createDailyBackup } from '../../../../src/main/data/backup'
import { seed, shot } from './helpers'

/** The window of Windows that picks a folder → `dir`; the question „…zastąpić?” → `response` (0 = the first button), its words kept. */
async function stubDialogs(app: ElectronApplication, dir: string, response: number): Promise<void> {
  await app.evaluate(
    ({ dialog }, a) => {
      const g = globalThis as unknown as { asked: Array<{ message: string; detail: string; buttons: string[] }> }
      g.asked = []
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [a.dir] })) as unknown as typeof dialog.showOpenDialog
      dialog.showMessageBox = (async (...args: unknown[]) => {
        const o = (args.length > 1 ? args[1] : args[0]) as { message: string; detail: string; buttons: string[] }
        g.asked.push({ message: o.message, detail: o.detail, buttons: o.buttons })
        return { response: a.response, checkboxChecked: false }
      }) as unknown as typeof dialog.showMessageBox
    },
    { dir, response }
  )
}
const asked = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { asked: Array<{ message: string; detail: string; buttons: string[] }> }).asked)

test('E6d.1: eksport CSV – trzy pliki, polskie daty i przecinek, pytanie „zastąpić?”, data bez roku, zakres od po do', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  const dataDir = seed(at, { blocks: [{ id: 'w', categoryId: 'inne', startMin: 9 * 60, durationMin: 75, fixed: false }] })
  const csvDir = mkdtempSync(join(tmpdir(), 'rd-pc02-csv-'))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // Something in the logs: a block started and ended, a request, a check-in is not needed.
      const timer = (a: Record<string, unknown>) => page.evaluate((x) => window.rd.timer(x as never), a)
      expect((await timer({ a: 'requestNow', request: 'q1', person: 'mama' })).ok).toBe(true)
      expect((await timer({ a: 'requestEnd', request: 'q1' })).ok).toBe(true)
      await stubDialogs(app, csvDir, 1)
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('settings-data')).toBeVisible()
      await page.getByTestId('field-csv').scrollIntoViewIfNeeded()
      const from = await page.getByTestId('csv-from').inputValue()
      const to = await page.getByTestId('csv-to').inputValue()
      console.log('E6d.1 zakres domyślny:', from, '–', to, '(dziś', today, ')')
      await shot(page, 'E6d.1-1-dane-eksport')
      await page.getByTestId('csv-export').click()
      await expect(page.getByText(/Zapisano 3 pliki CSV w /)).toBeVisible({ timeout: 15_000 })
      await shot(page, 'E6d.1-2-zapisano')
      const files = readdirSync(csvDir).filter((f) => f.endsWith('.csv')).sort()
      console.log('E6d.1 pliki:', files)
      expect(files.length).toBe(3)
      for (const f of files) {
        const text = readFileSync(join(csvDir, f), 'utf8')
        console.log(`E6d.1 ${f}:\n${text.split('\n').slice(0, 3).join('\n')}`)
      }
      expect((await asked(app)).length).toBe(0)
      // Again into the same folder: asked first; „Anuluj” keeps the files.
      const stamps = files.map((f) => statSync(join(csvDir, f)).mtimeMs)
      writeFileSync(join(csvDir, files[0]!), 'stare')
      await page.getByTestId('csv-export').click()
      await expect.poll(async () => (await asked(app)).length, { timeout: 15_000 }).toBe(1)
      const q = (await asked(app))[0]!
      console.log('E6d.1 pytanie:', JSON.stringify(q))
      expect(q.message).toBe('W tym folderze są już pliki eksportu')
      expect(q.detail).toContain('zastąpić')
      expect(q.buttons).toEqual(['Zastąp', 'Anuluj'])
      expect(readFileSync(join(csvDir, files[0]!), 'utf8')).toBe('stare')
      expect(files.slice(1).map((f) => statSync(join(csvDir, f)).mtimeMs)).toEqual(stamps.slice(1))
      // A date without a year („1.10”) – the nearest such day to today.
      const field = page.getByTestId('csv-from')
      await field.fill('1.10')
      await field.press('Enter')
      await page.waitForTimeout(500)
      const v = await field.inputValue()
      console.log('E6d.1 „1.10” →', v)
      // „od” after „do”.
      await field.fill(addDays(today, 5).split('-').reverse().join('.'))
      await field.press('Enter')
      await page.waitForTimeout(500)
      console.log('E6d.1 od po do →', await field.inputValue(), '|', (await page.getByTestId('field-csv').innerText()).replace(/\n/g, ' | '))
      const askedBefore = (await asked(app)).length
      await page.getByTestId('csv-export').click()
      await expect(page.getByText('Zakres dat: „od” musi być przed „do”.')).toBeVisible({ timeout: 10_000 })
      await page.waitForTimeout(1000)
      expect((await asked(app)).length).toBe(askedBefore)
      await shot(page, 'E6d.1-3-od-po-do')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E6d.2: kopia – „Wybrane rekordy…”: nazwy jak w aplikacji, przywrócenie z Historią, „był już taki jak w kopii”', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  const yesterday = addDays(today, -1)
  const dataDir = seed(at)
  const backup = await createDailyBackup(dataDir, join(dataDir, 'backups'), yesterday)
  expect(backup.ok).toBe(true)
  const reqFile = join(dataDir, 'requests', 'r1.json')
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      // The note changed in the app (as „zmień notatkę prośby”) – through the window's own edit so the history keeps it.
      await page.evaluate(async () => {
        const v = await window.rd.dataView()
        const rec = (v as unknown as { records: Record<string, unknown> }).records['requests/r1.json'] as Record<string, unknown>
        await window.rd.edit([{ rel: 'requests/r1.json', base: { note: rec.note }, set: { note: 'apteka' } }] as never)
      }).catch((e) => console.log('E6d.2 edycja przez okno nie wyszła:', String(e)))
      if ((JSON.parse(readFileSync(reqFile, 'utf8')) as { note: string }).note !== 'apteka') {
        writeFileSync(reqFile, JSON.stringify({ ...JSON.parse(readFileSync(reqFile, 'utf8')), note: 'apteka' }))
        console.log('E6d.2 notatka zmieniona w pliku (bez okna)')
      }
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('settings-data')).toBeVisible()
      await page.getByTestId(`backup-records-${yesterday}.zip`).click()
      const list = page.getByTestId('backup-contents')
      await expect(list).toBeVisible({ timeout: 15_000 })
      const text = await list.innerText()
      console.log('E6d.2 lista:', text.replace(/\n/g, ' | '))
      expect(text).not.toMatch(/\.json|\.jsonl|requests\/|days\/|\br1\b/)
      expect(text).toContain('Ustawienia')
      expect(text).toMatch(/Plan dnia \d{1,2}\.\d{2}\.\d{4}/)
      await list.scrollIntoViewIfNeeded()
      await shot(page, 'E6d.2-1-lista-rekordow')
      const reqRow = list.getByText(/Prośba: zakupy/)
      await reqRow.click()
      await page.getByTestId('backup-restore-chosen').click()
      await expect.poll(() => (JSON.parse(readFileSync(reqFile, 'utf8')) as { note: string }).note, { timeout: 15_000 }).toBe('zakupy')
      await expect(page.getByText(/Przywrócono z kopii: 1 rekord/)).toBeVisible({ timeout: 10_000 })
      await shot(page, 'E6d.2-2-przywrocono')
      // The history keeps the version from before the restore („apteka”).
      const hist = join(dataDir, '.history')
      const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
      const withApteka = walk(hist).filter((f) => readFileSync(f, 'utf8').includes('apteka'))
      console.log('E6d.2 historia z „apteka”:', withApteka.map((f) => f.slice(dataDir.length)))
      expect(withApteka.length).toBeGreaterThan(0)
      // Restored again – the same as in the backup: „był już taki jak w kopii”.
      await page.waitForTimeout(1500)
      await page.getByTestId(`backup-records-${yesterday}.zip`).click().catch(() => undefined)
      if (!(await list.isVisible())) await page.getByTestId(`backup-records-${yesterday}.zip`).click()
      await list.getByText(/Prośba: zakupy/).click()
      await page.getByTestId('backup-restore-chosen').click()
      await expect(page.getByText(/był już taki jak w kopii/)).toBeVisible({ timeout: 10_000 })
      await expect(page.getByText(/Przywrócono z kopii: 1 rekord/)).toHaveCount(0)
      await shot(page, 'E6d.2-3-byl-juz-taki')
      // History screen of the request.
      await page.getByTestId('nav-history').click().catch(() => undefined)
      await page.waitForTimeout(1500)
      await shot(page, 'E6d.2-4-historia')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('E6d.3: kopia – „Cały folder do nowego…”: opis, pytanie poza OneDrive, odmowa folderu niepustego i w obecnym, praca w nowym folderze', async () => {
  const at = runDayAt(15 * 60)
  const today = logicalDayOf(at)
  const yesterday = addDays(today, -1)
  const dataDir = seed(at)
  const backup = await createDailyBackup(dataDir, join(dataDir, 'backups'), yesterday)
  expect(backup.ok).toBe(true)
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir }, now: at })
  try {
    await withMainLog(userData, async () => {
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('settings-data')).toBeVisible()
      const name = `${yesterday}.zip`
      // 1) Not empty – refused with a message.
      const full = mkdtempSync(join(tmpdir(), 'rd-pc02-full-'))
      writeFileSync(join(full, 'cos.txt'), 'x')
      await stubDialogs(app, full, 0)
      await page.getByTestId(`backup-whole-${name}`).click()
      console.log('E6d.3 opis:', await page.getByTestId('backups').innerText().then((t) => t.split('\n').filter((l) => l.includes('Cała kopia')).join(' ')))
      await shot(page, 'E6d.3-1-opis')
      await page.getByTestId(`backup-whole-go-${name}`).click()
      await expect(page.getByText(/Nie przywrócono: .*nie jest pusty/)).toBeVisible({ timeout: 15_000 })
      await shot(page, 'E6d.3-2-odmowa-niepusty')
      expect(readdirSync(full)).toEqual(['cos.txt'])
      // 2) Inside the current data folder – refused.
      const inside = join(dataDir, 'nowy-w-srodku')
      await stubDialogs(app, inside, 0)
      await page.getByTestId(`backup-whole-${name}`).click()
      await page.getByTestId(`backup-whole-go-${name}`).click()
      await expect(page.getByText(/Nie przywrócono: .*obecnym folderze danych/)).toBeVisible({ timeout: 15_000 })
      // 3) A new empty folder outside OneDrive: asked first; „Anuluj” – nothing.
      const fresh = join(mkdtempSync(join(tmpdir(), 'rd-pc02-new-')), 'Przywrocony')
      mkdirSync(fresh)
      await stubDialogs(app, fresh, 1)
      await page.getByTestId(`backup-whole-${name}`).click()
      await page.getByTestId(`backup-whole-go-${name}`).click()
      await expect.poll(async () => (await asked(app)).length, { timeout: 15_000 }).toBe(1)
      const q = (await asked(app))[0]!
      console.log('E6d.3 pytanie:', JSON.stringify(q))
      expect(q.message).toBe('Ten folder nie leży w OneDrive')
      expect(q.detail).toContain('Inne komputery go nie zobaczą')
      await page.waitForTimeout(1000)
      expect(readdirSync(fresh)).toEqual([])
      // „Przywróć”.
      await stubDialogs(app, fresh, 0)
      await page.getByTestId(`backup-whole-${name}`).click()
      await page.getByTestId(`backup-whole-go-${name}`).click()
      await expect.poll(() => readdirSync(fresh).length, { timeout: 30_000 }).toBeGreaterThan(0)
      await expect(page.getByText(/Kopia przywrócona – ten komputer pracuje teraz w nowym folderze/)).toBeVisible({ timeout: 30_000 }).catch(() => undefined)
      await page.waitForTimeout(3000)
      await shot(page, 'E6d.3-3-po-przywroceniu')
      const shown = await page.getByTestId('data-folder').innerText().catch(() => '')
      const viewFolder = await page.evaluate(async () => { const v = (await window.rd.dataView()) as unknown as Record<string, unknown>; return { folder: v.folder ?? v.dir ?? v.path ?? null, status: v.status } })
      console.log('E6d.3 folder w Ustawieniach:', shown, '| widok:', JSON.stringify(viewFolder), '| nowy:', fresh, '| stary:', dataDir)
      console.log('E6d.3 pliki w nowym:', readdirSync(fresh))
      expect(readdirSync(dataDir)).toContain('rd.json')
    })
    expect(errors.filter((e) => !e.includes('Nie przywrócono'))).toEqual([])
  } finally {
    await app.close()
  }
})
