/**
 * Przegląd intuicyjności – okno główne komputera (grupa zrzutów „pc-okno”). Przechodzi codzienne ekrany i przepływy na zmyślonych danych
 * i zapisuje zrzuty z pomiarem (`shot`). To nie test regresji: `expect` tylko czeka na stan. Nie wchodzi do CI – działa z RD_PRZEGLAD.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { templateJson, defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { planBlock, type Template } from '../../src/shared/model/plan'
import { paths } from '../../src/shared/data/paths'
import { addDays } from '../../src/shared/time/zone'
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
function seed(dir: string): { today: string } {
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
  return { today }
}

async function ready(page: Page): Promise<void> {
  await page.setViewportSize(SIZE).catch(() => undefined)
  await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('block-raport')).toBeAttached({ timeout: 30_000 })
}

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


