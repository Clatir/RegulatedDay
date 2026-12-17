/**
 * Przegląd intuicyjności – okno główne komputera (grupa zrzutów „pc-okno”). Przechodzi codzienne ekrany i przepływy na zmyślonych danych
 * i zapisuje zrzuty z pomiarem (`shot`). To nie test regresji: `expect` tylko czeka na stan. Nie wchodzi do CI – działa z RD_PRZEGLAD.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { templateJson, defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { planBlock, type Template } from '../../src/shared/model/plan'
import { paths } from '../../src/shared/data/paths'
import { addDays } from '../../src/shared/time/zone'
import { placeLogical } from '../../src/shared/time/day'
import { audit, PRZEGLAD, shot as rawShot } from './przegladShot'
import { launch, logicalToday, openBlock, withMainLog } from './app'

test.skip(!PRZEGLAD, 'przegląd intuicyjności – tylko z RD_PRZEGLAD')

const G = 'pc-okno'
const SIZE = { width: 1280, height: 800 }
const ENV = { RD_WORK_AREA: '1280x800' }

/** Kolejne numery zrzutów w jednym teście (nazwa pliku: NN-nazwa). */
let counter = 0
const shot = (page: Page, name: string, opis: string, extra: Record<string, unknown> = {}) => rawShot(page, G, `${String(++counter).padStart(2, '0')}-${name}`, opis, extra)

const write = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), JSON.stringify(value, null, 2))
}

const LONG = 'Przygotowanie prezentacji na spotkanie zespołu projektowego – wersja robocza'

/** Zasiew: zwykły dzień z 9 blokami, inne dni, 12 zadań, 3 prośby, rutyna, szablon; wczoraj i przedwczoraj niezamknięte. */
function seed(dir: string, o: { ritual?: boolean } = {}): { today: string } {
  const today = logicalToday()
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const people = [
    { id: 'ania', name: 'Ania', archived: false },
    { id: 'marek', name: 'Marek', archived: false }
  ]
  const records = firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people, templates: defaultTemplates(), lectures: [], days: {} }, Date.now(), 'seed')
  for (const r of records) write(dir, r.rel, r.value)
  const b = (id: string, h: number, m: number, dur: number, cat: string, extra: Record<string, unknown> = {}) => ({ id, categoryId: cat, startMin: h * 60 + m, durationMin: dur, fixed: false, ...extra })
  const blocks = [
    b('poranek', 8, 0, 30, 'rutyny', { name: 'Poranek', routine: 'poranek' }),
    b('raport', 9, 0, 120, 'analiza', { name: 'Raport tygodniowy' }),
    b('spacer', 11, 30, 15, 'regeneracja', { variantId: 'spacer' }),
    b('obiad', 12, 0, 30, 'posilek', { name: 'Obiad', fixed: true }),
    b('nauka', 13, 0, 60, 'nauka', { name: 'Kurs angielskiego' }),
    b('prezentacja', 14, 30, 60, 'inne', { name: LONG }),
    b('telefon', 14, 30, 30, 'sprawy', { name: 'Telefon do dostawcy', alongside: 'prezentacja' }),
    b('projekt', 17, 0, 60, 'projekty', { name: 'Ogród na balkonie' }),
    b('dziennik', 21, 0, 60, 'journaling', { name: 'Dziennik wieczorny' })
  ]
  write(dir, paths.day(today), { schema: 1, date: today, dayType: 'zwykly', wakeMin: 4 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks })
  for (const [off, list] of [
    [-1, [b('w1', 9, 0, 60, 'analiza', { name: 'Analiza budżetu' }), b('w2', 12, 0, 30, 'posilek', { name: 'Obiad' }), b('w3', 16, 0, 45, 'projekty', { name: 'Ogród na balkonie' })]],
    [-2, [b('p1', 10, 0, 90, 'nauka', { name: 'Kurs angielskiego' }), b('p2', 18, 0, 30, 'regeneracja', { variantId: 'cisza' })]],
    [1, [b('j1', 12, 0, 60, 'analiza', { name: 'Przegląd notatek' }), b('j2', 15, 0, 30, 'inne', { name: 'Rozmowa kwartalna' })]],
    [2, [b('k1', 11, 0, 120, 'projekty', { name: 'Ogród na balkonie' })]],
    [4, [b('l1', 10, 0, 60, 'nauka', { name: 'Kurs angielskiego' })]],
    [9, [b('m1', 13, 0, 90, 'analiza', { name: 'Raport miesięczny' })]],
    [20, [b('n1', 9, 0, 60, 'inne', { name: 'Wizyta u lekarza' })]]
  ] as Array<[number, unknown[]]>) {
    const d = addDays(today, off)
    write(dir, paths.day(d), { schema: 1, date: d, dayType: 'zwykly', wakeMin: off < 0 ? 7 * 60 : undefined, blocks: list })
  }
  write(dir, paths.record('routine', 'poranek'), {
    schema: 1,
    id: 'poranek',
    name: 'Poranek',
    archived: false,
    worse: [{ id: 'w1', name: 'Leki', min: 5 }],
    normal: [
      { id: 'a', name: 'Prysznic', min: 10 },
      { id: 'b', name: 'Śniadanie', min: 20 },
      { id: 'c', name: 'Przegląd planu dnia', min: 5 }
    ]
  })
  const wzor: Template = {
    id: 'spokojna-sobota',
    name: 'Spokojna sobota',
    dayType: 'zwykly',
    weekdays: [(new Date(`${addDays(today, 3)}T12:00:00Z`).getUTCDay() + 6) % 7 + 1],
    archived: false,
    versions: [
      {
        from: '2026-01-01',
        budgetMin: null,
        maxMin: null,
        blocks: [
          planBlock({ id: 's1', categoryId: 'rutyny', startMin: 9 * 60, durationMin: 60, name: 'Powolny poranek', origin: 'template' }),
          planBlock({ id: 's2', categoryId: 'projekty', startMin: 11 * 60, durationMin: 120, name: 'Ogród na balkonie', origin: 'template' }),
          planBlock({ id: 's3', categoryId: 'regeneracja', variantId: 'cisza', startMin: 15 * 60, durationMin: 45, origin: 'template' })
        ]
      }
    ]
  }
  write(dir, paths.record('template', wzor.id), templateJson(wzor))
  const now = Date.now()
  const task = (id: string, title: string, list: string, extra: Record<string, unknown> = {}) =>
    write(dir, paths.record('request', id), { schema: 1, id, kind: 'task', title, person: null, estimateMin: 30, categoryId: 'inne', note: '', createdAt: now - 1000, state: list === 'done' ? 'done' : 'queued', day: null, block: null, list, listDay: list === 'today' ? today : null, doneAt: list === 'done' ? now : null, ...extra })
  task('z1', 'Zamówić filtr do ekspresu', 'inbox')
  task('z2', 'Umówić przegląd roweru', 'inbox', { estimateMin: 15 })
  task('z3', 'Wysłać zestawienie wydatków', 'today', { estimateMin: 45, priority: 'p1', dueDate: addDays(today, 2) })
  task('z4', 'Podlać rośliny', 'today', { estimateMin: 10, categoryId: 'rutyny' })
  task('z5', 'Przejrzeć notatki z kursu', 'week', { categoryId: 'nauka', estimateMin: 60 })
  task('z6', 'Uporządkować szufladę z kablami', 'week', { priority: 'p4' })
  task('z7', 'Zaplanować wyjazd weekendowy', 'someday', { estimateMin: 90, note: 'Sprawdzić pociągi i noclegi.' })
  task('z8', 'Przeczytać książkę o nawykach', 'someday', { categoryId: 'projekty' })
  task('z9', 'Oddać książki do biblioteki', 'week', { doDate: addDays(today, 3) })
  task('z10', 'Zrobić zdjęcia do ogłoszenia', 'inbox', { estimateMin: 20 })
  task('z11', 'Wymienić żarówkę w przedpokoju', 'done')
  task('z12', 'Zapłacić rachunek za internet', 'done')
  const req = (id: string, person: string, note: string, est: number) => write(dir, paths.record('request', id), { schema: 1, id, kind: 'request', person, estimateMin: est, note, createdAt: now - 2000, state: 'queued', day: null, block: null, list: 'inbox', listDay: null, doneAt: null })
  req('p1', 'ania', 'pomoc przy przeprowadzce regału', 40)
  req('p2', 'marek', 'zakupy na weekend', 30)
  req('p3', 'ania', 'odebrać paczkę z punktu', 20)
  // Dzienniki: wczoraj i przedwczoraj z samą obecnością (niezamknięte, gdy rytuał działa), 20 starszych dni zamrożonych (Statystyki, Historia).
  const grades = new Map<string, string[]>()
  for (let i = 1; i <= 22; i++) {
    const day = addDays(today, -i)
    const lines: string[] = []
    let n = 0
    const ev = (k: string, dom: string, at: number, extra: Record<string, unknown> = {}) => lines.push(JSON.stringify({ id: `seed-${day}-${n}`, c: 'seed', n: n++, t: at, l: at, v: 1, day, dom, k, at, ...extra }))
    ev('presence.first', 'meta', placeLogical(day, 7 * 60))
    if (i > 2) {
      ev('energy.checkin', 'energy', placeLogical(day, 8 * 60), { answers: { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] } })
      ev('request.start', 'timer', placeLogical(day, 12 * 60), { request: `r-${day}`, mode: 'now', person: 'ania', estimateMin: null, hardEndAt: null })
      ev('request.end', 'timer', placeLogical(day, 12 * 60 + 20), { request: `r-${day}` })
      ev('cost.felt', 'energy', placeLogical(day, 21 * 60), { category: i % 3 ? 'analiza' : 'projekty', feel: i % 4 ? 'usual' : 'heavier' })
      const list = grades.get(day.slice(0, 4)) ?? []
      list.push(JSON.stringify({ day, at: placeLogical(addDays(day, 2), 9 * 60), v: 1, how: 'ready', know: { seed: n - 1 }, missing: [], grade: { boundary: i % 5 ? 'kept' : 'moved', free: false, closed: 'ritual', dayType: 'zwykly' } }))
      grades.set(day.slice(0, 4), list)
    }
    mkdirSync(join(dir, 'log', day.slice(0, 4), day), { recursive: true })
    writeFileSync(join(dir, 'log', day.slice(0, 4), day, 'seed.jsonl'), lines.join('\n') + '\n')
  }
  for (const [year, list] of grades) {
    mkdirSync(join(dir, 'grades', year), { recursive: true })
    writeFileSync(join(dir, 'grades', year, 'seed.jsonl'), list.join('\n') + '\n')
  }
  if (o.ritual) {
    const rdFile = join(dir, 'rd.json')
    writeFileSync(rdFile, JSON.stringify({ ...(JSON.parse(readFileSync(rdFile, 'utf8')) as Record<string, unknown>), ritualFrom: addDays(today, -2) }, null, 2))
  }
  return { today }
}

