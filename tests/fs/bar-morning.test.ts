/**
 * D1109: „Plan poranny czeka · Zatwierdź” of the bar – over the real data folder (the hub, its engine and `seedMorning`: the events the app writes). The line
 * stands from the start of the reminder, also beside „Jak się czujesz?”, with what the click writes; the click writes what the card's own „Zatwierdź” writes for
 * answers left „bez zmian” (`tests/web/morning-bar.test.ts` compares the two), the days not closed too; „Zapisano … · Cofnij” takes all of it back, also after the
 * leader's own writes. Never over answers chosen on the card, nor a check-in asked after a short night (D1131).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { MORNING_OWN_TEXT, ownRows, SIDE_B_ROW } from '@shared/engine/morningList'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { CLICK_UNDO_MS, type BarLine } from '@shared/widget'
import { DataHub } from '../../src/main/data/hub'
import { morningCardIn, WidgetEngine } from '../../src/main/widget'
import { dayJson, logged, seedMorning, type MorningSeed } from '../e2e/morningSeed'
import { forgetWeeks, seedWeek } from '../e2e/weekSeed'

let top: string
let dir: string
let seed: MorningSeed
const open: DataHub[] = []
/** Every view of the last computer opened – its own list: the 10 s of the „Cofnij” of a test before end on the real clock, in the next one. */
let views: string[][] = []
beforeEach(() => {
  top = mkdtempSync(join(tmpdir(), 'rd-pasek-poranek-'))
  dir = join(top, 'data')
})
afterEach(async () => {
  for (const h of open.splice(0)) await h.close('quit')
  vi.useRealTimers()
  rmSync(top, { recursive: true, force: true })
})
afterAll(forgetWeeks)

const morningId = () => `remind:${seed.today}:morning`
const checkinId = () => `remind:${seed.today}:checkin`
const doneId = () => `morningDone:${seed.today}`

