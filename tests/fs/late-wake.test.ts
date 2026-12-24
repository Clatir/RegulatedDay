/**
 * D1113 (D488, D490) na prawdziwym folderze danych: „Zastosuj” karty „Wstałeś później?” robi dokładnie to, co karta wypisała, w jednym kroku – starty
 * zrobione przez aplikację podczas snu cofnięte w logu, poranek przesunięty i praca skrócona w pliku dnia, blok, który się nie mieści, zaparkowany –
 * a jego „Cofnij” oddaje wszystko albo nic. Starty są prawdziwe: pisze je przebieg prowadzącego.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { putBlock } from '@shared/data/dayEdits'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { detectLateWake } from '@shared/engine/lateWake'
import { lateWakeShown, lateWakeShownFrom, lateWakeText, lateWakeUndoFrom, type LateWakeUndo } from '@shared/engine/lateWakeApply'
import { WOKE_TEXT } from '@shared/engine/wokeNow'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'

/** A Wednesday: wake 06:00. */
const DAY = '2026-10-21'
const tpl = (id: string, categoryId: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId, startMin, durationMin, fixed: false, origin: 'template', ...more })
const TEMPLATE = {
  schema: 1,
  id: 'zwykly',
  name: 'Dzień zwykły',
  dayType: 'zwykly',
  weekdays: [1, 2, 3, 4, 5],
  versions: [
    {
      from: '2026-01-01',
      blocks: [
        tpl('ru', 'rutyny', 6 * 60, 30, { autoStart: true }),
        tpl('sn', 'posilek', 6 * 60 + 30, 30, { autoStart: true }),
        tpl('sp', 'posilek', 7 * 60, 30, { autoStart: true }),
        tpl('an', 'analiza', 7 * 60 + 30, 120),
        tpl('st', 'inne', 12 * 60, 60, { fixed: true }),
        tpl('na', 'nauka', 13 * 60, 60)
      ]
    }
  ]
}
let root: string
let dataDir: string
const dayPath = () => join(dataDir, paths.day(DAY))
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-late-wake-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  mkdirSync(join(dataDir, 'templates'), { recursive: true })
  writeFileSync(join(dataDir, 'templates', 'zwykly.json'), JSON.stringify(TEMPLATE))
  writeFileSync(dayPath(), JSON.stringify({ schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' } }))
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const file = () => JSON.parse(readFileSync(dayPath(), 'utf8')) as { asked?: Record<string, string>; blocks?: Array<{ id: string; startMin: number; durationMin: number }> }

/** Slept until 08:10; at 08:12 you take the routine's start back and drag it to 08:15 – the card asks. */
async function asked() {
  const clock = { wall: placeLogical(DAY, 5 * 60), mono: 0 }
  const idle = { s: 0 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), idleSeconds: () => idle.s, computer: 'pca', computerName: 'PC A', appVersion: '1.72.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const later = (ms: number, away = true) => {
    clock.wall += ms
    clock.mono += ms
    idle.s = away ? idle.s + ms / 1000 : 0
  }
  await folder.check()
  while (clock.wall < placeLogical(DAY, 8 * 60 + 10)) {
    later(5 * 60_000)
    await folder.check()
  }
  later(2 * 60_000, false)
  const events = async () => (await folder.readDay(DAY)).events
  const model = async () => folder.widgetModel(clock.wall)
  // The blocks by the names the template gave them (`sourceId`) – the day's own ids are derived.
  const plan = (await model()).ctx.plan
  const name = new Map(plan.map((b) => [b.id, b.sourceId ?? b.id]))
  const id = Object.fromEntries(plan.map((b) => [b.sourceId ?? b.id, b.id])) as Record<'ru' | 'sn' | 'sp' | 'an' | 'st' | 'na', string>
  // `block.start` of the routine by the leader – your „Cofnij” of it, then the drag.
  const start = (await events()).find((e) => e.k === 'block.start' && (e as { block?: string }).block === id.ru)!
  expect(start).toBeDefined()
  expect((await folder.timerClick({ a: 'undo', target: start.id })).ok).toBe(true)
  const was = file() as Record<string, unknown>
  await folder.edit([recordEdit(paths.day(DAY), was, putBlock(was, { ...plan.find((b) => b.id === id.ru)!, startMin: 8 * 60 + 15 }))!])
  const card = async () => {
    const m = await model()
    return detectLateWake(m.ctx, m.state, m.dayFile)
  }
  const hours = async () => Object.fromEntries((await model()).ctx.plan.map((b) => [name.get(b.id)!, [b.startMin, b.durationMin]]))
  const begun = async () => [...(await model()).state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([b, f]) => [name.get(b)!, f.startedAt, f.endedAt])
  const parked = async () => [...(await model()).state.facts.blocks].filter(([, f]) => f.parkedAt != null).map(([b]) => name.get(b)!)
  return { folder, id, later, card, hours, begun, parked, events }
}

const windowed = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

describe('„Zastosuj” karty „Wstałeś później?” (D1113)', () => {
  it('robi to, co karta wypisała: śniadania zaczęte we śnie wracają do planu 135 min później, analiza też; „Cofnij” oddaje godziny, starty i pytanie', async () => {
    const t = await asked()
    const lw = (await t.card())!
    const [hours, begun, raw] = [await t.hours(), await t.begun(), file()]
    expect(begun.map(([id]) => id)).toEqual(['sn', 'sp'])
    const shown = lateWakeShown(lw)
    expect(shown.moves).toEqual([
      { id: t.id.sn, from: 390, to: 525 },
      { id: t.id.sp, from: 420, to: 555 },
      { id: t.id.an, from: 450, to: 585 }
    ])
    const r = await t.folder.lateWake(DAY, lateWakeShownFrom(windowed(shown))!)
    if (!r.ok) throw new Error(r.why)
    expect(r.text).toBe(lateWakeText(shown))
    expect(r.text).toMatch(/^Przesunięto 3 bloki o 135 min/)
    expect(await t.hours()).toMatchObject({ ru: [495, 30], sn: [525, 30], sp: [555, 30], an: [585, 120], st: [720, 60] })
    expect(await t.begun()).toEqual([])
    expect(file().asked?.lateWake).toBe('yes')
    expect(await t.card()).toBeNull()
    // The breakfast begins by itself at its new hour (its start was taken back by the card, not by you) – no change of yours: „Cofnij” still works.
    for (let i = 0; i < 8; i++) {
      t.later(5 * 60_000)
      await t.folder.check()
    }
    expect((await t.begun()).map(([n]) => n)).toContain('sn')
    expect((await t.begun()).find(([n]) => n === 'sn')).not.toEqual(begun[0])
    const back = await t.folder.undoLateWake(lateWakeUndoFrom(windowed(r.undo))!)
    expect(back).toEqual({ ok: true, why: null })
    expect(await t.hours()).toEqual(hours)
    expect((await t.begun()).filter(([id]) => id !== 'ru')).toEqual(begun)
    // The template's blocks are the template's again: no copies left in the file.
    expect(file().blocks?.map((b) => b.id)).toEqual(raw.blocks?.map((b) => b.id))
    expect(file().asked?.lateWake).toBeUndefined()
    expect(await t.card()).not.toBeNull()
  })

  it('skrócenie i zaparkowanie wracają tym samym „Cofnij”; blok przywrócony z „Zaparkowanych” od tamtej pory – odmowa, całość zostaje', async () => {
    const t = await asked()
    const [hours, begun] = [await t.hours(), await t.begun()]
    const shown = { ...lateWakeShown((await t.card())!), shortens: [{ id: t.id.an, from: 120, to: 60 }], parks: [t.id.na] }
    const r = await t.folder.lateWake(DAY, shown)
    if (!r.ok) throw new Error(r.why)
    expect(r.text).toBe('Przesunięto 3 bloki o 135 min · 1 blok krócej · 1 blok zaparkowany')
    expect((await t.hours()).an).toEqual([585, 60])
    expect(await t.parked()).toEqual(['na'])
    expect((await t.folder.undoLateWake(r.undo)).ok).toBe(true)
    expect(await t.hours()).toEqual(hours)
    expect(await t.begun()).toEqual(begun)
    expect(await t.parked()).toEqual([])
    // Again – and the parked one brought back by you.
    const again = await t.folder.lateWake(DAY, shown)
    if (!again.ok) throw new Error(again.why)
    expect((await t.folder.timerClick({ a: 'unpark', block: t.id.na })).ok).toBe(true)
    const [after, n] = [file(), (await t.events()).length]
    expect(await t.folder.undoLateWake(again.undo)).toEqual({ ok: false, why: WOKE_TEXT.begun, code: 'clickGone' })
    expect(file()).toEqual(after)
    expect((await t.events()).length).toBe(n)
  })

  it('plan nie jest już taki, jak karta pokazała (blok zaczęty przez Ciebie, przesunięty, odpowiedź już dana) – nic nie zapisuje', async () => {
    const t = await asked()
    const shown = lateWakeShown((await t.card())!)
    const [raw, n] = [file(), (await t.events()).length]
    const no = { ok: false, why: WOKE_TEXT.gone, code: 'gone' }
    expect(await t.folder.lateWake(DAY, { ...shown, moves: shown.moves.map((m) => (m.id === t.id.an ? { ...m, from: 460 } : m)) })).toEqual(no)
    expect(await t.folder.lateWake(DAY, { ...shown, shortens: [{ id: t.id.an, from: 90, to: 60 }] })).toEqual(no)
    expect(file()).toEqual(raw)
    expect((await t.events()).length).toBe(n)
    expect((await t.folder.timerClick({ a: 'start', block: t.id.an })).ok).toBe(true)
    expect(await t.folder.lateWake(DAY, shown)).toEqual(no)
    expect(file()).toEqual(raw)
  })

  it.each(['cancel', 'park'] as const)('blok poranka zdjęty z planu (%s): karta go nie wypisuje, a „Zastosuj” przesuwa resztę', async (a) => {
    const t = await asked()
    // The second breakfast: its start by itself taken back, then taken off the plan.
    const start = (await t.events()).find((e) => e.k === 'block.start' && (e as { block?: string }).block === t.id.sp)!
    expect((await t.folder.timerClick({ a: 'undo', target: start.id })).ok).toBe(true)
    expect((await t.folder.timerClick({ a, block: t.id.sp })).ok).toBe(true)
    const shown = lateWakeShown((await t.card())!)
    expect(shown.moves.map((m) => m.id)).toEqual([t.id.sn, t.id.an])
    const r = await t.folder.lateWake(DAY, shown)
    if (!r.ok) throw new Error(r.why)
    expect(await t.hours()).toMatchObject({ sn: [525, 30], sp: [420, 30], an: [585, 120] })
  })

  it('nieudany log: plik wraca, nic się nie parkuje; nieudany log przy „Cofnij”: zmiana stoi i da się ją cofnąć', async () => {
    const t = await asked()
    const [hours, begun, raw] = [await t.hours(), await t.begun(), file()]
    const shown = { ...lateWakeShown((await t.card())!), parks: [t.id.na] }
    const writeOn = vi.spyOn(t.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(t.folder.lateWake(DAY, shown)).rejects.toThrow('dysk zajęty')
    // The answer taken out leaf by leaf (`LEAF_MAPS`) may leave its map empty – the same as none.
    const { asked: left = {}, ...rest } = file()
    expect([rest, left]).toEqual([raw, {}])
    expect(await t.parked()).toEqual([])
    const r = await t.folder.lateWake(DAY, shown)
    if (!r.ok) throw new Error(r.why)
    const moved = await t.hours()
    writeOn.mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(t.folder.undoLateWake(r.undo)).rejects.toThrow('dysk zajęty')
    expect(await t.hours()).toEqual(moved)
    expect((await t.folder.undoLateWake(r.undo)).ok).toBe(true)
    expect(await t.hours()).toEqual(hours)
    expect(await t.begun()).toEqual(begun)
  })
})

describe('to, co okno oddaje głównemu procesowi', () => {
  it('nie taki kształt – nic; pola bloku tylko godzina i długość', () => {
    expect(lateWakeShownFrom({ moves: [] })).toBeNull()
    expect(lateWakeShownFrom({ byMin: 30, moves: [{ id: 'a', from: 1, to: 'x' }], parks: [1, 'b'] })).toEqual({ byMin: 30, moves: [], shortens: [], parks: ['b'] })
    expect(lateWakeUndoFrom({ day: 'x', fields: [] })).toBeNull()
    const u = lateWakeUndoFrom({ day: DAY, fields: [{ id: 'a', before: { startMin: 400, name: 'x' }, after: { startMin: 500 } }], blocks: ['a'], written: ['u'], parks: [] }) as LateWakeUndo
    expect(u.fields).toEqual([{ id: 'a', before: { startMin: 400 }, after: { startMin: 500 } }])
  })
})