async function ready(page: Page): Promise<void> {
  await page.setViewportSize(SIZE).catch(() => undefined)
  await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-raport')).toBeAttached({ timeout: 30_000 })
}

/** „Cofnij” z dymka albo linii, ale nie ten stary po pominiętym check-inie. */
const freshUndo = (page: Page): Locator => page.getByRole('status').filter({ hasNotText: 'Pominięto' }).getByTestId('toast-action').filter({ hasText: 'Cofnij' })
const tile = (page: Page, id: string): Locator => page.getByTestId(`block-${id}`)
/** Przewija oś tak, żeby kafelek był na środku widoku. */
async function show(page: Page, id: string): Promise<void> {
  await tile(page, id).evaluate((el) => el.scrollIntoView({ block: 'center' }))
}
/** Odczyt skali osi: piksele na minutę i y godziny 8:00 (z dwóch kafelków). */
async function scale(page: Page): Promise<{ y8: number; perMin: number; x: number }> {
  const a = (await tile(page, 'poranek').boundingBox())!
  const b = (await tile(page, 'dziennik').boundingBox())!
  return { y8: a.y, perMin: (b.y - a.y) / (13 * 60), x: a.x }
}


test('pc-okno 1: Dziś – plan poranny, oś, panel bloku, błędy pól, menu', async () => {
  test.setTimeout(300_000)
  counter = 0
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      await expect(page.getByTestId('morning-plan')).toBeVisible()
      await shot(page, 'dzis-start', 'Okno główne zaraz po starcie, bez kliknięcia: „Dziś” z kartą „Plan poranny” (krok „Cele na grudzień”) nad osią.')
      await page.getByTestId('goals-skip').click()
      await expect(page.getByTestId('checkin-usual-save')).toBeVisible()
      await shot(page, 'dzis-plan-poranny-checkin', 'Po „Pomiń” przy celach miesiąca: karta Planu porannego pyta o samopoczucie wierszem „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸” (D1068).')
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      await expect(page.getByTestId('morning-approve')).toBeVisible()
      await shot(page, 'dzis-plan-poranny-zatwierdz', 'Po pominięciu celów i check-inu: karta Planu porannego z przyciskiem „Zatwierdź”, granica dnia, propozycje.')
      await page.getByTestId('morning-approve').click()
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony')
      await shot(page, 'dzis-plan-zatwierdzony', 'Po „Zatwierdź” w Planie porannym: karta pokazuje „Plan zatwierdzony”, jest „Cofnij zatwierdzenie”.')

      await show(page, 'raport')
      await shot(page, 'dzis-os-rano', 'Oś dnia przewinięta do bloków „Raport tygodniowy” 9:00–11:00 (2 h), „Spacer” 15 min, „Obiad” (stały), po prawej panel „Dzień”/Sprawy.')
      await show(page, 'prezentacja')
      await shot(page, 'dzis-os-dlugie-nazwy', 'Oś przewinięta do 14:30: blok o długiej nazwie („Przygotowanie prezentacji…”) i równoległy „Telefon do dostawcy”.', { dlugaNazwa: await tile(page, 'prezentacja').innerText() })

      await show(page, 'nauka')
      await openBlock(tile(page, 'nauka'))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await shot(page, 'blok-panel', 'Klik w lewą część kafelka „Kurs angielskiego” (13:00, 60 min): panel bloku zastępuje panel boczny, widać pola Nazwa, Start, Długość, kategoria, „Start”, „Przenieś na…”, „Usuń”.')
      await page.getByTestId('block-editor').evaluate((el) => (el.scrollTop = el.scrollHeight)).catch(() => undefined)
      await shot(page, 'blok-panel-dol', 'Panel bloku „Kurs angielskiego” przewinięty na dół (jeśli jest przewijany): dolne przyciski i sekcje.')
      await page.getByTestId('block-editor').evaluate((el) => (el.scrollTop = 0)).catch(() => undefined)

      // Błędy pól.
      await page.getByTestId('block-start').fill('25:99')
      await page.getByTestId('block-start').press('Enter')
      await shot(page, 'blad-start', 'W panelu bloku do pola „Start” wpisano 25:99 i Enter: gdzie stoi komunikat i co się dzieje z polem.')
      await page.getByTestId('block-start').press('Escape')
      await page.getByTestId('block-duration').fill('abc')
      await page.getByTestId('block-duration').press('Enter')
      await shot(page, 'blad-dlugosc', 'W panelu bloku do pola „Długość” wpisano „abc” i Enter: gdzie stoi komunikat.')
      await page.getByTestId('block-duration').fill('0')
      await page.getByTestId('block-duration').press('Enter')
      await shot(page, 'blad-dlugosc-zero', 'W polu „Długość” wpisano 0 i Enter.')
      await page.getByTestId('block-duration').fill('5000')
      await page.getByTestId('block-duration').press('Enter')
      await shot(page, 'blad-dlugosc-duza', 'W polu „Długość” wpisano 5000 i Enter (poza zakresem).')

      // Esc zamyka panel?
      await page.keyboard.press('Escape')
      const afterEsc1 = await page.getByTestId('block-editor').count()
      await page.keyboard.press('Escape')
      const afterEsc2 = await page.getByTestId('block-editor').count()
      await shot(page, 'blok-po-esc', 'Po dwóch naciśnięciach Esc w panelu bloku (pierwszy cofa pole, drugi zamyka).', { panelPoPierwszymEsc: afterEsc1, panelPoDrugimEsc: afterEsc2 })

      // Menu dnia.
      await page.getByTestId('day-menu').click()
      await expect(page.getByTestId('day-menu-list')).toBeVisible()
      await shot(page, 'dzis-menu-dnia', 'Menu „⋯” w nagłówku „Dziś” otwarte.')
      await page.keyboard.press('Escape')

      // Menu kontekstowe kafelka.
      await show(page, 'projekt')
      await tile(page, 'projekt').click({ button: 'right', position: { x: 40, y: 10 } })
      await expect(page.getByTestId('block-menu')).toBeVisible()
      await shot(page, 'blok-menu-kontekstowe', 'Prawy przycisk na kafelku „Ogród na balkonie” (17:00): menu kontekstowe bloku.')
      await page.keyboard.press('Escape')

      // Chowanie paneli.
      await page.keyboard.press('Control+\\')
      await expect(page.getByTestId('day-side')).toHaveCount(0)
      await shot(page, 'dzis-panele-schowane', 'Po Ctrl+\\ na „Dziś”: schowane góra okna, menu boczne i panel „Dzień”, zostaje oś.')
      await page.keyboard.press('Control+\\')
      await shot(page, 'dzis-panele-pokazane', 'Po drugim Ctrl+\\ panele wróciły.')
    })
  } finally {
    await app.close()
  }
})