async function computer(id = 'pca', phone = false) {
  const said: string[] = []
  const pages: string[] = []
  let w!: WidgetEngine
  const hub = new DataHub({ userData: join(top, id), computer: () => id, computerName: id, appVersion: '1.72.0', runId: `run-${id}`, holidays: marketDay, idleSeconds: () => 0, log: (_l, m) => void said.push(m), writeGuardPlan: false, ritualScreens: true, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
  open.push(hub)
  if (!(await hub.open(dir))) throw new Error('folder testu nie otworzył się')
  let mono = 0
  const seen: string[][] = (views = [])
  w = new WidgetEngine({
    folder: () => hub.service?.folder ?? null,
    timer: (c) => hub.timer(c),
    edit: (e) => hub.edit(e),
    answer: (q, a, v) => hub.answer(q, a, v),
    seen: (ids, how) => hub.seen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: (page) => void pages.push(page ?? ''),
    emit: (v) => void seen.push(v.lines.map((l) => `${l.id.split(':')[0]}:${l.id.split(':')[2] ?? ''}:${l.actions.map((a) => a.label).join('/')}`)),
    log: (_l, m) => void said.push(m),
    checkin: (day) => hub.barCheckin(day),
    undoCheckin: (day, ids) => hub.undoBarCheckin(day, ids),
    morning: () => hub.morning,
    phone,
    mono: () => mono
  })
  const lines = (): BarLine[] => w.current().lines
  const line = (of: string): BarLine | undefined => lines().find((l) => l.id === of)
  return {
    hub,
    w,
    said,
    pages,
    line,
    lines,
    labels: (of: string) => line(of)?.actions.map((a) => a.label),
    later: async (ms: number) => {
      mono += ms
      vi.setSystemTime(Date.now() + ms)
      await w.refresh()
    },
    click: (of: string, act: string) => w.act('line', `${of}|${act}`, 'bar')
  }
}

/** The morning at 07:00 (wake 06:00, the reminder 30 min after it): two days not closed, a session of today to ask about, a sprawa due today, the boundary to approve. */
function start(o: Parameters<typeof seedMorning>[1] = {}): void {
  seed = seedMorning(dir, { hour: 7 * 60, ...o })
  vi.useFakeTimers({ toFake: ['Date'], now: seed.at })
}
/** What the click writes and „Cofnij” takes back: the events of the three days and today's file. */
const kinds = (day: string) => logged(dir, day, open.at(-1)?.service?.folder.log.journalPath).map((e) => e.k)
const state = () => ({
  asked: (dayJson(dir, seed.today).asked ?? {}) as unknown,
  sessions: dayJson(dir, seed.today).sessions,
  // „Cofnij” of the approval is a `boundary.undo` (the minutes before keep the boundary they had).
  approved: kinds(seed.today).filter((k) => k === 'boundary.approve' || k === 'boundary.undo').at(-1) === 'boundary.approve',
  checkin: kinds(seed.today).includes('energy.checkin'),
  closed: [seed.before, seed.yesterday].map((d) => kinds(d).includes('ritual.close'))
})

describe('„Zatwierdź” planu porannego w pasku (D1109)', () => {
  it('stoi od razu pod „Jak się czujesz?” z listą tego, co zostaje bez zmian; „nie dziś” dopiero po check-inie', async () => {
    start()
    const t = await computer()
    await t.w.refresh()
    expect(t.labels(checkinId())).toEqual(['jak zwykle', 'pytania ▸'])
    expect(t.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz'])
    const detail = t.line(morningId())!.detail!
    expect(detail).toMatch(/^Zapisze: check-in jak zwykle, wczoraj jak zapisano/)
    // The day before with no end of work confirmed is asked on the card – never closed by a guess, said here (D1110).
    expect(detail).toMatch(/Bez odpowiedzi zostaje: /)
    expect(t.lines().map((l) => l.id).slice(-2)).toEqual([checkinId(), morningId()])
    await t.click(checkinId(), 'usual')
    expect(t.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz', 'nie dziś'])
    expect(t.line(morningId())!.detail).not.toMatch(/check-in/)
    expect(t.lines().map((l) => l.id).slice(-2)).toEqual([`checkinDone:${seed.today}`, morningId()])
  })

  it('jedno kliknięcie zapisuje check-in, wczoraj jak zapisano, pytania planu i granicę; „Cofnij” cofa wszystko – także po zapisach prowadzącego', async () => {
    start()
    const t = await computer()
    await t.w.refresh()
    const before = state()
    expect(before).toMatchObject({ approved: false, checkin: false, closed: [false, false] })
    const waits = t.line(morningId())!.detail!.split('Bez odpowiedzi zostaje: ')[1]
    await t.click(morningId(), 'approve')
    expect(t.line(morningId())).toBeUndefined()
    expect(t.line(checkinId())).toBeUndefined()
    expect(t.line(doneId())!.text).toMatch(/^Zapisano \d odpowied/)
    expect(t.labels(doneId())).toEqual(['Cofnij'])
    const after = state()
    expect(after).toMatchObject({ approved: true, checkin: true, closed: [false, true] })
    expect(waits).toBeTruthy()
    expect((after.sessions as Record<string, unknown>).ny).toBe('yes')
    expect(Object.keys(after.asked as object)).toContain('deadline:umowa')
    // The leader's own writes come in between (its tick, a minute of the clock).
    vi.setSystemTime(Date.now() + 5_000)
    await t.hub.service!.tick()
    const from = views.length
    await t.click(doneId(), 'undo')
    expect(t.line(doneId())).toBeUndefined()
    // „Cofam…” in the very place of „Cofnij” – never both (two lines of one id leave the old one on the screen).
    const undoing = views.slice(from).map((v) => v.filter((l) => l.startsWith('morningDone:')))
    expect(undoing[0]).toEqual([expect.stringMatching(/Cofam…$/)])
    expect(undoing.every((v) => v.length <= 1)).toBe(true)
    expect(state()).toEqual(before)
    expect(t.w.current().note).toBeNull()
    // … and it asks again, the same.
    expect(t.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz'])
  })

  it('w trakcie zapisu linia stoi z „Zapisuję…”, drugie kliknięcie nic nie zaczyna; po 10 s „Cofnij” znika i nic nie cofa', async () => {
    start()
    const t = await computer()
    await t.w.refresh()
    const spy = vi.spyOn(t.hub.morning, 'approve')
    const list = t.line(morningId())!.detail
    const first = t.click(morningId(), 'approve')
    await vi.waitFor(() => expect(t.labels(morningId())).toEqual(['Zapisuję…']))
    expect(t.line(morningId())!.detail).toBe(list)
    expect(t.line(checkinId())).toBeUndefined()
    await t.click(morningId(), 'writing')
    await first
    expect(spy).toHaveBeenCalledTimes(1)
    // Every view of the write: either „Zapisuję…” or the line with „Cofnij” – never the question again, never a blink without either.
    const seen = views.slice(views.findIndex((v) => v.some((l) => l.endsWith('Zapisuję…'))))
    expect(seen.length).toBeGreaterThan(1)
    expect(seen.filter((v) => !v.some((l) => l.endsWith('Zapisuję…') || l.startsWith('morningDone:'))), t.said.join('\n')).toEqual([])
    const after = state()
    await t.later(CLICK_UNDO_MS + 1)
    expect(t.line(doneId())).toBeUndefined()
    await t.click(doneId(), 'undo')
    expect(state()).toEqual(after)
    expect(t.line(morningId())).toBeUndefined()
  })

  it('po krótkiej nocy pasek ma tylko „pytania ▸” – „Zatwierdź” nie zapisze za Ciebie „jak zwykle” (D1131); po check-inie plan ma „Zatwierdź”', async () => {
    start({ days: false })
    const t = await computer()
    vi.spyOn(t.hub.service!.folder, 'checkinNightKey').mockResolvedValue({ key: 'noc', count: async () => 300 } as never)
    await t.w.refresh()
    expect(t.labels(checkinId())).toEqual(['pytania ▸'])
    expect(t.line(morningId())).toBeUndefined()
    await t.click(morningId(), 'approve')
    expect(state()).toMatchObject({ approved: false, checkin: false })
    await t.hub.barCheckin(seed.today)
    await t.w.refresh()
    expect(t.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz', 'nie dziś'])
  })

  it('odpowiedź zaznaczona na karcie czeka tam: pasek ma „Otwórz”, „Pomiń dni” zostawia dni bez zamknięcia', async () => {
    start()
    const t = await computer()
    await t.w.refresh()
    await t.w.morningCardSays({ date: seed.today, own: ['session:ny'], skipDays: false })
    expect(t.labels(morningId())).toEqual(['Otwórz'])
    expect(t.line(morningId())!.detail).toBe(MORNING_OWN_TEXT)
    // A row that asks nothing this morning holds nothing back.
    await t.w.morningCardSays({ date: seed.today, own: ['session:nie-ma'], skipDays: true })
    expect(t.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz'])
    expect(t.line(morningId())!.detail).not.toMatch(/wczoraj/)
    await t.click(morningId(), 'approve')
    expect(state()).toMatchObject({ approved: true, checkin: true, closed: [false, false] })
    expect(morningCardIn({ date: 'x', own: [], skipDays: false })).toBeNull()
    expect(morningCardIn(null)).toBeNull()
  })

  it('tabela „Strony B” rozwinięta na karcie nad poprawkami tygodnia (D1129) to nie odpowiedź: „Zatwierdź” zostaje, a listy nie zamyka', async () => {
    const week = await seedWeek(dir)
    seed = { today: week.today, yesterday: addDays(week.today, -1), before: addDays(week.today, -2), at: week.at }
    vi.useFakeTimers({ toFake: ['Date'], now: seed.at })
    const t = await computer()
    // What the card tells of its table unfolded – also before the week was counted (`ownRows`).
    const own = ownRows({ choice: { [SIDE_B_ROW]: 'show' } }, null)
    expect(own).toEqual([SIDE_B_ROW])
    await t.w.morningCardSays({ date: seed.today, own, skipDays: false })
    expect(t.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz'])
    expect(t.line(morningId())!.detail).toMatch(/Bez odpowiedzi zostaje: 3 poprawki szablonu/)
    await t.click(morningId(), 'approve')
    expect(state()).toMatchObject({ approved: true, checkin: true, asked: {} })
  }, 90_000)

  it('odpowiedź dana w ostatniej chwili na karcie: kliknięcie paska nic nie pisze i mówi, że czeka na karcie', async () => {
    start()
    const t = await computer()
    await t.w.refresh()
    const before = state()
    void t.w.morningCardSays({ date: seed.today, own: ['session:ny'], skipDays: false })
    await t.click(morningId(), 'approve')
    expect(state()).toEqual(before)
    expect(t.w.current().note?.text).toBe(MORNING_OWN_TEXT)
  })

  it('drugi komputer z tą samą linią: kliknięcie po pierwszym nie pyta o konflikt i nie pisze drugiego check-inu', async () => {
    start()
    const a = await computer('pca')
    const b = await computer('pcb')
    await a.w.refresh()
    await b.w.refresh()
    expect(b.labels(morningId())).toEqual(['Zatwierdź', 'Otwórz'])
    await a.click(morningId(), 'approve')
    // The other computer still shows the line it counted before.
    await b.click(morningId(), 'approve')
    expect(logged(dir, seed.today).filter((e) => e.k === 'energy.checkin')).toHaveLength(1)
    expect(logged(dir, seed.today).filter((e) => e.k === 'boundary.approve')).toHaveLength(1)
    expect(logged(dir, seed.yesterday).filter((e) => e.k === 'ritual.close')).toHaveLength(1)
    for (const c of [a, b]) {
      await c.hub.service!.tick()
      expect((await c.hub.view()).questions ?? []).toEqual([])
      await c.w.refresh()
      expect(c.line(morningId())).toBeUndefined()
    }
  })

  it('plan zmieniony po „Zatwierdź”: „Cofnij” zostawia tę odpowiedź, mówi o tym, resztę cofa', async () => {
    start()
    const t = await computer()
    await t.w.refresh()
    await t.click(morningId(), 'approve')
    const rel = paths.day(seed.today)
    const now = dayJson(dir, seed.today)
    await t.hub.edit([{ rel, edits: [{ path: ['sessions', 'ny'], base: (now.sessions as Record<string, unknown>).ny, value: 'no' }] } as never])
    await t.click(doneId(), 'undo')
    expect(state()).toMatchObject({ approved: false, checkin: false, closed: [false, false], sessions: { ny: 'no' } })
    expect(t.w.current().note?.text).toMatch(/Plan zmienił się/)
  })

  it('ustawienia nie do odczytania: bez „Zatwierdź” – linia tylko otwiera kartę', async () => {
    start()
    const t = await computer()
    await t.hub.barCheckin(seed.today)
    const view = await t.hub.view()
    vi.spyOn(t.hub, 'view').mockResolvedValue({ ...view, problems: [`${paths.settings}: uszkodzony`] })
    await t.w.refresh()
    expect(t.labels(morningId())).toEqual(['Otwórz', 'nie dziś'])
    expect(t.line(morningId())!.detail).toBeUndefined()
    await t.click(morningId(), 'approve')
    expect(state()).toMatchObject({ approved: false })
    await t.click(morningId(), 'open')
    expect(t.pages).toEqual(['today'])
    expect(existsSync(join(dir, paths.settings)) && readFileSync(join(dir, paths.settings), 'utf8').length > 0).toBe(true)
  })

  it('telefon: linia po kliknięciu mówi, kiedy było (`said`) – wiersz pod zwiniętym paskiem pokazuje ją 10 s', async () => {
    start()
    writeFileSync(join(dir, 'nic.txt'), '')
    const t = await computer('pca', true)
    await t.w.refresh()
    await t.click(morningId(), 'approve')
    expect(t.line(doneId())!.said).toBe(0)
  })
})
