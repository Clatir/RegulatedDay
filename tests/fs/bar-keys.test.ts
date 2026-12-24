/**
 * D1116 na prawdziwym folderze danych: skrót globalny klika przycisk, który pasek pokazuje w tej chwili, i zawsze zostawia na nim linię z „Cofnij” – także po starcie,
 * wznowieniu i końcu prośby, po których kliknięcie paska komputera linii nie ma. „Cofnij” działa też po minutach prowadzącego (jego własne zapisy go nie odmawiają),
 * koszt potwierdza ten sam skrót, a skrót bez przycisku na pasku nic nie zapisuje. Zdarzenia robią prawdziwe kliknięcia i prawdziwy prowadzący.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { barLines, CLICK_UNDO_MS, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { KEY_UNDO_MS, WidgetEngine } from '../../src/main/widget'

const DAY = '2026-10-21'
const own = (id: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', name: id.toUpperCase(), ...more })
const BLOCKS = [own('pierwszy', 10 * 60, 60), own('drugi', 11 * 60, 60), own('trzeci', 12 * 60, 30)]
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-bar-keys-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks: BLOCKS }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make() {
  const clock = { wall: placeLogical(DAY, 9 * 60 + 58), mono: 0 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), idleSeconds: () => 0, computer: 'pca', computerName: 'PC A', appVersion: '1.72.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const opened: string[] = []
  const seen: string[] = []
  let own10s = 0
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}), ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: (entries) => folder.edit(entries),
    answer: async (id, a, v) => {
      const r = await folder.answer(id, a, v)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    seen: async (ids) => void seen.push(...ids),
    clickedApp: () => void own10s++,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: (page) => void opened.push(page ?? 'today'),
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono
  })
  /** Time goes on, the leader checks every minute (`stopAt` – no check: only the bar's own clock). */
  const later = async (ms: number, check = true) => {
    const end = clock.wall + ms
    while (clock.wall < end) {
      const step = Math.min(60_000, end - clock.wall)
      clock.wall += step
      clock.mono += step
      if (check) await folder.check()
    }
    await w.refresh()
  }
  await folder.check()
  await later(2 * 60_000)
  const facts = async () => (await folder.widgetModel(clock.wall)).state.facts
  const running = async () => [...(await facts()).blocks].filter(([, f]) => f.runs.some((r) => r.to > 1e9 || r.to === Infinity)).map(([id]) => id)
  const events = async () => (await folder.readDay(DAY)).events.filter((e) => (e as { dom?: string }).dom !== 'energy').length
  return { folder, w, clock, later, facts, running, events, opened, seen, own10s: () => own10s }
}

/** The line of the last click: its words and its buttons. */
const line = (v: WidgetView) => {
  const l = v.lines.find((x) => x.id.startsWith('clickUndo:'))
  return l ? { text: l.text, actions: l.actions.map((a) => a.label), id: l.id } : null
}
const undo = (t: Awaited<ReturnType<typeof make>>) => t.w.act('line', `${line(t.w.current())!.id}|undo`, 'bar')