/** Przechodzi Plan poranny drogą bez check-inu (pomiń cele, „Coś jest inaczej ▸” i „Pomiń” check-inu – D1068, zatwierdź); w poniedziałek najpierw „Strona B”. */
async function approvePlan(page: Page): Promise<number> {
  let clicks = 0
  await expect(page.getByTestId('morning-plan')).toBeVisible()
  if (await page.getByTestId('side-b-done').isVisible().catch(() => false)) {
    await page.getByTestId('side-b-done').click()
    clicks++
  }
  await page.getByTestId('goals-skip').click()
  await page.getByTestId('checkin-unfold').click()
  await page.getByTestId('checkin-skip').click()
  await page.getByTestId('morning-approve').click()
  clicks += 4
  await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony')
  return clicks
}

/** Początek zapisanego bloku z pliku dnia – do sprawdzania, czy przeciągnięcie coś zmieniło. */
const startText = async (t: Locator) => ((await t.innerText()).match(/\d\d:\d\d/) ?? [''])[0]

test('pc-okno 2: Dziś – nowy blok, przeciąganie, krawędź, usuwanie, zaznaczanie wielu, klawiatura na osi', async () => {
  test.setTimeout(300_000)
  counter = 20
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      await approvePlan(page)
      await show(page, 'projekt')
      const sc2 = await scale(page)
      const y2 = (h: number) => sc2.y8 + (h - 8) * 60 * sc2.perMin
      const x = sc2.x + 160

      // Klik pustego miejsca osi (19:00).
      await page.mouse.click(x, y2(19.5))
      await shot(page, 'klik-pusta-os', 'Pojedynczy klik w puste miejsce osi koło 19:30 (między blokami): czy cokolwiek się dzieje (panel, szkic, podpowiedź).', { panele: await page.getByTestId('block-editor').count(), szkice: await page.getByTestId('draft-tile').count(), podpowiedzOsi: await page.getByTestId('axis-hint').count() })
      await page.getByTestId('day-add').click()
      await expect(page.getByTestId('draft-tile')).toBeVisible()
      await shot(page, 'nowy-blok-z-plus-blok', 'Klik „+ Blok” nad osią: panel „Nowy blok” (szkic: „Zapisze się, gdy opuścisz panel · Esc – odrzuć”) i przerywany kafelek szkicu na osi.')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      const afterEsc = await page.getByTestId('block-editor').count()
      await shot(page, 'nowy-blok-po-esc', 'Po Esc (dwa razy) na świeżym szkicu nowego bloku z „+ Blok” – panel i szkic zniknęły.', { panelPoEsc: afterEsc })

      // Przeciągnięcie zakresu 18:30–20:00.
      await page.mouse.move(x, y2(19.25))
      await page.mouse.down()
      await page.mouse.move(x, y2(19.75), { steps: 5 })
      await page.mouse.move(x, y2(20.5), { steps: 5 })
      await shot(page, 'nowy-blok-przeciaganie-w-trakcie', 'Przeciąganie zakresu na pustej osi od ok. 19:15 do ok. 20:30, przycisk myszy wciąż wciśnięty: pasek zakresu i jego podpis.')
      await page.mouse.up()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await shot(page, 'nowy-blok-przeciaganie-po', 'Po puszczeniu przeciągniętego zakresu: panel „Nowy blok” z godzinami zakresu.')
      await page.keyboard.press('Escape')

      // Przeciągnięcie bloku „Ogród na balkonie” z 17:00 na ok. 18:30.
      await show(page, 'projekt')
      const t = (await tile(page, 'projekt').boundingBox())!
      const before = await startText(tile(page, 'projekt'))
      const dy = 90 * sc2.perMin
      await page.mouse.move(t.x + 60, t.y + 14)
      await page.mouse.down()
      await page.mouse.move(t.x + 60, t.y + 14 + dy / 2, { steps: 4 })
      await page.mouse.move(t.x + 60, t.y + 14 + dy, { steps: 4 })
      await shot(page, 'przeciaganie-bloku-w-trakcie', 'Blok „Ogród na balkonie” (17:00) trzymany myszą i przeciągnięty ok. 90 min w dół: jak wygląda podgląd nowego miejsca w trakcie.', { startPrzed: before })
      await page.mouse.up()
      await expect.poll(() => startText(tile(page, 'projekt'))).not.toBe(before)
      await shot(page, 'przeciaganie-bloku-po', 'Po upuszczeniu bloku „Ogród na balkonie”: nowa godzina, dymek albo linia z „Cofnij”.', { startPo: await startText(tile(page, 'projekt')) })
      const undoCount = await freshUndo(page).count()
      if (undoCount) await freshUndo(page).first().click()
      else await page.keyboard.press('Control+z')
      const back = await expect.poll(() => startText(tile(page, 'projekt')), { timeout: 4000 }).toBe(before).then(() => true, () => false)
      await shot(page, 'przeciaganie-bloku-cofniete', 'Po próbie cofnięcia przeniesienia bloku „Ogród na balkonie” (klik „Cofnij” w dymku, a gdy go nie ma – Ctrl+Z): czy wrócił na 17:00 i co widać na ekranie (dymek, komunikat).', { nowyDymekCofnij: undoCount, wrocilNa1700: back })

      // Krawędź.
      await expect(page.getByTestId('block-projekt-edge-end')).toBeAttached()
      const t2 = (await tile(page, 'projekt').boundingBox())!
      await page.mouse.move(t2.x + 60, t2.y + t2.height - 3)
      await page.mouse.down()
      await page.mouse.move(t2.x + 60, t2.y + t2.height + 15, { steps: 3 })
      await page.mouse.move(t2.x + 60, t2.y + t2.height + 40 * sc2.perMin, { steps: 4 })
      await shot(page, 'krawedz-w-trakcie', 'Dolna krawędź bloku „Ogród na balkonie” przeciągnięta w dół, przycisk wciśnięty: podpowiedź z godzinami.')
      await page.mouse.up()
      await shot(page, 'krawedz-po', 'Po puszczeniu dolnej krawędzi: blok dłuższy, linia/dymek zmiany.')
      const u2n = await freshUndo(page).count()
      if (u2n) await freshUndo(page).first().click()
      await shot(page, 'krawedz-po-cofnij', 'Po przeciągnięciu dolnej krawędzi: czy został jakikolwiek nowy „Cofnij” (nowych dymków z „Cofnij”: ' + u2n + ').', { nowyDymekCofnij: u2n })
      for (const c of await page.getByTestId('toast-close').all()) await c.click({ timeout: 3000 }).catch(() => undefined)

      // Usuń + Cofnij.
      await show(page, 'nauka')
      await openBlock(tile(page, 'nauka'))
      await page.getByTestId('block-remove').click()
      await expect(page.getByTestId('block-nauka')).toHaveCount(0)
      await shot(page, 'usun-blok', 'Po „Usuń” w panelu bloku „Kurs angielskiego”: blok zniknął z osi, panel się zamknął, widać dymek z „Cofnij”.')
      await freshUndo(page).first().click()
      await expect(page.getByTestId('block-nauka')).toBeAttached()
      await shot(page, 'usun-blok-cofnij', 'Po „Cofnij” blok „Kurs angielskiego” wrócił na oś.')

      // Zaznaczanie wielu.
      await show(page, 'raport')
      await tile(page, 'raport').click({ modifiers: ['Control'], position: { x: 40, y: 10 } })
      await tile(page, 'obiad').click({ modifiers: ['Control'], position: { x: 40, y: 8 } })
      await expect(page.getByTestId('axis-selection')).toBeVisible()
      await shot(page, 'zaznaczone-wiele', 'Ctrl+klik na „Raport tygodniowy” i „Obiad”: obwódka na dwóch blokach i pasek „Zaznaczone: 2” nad osią.')
      await tile(page, 'obiad').click({ button: 'right', position: { x: 40, y: 8 } })
      await shot(page, 'zaznaczone-menu', 'Prawy przycisk na zaznaczonym bloku: menu zmian grupowych („Zmień 2 bloki”).')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Delete')
      await shot(page, 'zaznaczone-delete', 'Klawisz Delete przy dwóch zaznaczonych blokach: pytanie o usunięcie albo brak reakcji.')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')

      // Klawiatura na osi.
      await show(page, 'obiad')
      await tile(page, 'obiad').focus()
      const startBefore = await startText(tile(page, 'obiad'))
      await page.keyboard.press('ArrowDown')
      const startAfterArrow = await startText(tile(page, 'obiad'))
      await page.keyboard.press('Enter')
      const panelAfterEnter = await page.getByTestId('block-editor').count()
      await shot(page, 'klawiatura-enter-na-kafelku', 'Fokus na kafelku „Obiad” (stały), naciśnięto strzałkę w dół, potem Enter: czy otwiera panel bloku.', { startPrzed: startBefore, startPoStrzalce: startAfterArrow, panelPoEnter: panelAfterEnter, focusBefore: await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName) })
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await tile(page, 'spacer').focus()
      await page.keyboard.press('Delete')
      await shot(page, 'klawiatura-delete-na-kafelku', 'Fokus na kafelku „Samotny spacer” i klawisz Delete bez zaznaczenia.', { kafelekIstnieje: await tile(page, 'spacer').count() })
      await page.keyboard.press('Escape')
    })
  } finally {
    await app.close()
  }
})

