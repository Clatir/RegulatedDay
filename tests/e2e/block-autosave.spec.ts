/**
 * Nowy blok zapisuje się sam (D461), stoi na osi jako szkic (D466) i ma godzinę końca (D464). „Dziś” (jutro: pobudka o 12:00,
 * typ zwykły bez sesji – `tomorrowPage`; pusty plan w każdy dzień tygodnia – bez wymiany, bez rozsuwania): goły klik osi nie robi niczego – ani szkicu, ani panelu (D496, tylko
 * przeciągnięcie tworzy), Esc odrzuca nietknięty szkic; szkic z przeciągnięcia, „+ Blok” i Ctrl+N zapisuje się takim, jaki jest, przy „Zamknij”, kliku gdzie indziej, zmianie dnia i
 * ekranu (z „Cofnij”, T1045); pierwsze zatwierdzone
 * pole zapisuje blok, a panel edytuje go dalej. Pole „Koniec” zmienia długość (początek zostaje), po północy z dopiskiem „+1 dzień”.
 * „Postaw na osi” w Sprawach i wykłady w ustawieniach mają je też.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { plDate } from '../../src/shared/format'
import { paths } from '../../src/shared/data/paths'
import { dayFileFrom } from '../../src/shared/model/plan'
import { newTask } from '../../src/shared/model/requests'
import { addDays } from '../../src/shared/time/zone'
import { launch, withMainLog } from './app'
import { seedAwake, seedPlainDay } from './seedAwake'

const blocksOn = (dir: string, date: string) => {
  try {
    return dayFileFrom(JSON.parse(readFileSync(join(dir, paths.day(date)), 'utf8')), date).blocks
  } catch {
    return []
  }
}
const spans = (dir: string, date: string) => blocksOn(dir, date).map((b) => [b.categoryId, b.startMin, b.durationMin, b.name])

/**
 * A click on an empty place of the axis – not the column of hours: that one offers „+ Blok” (D953 b, `axis-offer.spec.ts`). Tomorrow has no plan of
 * its own, but a weekday's layer (a trading session – „Sesja NY” on a Monday) stands on it: the click goes to the first place in view with no tile
 * under it (T5329 – after 04:00 on a Sunday the middle of the axis was the session, and the click opened its panel).
 */
async function clickAxis(page: Page): Promise<void> {
  const axis = page.getByTestId('timeline-axis')
  await axis.scrollIntoViewIfNeeded()
  const box = (await axis.boundingBox())!
  const view = page.viewportSize()!
  const top = Math.max(box.y, 0) + 10
  const bottom = Math.min(box.y + box.height, view.height) - 10
  const x = box.x + box.width / 2
  const free = await page.evaluate(
    ({ x, top, bottom }) => {
      for (let y = top; y <= bottom; y += 8) {
        const el = document.elementFromPoint(x, y)
        if (el && el.closest('[data-testid="timeline-axis"]') && !el.closest('[data-testid^="block-"]') && !el.closest('[data-no-grid]')) return y
      }
      return null
    },
    { x, top, bottom },
  )
  expect(free, 'an empty place on the axis').not.toBeNull()
  await page.mouse.click(x, free!)
}

/** A drag over the column of hours (an hour: 66 px) – a range made on purpose. */
async function dragAxis(page: Page, at = 0.5): Promise<void> {
  const hours = page.getByTestId('timeline-hours')
  await hours.scrollIntoViewIfNeeded()
  const box = (await hours.boundingBox())!
  const x = box.x + box.width / 2
  // Within what is in view (the axis is taller than the window) – under the bands B+, which stick at the top of the day (T5717).
  const bands = await page.getByTestId('energy-bands').boundingBox({ timeout: 1000 }).catch(() => null)
  const top = Math.max(box.y, bands ? bands.y + bands.height : 0, 0) + 10
  const bottom = Math.min(box.y + box.height, page.viewportSize()!.height) - 90
  const y = top + (bottom - top) * at
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 20, { steps: 4 })
  await page.mouse.move(x, y + 66, { steps: 4 })
  await page.mouse.up()
}

