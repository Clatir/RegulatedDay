/**
 * D1113 na prawdziwym folderze danych: „Wstałem teraz” z „⋯” paska – pobudka i Twoje poranne bloki w pliku dnia, starty zrobione przez aplikację podczas
 * snu cofnięte w logu, linia „Przesunięto N bloków o M min · Cofnij”; jedno „Cofnij” oddaje wszystko, także po starcie, który aplikacja sama zapisała
 * zaraz potem. Plik spotkany ze zmianą z innego komputera albo nieudany log – nic z tej zmiany nie zostaje, a linia nie znika przed udanym zapisem.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { putBlock } from '@shared/data/dayEdits'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { WOKE_TEXT } from '@shared/engine/wokeNow'
import { placeLogical } from '@shared/time/day'
import { CLICK_UNDO_MS, UNDO_LINE_MS, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

/** A Wednesday: wake 06:00. */
const DAY = '2026-10-21'
const own = (id: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', ...more })
const FILE = {
  schema: 1,
  date: DAY,
  sessions: { londyn: 'no', ny: 'no' },
  blocks: [
    own('ru', 6 * 60, 30, { categoryId: 'rutyny', autoStart: true }),
    own('sn', 6 * 60 + 30, 30, { categoryId: 'posilek', autoStart: true }),
    own('ma', 8 * 60 + 30, 45),
    own('st', 10 * 60, 60, { fixed: true }),
    own('po', 12 * 60, 30)
  ]
}
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-woke-now-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(FILE))
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const file = () => JSON.parse(readFileSync(join(dataDir, paths.day(DAY)), 'utf8')) as { wakeMin?: number; asked?: Record<string, string>; blocks: Array<{ id: string; startMin: number }> }
const starts = () => Object.fromEntries(file().blocks.map((b) => [b.id, b.startMin]))

/** The folder and its bar: slept from 05:00, the leader checking every 5 min; at 08:12 you touch the computer. */
async function slept(o: { phone?: boolean; until?: number; open?: number } = {}) {
  const clock = { wall: placeLogical(DAY, o.open ?? 5 * 60), mono: 0 }
  const idle = { s: 0 }
  // Another computer's change of the day comes between the click's look at the file and its write.
  const clash = { with: null as object | null }
  const fs: DataFs = {
    ...nodeFs,
    read: async (abs) => {
      if (clash.with && abs.endsWith(`${DAY}.json`)) {
        writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(clash.with))
        clash.with = null
      }
      return nodeFs.read(abs)
    }
  }
  const folder = await DataFolder.open({ fs, dataDir, stateDir: join(root, 'state'), idleSeconds: () => idle.s, computer: 'pca', computerName: 'PC A', appVersion: '1.72.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const said: string[] = []
  const w = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: (entries) => folder.edit(entries),
    answer: async () => ({ ok: true, why: null, confirm: null }),
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: () => undefined,
    emit: (v) => void (v.note && said.push(v.note.text)),
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono,
    ...(o.phone ? { phone: true } : {}),
    wokeNow: async (day) => {
      const r = await folder.wokeNow(day)
      return r.ok ? { ok: true, why: null, confirm: null, text: r.text, undo: r.undo } : { ok: false, why: r.why, confirm: null, text: '', undo: null }
    },
    undoWokeNow: async (u) => ({ confirm: null, ...(await folder.undoWokeNow(u)) })
  })
  const later = (ms: number, away = true) => {
    clock.wall += ms
    clock.mono += ms
    idle.s = away ? idle.s + ms / 1000 : 0
  }
  const to = async (min: number) => {
    while (clock.wall < placeLogical(DAY, min)) {
      later(5 * 60_000)
      await folder.check()
    }
  }
  await folder.check()
  await to(o.until ?? 8 * 60 + 10)
  later(2 * 60_000, false)
  await w.refresh()
  const begun = async () => [...(await folder.widgetModel(clock.wall)).state.facts.blocks].filter(([, f]) => f.startedAt != null).map(([id, f]) => [id, f.startedAt, f.endedAt])
  const undos = async () => (await folder.readDay(DAY)).events.filter((e) => e.k === 'undo').length
  return { folder, w, later, to, begun, undos, clash, said, clock }
}