test('pc-okno 3: Dziś – Start, trwający blok, Koniec, „Jak poszło?”, plan w trakcie', async () => {
  test.setTimeout(300_000)
  counter = 40
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      const clicks = await approvePlan(page)
      await show(page, 'dziennik')
      await openBlock(tile(page, 'dziennik'))
      await expect(page.getByTestId('block-timer-start')).toBeVisible()
      await shot(page, 'start-panel-przed', 'Panel bloku „Dziennik wieczorny” (21:00, dziś, jeszcze nie zaczęty): przycisk „Start”.', { klikowOdOtwarciaAplikacjiDoPanelu: clicks + 1 })
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Dziennik')
      await shot(page, 'start-trwa', 'Po „Start” na bloku „Dziennik wieczorny”: panel bloku, pasek u góry okna („Dziennik wieczorny” z licznikiem), oś.')
      await show(page, 'dziennik')
      await shot(page, 'start-trwa-os', 'Oś przewinięta do trwającego bloku „Dziennik wieczorny”: jak wygląda kafelek w trakcie i linia „teraz”.')
      await page.keyboard.press('Escape')
      await shot(page, 'start-trwa-bez-panelu', 'Trwający blok po zamknięciu panelu (Esc): panel „Dzień”, pasek u góry.')
      // Koniec – blok krótszy niż minuta nie dostaje pytania „Jak poszło?”, więc czekamy, aż licznik w pasku zejdzie poniżej 58:55.
      await expect
        .poll(async () => {
          // Odliczanie ma dwie albo trzy części („59:10”, „1:00:00”) – pierwsze dwie liczby z „1:00:00” dawałyby minutę.
          const t = (await page.getByTestId('bar-countdown').first().innerText()).split(':').map(Number)
          return t.length === 3 ? t[0]! * 3600 + t[1]! * 60 + t[2]! : t.length === 2 ? t[0]! * 60 + t[1]! : 99999
        }, { timeout: 120_000 })
        .toBeLessThan(58 * 60 + 55)
      await openBlock(tile(page, 'dziennik'))
      const finish = page.getByTestId('block-finish')
      await expect(finish).toBeVisible()
      await shot(page, 'koniec-panel', 'Panel trwającego bloku: przycisk kończący („Skończyłem: …”), reszta przycisków.', { tekstPrzycisku: await finish.innerText() })
      await finish.click()
      await shot(page, 'koniec-po', 'Po kliknięciu „Skończyłem: Dziennik wieczorny”: co się zmieniło – panel, pasek, oś, pytanie „Jak poszło?”.')
      await expect(page.getByTestId('bar-main')).toContainText('Jak poszło', { timeout: 10_000 }).catch(() => undefined)
      await shot(page, 'koniec-jak-poszlo', 'Wiersz „Jak poszło? lżej · jak zwykle · ciężej” po zakończeniu bloku (panel bloku albo pasek).', { wierszFeltWPanelu: await page.getByTestId('block-felt').count(), pasekPytaJakPoszlo: (await page.getByTestId('bar-main').innerText()).includes('Jak poszło') })
      await page.getByTestId('block-felt').getByRole('button').first().click({ timeout: 3000 }).catch(() => undefined)
      await shot(page, 'koniec-ocena', 'Po kliknięciu pierwszej odpowiedzi „Jak poszło?”: czy widać potwierdzenie.')
    })
  } finally {
    await app.close()
  }
})