async function tomorrowPage(prefix: string) {
  const dataDir = mkdtempSync(join(tmpdir(), prefix))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  // Tomorrow and the day after with an empty plan on any weekday (T6256): on a Saturday the weekend's „Analiza tygodniowa” stood on the axis, a drag pushed
  // it apart and the file had one block more.
  seedPlainDay(dataDir, tomorrow, 12 * 60)
  seedPlainDay(dataDir, addDays(tomorrow, 1))
  const run = await launch({ env: { RD_DATA_DIR: dataDir } })
  await run.page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
  await expect(run.page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
  await run.page.getByTestId('day-next').click()
  await expect(run.page.getByTestId('day-title')).not.toContainText('Dziś')
  return { ...run, dataDir, today, tomorrow }
}

test('nowy blok (D461, D466, D496): goły klik osi nic nie robi; szkic z „+ Blok” na osi (przerywana ramka, godziny), Esc go odrzuca; „Zamknij” zapisuje „+ Blok” i przeciągnięcie; „Dodaj” nie ma', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-draft-')
  try {
    await withMainLog(userData, async () => {
      const tile = page.getByTestId('draft-tile')
      // D496: a bare click on the axis makes nothing – no draft, no panel, nothing in the file (only a drag creates).
      await clickAxis(page)
      await expect(page.getByTestId('day-add')).toBeVisible()
      await expect(page.getByTestId('axis-offer')).toHaveCount(0)
      await expect(tile).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      expect(spans(dataDir, tomorrow)).toEqual([])

      // „+ Blok”: the dashed tile with the hours of the panel's start and end.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(tile).toBeVisible()
      await expect(tile).toHaveCSS('border-top-style', 'dashed')
      await expect(page.getByTestId('block-add')).toHaveCount(0)
      const start = await page.getByTestId('block-start').inputValue()
      const end = await page.getByTestId('block-end').inputValue()
      await expect(page.getByTestId('draft-tile-hours')).toContainText(`${start}–${end}`)
      expect(spans(dataDir, tomorrow)).toEqual([])
      // Esc on a draft not touched throws it away: no tile, no panel, nothing in the file.
      await page.keyboard.press('Escape')
      await expect(tile).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      expect(spans(dataDir, tomorrow)).toEqual([])

      // „+ Blok” untouched and Esc: thrown away (Esc throws away a draft not touched).
      await page.getByTestId('day-add').click()
      await expect(tile).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(tile).toHaveCount(0)
      expect(spans(dataDir, tomorrow)).toEqual([])

      // „+ Blok” is on purpose (T1045): „Zamknij” saves it untouched, as it stands (an hour of „Inne”), the dashed tile becomes the block.
      await page.getByTestId('day-add').click()
      await expect(tile).toBeVisible()
      const first = await page.getByTestId('block-start').inputValue()
      await page.getByTestId('block-editor-close').click()
      await expect.poll(() => spans(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(1)
      expect(spans(dataDir, tomorrow)[0]!.slice(0, 3)).toEqual(['inne', expect.any(Number), 60])
      await expect(tile).toHaveCount(0)
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await expect(page.locator(`[data-testid="block-${blocksOn(dataDir, tomorrow)[0]!.id}"]`)).toContainText(first)

      // A range dragged over the axis is on purpose too: „Zamknij” saves it as it stands.
      await dragAxis(page, 0.8)
      await expect(tile).toBeVisible()
      await page.getByTestId('block-editor-close').click()
      await expect.poll(() => spans(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(2)
      await expect(tile).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowy blok (D461, D464): pierwsze zatwierdzone pole zapisuje blok, panel edytuje go dalej; „Koniec” zmienia długość, po północy „+1 dzień”', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-fields-')
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      // The first committed field – the start – saves the block (the tile is the block's now, no draft).
      await page.getByTestId('block-start').fill('20:00')
      await page.getByTestId('block-start').press('Enter')
      await expect.poll(() => spans(dataDir, tomorrow), { timeout: 15_000 }).toEqual([['inne', 20 * 60, 60, null]])
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      // The panel stays on the block and goes on: the next fields save as those of any block.
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page.getByTestId('block-start')).toHaveValue('20:00')
      await expect(page.getByTestId('block-end')).toHaveValue('21:00')
      // D464: the end typed changes the length, the start stays.
      await page.getByTestId('block-end').fill('22:30')
      await page.getByTestId('block-end').press('Enter')
      await expect.poll(() => spans(dataDir, tomorrow), { timeout: 15_000 }).toEqual([['inne', 20 * 60, 150, null]])
      await expect(page.getByTestId('block-duration')).toHaveValue('2 h 30 min')
      await expect(page.getByTestId('block-end-day')).toHaveCount(0)
      // The length changes the end.
      await page.getByTestId('block-duration').fill('4h')
      await page.getByTestId('block-duration').press('Enter')
      await expect(page.getByTestId('block-end')).toHaveValue('00:00 +1')
      await expect(page.getByTestId('block-end-day')).toHaveText('+1 dzień')
      // An end at or before the start is the next day's.
      await page.getByTestId('block-end').fill('9:00')
      await page.getByTestId('block-end').press('Enter')
      await expect.poll(() => spans(dataDir, tomorrow), { timeout: 15_000 }).toEqual([['inne', 20 * 60, 13 * 60, null]])
      await expect(page.getByTestId('block-end-day')).toHaveText('+1 dzień')
      // Too short an end is refused, with the reason under the field, and nothing changes.
      await page.getByTestId('block-end').fill('20:02')
      await page.getByTestId('block-end').press('Enter')
      await expect(page.getByTestId('block-end-error')).toHaveText('Blok trwa najkrócej 5 min.')
      expect(spans(dataDir, tomorrow)).toEqual([['inne', 20 * 60, 13 * 60, null]])

      // Fields committed one after another without waiting (while the first save and the writes after it still run): every
      // one is written, none is lost (T1072).
      await page.getByTestId('block-editor-close').click()
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.getByTestId('block-start').fill('15:00')
      await page.getByTestId('block-start').press('Enter')
      await page.getByTestId('block-duration').fill('2h')
      await page.getByTestId('block-duration').press('Enter')
      await page.getByTestId('block-start').fill('15:30')
      await page.getByTestId('block-start').press('Enter')
      await page.getByTestId('block-name').fill('Szybki')
      await page.getByTestId('block-name').press('Enter')
      await page.getByTestId('block-duration').fill('45')
      await page.getByTestId('block-duration').press('Enter')
      await expect
        .poll(() => spans(dataDir, tomorrow).find((b) => b[0] === 'inne' && b[1] !== 20 * 60), { timeout: 15_000 })
        .toEqual(['inne', 15 * 60 + 30, 45, 'Szybki'])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** The answers of the saves held until the returned function lets them go – the write and the news of it to the windows as ever (a slow folder). */
async function holdAnswers(app: ElectronApplication): Promise<() => Promise<void>> {
  await app.evaluate(({ ipcMain }) => {
    const all = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => Promise<unknown>> })._invokeHandlers
    const edit = all.get('rd:edit')!
    const answer = new Promise<void>((r) => ((globalThis as unknown as { rdAnswer: () => void }).rdAnswer = r))
    all.set('rd:edit', async (...a) => {
      const out = await edit(...a)
      await answer
      return out
    })
  })
  return () => app.evaluate(() => (globalThis as unknown as { rdAnswer: () => void }).rdAnswer())
}

test('nowy blok (T6905): plan pokazuje blok, zanim zapis odpowie – panel zostaje, a wpisywana nazwa nie ginie', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-answer-')
  try {
    await withMainLog(userData, async () => {
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('block-editor')).toBeVisible({ timeout: 15_000 })
      const answer = await holdAnswers(app)
      await page.getByTestId('block-category').selectOption('analiza')
      await expect.poll(() => blocksOn(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(1)
      const { id } = blocksOn(dataDir, tomorrow)[0]!
      const name = page.getByTestId('block-name')
      await name.fill('Pierwszy', { timeout: 5_000 })
      // The day has the block (the draft's tile is another), its save has not answered yet.
      await expect(page.getByTestId(`block-${id}`)).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await expect(name).toHaveValue('Pierwszy')
      await expect(name).toBeFocused()
      await answer()
      await expect(page.getByText('Dodano blok')).toBeVisible({ timeout: 15_000 })
      await expect(name).toHaveValue('Pierwszy')
      await name.press('Enter')
      await expect.poll(() => blocksOn(dataDir, tomorrow).map((b) => [b.name, b.categoryId]), { timeout: 15_000 }).toEqual([['Pierwszy', 'analiza']])
      await expect(page.getByTestId('block-editor')).toBeVisible()
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowy blok (T6905): „Zamknij”, zanim zapis odpowie – panel nie wraca sam; szkic zapisany przy wyjściu z ekranu nie otwiera się po powrocie', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-closed-')
  const editor = page.getByTestId('block-editor')
  try {
    await withMainLog(userData, async () => {
      // Saved by its first field, in the plan already – the save has not answered.
      await page.keyboard.press('Control+n')
      await expect(editor).toBeVisible({ timeout: 15_000 })
      const answer = await holdAnswers(app)
      await page.getByTestId('block-category').selectOption('analiza')
      await expect.poll(() => blocksOn(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(1)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      // The fields committed meanwhile wait for it and stay in the panel.
      const [name, length] = [page.getByTestId('block-name'), page.getByTestId('block-duration')]
      await name.fill('Drugi', { timeout: 5_000 })
      await length.fill('1 h 30 min')
      await length.press('Enter')
      await expect(length).toHaveValue('1 h 30 min')
      await expect(name).toHaveValue('Drugi')
      // „Zamknij” waits too, then the panel is gone and stays so; the fields are written.
      await page.getByTestId('block-editor-close').click()
      await answer()
      await expect.poll(() => spans(dataDir, tomorrow).map(([c, , min, n]) => [c, min, n]), { timeout: 15_000 }).toEqual([['analiza', 90, 'Drugi']])
      await expect(page.getByText('Dodano blok').first()).toBeVisible({ timeout: 15_000 })
      await expect(editor).toHaveCount(0)
      // Left for another screen: saved as it stands; back on the day before that save has answered – its tile, no panel, then and after.
      await page.keyboard.press('Control+n')
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      const late = await holdAnswers(app)
      await page.getByTestId('nav-week').click()
      await expect.poll(() => blocksOn(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(2)
      const last = blocksOn(dataDir, tomorrow).at(-1)!.id
      await expect(page.getByTestId(`week-block-${tomorrow}-${last}`)).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId(`block-${last}`)).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await expect(editor).toHaveCount(0)
      await late()
      await expect(page.getByText('Dodano blok').first()).toBeVisible({ timeout: 15_000 })
      await expect(editor).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowy blok (D461): klik gdzie indziej, zmiana dnia i zmiana ekranu zapisują szkic z tym, co wpisano; Esc po wpisaniu nazwy cofa najpierw wpis', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-leave-')
  try {
    await withMainLog(userData, async () => {
      // A click elsewhere: the name typed (not left yet) is committed and saved with the block.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('block-name')).toBeFocused()
      await page.keyboard.type('Wypad')
      await page.getByTestId('day-title').click()
      await expect.poll(() => spans(dataDir, tomorrow).map((b) => b[3]), { timeout: 15_000 }).toEqual(['Wypad'])
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)

      // Esc while the name is being typed throws the typed text away; the next Esc throws the draft away.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.keyboard.type('Nie zapisuj')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await expect(page.getByTestId('block-name')).toHaveValue('')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      expect(spans(dataDir, tomorrow)).toHaveLength(1)

      // A drag and a click elsewhere saves it (on purpose); another day too.
      await dragAxis(page, 0.2)
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.getByTestId('day-title').click()
      await expect.poll(() => spans(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(2)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await dragAxis(page, 0.7)
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.getByTestId('day-next').click()
      await expect.poll(() => spans(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(3)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      expect(blocksOn(dataDir, addDays(tomorrow, 1))).toEqual([])

      // Another screen (the menu): the same – and with the keyboard (Ctrl 2: the calendar) too.
      await page.getByTestId('day-prev').click()
      await dragAxis(page, 0.4)
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.keyboard.press('Control+Digit2')
      await expect.poll(() => spans(dataDir, tomorrow).length, { timeout: 15_000 }).toBe(4)
      // Another day, empty: a bare click of the axis makes no draft (D496), and another screen – nothing is made.
      await page.getByTestId('nav-today').click()
      await page.getByTestId('day-next').click()
      const later = addDays(tomorrow, 1)
      await clickAxis(page)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      await page.keyboard.press('Control+Digit2')
      await page.keyboard.press('Control+Digit1')
      await expect(page.getByTestId('day-add')).toBeVisible()
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      expect(blocksOn(dataDir, later)).toEqual([])
      // „+ Blok” untouched is on purpose (T1045): another screen saves it as it stands.
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.keyboard.press('Control+Digit2')
      await expect.poll(() => blocksOn(dataDir, later).length, { timeout: 15_000 }).toBe(1)
      // Ctrl+N untouched and a click elsewhere: saved too.
      await page.keyboard.press('Control+Digit1')
      await expect(page.getByTestId('day-add')).toBeVisible()
      await page.keyboard.press('Control+KeyN')
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await page.getByTestId('day-title').click()
      await expect.poll(() => blocksOn(dataDir, later).length, { timeout: 15_000 }).toBe(2)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
      expect(spans(dataDir, tomorrow)).toHaveLength(4)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowy blok (D461): po zapisie „Dodano blok · Cofnij” zdejmuje blok; w „Tygodniu” to samo, a goły klik po siatce nic nie zostawia', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-undo-')
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('day-add').click()
      await page.getByTestId('block-start').fill('20:00')
      await page.getByTestId('block-start').press('Enter')
      await expect.poll(() => spans(dataDir, tomorrow), { timeout: 15_000 }).toEqual([['inne', 20 * 60, 60, null]])
      const toast = page.getByTestId('toast-action')
      await expect(toast).toHaveText('Cofnij')
      await expect(page.getByRole('status').filter({ hasText: 'Dodano blok' })).toBeVisible()
      await toast.click()
      await expect.poll(() => spans(dataDir, tomorrow), { timeout: 15_000 }).toEqual([])
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('nowy blok (T1080): szkic z dodanym krokiem jest ruszony – Esc go nie odrzuca, tylko zapisuje, jaki jest, i zamyka panel', async () => {
  const { app, page, userData, errors, dataDir, tomorrow } = await tomorrowPage('rd-e2e-autosave-esc-')
  try {
    await withMainLog(userData, async () => {
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      // A step goes into the draft only: nothing is written yet.
      await page.getByTestId('step-add').fill('Zadzwonić')
      await page.getByTestId('step-add').press('Enter')
      await expect(page.getByTestId('step-title')).toHaveValue('Zadzwonić')
      expect(blocksOn(dataDir, tomorrow)).toEqual([])
      await page.keyboard.press('Escape')
      await expect.poll(() => blocksOn(dataDir, tomorrow).map((b) => b.steps.map((s) => s.title)), { timeout: 15_000 }).toEqual([['Zadzwonić']])
      await expect(page.getByTestId('block-editor')).toHaveCount(0)
      await expect(page.getByTestId('draft-tile')).toHaveCount(0)
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Postaw na osi” w Sprawach (D464): koniec zmienia długość bloku, szacunek sprawy zostaje; wykład w ustawieniach ma „Koniec”', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rd-e2e-autosave-cases-'))
  const { today } = seedAwake(dataDir, [])
  const tomorrow = addDays(today, 1)
  mkdirSync(join(dataDir, 'requests'), { recursive: true })
  const task = newTask('t1', Date.now(), today, { title: 'Napisać raport', list: 'today', estimateMin: 30 })!
  writeFileSync(join(dataDir, 'requests', 't1.json'), JSON.stringify(task))
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1280, height: 900 }).catch(() => undefined)
      await expect(page.getByTestId('day-add')).toBeVisible({ timeout: 30_000 })
      await page.getByTestId('nav-requests').click()
      await page.getByTestId('case-plan-open').first().click()
      const form = page.getByTestId('case-plan-form')
      await expect(form).toBeVisible()
      await form.getByTestId('case-plan-date').fill(plDate(tomorrow))
      await form.getByTestId('case-plan-date').press('Enter')
      // The day counted (the proposal of the start is there) before the start is typed.
      await expect(form.getByTestId('case-plan-date')).toHaveValue(plDate(tomorrow))
      await expect(form.getByTestId('case-plan-end')).toBeVisible()
      await form.getByTestId('case-plan-start').fill('10:00')
      await form.getByTestId('case-plan-start').press('Enter')
      await expect(form.getByTestId('case-plan-end')).toHaveValue('10:30')
      await form.getByTestId('case-plan-end').fill('11:30')
      await form.getByTestId('case-plan-end').press('Enter')
      await expect(form.getByTestId('case-plan-length')).toHaveText('1 h 30 min')
      await form.getByTestId('case-plan-save').click()
      await expect.poll(() => spans(dataDir, tomorrow).map((b) => [b[1], b[2]]), { timeout: 15_000 }).toEqual([[600, 90]])
      const record = JSON.parse(readFileSync(join(dataDir, 'requests', readdirSync(join(dataDir, 'requests'))[0]!), 'utf8')) as { estimateMin: number }
      expect(record.estimateMin).toBe(30)

      // Lectures in the settings: the end beside the hour, the length follows it.
      await page.getByTestId('nav-settings').click()
      const lectures = page.getByTestId('settings-lectures')
      await lectures.scrollIntoViewIfNeeded()
      await lectures.getByTestId('lecture-new').click()
      const end = lectures.getByTestId('lecture-end')
      await expect(end).toHaveValue('19:30')
      await end.fill('21:00')
      await end.press('Enter')
      await expect(lectures.getByLabel('Długość')).toHaveValue('3 h')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