const line = (v: WidgetView) => v.lines.find((l) => l.id === `wokeNow:${DAY}`) ?? null

describe('D1113: „Wstałem teraz” w pasku', () => {
  it('8:12: pobudka 8:10, rutyna i śniadanie zaczęte we śnie wracają do planu, 3 bloki o 130 min później; stały i dalszy zostają', async () => {
    const t = await slept()
    expect((await t.begun()).map(([id]) => id)).toEqual(['ru', 'sn'])
    expect(t.w.current().wokeNow).toBe('Pobudka 08:10, poranne bloki 130 min później; stałe zostają')
    await t.w.act('wokeNow', undefined, 'bar')
    expect(file()).toMatchObject({ wakeMin: 490, asked: { lateWake: 'now' } })
    expect(starts()).toEqual({ ru: 490, sn: 520, ma: 640, st: 600, po: 720 })
    expect(await t.begun()).toEqual([])
    const v = t.w.current()
    expect(line(v)).toEqual({ id: `wokeNow:${DAY}`, text: 'Przesunięto 3 bloki o 130 min', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false })
    // Once a day: the button is gone, and the second click of it writes nothing.
    expect(v.wokeNow).toBeUndefined()
    const n = await t.undos()
    t.later(1_000, false)
    await t.w.act('wokeNow', undefined, 'bar')
    expect(await t.undos()).toBe(n)
    expect(t.w.current().note?.text).toBe(`Nie zmieniono pobudki: ${WOKE_TEXT.gone}`)
    expect(line(t.w.current())).not.toBeNull()
  })

  it('„Cofnij” linii oddaje godziny, pobudkę i starty – także po tym, jak rutyna zaczęła się sama o nowej godzinie', async () => {
    const t = await slept()
    const before = await t.begun()
    await t.w.act('wokeNow', undefined, 'bar')
    // You go to wash: the leader begins the routine at its new hour by itself (its real event).
    for (let i = 0; i < 12; i++) {
      t.later(60_000)
      await t.folder.check()
    }
    expect((await t.begun()).map(([id]) => id)).toEqual(['ru'])
    await t.w.refresh()
    expect(line(t.w.current())).not.toBeNull()
    await t.w.act('line', `wokeNow:${DAY}|undo`, 'bar')
    expect(file().wakeMin).toBeUndefined()
    expect(file().asked?.lateWake).toBeUndefined()
    expect(starts()).toEqual(Object.fromEntries(FILE.blocks.map((b) => [b.id, b.startMin])))
    expect(await t.begun()).toEqual(before)
    expect(line(t.w.current())).toBeNull()
  })

  it('coś zacząłeś od tamtej pory – „Cofnij” odmawia całe, mówi dlaczego i linia znika; plik i starty bez zmian', async () => {
    const t = await slept()
    await t.w.act('wokeNow', undefined, 'bar')
    t.later(60_000, false)
    expect((await t.folder.timerClick({ a: 'start', block: 'sn' })).ok).toBe(true)
    const [was, undos] = [file(), await t.undos()]
    await t.w.act('line', `wokeNow:${DAY}|undo`, 'bar')
    expect(t.w.current().note?.text).toBe(`Nie cofnięto: ${WOKE_TEXT.begun}`)
    expect(line(t.w.current())).toBeNull()
    expect(file()).toEqual(was)
    expect(await t.undos()).toBe(undos)
  })

  it('dojazd zaczął się sam po kliknięciu i odesłał sprawy w tło (prawdziwy prowadzący): „Cofnij” oddaje poranek, dojazd trwa', async () => {
    const chores = own('ru', 6 * 60, 90, { categoryId: 'sprawy', autoStart: true })
    const commute = own('st', 8 * 60 + 22, 60, { categoryId: 'dojazd', variantId: 'dojazd', fixed: true })
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ ...FILE, blocks: [chores, commute] }))
    const t = await slept()
    const before = await t.begun()
    expect(before.map(([id]) => id)).toEqual(['ru'])
    await t.w.act('wokeNow', undefined, 'bar')
    expect(starts()).toEqual({ ru: 490, st: 502 })
    // You go off to the chores and then out; the line still stands.
    let sent = false
    for (let i = 0; i < 14 && !sent; i++) {
      t.later(60_000)
      await t.folder.check()
      sent = (await t.folder.readDay(DAY)).events.some((e) => e.k === 'block.fg')
    }
    expect(sent).toBe(true)
    expect((await t.begun()).map(([id]) => id).sort()).toEqual(['ru', 'st'])
    await t.w.act('line', `wokeNow:${DAY}|undo`, 'bar')
    expect(t.said.filter((x) => x.startsWith('Nie cofnięto'))).toEqual([])
    expect(line(t.w.current())).toBeNull()
    expect(starts()).toEqual({ ru: 360, st: 502 })
    const after = await t.begun()
    expect(after.filter(([id]) => id === 'ru')).toEqual(before)
    expect(after.find(([id]) => id === 'st')?.[2]).toBeNull()
  })

  it('komputer włączony o 8:10, dojazd przespany: po kliknięciu śniadanie po nim nie zaczyna się samo wstecz, rutyna zaczyna się o nowej godzinie', async () => {
    const blocks = [own('ru', 6 * 60, 30, { categoryId: 'rutyny', autoStart: true }), own('st', 7 * 60, 15, { categoryId: 'dojazd', variantId: 'dojazd', fixed: true }), own('sn', 7 * 60 + 30, 90, { categoryId: 'posilek', autoStart: true })]
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ ...FILE, blocks }))
    const t = await slept({ open: 8 * 60 + 10 })
    await t.w.act('wokeNow', undefined, 'bar')
    expect(starts()).toEqual({ ru: 490, st: 420, sn: 450 })
    for (let i = 0; i < 12; i++) {
      t.later(60_000)
      await t.folder.check()
    }
    expect((await t.begun()).map(([id]) => id)).toEqual(['ru'])
  })

  it('blok szablonu przeciągnięty po kliknięciu: „Cofnij” odmawia całe – pobudka, godziny i starty zostają', async () => {
    const tpl = (id: string, categoryId: string, startMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId, startMin, durationMin: 30, fixed: false, origin: 'template', ...more })
    mkdirSync(join(dataDir, 'templates'), { recursive: true })
    const blocks = [tpl('ru', 'rutyny', 6 * 60, { autoStart: true }), tpl('sn', 'posilek', 6 * 60 + 30, { autoStart: true }), tpl('st', 'inne', 10 * 60, { fixed: true })]
    writeFileSync(join(dataDir, 'templates', 'zwykly.json'), JSON.stringify({ schema: 1, id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [1, 2, 3, 4, 5], versions: [{ from: '2026-01-01', blocks }] }))
    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify({ schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' } }))
    const t = await slept()
    await t.w.act('wokeNow', undefined, 'bar')
    const breakfast = (await t.folder.widgetModel(t.clock.wall)).ctx.plan.find((b) => b.sourceId === 'sn')!
    expect(breakfast.startMin).toBe(520)
    const was = file() as unknown as Record<string, unknown>
    await t.folder.edit([recordEdit(paths.day(DAY), was, putBlock(was, { ...breakfast, startMin: 9 * 60 + 15 }))!])
    const [raw, undos] = [file(), await t.undos()]
    t.later(1_000, false)
    await t.w.act('line', `wokeNow:${DAY}|undo`, 'bar')
    expect(t.w.current().note?.text).toBe(`Nie cofnięto: ${WOKE_TEXT.hours}`)
    expect(line(t.w.current())).toBeNull()
    expect(file()).toEqual(raw)
    expect(file()).toMatchObject({ wakeMin: 490, blocks: [{ startMin: 555 }] })
    expect(await t.undos()).toBe(undos)
    expect(await t.begun()).toEqual([])
  })

  it('zmiana dnia z innego komputera w tej samej chwili: nic nie zapisane – ani plik, ani log; przycisk stoi dalej', async () => {
    const t = await slept()
    const [begun, undos] = [await t.begun(), await t.undos()]
    t.clash.with = { ...FILE, wakeMin: 7 * 60 }
    await t.w.act('wokeNow', undefined, 'bar')
    expect(t.clash.with).toBeNull()
    expect(file().wakeMin).toBe(7 * 60)
    expect(starts()).toEqual(Object.fromEntries(FILE.blocks.map((b) => [b.id, b.startMin])))
    expect(await t.begun()).toEqual(begun)
    expect(await t.undos()).toBe(undos)
    expect(t.w.current().note?.text).toBe(`Nie zmieniono pobudki: ${WOKE_TEXT.folder}`)
    expect(line(t.w.current())).toBeNull()
    expect(t.w.current().wokeNow).toContain('Pobudka 08:10')
    // No question about a change that never came to be.
    expect(t.folder.queue.questions()).toEqual([])
  })

  it('„Cofnij”, które nie weszło do pliku, nie oddaje samych startów i zostawia linię; następna próba cofa wszystko', async () => {
    const t = await slept()
    const before = await t.begun()
    await t.w.act('wokeNow', undefined, 'bar')
    const writeOn = vi.spyOn(t.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await t.w.act('line', `wokeNow:${DAY}|undo`, 'bar')
    expect(writeOn).toHaveBeenCalled()
    // The log failed: the file is as the change left it, the line stands.
    expect(file().wakeMin).toBe(490)
    expect(starts()).toMatchObject({ ru: 490 })
    expect(line(t.w.current())).not.toBeNull()
    await t.later(1_000, false)
    await t.w.act('line', `wokeNow:${DAY}|undo`, 'bar')
    expect(file().wakeMin).toBeUndefined()
    expect(await t.begun()).toEqual(before)
    expect(line(t.w.current())).toBeNull()
  })

  it('nieudany log przy samym „Wstałem teraz”: plik wraca, bez linii', async () => {
    const t = await slept()
    vi.spyOn(t.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await t.w.act('wokeNow', undefined, 'bar')
    expect(file().wakeMin).toBeUndefined()
    expect(starts()).toMatchObject({ ru: 360, ma: 510 })
    expect(line(t.w.current())).toBeNull()
    expect(t.w.current().note?.text).toBe('Nie zmieniono pobudki: dysk zajęty')
  })

  it('linia stoi 15 min jak po przesunięciu; po południu i w nocy przycisku nie ma', async () => {
    const t = await slept()
    await t.w.act('wokeNow', undefined, 'bar')
    t.later(UNDO_LINE_MS - 1_000)
    await t.w.refresh()
    expect(line(t.w.current())).not.toBeNull()
    t.later(2_000)
    await t.w.refresh()
    expect(line(t.w.current())).toBeNull()
    const noon = await slept({ until: 12 * 60 }).catch(() => null)
    expect(noon?.w.current().wokeNow).toBeUndefined()
  })

  it('telefon: wiersz pod zwiniętą linią mówi wynik przez 10 s', async () => {
    const t = await slept({ phone: true })
    await t.w.act('wokeNow', undefined, 'bar')
    expect(line(t.w.current())?.said).toBeDefined()
    t.later(CLICK_UNDO_MS + 100)
    await t.w.refresh()
    expect(line(t.w.current())).not.toBeNull()
    expect(line(t.w.current())?.said).toBeUndefined()
  })
})