test('pc-okno 4: rytuał zamknięcia dnia i poranna lista niezamkniętych dni', async () => {
  test.setTimeout(300_000)
  counter = 60
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  // Rytuał działa od przedwczoraj: wczoraj i przedwczoraj są niezamknięte.
  seed(dir, { ritual: true })
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      const unclosed = page.getByTestId('unclosed-days')
      const hasList = await unclosed.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)
      await shot(page, 'rano-start', 'Start aplikacji z rytuałem od przedwczoraj: czy poranek pokazuje listę niezamkniętych dni (wczoraj, przedwczoraj).', { listaNiezamknietych: hasList })
      if (hasList) {
        await unclosed.scrollIntoViewIfNeeded()
        await shot(page, 'rano-niezamkniete-dni', 'Karta z niezamkniętymi dniami: wiersze dni z „Jak zapisano”, „Popraw”, „Wolne”, „Nie pamiętam” i „Pomiń”.')
      }
      if (hasList) {
        const skip = page.getByTestId('unclosed-skip')
        if (await skip.isVisible().catch(() => false)) await skip.click()
        await shot(page, 'rano-po-pominieciu', 'Po „Pomiń” przy liście niezamkniętych dni: co zostaje na ekranie, czy da się do niej wrócić.')
      }
      await approvePlan(page)
      // Prośba zrobiona przed chwilą (10 min), żeby rytuał miał co oceniać.
      const to = Math.floor((Date.now() - 60_000) / 60_000) * 60_000
      await page.evaluate((span) => window.rd.timer({ a: 'requestAfter', request: 'prz-rq', person: 'ania', from: span.from, to: span.to }), { from: to - 10 * 60_000, to })
      await show(page, 'raport')
      await openBlock(tile(page, 'raport'))
      await page.getByTestId('block-timer-start').click()
      await expect(page.getByTestId('bar-block')).toContainText('Raport')
      await page.evaluate(() => window.rd.widgetAction('endWork'))
      await expect(page.getByTestId('ritual')).toBeVisible({ timeout: 15_000 })
      await page.getByTestId('ritual').scrollIntoViewIfNeeded()
      await shot(page, 'rytual-karta', 'Po „Koniec pracy” (akcja z paska): zwinięta karta „Rytuał zamknięcia” w „Dziś” – skutek, „Jak minął dzień?”, „Pokaż wszystkie wydarzenia ▸” i „Zamknij dzień” (D1063).')
      await page.getByTestId('ritual-unfold').click()
      await shot(page, 'rytual-wszystkie-wydarzenia', 'Rytuał po „Pokaż wszystkie wydarzenia”: wiersze w grupach, „Oceny bloków”.')
      const unfold = page.getByTestId('ritual-feel-unfold')
      if (await unfold.isVisible().catch(() => false)) {
        await unfold.click()
        await shot(page, 'rytual-rozwin-bloki', 'Rytuał po „Rozwiń bloki”: lista bloków dnia do oceny, przyciski „Wszystkie …”.')
      }
      const all = page.getByTestId('ritual-feel-all')
      if (await all.isVisible().catch(() => false)) await shot(page, 'rytual-wszystkie', 'Rytuał: przyciski zbiorcze oceny bloków („Wszystkie domyślnie” / „Wszystkie zrobione”).', { tekst: await all.innerText() })
      await page.getByTestId('ritual-close').click()
      // D1066: closed at once.
      await expect(page.getByTestId('ritual-left')).toContainText('dzień zamknięty o', { timeout: 10_000 })
      await shot(page, 'rytual-zamkniety', 'Dzień zamknięty: karta rytuału po zamknięciu, dymek „Cofnij”.')
    })
  } finally {
    await app.close()
  }
})