describe('D1116: skrót klika przycisk paska', () => {
  it('główna akcja: „Start” – „Zaczęto: … · Cofnij”; „Cofnij” działa także po minucie prowadzącego', async () => {
    const t = await make()
    expect(t.w.current().buttons.start).toBe('Start: PIERWSZY')
    await t.w.key('main')
    expect(t.w.current().block?.name).toBe('PIERWSZY')
    expect(line(t.w.current())).toMatchObject({ text: 'Zaczęto: PIERWSZY', actions: ['Cofnij'] })
    expect(barLines(t.w.current().lines, false).shown[0]!.text).toBe('Zaczęto: PIERWSZY')
    // The leader's own writes since (its tick) never refuse it.
    await t.later(20_000)
    await undo(t)
    expect([t.w.current().block, line(t.w.current()), t.w.current().note]).toEqual([null, null, null])
    expect(t.w.current().buttons.start).toBe('Start: PIERWSZY')
  })

  it('drugie wciśnięcie: „Skończyłem” tego bloku, niczego nie zaczyna; „Dalej” kończy i zaczyna następny, „Cofnij” oddaje oba', async () => {
    const t = await make()
    await t.w.key('main')
    await t.later(5 * 60_000)
    await t.w.key('main')
    expect(line(t.w.current())).toMatchObject({ text: 'Skończono: PIERWSZY', actions: ['Cofnij'] })
    expect(t.w.current().block).toBeNull()
    await undo(t)
    expect(t.w.current().block?.name).toBe('PIERWSZY')
    await t.later(5 * 60_000)
    await t.w.key('next')
    expect(line(t.w.current())!.text).toBe('Skończono: PIERWSZY, zaczęto: DRUGI')
    await t.later(5_000)
    await undo(t)
    expect(t.w.current().block?.name).toBe('PIERWSZY')
  })

  it('wstrzymany blok: główna akcja wznawia, linia mówi „Wznowiono: …”', async () => {
    const t = await make()
    await t.w.key('main')
    await t.later(5 * 60_000)
    await t.w.act('pause', undefined, 'bar')
    await t.later(60_000)
    expect(t.w.current().buttons.start).toBe('Wznów: PIERWSZY')
    await t.w.key('main')
    expect(line(t.w.current())).toMatchObject({ text: 'Wznowiono: PIERWSZY', actions: ['Cofnij'] })
    await undo(t)
    expect(t.w.current().paused?.name).toBe('PIERWSZY')
  })

  it('„Przedłuż +15”: linia z „+15 · +30 · Cofnij”, drugie wciśnięcie dokłada do tej samej', async () => {
    const t = await make()
    await t.w.key('main')
    await t.later(5 * 60_000)
    await t.w.key('extend')
    expect(line(t.w.current())).toMatchObject({ text: 'Przedłużono do 11:15', actions: ['+15', '+30', 'Cofnij'] })
    await t.later(5_000)
    await t.w.key('extend')
    expect(line(t.w.current())!.text).toBe('Przedłużono do 11:30')
    await undo(t)
    expect((await t.facts()).blocks.get('pierwszy')!.extends).toEqual([])
  })

  it('trwająca prośba: główna akcja to jej „Koniec” – z „Cofnij”, po którym prośba trwa dalej, a jej blok znów czeka', async () => {
    const t = await make()
    await t.w.key('main')
    await t.later(5 * 60_000)
    await t.w.act('request', 'now||', 'bar')
    await t.later(5 * 60_000)
    expect(t.w.current().requests.running).not.toBeNull()
    await t.w.key('main')
    expect(t.w.current().requests.running).toBeNull()
    expect(t.w.current().block?.name).toBe('PIERWSZY')
    expect(line(t.w.current())).toMatchObject({ text: 'Skończono: prośba (bez osoby)', actions: ['Cofnij'] })
    await t.later(20_000)
    await undo(t)
    expect([t.w.current().requests.running != null, t.w.current().block, t.w.current().note]).toEqual([true, null, null])
  })

  it('linia po skrócie stoi 30 s, po kliknięciu paska dalej 10 s; dymek ikony mówi to samo tylko, póki ona stoi', async () => {
    const t = await make()
    await t.w.key('main')
    expect(t.w.current().keySaid).toBe('Zaczęto: PIERWSZY · „Cofnij” w panelu tej ikony')
    await t.later(CLICK_UNDO_MS + 1_000, false)
    expect(line(t.w.current())).not.toBeNull()
    await t.later(KEY_UNDO_MS - CLICK_UNDO_MS, false)
    expect([line(t.w.current()), t.w.current().keySaid]).toEqual([null, undefined])
    await t.w.act('finished', undefined, 'bar')
    expect([line(t.w.current())!.text, t.w.current().keySaid]).toEqual(['Skończono: PIERWSZY', undefined])
    await t.later(CLICK_UNDO_MS + 1_000, false)
    expect(line(t.w.current())).toBeNull()
    // A click of the bar's „Start” has no line, as before.
    await t.w.act('start', undefined, 'bar')
    expect([t.w.current().block?.name, line(t.w.current())]).toEqual(['DRUGI', null])
  })

  it('koszt za granicą dnia: pasek i dymek mówią o nim, ten sam skrót go potwierdza, a „Cofnij” cofa; sam nic nie zapisuje', async () => {
    const t = await make()
    await t.w.key('main')
    await t.later(5 * 60_000)
    await t.folder.userEvents([{ k: 'boundary.approve', day: DAY, at: t.clock.wall, boundary: placeLogical(DAY, 11 * 60), auto: false }])
    await t.later(60_000)
    const before = await t.events()
    await t.w.key('extend')
    expect(t.w.current().pending).toMatchObject({ button: 'extend' })
    expect(t.w.current().keySaid).toMatch(/^Przedłuż \+15: .* · ten sam skrót potwierdzi$/)
    expect(await t.events()).toBe(before)
    await t.later(2_000, false)
    await t.w.key('extend')
    expect([t.w.current().pending, line(t.w.current())!.text]).toEqual([null, 'Przedłużono do 11:15'])
    await undo(t)
    expect((await t.facts()).blocks.get('pierwszy')!.extends).toEqual([])
  })

  it('koszt startu: „Zaczęto: … · Cofnij” stoi dopiero po potwierdzeniu głównym skrótem', async () => {
    const t = await make()
    await t.folder.userEvents([{ k: 'boundary.approve', day: DAY, at: t.clock.wall, boundary: placeLogical(DAY, 10 * 60 + 30), auto: false }])
    await t.later(60_000)
    await t.w.key('main')
    expect([t.w.current().pending?.button, line(t.w.current())]).toEqual(['start', null])
    await t.later(2_000, false)
    await t.w.key('main')
    expect([t.w.current().block?.name, line(t.w.current())!.text]).toEqual(['PIERWSZY', 'Zaczęto: PIERWSZY'])
  })

  it('nie ma czego kliknąć: „Dalej” i „Przedłuż +15” bez bloku oraz wszystko w „Odcinam się” nic nie zapisują ani nie mówią', async () => {
    const t = await make()
    const before = await t.events()
    await t.w.key('next')
    await t.w.key('extend')
    expect([await t.events(), t.w.current().note, line(t.w.current()), t.w.current().keySaid]).toEqual([before, null, null, undefined])
    await t.w.act('cutOff', undefined, 'main')
    const cut = await t.events()
    await t.later(5_000, false)
    for (const k of ['main', 'next', 'extend'] as const) await t.w.key(k)
    expect([await t.events(), t.w.current().hidden]).toEqual([cut, true])
  })

  it('skrót to nie kliknięcie paska: nie pokazał Ci pytań, a okno na wierzchu dalej jest innego programu', async () => {
    const t = await make()
    await t.w.key('main')
    await t.later(65 * 60_000)
    expect(t.w.current().question?.id).toMatch(/^next:/)
    await t.w.key('extend')
    expect([t.seen, t.own10s()]).toEqual([[], 0])
    expect(line(t.w.current())!.text).toMatch(/^Przedłużono do /)
    await t.w.act('next', undefined, 'bar')
    expect(t.own10s()).toBe(1)
    expect(t.opened).toEqual([])
  })
})
