/**
 * The engine's side of the phone's sheet „Teraz” (D1127), on a real data folder: the answer of a click says whether the sheet may close (`ok`), what refused it (also when only the bar's note
 * says it) and that a cost waits for „Potwierdź” (`waits`); a click names the block (the request) the sheet shows, so another one that came in front is never touched; every click leaves
 * its line with „Cofnij” under the bar's line (`BarLine.said`, D1126), and „Cofnij” takes it back – the pause, „Wznów”, „Start”, „Na pierwszy plan”, a request begun and ended, „wypite”.
 * A computer's bar hears and says none of it.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { CLICK_UNDO_MS, type BarLine, type BarPending, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { NO_DAY_CLICK_TEXT, WidgetEngine } from '../../src/main/widget'

/** The renderer's own rule (`phoneLine.ts`, pure) – loaded by name: the renderer is not in this project's files. */
const PHONE_LINE: string = '@renderer/widget/phoneLine'
let phoneRow: (v: WidgetView, pending: BarPending | null) => { kind: 'question' | 'result'; lines: BarLine[] } | null
beforeAll(async () => {
  phoneRow = ((await import(/* @vite-ignore */ PHONE_LINE)) as { phoneRow: typeof phoneRow }).phoneRow
})

const DAY = '2026-10-21'
let root: string
let dataDir: string
const put = (rel: string, value: unknown): void => {
  const at = join(dataDir, rel)
  mkdirSync(join(at, '..'), { recursive: true })
  writeFileSync(at, JSON.stringify(value))
}
const flex = (id: string, startMin: number, durationMin = 60, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', ...more })
const seedDay = (blocks: unknown[]) => put(paths.day(DAY), { schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-phone-now-'))
  dataDir = join(root, 'data')
  seedDay([flex('a', 10 * 60, 60, { name: 'Pisanie' }), flex('b', 14 * 60, 60, { name: 'Nauka' })])
  put(paths.settings, { schema: 1, people: [{ id: 'os1', name: 'Osoba A', archived: false }] })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make(onPhone = true, from = 10 * 60) {
  const clock = { wall: placeLogical(DAY, from), mono: 1_000_000 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.77.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true, ritualFrom: DAY })
  const at = { folder: folder as DataFolder | null }
  const w: WidgetEngine = new WidgetEngine({
    folder: () => at.folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      await w.refresh()
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: (entries) => folder.edit(entries),
    felt: (c) => folder.barFelt(c),
    answer: async (id, answer, value) => {
      const r = await folder.answer(id, answer, value)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: () => undefined,
    emit: () => undefined,
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono,
    ...(onPhone ? { phone: true } : {})
  })
  const later = (ms: number) => {
    clock.wall += ms
    clock.mono += ms
    return w.refresh()
  }
  await w.refresh()
  /** A click a second after the one before (a quicker one of the same button is the same click). */
  const click = async (action: Parameters<WidgetEngine['act']>[0], arg?: string) => {
    await later(1_000)
    const r = await w.act(action, arg, 'main')
    // What the app writes by itself right after a click (this phone leads the day – the boundary approved with the first work…) never stops its „Cofnij”.
    await folder.check()
    return r
  }
  const row = () => {
    const r = phoneRow(w.current(), w.current().pending)
    return r ? { kind: r.kind, text: r.lines[0]!.text, actions: r.lines[0]!.actions.map((a) => a.label) } : null
  }
  const undo = async () => {
    await later(1_000)
    const l = phoneRow(w.current(), null)!.lines[0]!
    return w.act('line', `${l.id}|undo`, 'main')
  }
  return { folder, w, at, click, row, undo, later, view: () => w.current(), to: (min: number) => later(placeLogical(DAY, min) - clock.wall) }
}
type Made = Awaited<ReturnType<typeof make>>
const names = (t: Made) => ({ front: t.view().block?.name ?? null, paused: t.view().paused?.name ?? null })

describe('co arkusz „Teraz” dostaje w odpowiedzi na kliknięcie (D1127)', () => {
  it('zapis – `ok`; przedłużenie za granicą – `waits` i czekający koszt; „Potwierdź” – samo `ok`, wynik w wierszu', async () => {
    // Past the boundary of the day's work „Przedłuż” asks (D86).
    seedDay([flex('a', 16 * 60 + 30, 60, { name: 'Pisanie', categoryId: 'praca' })])
    const t = await make(true, 16 * 60 + 30)
    expect(await t.click('start', 'a')).toEqual({ ok: true, why: null })
    await t.to(17 * 60)
    const r = await t.click('extend', '60|a')
    expect(r).toEqual({ ok: true, why: null, waits: true })
    expect(t.view().pending).toMatchObject({ button: 'extend' })
    // „Potwierdź” answers nothing more – neither a refusal nor a cost waiting: the sheet closes.
    expect(await t.click('confirm')).toBeNull()
    expect(t.view().pending).toBeNull()
    expect(t.row()).toMatchObject({ kind: 'result', actions: ['+15', '+30', 'Cofnij'] })
  })

  it('odmowa, którą mówi tylko notka paska (tu: brak dnia w widoku), jest też odpowiedzią; komputer – jak dotąd', async () => {
    for (const [onPhone, said] of [[true, { ok: false, why: NO_DAY_CLICK_TEXT }], [false, null]] as const) {
      const t = await make(onPhone)
      const day = t.folder.widgetModel
      ;(t.folder as unknown as { widgetModel: () => Promise<null> }).widgetModel = async () => null
      await t.later(1_000)
      expect(t.view().day).toBeNull()
      expect(await t.click('cutOff')).toEqual(said)
      ;(t.folder as unknown as { widgetModel: typeof day }).widgetModel = day
    }
  })

  it('drugie z dwóch szybkich kliknięć (0,5 s) po odmowie słyszy tę samą odmowę – arkusz nie zamyka się, a tytuł w polu nie ginie', async () => {
    const t = await make()
    const refused = { ok: false, why: expect.stringContaining('nie działa teraz') as string }
    // No way to save here: refused.
    expect(await t.click('quickAdd', 'Mleko')).toEqual(refused)
    expect(await t.w.act('quickAdd', 'Mleko', 'main')).toEqual(refused)
    // After a click that did something the second one has nothing to say – never the refusal of a click before it, still on the bar.
    expect((await t.click('start', 'a'))?.ok).toBe(true)
    expect(t.view().note?.text).toContain('nie działa teraz')
    expect(await t.w.act('start', 'a', 'main')).toBeNull()
  })

  it('blok, którego arkusz już nie pokazuje dobrze: „Pauza”, „Dalej”, „Przedłuż”, „Skończyłem” z jego nazwą – odmowa z powodem, blok z przodu nietknięty', async () => {
    const t = await make()
    await t.click('start', 'a')
    // Another block came in front (from another device, by the plan…).
    await t.click('next', 'a')
    expect(names(t).front).toBe('Nauka')
    for (const [action, arg] of [['pause', 'a'], ['next', 'a'], ['extend', '30|a'], ['finished', 'a']] as const) {
      const r = await t.click(action, arg)
      expect(r?.ok, action).toBe(false)
      expect(r?.why, action).toBeTruthy()
      expect(names(t).front, action).toBe('Nauka')
    }
  })

  it('„Koniec” prośby, której już nie ma, nie kończy innej', async () => {
    const t = await make()
    await t.click('request', 'now||')
    const running = t.view().requests.running!
    const r = await t.click('requestEnd', 'inna')
    expect(r?.ok).toBe(false)
    expect(t.view().requests.running?.id).toBe(running.id)
    expect((await t.click('requestEnd', running.id))?.ok).not.toBe(false)
    expect(t.view().requests.running).toBeNull()
  })
})

describe('każde kliknięcie arkusza zostawia wynik z „Cofnij” w wierszu pod linią', () => {
  it('„Start: …” i „Cofnij” – blok znowu czeka', async () => {
    const t = await make()
    expect(t.view().buttons).toMatchObject({ start: 'Start: Pisanie', startBlock: 'a' })
    await t.click('start', 'a')
    expect(t.row()).toEqual({ kind: 'result', text: 'Zaczęto: Pisanie', actions: ['Cofnij'] })
    await t.undo()
    expect(names(t)).toEqual({ front: null, paused: null })
    expect(t.view().buttons.start).toBe('Start: Pisanie')
  })

  it('„Pauza” i „Cofnij” – blok biegnie dalej; „Wznów” i „Cofnij” – znowu pauza; po 10 s wiersza nie ma', async () => {
    const t = await make()
    await t.click('start', 'a')
    await t.later(CLICK_UNDO_MS + 100)
    await t.later(5 * 60_000)
    expect(await t.click('pause', 'a')).toEqual({ ok: true, why: null })
    expect(t.row()).toEqual({ kind: 'result', text: 'Pauza: Pisanie', actions: ['Cofnij'] })
    await t.undo()
    expect(names(t)).toEqual({ front: 'Pisanie', paused: null })
    await t.click('pause', 'a')
    await t.later(CLICK_UNDO_MS + 100)
    expect(names(t)).toEqual({ front: null, paused: 'Pisanie' })
    await t.click('line', 'paused:a|start')
    expect(t.row()).toMatchObject({ kind: 'result', text: 'Wznowiono: Pisanie' })
    await t.undo()
    expect(names(t)).toEqual({ front: null, paused: 'Pisanie' })
    await t.click('line', 'paused:a|park')
    expect(t.row()).toMatchObject({ kind: 'result', text: 'Zaparkowano: Pisanie' })
    await t.undo()
    expect(names(t)).toEqual({ front: null, paused: 'Pisanie' })
  })

  it('prośba znanej osoby: „Zaczęto: prośba (…)” i „Cofnij” – przerwany blok biegnie; „Koniec” – „Skończono: prośba (…)”', async () => {
    const t = await make()
    await t.click('start', 'a')
    expect(t.view().requests.people.map((p) => p.name)).toEqual(['Osoba A'])
    await t.click('request', 'now|os1|')
    expect(t.row()).toEqual({ kind: 'result', text: 'Zaczęto: prośba (Osoba A)', actions: ['Cofnij'] })
    expect(t.view().requests.running).not.toBeNull()
    expect((await t.undo())?.ok).not.toBe(false)
    expect(t.view().requests.running).toBeNull()
    expect(names(t).front).toBe('Pisanie')
    // Another person in a quiet mode – nobody named (D312).
    await t.click('request', 'now||')
    expect(t.row()?.text).toBe('Zaczęto: prośba (bez osoby)')
    await t.click('requestEnd', t.view().requests.running!.id)
    expect(t.row()?.text).toBe('Skończono: prośba (bez osoby)')
    await t.undo()
    expect(t.view().requests.running).not.toBeNull()
  })

  it('„wypite”: „Zapisano: wypite” i „Cofnij” – kropla wraca', async () => {
    const t = await make()
    await t.to(13 * 60)
    expect(t.view().drop).toBe(true)
    await t.click('water')
    expect(t.view().drop).toBe(false)
    expect(t.row()).toEqual({ kind: 'result', text: 'Zapisano: wypite', actions: ['Cofnij'] })
    await t.undo()
    expect(t.view().drop).toBe(true)
  })

  it('„Skończyłem”, „Dalej”, „Przedłuż”, „Zaparkuj”, sygnał – ich linie jak na pasku komputera, w wierszu', async () => {
    const t = await make()
    await t.click('start', 'a')
    await t.click('extend', '30|a')
    expect(t.row()?.text).toMatch(/^Przedłużono do 11:30/)
    await t.click('signal', 'glasses')
    expect(t.row()?.text).toMatch(/^Sygnał:/)
    await t.click('next', 'a')
    expect(t.row()?.kind).toBe('result')
    await t.click('park', 'b')
    expect(t.row()?.text).toBe('Zaparkowano: Nauka')
    await t.undo()
    await t.click('finished', 'b')
    expect(t.row()?.text).toBe('Skończono: Nauka')
  })

  it('„Odcinam się”: prośba, jej „Koniec” i wklejona lista mają wynik z „Cofnij” w wierszu; kliknięcie sprzed „Odcinam się” – nie, a po „Wracam” linii, której nie da się już cofnąć, nie ma', async () => {
    const t = await make()
    await t.click('start', 'a')
    await t.click('pause', 'a')
    expect(t.row()?.text).toBe('Pauza: Pisanie')
    await t.click('cutOff')
    expect(t.view().hidden).toBe(true)
    // Nothing of the day is said over „Odcinam się”; the line itself says it, with „Wracam”.
    expect([t.row(), t.view().lines]).toEqual([null, []])
    await t.click('request', 'now|os1|')
    expect(t.view()).toMatchObject({ hidden: true, requests: { running: { person: 'Osoba A' } } })
    expect(t.row()).toEqual({ kind: 'result', text: 'Zaczęto: prośba (Osoba A)', actions: ['Cofnij'] })
    expect((await t.undo())?.ok).not.toBe(false)
    expect(t.view().requests.running).toBeNull()
    expect([t.view().hidden, t.row()]).toEqual([true, null])
    await t.click('request', 'urgent|os1|30')
    expect(t.row()?.text).toBe('Zaczęto: prośba (Osoba A)')
    const { id } = t.view().requests.running!
    await t.click('requestEnd', id)
    expect(t.row()).toEqual({ kind: 'result', text: 'Skończono: prośba (Osoba A)', actions: ['Cofnij'] })
    await t.undo()
    expect(t.view().requests.running?.id).toBe(id)
    await t.click('requestEnd', id)
    await t.later(CLICK_UNDO_MS + 100)
    expect(t.row()).toBeNull()
    await t.w.quickListSaid('Dodano 3 sprawy', 'b1')
    expect(t.row()).toEqual({ kind: 'result', text: 'Dodano 3 sprawy', actions: ['Cofnij'] })
    await t.later(CLICK_UNDO_MS + 100)
    expect(t.row()).toBeNull()
    await t.click('request', 'now||')
    expect(t.row()?.text).toBe('Zaczęto: prośba (bez osoby)')
    await t.click('back')
    expect(t.view().hidden).toBe(false)
    expect(t.view().lines.filter((l) => l.id.startsWith('clickUndo:'))).toEqual([])
  })

  it('komputer: „Odcinam się” dalej bez linii kliknięć', async () => {
    const t = await make(false)
    await t.click('start')
    await t.click('cutOff')
    await t.click('request', 'now|os1|')
    await t.click('requestEnd')
    await t.w.quickListSaid('Dodano 3 sprawy', 'b1')
    // Also a click of the window's panel, which has its line on a computer too.
    expect(await t.click('park', 'a')).toEqual({ ok: true, why: null })
    expect(t.view()).toMatchObject({ hidden: true, lines: [] })
  })

  it('komputer: „Pauza”, „Start”, „wypite” i prośba bez nowych linii', async () => {
    const t = await make(false)
    const undoable = () => t.view().lines.filter((l) => l.id.startsWith('clickUndo:')).map((l) => l.text)
    for (const [action, arg] of [['start', undefined], ['pause', undefined], ['water', undefined], ['request', 'now||'], ['requestEnd', undefined]] as const) {
      await t.click(action, arg)
      expect(undoable(), action).toEqual([])
    }
  })
})