test('pc-okno 9: Dziś – dodatkowe stany (gorszy dzień, pobudka, minione, menu dnia, przenieś, nowy blok z nazwą, dni sąsiednie, tooltipy)', async () => {
  test.setTimeout(300_000)
  counter = 180
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      await expect(page.getByTestId('morning-plan')).toBeVisible()
      // Plan poranny: „Gorszy dzień”.
      await page.getByTestId('goals-skip').click()
      await page.getByTestId('checkin-unfold').click()
      await page.getByTestId('checkin-skip').click()
      await expect(page.getByTestId('worse-day')).toBeVisible()
      await page.getByTestId('worse-day').click()
      await shot(page, 'plan-gorszy-dzien', 'Plan poranny po „Gorszy dzień”: znacznik, propozycja granicy wcześniej, dymek z „Cofnij”.')
      await page.getByTestId('worse-day-undo').click({ timeout: 3000 }).catch(() => undefined)
      const ulozBtn = page.getByTestId('energy-order-apply')
      const ulozWidoczny = await ulozBtn.isVisible().catch(() => false)
      await shot(page, 'plan-poranny-uloz', 'Plan poranny po cofnięciu „Gorszy dzień”: czy jest karta z „Ułóż” (kolejność wg energii).', { ulozWidoczny })
      await page.getByTestId('morning-approve').click()
      await expect(page.getByTestId('boundary')).toContainText('Plan zatwierdzony')

      // Pobudka późniejsza niż planowana.
      await page.getByTestId('day-wake').fill('08:20')
      await page.getByTestId('day-wake').press('Enter')
      await shot(page, 'pobudka-pozniej', 'Pole „pobudka” zmienione z 04:00 na 08:20 i Enter: czy pojawia się karta „Wstałeś później?” albo przesunięcie bloków.', { wstalesPozniej: await page.getByTestId('late-wake').count() })
      if (await page.getByTestId('late-wake').count()) {
        await page.getByTestId('late-wake').scrollIntoViewIfNeeded()
        await shot(page, 'wstales-pozniej', 'Karta „Wstałeś później?” w „Dziś”.')
      }

      // Potwierdź minione wg planu.
      const past = page.getByTestId('confirm-past-box')
      if (await past.count()) {
        await past.scrollIntoViewIfNeeded()
        await shot(page, 'minione-przycisk', 'Nad osią przycisk „Potwierdź minione wg planu (n)” i strzałka rozwijająca listę.')
        await past.getByRole('button').nth(1).click()
        await shot(page, 'minione-lista', 'Rozwinięta lista bloków do potwierdzenia pod strzałką „▸”.')
        await page.keyboard.press('Escape')
      }

      // Menu dnia – pozycje.
      await page.getByTestId('day-menu').click()
      const pozycje = await page.getByTestId('day-menu-list').locator('button, [role="menuitem"], a').allInnerTexts()
      await shot(page, 'menu-dnia-pozycje', 'Menu „⋯” dnia – wszystkie pozycje.', { pozycje })
      await page.getByTestId('day-copy').click()
      await shot(page, 'menu-dnia-kopiuj', 'Menu „⋯” → „Kopiuj z dnia…” (okno kopiowania planu dnia).')
      await page.keyboard.press('Escape')
      await page.getByTestId('day-menu').click()
      await page.getByTestId('day-save-template').click({ timeout: 3000 }).catch(() => undefined)
      await shot(page, 'menu-dnia-zapisz-szablon', 'Menu „⋯” → zapisz dzień jako szablon: okno wyboru.')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')

      // Przenieś na…
      await show(page, 'nauka')
      await openBlock(tile(page, 'nauka'))
      await page.getByTestId('block-move').click()
      await shot(page, 'blok-przenies', 'Panel bloku → „Przenieś na…”: okno wyboru dnia (skróty „jutro”, data).')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')

      // Nowy blok z nazwą: liczba kroków.
      await page.getByTestId('day-add').click()
      await page.keyboard.type('Rozmowa z lekarzem')
      await page.keyboard.press('Enter')
      await shot(page, 'nowy-blok-nazwa-enter', 'Nowy blok: „+ Blok”, wpisanie „Rozmowa z lekarzem”, Enter – stan po zapisie (3 kroki: klik, tekst, Enter).')
      await page.keyboard.press('Escape')

      // Dni sąsiednie.
      await page.getByTestId('day-next').click()
      await shot(page, 'dzis-jutro', 'Przycisk „›” w nagłówku „Dziś”: jutrzejszy plan z dwoma blokami.')
      await page.getByTestId('day-prev').click()
      await page.getByTestId('day-prev').click()
      await shot(page, 'dzis-wczoraj', 'Dwa razy „‹” w nagłówku „Dziś”: wczorajszy dzień (miniony).')
      await page.getByTestId('day-today').click()

      // F2 (zmiana nazwy na kafelku) oraz Ctrl+C / Ctrl+V bloku – skróty spoza listy „Skróty”.
      await show(page, 'projekt')
      await tile(page, 'projekt').click({ modifiers: ['Control'], position: { x: 40, y: 10 } })
      await page.keyboard.press('F2')
      await shot(page, 'f2-zmiana-nazwy', 'Zaznaczony blok „Ogród na balkonie” (Ctrl+klik) i klawisz F2: pole zmiany nazwy na kafelku albo brak reakcji.', { poleNazwy: await page.locator('[data-testid="tile-name"]').count() })
      await page.keyboard.press('Escape')
      const tiles = () => page.evaluate(() => [...document.querySelectorAll('[data-testid^="block-"]')].filter((e) => /^block-[a-z0-9]+$/.test(e.getAttribute('data-testid') ?? '')).length)
      const przed = await tiles()
      await tile(page, 'projekt').click({ modifiers: ['Control'], position: { x: 40, y: 10 } })
      await page.keyboard.press('Control+c')
      await page.keyboard.press('Control+v')
      await shot(page, 'ctrl-c-ctrl-v-bloku', 'Zaznaczony blok „Ogród na balkonie” (Ctrl+klik), Ctrl+C i Ctrl+V: czy powstaje kopia i co mówi ekran (dymek, linia); liczby kafelków przed i po w polach extra.', { kafelkowPrzed: przed, kafelkowPo: await tiles() })
      await page.keyboard.press('Escape')

      // Panel boczny: dół.
      await page.getByTestId('day-side').evaluate((el) => { const c = el.querySelector('[class*=overflow]') as HTMLElement | null; (c ?? el).scrollTop = 99999 })
      await shot(page, 'panel-dzien-dol', 'Panel boczny „Dzień” przewinięty na dół: „Dzień w liczbach” i dalsze karty.')

      // Tooltipy ikon: przyciski bez widocznego podpisu (krótki tekst lub symbol) i ich title / aria-label.
      const ikony = await page.evaluate(() => {
        const out: Array<{ testId: string; text: string; title: string; aria: string; box: string }> = []
        for (const el of document.querySelectorAll('button, [role="button"], a[href], summary')) {
          const r = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || r.bottom < 0 || r.top > window.innerHeight) continue
          const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
          if (/[\p{L}\p{N}]{4,}/u.test(text)) continue
          out.push({ testId: el.closest('[data-testid]')?.getAttribute('data-testid') ?? '', text, title: el.getAttribute('title') ?? '', aria: el.getAttribute('aria-label') ?? '', box: `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}` })
        }
        return out
      })
      await shot(page, 'tooltipy-dzis', 'Dziś: pomiar przycisków-ikon i krótkich przycisków (tekst bez słowa 4+ liter) pod kątem atrybutów title i aria-label – wynik w polu „ikony”.', { ikony, bezTitle: ikony.filter((i) => !i.title), bezNicze: ikony.filter((i) => !i.title && !i.aria) })
    })
  } finally {
    await app.close()
  }
})

const NAV: Array<[string, string, string]> = [
  ['today', 'today', 'Dziś'],
  ['calendar', 'calendar', 'Kalendarz'],
  ['week', 'week', 'Tydzień'],
  ['stats', 'stats', 'Statystyki'],
  ['requests', 'requests', 'Sprawy'],
  ['templates', 'templates', 'Szablony'],
  ['routines', 'routines', 'Rutyny'],
  ['room', 'room', 'Pokój'],
  ['history', 'history', 'Historia'],
  ['settings', 'settings', 'Ustawienia']
]

test('pc-okno 5: wszystkie pozycje menu bocznego po kolei i ich stany', async () => {
  test.setTimeout(300_000)
  counter = 80
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  const { today } = seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      await approvePlan(page)
      const menu = await page.getByTestId('nav-today').locator('xpath=..').innerText()
      // Menu boczne: tytuły i podpowiedzi (title) pozycji.
      const titles: Record<string, string | null> = {}
      for (const [id] of NAV) titles[id] = await page.getByTestId(`nav-${id}`).getAttribute('title')
      titles.search = await page.getByTestId('nav-search').getAttribute('title')
      titles.shortcuts = await page.getByTestId('nav-shortcuts').getAttribute('title')
      await shot(page, 'menu-boczne', 'Menu boczne w oknie głównym: Dziś, Kalendarz, Tydzień, Statystyki, Sprawy, Szablony, Rutyny, Pokój, Historia, Ustawienia oraz Szukaj i Skróty na dole.', { menuTekst: menu, tytuly: titles })

      for (const [id, testId, label] of NAV) {
        if (id === 'today') continue
        await page.getByTestId(`nav-${id}`).click()
        await expect(page.getByTestId(testId).or(page.getByTestId(`page-${id}`)).first()).toBeVisible({ timeout: 20_000 })
        await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0, { timeout: 30_000 })
        await page.getByTestId(`nav-${id}`).blur()
        await shot(page, `menu-${id}`, `Pozycja menu „${label}” (klik w menu bocznym): ekran po wejściu, bez dalszych kliknięć.`)
      }

      // Kalendarz.
      await page.getByTestId('nav-calendar').click()
      await expect(page.getByTestId('calendar')).toBeVisible()
      const tom = addDays(today, 1)
      await page.getByTestId(`day-${tom}`).click()
      await shot(page, 'kalendarz-klik-dnia', 'Kalendarz: zwykły klik w komórkę jutrzejszego dnia otwiera ten dzień w widoku „Dziś” (przycisk „← Kalendarz”).')
      await page.getByTestId('day-back').click()
      await expect(page.getByTestId('calendar')).toBeVisible()
      await page.getByTestId(`day-${tom}`).click({ button: 'right' })
      await shot(page, 'kalendarz-menu-dnia', 'Kalendarz: prawy przycisk na komórce jutrzejszego dnia – menu dnia.')
      await page.keyboard.press('Escape')
      await page.getByTestId('month-next').click()
      await shot(page, 'kalendarz-nastepny-miesiac', 'Kalendarz po „następny miesiąc” (›): miesiąc z jednym blokiem w przyszłości.')
      await page.getByTestId('month-today').click({ timeout: 3000 }).catch(() => undefined)
      await page.getByTestId('calendar-new').click({ timeout: 3000 }).catch(() => undefined)
      await shot(page, 'kalendarz-nowe-wydarzenie', 'Kalendarz po „Dziś” (wcześniej kliknięty dzień 6.12 został zaznaczony); przycisku nowego wydarzenia na ekranie Kalendarza nie znaleziono.')
      await page.keyboard.press('Escape')

      // Tydzień: wszystkie tryby.
      await page.getByTestId('nav-week').click()
      await expect(page.getByTestId('week')).toBeVisible()
      await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0, { timeout: 30_000 })
      const modes = page.getByTestId('week-modes').getByRole('button')
      const modeNames = await modes.allInnerTexts()
      for (let i = 0; i < modeNames.length; i++) {
        await page.getByTestId('week-modes').getByRole('button').nth(i).click()
        await shot(page, `tydzien-tryb-${i + 1}`, `Ekran „Tydzień”, przełącznik trybów widoku: tryb „${modeNames[i]}”.`, { tryby: modeNames })
      }
      await page.getByTestId('week-modes').getByRole('button').first().click()

      // Statystyki: okresy.
      await page.getByTestId('nav-stats').click()
      await expect(page.getByTestId('page-stats').or(page.getByTestId('stats')).first()).toBeVisible()
      await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0, { timeout: 30_000 })
      const periods = page.getByTestId('stats-period').getByRole('button')
      const pn = await periods.allInnerTexts().catch(() => [])
      await shot(page, 'statystyki-gora', 'Statystyki z 20 zamrożonymi dniami: okres i pierwsza sekcja.', { okresy: pn })
      await page.getByTestId('stats').evaluate((el) => (el.scrollTop = el.scrollHeight / 2)).catch(() => undefined)
      await page.mouse.wheel(0, 700)
      await shot(page, 'statystyki-dol', 'Statystyki przewinięte w dół: kolejne sekcje z wykresami i tabelami.')

      // Sprawy.
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      const rows = page.getByTestId('case-row')
      await shot(page, 'sprawy-lista', 'Ekran „Sprawy” po wejściu: listy Skrzynka / Dziś / W tym tygodniu / Kiedyś, zadania i prośby.', { wierszy: await rows.count() })
      await rows.first().getByTestId('case-expand').click({ timeout: 3000 }).catch(async () => rows.first().click())
      await shot(page, 'sprawy-rozwinieta', 'Sprawy: rozwinięty pierwszy wiersz – pola sprawy.')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: '+ Zadanie' }).click()
      await shot(page, 'sprawy-plus-zadanie', 'Sprawy: klik „+ Zadanie” – co się pojawia (pole tytułu, podpowiedź).')
      await page.keyboard.type('Kupić baterie do pilota')
      await shot(page, 'sprawy-szybki-wpis', 'Sprawy: po „+ Zadanie” wpisano tytuł „Kupić baterie do pilota” (jeszcze bez Enter).')
      await page.keyboard.press('Enter')
      await shot(page, 'sprawy-po-dodaniu', 'Sprawy po Enter w tytule nowego zadania: czy zadanie jest widoczne i na której liście.', { wierszy: await rows.count() })
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: '+ Prośba' }).click()
      await shot(page, 'sprawy-plus-prosba', 'Sprawy: klik „+ Prośba” – nowa prośba (osoba, notatka, czas).')
      await page.getByRole('button', { name: 'Macierz' }).click()
      await shot(page, 'sprawy-macierz', 'Sprawy: przełącznik „Macierz” (zamiast „Listy”) – układ czterech ćwiartek priorytetu.')
      await page.getByRole('button', { name: 'Listy' }).click()

      // Szablony.
      await page.getByTestId('nav-templates').click()
      await page.getByTestId('template-item').first().click()
      await expect(page.getByTestId('template-editor')).toBeVisible()
      await shot(page, 'szablony-edytor', 'Szablony: klik w pierwszy szablon na liście – edytor szablonu z osią.')
      await page.getByTestId('template-item').filter({ hasText: 'Spokojna sobota' }).click()
      await shot(page, 'szablony-wlasny', 'Szablony: wybrany szablon „Spokojna sobota” (własny, 3 bloki).')

      // Rutyny.
      await page.getByTestId('nav-routines').click()
      await page.getByTestId('routine-item').first().click()
      await expect(page.getByTestId('routine-editor')).toBeVisible()
      await shot(page, 'rutyny-edytor', 'Rutyny: klik w rutynę „Poranek” – edytor z krokami (zwykła i na gorsze dni).')

      // Pokój i Historia: pierwszy rekord.
      await page.getByTestId('nav-history').click()
      await page.getByTestId('history-record').first().click({ timeout: 3000 }).catch(() => undefined)
      await shot(page, 'historia-rekord', 'Historia: klik w pierwszy rekord z listy – wersje i przywracanie.')

      // Ustawienia: spis treści i trzy sekcje.
      await page.getByTestId('nav-settings').click()
      await expect(page.getByTestId('settings-toc')).toBeVisible()
      const toc = await page.locator('[data-testid^="toc-"]:not([data-testid^="toc-group-"])').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!))
      await shot(page, 'ustawienia-spis', 'Ustawienia: spis treści (grupy i sekcje) po wejściu.', { spis: toc })
      for (const id of toc.slice(0, 1).concat(toc.slice(Math.floor(toc.length / 2), Math.floor(toc.length / 2) + 1), toc.slice(-1))) {
        await page.getByTestId(id).click()
        await shot(page, `ustawienia-${id.replace('toc-', '')}`, `Ustawienia: klik w pozycję spisu „${id}” – przewinięcie do sekcji.`)
      }

      // Skróty (F1) i Szukaj.
      await page.keyboard.press('F1')
      await expect(page.getByTestId('shortcuts').or(page.getByTestId('help-shortcuts')).first()).toBeVisible()
      await shot(page, 'skroty-f1', 'Okno „Skróty” otwarte klawiszem F1: lista skrótów.')
      await page.getByTestId('help-to-concepts').click({ timeout: 3000 }).catch(() => undefined)
      await shot(page, 'skroty-jak-to-dziala', 'Okno „Skróty”, przycisk „Jak to działa”: słownik pojęć.')
      await page.keyboard.press('Escape')
      for (const id of ['toc-settings-updates', 'toc-settings-info']) {
        if (await page.getByTestId(id).count()) {
          await page.getByTestId(id).click()
          await shot(page, id.replace('toc-settings', 'ustawienia'), `Ustawienia: pozycja spisu „${id}” – gdzie szukać „Co nowego” i informacji o wersji.`, { coNowegoWTekscie: (await page.getByTestId('settings').innerText()).includes('Co nowego') })
        }
      }
    })
  } finally {
    await app.close()
  }
})

test('pc-okno 6: Szukaj (Ctrl K)', async () => {
  test.setTimeout(200_000)
  counter = 140
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      await approvePlan(page)
      await page.keyboard.press('Control+k')
      await expect(page.getByTestId('search')).toBeVisible()
      await shot(page, 'szukaj-pusta', 'Ctrl+K: pusta paleta „Szukaj” (bez wpisanego tekstu): co proponuje na starcie.')
      await page.getByTestId('search-input').fill('ogród')
      await expect(page.getByTestId('search-hit').first()).toBeVisible()
      await shot(page, 'szukaj-wyniki', 'Ctrl+K i wpisane „ogród”: wyniki pogrupowane (bloki, szablony, sprawy …) z podświetleniem.', { trafien: await page.getByTestId('search-hit').count() })
      await page.getByTestId('search-input').fill('zzzzqqq')
      await expect(page.getByTestId('search-empty')).toBeVisible()
      await shot(page, 'szukaj-brak-wynikow', 'Ctrl+K i wpisane „zzzzqqq”: komunikat o braku wyników i co jeszcze mówi.')
      await page.getByTestId('search-input').fill('ustaw')
      await shot(page, 'szukaj-ustawienia', 'Ctrl+K i wpisane „ustaw”: wyniki z ekranów i sekcji ustawień.')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await shot(page, 'szukaj-po-enter', 'Po strzałce w dół i Enter na wyniku wyszukiwania „ustaw”: dokąd trafiamy i czy paleta się zamknęła.')
    })
  } finally {
    await app.close()
  }
})

test('pc-okno 7: puste stany – pusty folder danych', async () => {
  test.setTimeout(200_000)
  counter = 150
  const { app, page, userData } = await launch({ data: true, env: ENV })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize(SIZE).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await dataOpenWait(page)
      await shot(page, 'pusty-dzis', 'Pusty folder danych: „Dziś” bez bloków – co mówi ekran i co proponuje zrobić.')
      for (const [id, label] of [['requests', 'Sprawy'], ['stats', 'Statystyki'], ['history', 'Historia'], ['templates', 'Szablony'], ['routines', 'Rutyny'], ['week', 'Tydzień'], ['calendar', 'Kalendarz'], ['room', 'Pokój']] as const) {
        await page.getByTestId(`nav-${id}`).click()
        await expect(page.getByTestId(id).or(page.getByTestId(`page-${id}`)).first()).toBeVisible({ timeout: 20_000 })
        await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0, { timeout: 30_000 })
        await shot(page, `pusty-${id}`, `Pusty folder danych: ekran „${label}” – czy mówi, co zrobić.`)
      }
    })
  } finally {
    await app.close()
  }
})

async function dataOpenWait(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.rd.dataView().then((v) => v.status)), { timeout: 30_000 }).toBe('open')
}

/** Kolejne `n` naciśnięć Tab: lista elementów z fokusem (nazwa, testId, ramka, obrys); zrzut przy numerach z `shots`. */
async function tabWalk(page: Page, group: string, label: string, n: number, shots: number[], from: string): Promise<Array<Record<string, unknown>>> {
  const order: Array<Record<string, unknown>> = []
  for (let i = 1; i <= n; i++) {
    await page.keyboard.press('Tab')
    const a = await audit(page)
    const f = a.focus
    order.push({ nr: i, tag: f?.tag ?? null, testId: f?.testId ?? null, name: f?.name ?? null, box: f?.box ?? null, outline: f?.outline ?? null, wWidoku: f ? f.box.y >= 0 && f.box.y + f.box.h <= a.viewport.h : null })
    if (shots.includes(i)) await shot(page, `${group}-tab-${i}`, `${label}: ${i}. naciśnięcie Tab ${from}. Fokus: ${f?.testId || f?.name || 'brak'}.`, { kolejnoscFokusu: [...order] })
  }
  return order
}

test('pc-okno 8: klawiatura i fokus – Tab na Dziś, Sprawach i w panelu bloku', async () => {
  test.setTimeout(200_000)
  counter = 170
  const dir = mkdtempSync(join(tmpdir(), 'rd-przeglad-pc-'))
  seed(dir)
  const { app, page, userData } = await launch({ env: { RD_DATA_DIR: dir, ...ENV } })
  try {
    await withMainLog(userData, async () => {
      await ready(page)
      await approvePlan(page)
      await show(page, 'raport')
      // Początek strony: punkt startowy nawigacji Tab przed pierwszym elementem dokumentu.
      const reset = () =>
        page.evaluate(() => {
          (document.activeElement as HTMLElement | null)?.blur()
          const a = document.createElement('span')
          a.tabIndex = -1
          document.body.prepend(a)
          a.focus()
          a.blur()
          a.remove()
        })
      await reset()
      const dis = await tabWalk(page, 'fokus-dzis', 'Dziś, Tab od początku strony', 20, [3, 10], 'od początku strony')
      await page.getByTestId('nav-requests').click()
      await expect(page.getByTestId('requests')).toBeVisible()
      await reset()
      const spr = await tabWalk(page, 'fokus-sprawy', 'Sprawy, Tab od początku strony', 20, [3, 10], 'od początku strony')
      await page.getByTestId('nav-today').click()
      await expect(page.getByTestId('today')).toBeVisible()
      await show(page, 'nauka')
      await openBlock(tile(page, 'nauka'))
      await expect(page.getByTestId('block-editor')).toBeVisible()
      const start = await audit(page)
      const pan = await tabWalk(page, 'fokus-panel-bloku', 'Panel bloku „Kurs angielskiego”, Tab po otwarciu panelu', 20, [3, 10], 'po otwarciu panelu (fokus startowy: ' + (start.focus?.testId || start.focus?.name || 'brak') + ')')
      await shot(page, 'fokus-podsumowanie', 'Podsumowanie kolejności fokusu (3 przejścia po 20 elementów) zapisane w polu extra.', { dzis: dis, sprawy: spr, panelBloku: pan, fokusStartowyPanelu: start.focus })
    })
  } finally {
    await app.close()
  }
})
